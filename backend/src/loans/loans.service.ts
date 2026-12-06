import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { IdGeneratorService } from '../common/services/id-generator.service.js';
import { AuditService } from '../audit/audit.service.js';
import { InterestService } from '../interest/interest.service.js';
import { StorageService } from '../common/storage/storage.service.js';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { CreateLoanDto } from './dto/create-loan.dto.js';
import { DisburseLoanDto } from './dto/disburse-loan.dto.js';
import { ListLoansDto } from './dto/list-loans.dto.js';
import { TopUpLoanDto, TopUpMode } from './dto/topup-loan.dto.js';
import { CloseLoanDto } from './dto/close-loan.dto.js';
import {
  CounterOriginationDto,
  Form9SodReturnDto,
} from './dto/counter-origination.dto.js';

function principalBalance(entries: { type: string; amount: number }[]) {
  return entries.reduce((balance, entry) => {
    if (entry.type === 'DISBURSEMENT') return balance + entry.amount;
    if (entry.type === 'PRINCIPAL_PAID' || entry.type === 'REVERSAL') return balance - entry.amount;
    return balance;
  }, 0);
}

@Injectable()
export class LoansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ids: IdGeneratorService,
    private readonly audit: AuditService,
    private readonly interestService: InterestService,
    private readonly storage: StorageService,
  ) { }

  async create(dto: CreateLoanDto, actor: AuthenticatedUser) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: dto.customerId },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    return this.prisma.$transaction(async (tx) => {
      const loanCode = await this.ids.next('GL', tx as any);
      const serialClaim = await this.ids.claimLoanSerial(undefined, undefined, tx);

      const loan = await tx.loan.create({
        data: {
          loanCode,
          legacyPledgeNo: serialClaim.serial,
          customerId: dto.customerId,
          schemeId: dto.schemeId,
          principalAmount: dto.principalAmount,
          status: 'DRAFT',
          createdById: actor.id,
        },
      });

      await this.audit.log(
        {
          entityType: 'Loan',
          entityId: loan.id,
          action: 'LOAN_CREATED',
          userId: actor.id,
          roleAtTime: actor.role,
          newValue: { loanCode, serialNumber: serialClaim.serial, customerId: dto.customerId, status: 'DRAFT' },
          result: 'SUCCESS',
        },
        tx,
      );

      return loan;
    });
  }

  async findById(id: string) {
    const loan = await this.prisma.loan.findFirst({
      where: { OR: [{ id }, { loanCode: id }] },
      include: {
        customer: true,
        jewelleryItems: { include: { photos: true } },
        appraisals: true,
        payments: { orderBy: { paymentDate: 'desc' } },
        ledgerEntries: { orderBy: { createdAt: 'asc' } },
        packet: { include: { storageLocation: true } },
        documents: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!loan) throw new NotFoundException('Loan not found');
    return loan;
  }

  /**
   * Moves a DRAFT/APPROVED loan to ACTIVE and writes the disbursement
   * ledger entry. Mirrors the §112 activation acceptance criteria: a loan
   * cannot go active without collateral and a completed appraisal on file.
   * Manager+ only — enforced at the controller via @Roles.
   */
  async disburse(id: string, dto: DisburseLoanDto, actor: AuthenticatedUser) {
    return this.prisma.$transaction(async (tx) => {
      const loan = await tx.loan.findFirst({
        where: { OR: [{ id }, { loanCode: id }] },
        include: { jewelleryItems: true, appraisals: true },
      });
      if (!loan) throw new NotFoundException('Loan not found');

      if (loan.status !== 'DRAFT' && loan.status !== 'APPROVED') {
        throw new BadRequestException(
          `Loan cannot be disbursed from status ${loan.status}`,
        );
      }
      if (loan.jewelleryItems.length === 0) {
        // BR-001: every active loan must have at least one active collateral item.
        throw new BadRequestException(
          'Cannot disburse a loan with no jewellery collateral',
        );
      }
      const appraisalComplete = loan.appraisals.some(
        (a) => a.status === 'MANAGER_APPROVED' || a.status === 'LOCKED',
      );
      if (!appraisalComplete) {
        throw new BadRequestException(
          'Cannot disburse a loan without a completed appraisal',
        );
      }

      const updated = await tx.loan.update({
        where: { id: loan.id },
        data: {
          status: 'ACTIVE',
          principalAmount: dto.principalAmount,
          interestRate: dto.interestRate,
          interestType: dto.interestType,
          processingCharges: dto.processingCharges ?? 0,
          sanctionedDate: new Date(),
          maturityDate: new Date(dto.maturityDate),
          approvedById: actor.id,
        },
      });

      await tx.ledgerEntry.create({
        data: {
          loanId: id,
          type: 'DISBURSEMENT',
          amount: dto.principalAmount,
          balanceAfter: dto.principalAmount,
          createdById: actor.id,
        },
      });

      await this.audit.log(
        {
          entityType: 'Loan',
          entityId: id,
          action: 'LOAN_DISBURSED',
          userId: actor.id,
          roleAtTime: actor.role,
          oldValue: { status: loan.status },
          newValue: { status: 'ACTIVE', principalAmount: dto.principalAmount },
          result: 'SUCCESS',
        },
        tx,
      );

      return updated;
    });
  }

  async findAll(dto: ListLoansDto) {
    const page = dto.page && dto.page > 0 ? Number(dto.page) : 1;
    const limit =
      dto.limit && dto.limit > 0 ? Math.min(Number(dto.limit), 100) : 20;
    const skip = (page - 1) * limit;

    const where: any = {};
    const conditions: any[] = [];

    if (
      dto.status &&
      dto.status.trim() !== '' &&
      dto.status.toUpperCase() !== 'ALL'
    ) {
      const s = dto.status.toUpperCase();
      if (s === 'OVERDUE') {
        conditions.push({
          OR: [
            { status: 'OVERDUE' },
            { status: 'ACTIVE', maturityDate: { lt: new Date() } },
          ],
        });
      } else {
        conditions.push({ status: s });
      }
    }

    if (dto.q) {
      const q = dto.q.trim();
      conditions.push({
        OR: [
          { loanCode: { contains: q } },
          { legacyPledgeNo: { contains: q } },
          { customer: { fullName: { contains: q } } },
          { customer: { mobile: { contains: q } } },
          { customer: { customerCode: { contains: q } } },
        ],
      });
    }

    if (conditions.length > 0) {
      where.AND = conditions;
    }

    const orderBy: any = {};
    const sortField =
      dto.sortBy === 'principalAmount' ? 'principalAmount' : 'createdAt';
    const sortOrder = dto.sortOrder === 'asc' ? 'asc' : 'desc';
    orderBy[sortField] = sortOrder;

    const [total, items] = await Promise.all([
      this.prisma.loan.count({ where }),
      this.prisma.loan.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        select: {
          id: true,
          loanCode: true,
          legacyPledgeNo: true,
          status: true,
          principalAmount: true,
          interestRate: true,
          interestType: true,
          sanctionedDate: true,
          maturityDate: true,
          createdAt: true,
          customer: {
            select: {
              id: true,
              fullName: true,
              customerCode: true,
              mobile: true,
              kycStatus: true,
            },
          },
          _count: {
            select: {
              jewelleryItems: true,
              payments: true,
            },
          },
          packet: {
            select: {
              id: true,
              packetCode: true,
              status: true,
            },
          },
        },
      }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Processes a Top-Up or Loan Renewal at the counter.
   * Supports:
   * 1. RENEW_WITH_INTEREST_DEDUCTED:
   *    - Deducts accrued interest from top-up proceeds
   *    - Resets loan date (sanctionedDate) to today
   *    - Sets principal to previous principal + topupAmount
   *    - Records interest payment and ledger entries
   * 2. DIRECT_TOPUP:
   *    - Hands over full top-up cash without deducting accrued interest
   *    - Preserves original sanctionedDate
   *    - Sets principal to previous principal + topupAmount
   */
  async topupOrRenew(id: string, dto: TopUpLoanDto, actor: AuthenticatedUser) {
    return this.prisma.$transaction(async (tx) => {
      const loan = await tx.loan.findFirst({
        where: { OR: [{ id }, { loanCode: id }] },
        include: {
          customer: true,
          scheme: true,
          jewelleryItems: true,
          ledgerEntries: { orderBy: { createdAt: 'asc' } },
        },
      });

      if (!loan) throw new NotFoundException('Loan not found');
      if (!['ACTIVE', 'OVERDUE', 'NOTICE'].includes(loan.status)) {
        throw new BadRequestException(
          `Cannot top up or renew a loan with status ${loan.status}`,
        );
      }

      // Reconstruct current principal from ledger
      const currentPrincipal = principalBalance(loan.ledgerEntries);

      const isRenew = dto.mode !== TopUpMode.DIRECT_TOPUP;
      const isPartialPrincipalRenew =
        dto.mode === TopUpMode.RENEW_PARTIAL_PRINCIPAL;
      const isInterestOnlyRenew = dto.mode === TopUpMode.RENEW_INTEREST_ONLY;
      const topupAmount =
        isInterestOnlyRenew || isPartialPrincipalRenew ? 0 : dto.topupAmount;
      const principalPaid = isPartialPrincipalRenew
        ? (dto.principalPaid ?? 0)
        : 0;
      const interestDeducted = dto.interestDeducted ?? 0;

      if (
        (dto.mode === TopUpMode.RENEW_WITH_INTEREST_DEDUCTED ||
          dto.mode === TopUpMode.DIRECT_TOPUP) &&
        topupAmount <= 0
      ) {
        throw new BadRequestException('Extra money amount must be greater than 0');
      }

      if (isPartialPrincipalRenew) {
        if (principalPaid <= 0) {
          throw new BadRequestException(
            'Principal paid must be greater than 0 for partial principal renewal',
          );
        }
        if (principalPaid >= currentPrincipal) {
          throw new BadRequestException(
            'Principal paid cannot be greater than or equal to current principal; use Loan Closure for full payoff',
          );
        }
      }

      const newPrincipal = currentPrincipal + topupAmount - principalPaid;
      const now = new Date();

      // 1. Always update customer's latest photo and signature when provided
      if (dto.customerPhotoUrl) {
        await tx.customer.update({
          where: { id: loan.customerId },
          data: { photoUrl: dto.customerPhotoUrl },
        });
      }
      if (dto.customerSignatureUrl) {
        await tx.customer.update({
          where: { id: loan.customerId },
          data: { signatureUrl: dto.customerSignatureUrl },
        });
      }

      let paymentRecord: any = null;

      // 2. If RENEW: Settle accrued interest (and optional partial principal) via Payment record and ledger entries
      if (isRenew && (interestDeducted > 0 || principalPaid > 0)) {
        const paymentCode = await this.ids.next('PAY', tx as any);
        const totalPaid = interestDeducted + principalPaid;
        const balanceAfterPay = currentPrincipal - principalPaid;
        const paymentNote =
          topupAmount > 0
            ? `Renewal interest settlement (deducted from top-up of ₹${topupAmount}). ${dto.notes ?? ''}`.trim()
            : isPartialPrincipalRenew
              ? `Loan renewal with interest (₹${interestDeducted}) & partial principal (₹${principalPaid}). ${dto.notes ?? ''}`.trim()
              : `Loan renewal with interest payment (₹${interestDeducted}). ${dto.notes ?? ''}`.trim();

        paymentRecord = await tx.payment.create({
          data: {
            paymentCode,
            loanId: loan.id,
            amount: totalPaid,
            mode: dto.paymentMode ?? 'CASH',
            principalComponent: principalPaid,
            interestComponent: interestDeducted,
            penaltyComponent: 0,
            otherCharges: 0,
            cashierId: actor.id,
            receiptNumber: paymentCode,
            notes: paymentNote,
          },
        });

        await tx.ledgerEntry.create({
          data: {
            loanId: loan.id,
            type: 'PAYMENT',
            amount: totalPaid,
            balanceAfter: balanceAfterPay,
            relatedPaymentId: paymentRecord.id,
            createdById: actor.id,
            reason: isPartialPrincipalRenew
              ? 'Renewal interest and partial principal payment'
              : topupAmount > 0
                ? 'Renewal interest settled from top-up proceeds'
                : 'Renewal interest payment',
          },
        });

        if (interestDeducted > 0) {
          await tx.ledgerEntry.create({
            data: {
              loanId: loan.id,
              type: 'INTEREST_PAID',
              amount: interestDeducted,
              balanceAfter: balanceAfterPay,
              relatedPaymentId: paymentRecord.id,
              createdById: actor.id,
              reason: 'Accrued interest cleared for renewal',
            },
          });
        }

        if (principalPaid > 0) {
          await tx.ledgerEntry.create({
            data: {
              loanId: loan.id,
              type: 'PRINCIPAL_PAID',
              amount: principalPaid,
              balanceAfter: balanceAfterPay,
              relatedPaymentId: paymentRecord.id,
              createdById: actor.id,
              reason: 'Partial principal paid during loan renewal',
            },
          });
        }
      }

      // 3. Disbursement ledger entry for Top-Up (only when extra money is disbursed)
      if (topupAmount > 0) {
        await tx.ledgerEntry.create({
          data: {
            loanId: loan.id,
            type: 'DISBURSEMENT',
            amount: topupAmount,
            balanceAfter: newPrincipal,
            createdById: actor.id,
            reason: isRenew
              ? `Renewal Top-Up (+₹${topupAmount}, Net Disbursed: ₹${dto.netDisbursed})`
              : `Direct Top-Up (+₹${topupAmount}, Full Cash Disbursed: ₹${dto.netDisbursed})`,
          },
        });
      }

      // 4. Update Loan
      const tenureMonths = dto.tenureMonths ?? 12;
      const newMaturity = new Date(now);
      newMaturity.setMonth(newMaturity.getMonth() + tenureMonths);

      const updateData: any = {
        principalAmount: newPrincipal,
      };

      if (isRenew) {
        updateData.sanctionedDate = now;
        updateData.maturityDate = newMaturity;
        updateData.status = 'ACTIVE';
      }

      const updatedLoan = await tx.loan.update({
        where: { id: loan.id },
        data: updateData,
        include: {
          customer: true,
          jewelleryItems: true,
          payments: { orderBy: { paymentDate: 'desc' }, take: 5 },
          ledgerEntries: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
      });

      // 5. Generate Renewal Document Record
      const docCode = await this.ids.next('DOC', tx as any);
      const randomSuffix = Math.random()
        .toString(36)
        .substring(2, 6)
        .toUpperCase();
      const verificationCode = `RNW-${randomSuffix}`;

      const doc = await tx.document.create({
        data: {
          documentCode: docCode,
          loanId: loan.id,
          type: 'RENEWAL',
          status: 'GENERATED',
          verificationCode,
        },
      });

      await tx.documentVersion.create({
        data: {
          documentId: doc.id,
          versionNumber: 1,
          fileUrl: `/documents/renewal-receipt/${loan.id}/pdf`,
          reason: isRenew
            ? 'Renewal with Top-Up Agreement'
            : 'Direct Top-Up Addendum',
          createdById: actor.id,
        },
      });

      // Preserve every customer photo taken on extra-money / renewal
      if (dto.customerPhotoUrl) {
        const photoDocCode = await this.ids.next('DOC', tx as any);
        await tx.customerDocument.create({
          data: {
            documentCode: photoDocCode,
            customerId: loan.customerId,
            docType: 'OTHER',
            docNumberMasked: `${isRenew ? 'RENEWAL' : 'EXTRA-MONEY'} ${loan.loanCode} (${topupAmount > 0 ? `+₹${topupAmount}` : principalPaid > 0 ? `-₹${principalPaid}` : 'INT'})`,
            fileUrl: dto.customerPhotoUrl,
            verificationStatus: 'VERIFIED',
            verifiedById: actor.id,
            verifiedAt: now,
          },
        });
      }

      // 6. Audit Log
      await this.audit.log(
        {
          entityType: 'Loan',
          entityId: loan.id,
          action: isRenew ? 'LOAN_RENEWED' : 'LOAN_TOPPED_UP',
          userId: actor.id,
          roleAtTime: actor.role,
          oldValue: {
            principalAmount: currentPrincipal,
            sanctionedDate: loan.sanctionedDate,
            status: loan.status,
          },
          newValue: {
            principalAmount: newPrincipal,
            topupAmount,
            principalPaid,
            interestDeducted,
            netDisbursed: dto.netDisbursed,
            sanctionedDate: updatedLoan.sanctionedDate,
            previousSanctionedDate: loan.sanctionedDate,
            biometricVerificationId: (await tx.biometricVerificationLog.findFirst({
              where: { customerId: loan.customerId, loanId: loan.id, verifiedById: actor.id,
                result: 'MATCH', deviceId: { not: 'MANTRA-MFS100' },
                timestamp: { gte: new Date(now.getTime() - 5 * 60_000), lte: now } },
              orderBy: { timestamp: 'desc' }, select: { id: true },
            }))?.id ?? null,
            mode: dto.mode,
            customerPhotoUrl: dto.customerPhotoUrl ?? null,
            customerSignatureUrl: dto.customerSignatureUrl ?? null,
          },
          reason:
            dto.notes ??
            (isPartialPrincipalRenew
              ? 'Renewal with interest and partial principal payment'
              : isInterestOnlyRenew
                ? 'Renewal with interest payment'
                : isRenew
                  ? 'Renewal with interest settlement'
                  : 'Direct principal top-up'),
          result: 'SUCCESS',
        },
        tx,
      );

      return {
        loan: updatedLoan,
        documentId: doc.id,
        paymentId: paymentRecord?.id,
        summary: {
          mode: dto.mode,
          previousPrincipal: currentPrincipal,
          topupAmount,
          principalPaid,
          interestDeducted,
          netDisbursed: dto.netDisbursed,
          newPrincipal,
          sanctionedDate: updatedLoan.sanctionedDate,
          customerPhotoUrl: dto.customerPhotoUrl,
          customerSignatureUrl: dto.customerSignatureUrl,
        },
      };
    });
  }

  /**
   * Pre-flight validation checklist for loan closure.
   * Evaluates financial balance, safe vault packet status, biometrics, and jewellery items.
   */
  async getClosureChecklist(id: string) {
    const loan = await this.prisma.loan.findFirst({
      where: { OR: [{ id }, { loanCode: id }] },
      include: {
        customer: true,
        packet: { include: { storageLocation: true } },
        jewelleryItems: true,
        ledgerEntries: { orderBy: { createdAt: 'asc' } },
        bioVerifications: { orderBy: { timestamp: 'desc' }, take: 5 },
      },
    });

    if (!loan) throw new NotFoundException('Loan not found');

    // Calculate current outstanding principal
    const currentPrincipal = principalBalance(loan.ledgerEntries);

    const isSettled = Math.round(currentPrincipal * 100) === 0;
    const packetRetrieved = ['IN_CLOSURE_PROCESS', 'RETRIEVED'].includes(
      loan.packet?.status ?? '',
    );
    const biometricVerified = loan.bioVerifications.some(
      (v) => v.customerId === loan.customerId &&
        (v.fallbackUsed || (v.result === 'MATCH' && v.deviceId !== 'MANTRA-MFS100')),
    );

    const blockers: string[] = [];

    if (loan.status === 'CLOSED') {
      blockers.push('Loan is already closed');
    }
    if (loan.status === 'HOLD') {
      blockers.push(
        `Loan is on HOLD (${loan.holdReason ?? 'dispute resolution required'})`,
      );
    }
    if (loan.status === 'DRAFT') {
      blockers.push('Loan is still in DRAFT status and was never disbursed');
    }
    if (!isSettled) {
      blockers.push(
        `Outstanding principal of ₹${currentPrincipal.toLocaleString('en-IN', { minimumFractionDigits: 2 })} must be fully paid first`,
      );
    }
    if (!loan.packet) {
      blockers.push('No collateral custody packet found for this loan');
    } else if (loan.packet.status === 'STORED') {
      blockers.push(
        `Collateral packet ${loan.packet.packetCode} is still locked in vault (${loan.packet.storageLocation?.label ?? 'Safe Box'}) and must be retrieved before gold release`,
      );
    } else if (loan.packet.status === 'RELEASED') {
      blockers.push('Collateral packet has already been released');
    }

    if (!biometricVerified) {
      blockers.push(
        'Customer identity or biometric verification must be verified or authorized with override',
      );
    }

    return {
      loanId: loan.id,
      loanCode: loan.loanCode,
      status: loan.status,
      canClose: blockers.length === 0,
      outstandingPrincipal: Math.max(0, currentPrincipal),
      isSettled,
      packetStatus: loan.packet?.status ?? null,
      packetRetrieved,
      storageLocation: loan.packet?.storageLocation?.label ?? null,
      biometricVerified,
      jewelleryItemCount: loan.jewelleryItems.length,
      totalGrossWeight: loan.jewelleryItems.reduce(
        (s, i) => s + (i.grossWeight || 0),
        0,
      ),
      totalNetWeight: loan.jewelleryItems.reduce(
        (s, i) => s + (i.netWeight || 0),
        0,
      ),
      blockers,
    };
  }

  /**
   * Finalizes loan closure and gold handover.
   * Atomically marks Loan as CLOSED, Packet as RELEASED, and all JewelleryItems as RELEASED.
   * Enforces role permissions (OWNER/MANAGER only) and all PRD §43/§46 non-negotiable rules.
   */
  async closeLoan(id: string, dto: CloseLoanDto, actor: AuthenticatedUser) {
    return this.prisma.$transaction(tx => this.closeInTransaction(tx, id, dto, actor, new Date()));
  }

  private async closeInTransaction(tx: Prisma.TransactionClient, id: string, dto: CloseLoanDto,
    actor: AuthenticatedUser, now: Date) {
    const loan = await tx.loan.findFirst({
      where: { OR: [{ id }, { loanCode: id }] },
      include: {
        customer: true,
        packet: { include: { storageLocation: true } },
        jewelleryItems: true,
        ledgerEntries: { orderBy: { createdAt: 'asc' } },
        bioVerifications: { orderBy: { timestamp: 'desc' } },
      },
    });

    if (!loan) throw new NotFoundException('Loan not found');

    if (loan.status === 'CLOSED') {
      throw new BadRequestException('Loan is already closed');
    }
    if (loan.status === 'HOLD') {
      throw new BadRequestException(
        `Cannot close loan: currently on HOLD (${loan.holdReason ?? 'dispute'})`,
      );
    }
    if (!['ACTIVE', 'OVERDUE', 'NOTICE'].includes(loan.status)) {
      throw new BadRequestException(
        `Cannot close loan with status ${loan.status}`,
      );
    }

    // 1. Enforce zero financial balance
    const currentPrincipal = principalBalance(loan.ledgerEntries);

    if (Math.round(currentPrincipal * 100) !== 0) {
      throw new BadRequestException(
        `Cannot close loan with outstanding principal of ₹${currentPrincipal.toFixed(2)}. Full settlement payment is required before gold release.`,
      );
    }

    // 2. Enforce packet status
    if (!loan.packet) {
      throw new BadRequestException('No packet associated with this loan');
    }
    if (!['IN_CLOSURE_PROCESS', 'RETRIEVED'].includes(loan.packet.status)) {
      throw new BadRequestException(
        `Packet must be retrieved from vault before release (current status: ${loan.packet.status})`,
      );
    }

    // 3. Enforce jewellery verification confirmation
    if (!dto.verifiedJewelleryCount) {
      throw new BadRequestException(
        'Physical jewellery count and weights must be verified against appraisal before releasing gold',
      );
    }

    // 4. Enforce biometric verification or manager override
    const hasValidBio = loan.bioVerifications.some(
      (v) => v.customerId === loan.customerId &&
        (v.fallbackUsed || (v.result === 'MATCH' && v.deviceId !== 'MANTRA-MFS100')),
    );
    if (!hasValidBio && !dto.biometricOverrideReason?.trim()) {
      throw new BadRequestException(
        'Biometric verification or an authorized manual override reason is required for loan closure',
      );
    }

    // Log manual biometric override if supplied
    if (dto.biometricOverrideReason && !hasValidBio) {
      await tx.biometricVerificationLog.create({
        data: {
          customerId: loan.customerId,
          loanId: loan.id,
          deviceId: 'MANUAL_FALLBACK',
          result: 'NO_MATCH',
          attemptNumber: 1,
          fallbackUsed: true,
          fallbackReason: dto.biometricOverrideReason,
          verifiedById: actor.id,
        },
      });
    }

    // Update customer signature if supplied
    if (dto.customerSignatureUrl) {
      await tx.customer.update({
        where: { id: loan.customerId },
        data: { signatureUrl: dto.customerSignatureUrl },
      });
    }

    // Preserve release photo in customer documents
    if (dto.customerPhotoUrl) {
      const photoDocCode = await this.ids.next('DOC', tx as any);
      await tx.customerDocument.create({
        data: {
          documentCode: photoDocCode,
          customerId: loan.customerId,
          docType: 'OTHER',
          docNumberMasked: `CLOSURE ${loan.loanCode}`,
          fileUrl: dto.customerPhotoUrl,
          verificationStatus: 'VERIFIED',
          verifiedById: actor.id,
          verifiedAt: now,
        },
      });
    }

    // 1. Release Packet
    await tx.packet.update({
      where: { id: loan.packet!.id },
      data: {
        status: 'RELEASED',
        releasedAt: now,
      },
    });

    // 2. Add Packet Movement
    await tx.packetMovement.create({
      data: {
        packetId: loan.packet!.id,
        fromLocationId: loan.packet!.storageLocationId,
        reason:
          dto.notes ?? 'Loan closure: physical gold released to borrower',
        movedById: actor.id,
        returned: false,
      },
    });

    // 3. Release all attached JewelleryItems
    await tx.jewelleryItem.updateMany({
      where: { loanId: loan.id },
      data: {
        status: 'RELEASED',
        releasedAt: now,
      },
    });

    // 4. Update Loan status to CLOSED
    const updatedLoan = await tx.loan.update({
      where: { id: loan.id },
      data: {
        status: 'CLOSED',
      },
    });

    // 5. Audit Log: Loan Closed
    await this.audit.log(
      {
        entityType: 'Loan',
        entityId: loan.id,
        action: 'LOAN_CLOSED',
        userId: actor.id,
        roleAtTime: actor.role,
        oldValue: { status: loan.status, packetStatus: loan.packet!.status },
        newValue: {
          status: 'CLOSED',
          packetStatus: 'RELEASED',
          signatureConfirmed: Boolean(dto.customerSignatureUrl),
          releasePhotoCaptured: Boolean(dto.customerPhotoUrl),
        },
        reason:
          dto.notes ??
          'Full loan settlement and gold collateral released to borrower',
        result: 'SUCCESS',
      },
      tx,
    );

    // 6. Audit Log: Packet Released
    await this.audit.log(
      {
        entityType: 'Packet',
        entityId: loan.packet!.id,
        action: 'PACKET_RELEASED',
        userId: actor.id,
        roleAtTime: actor.role,
        oldValue: { status: loan.packet!.status },
        newValue: { status: 'RELEASED' },
        reason: 'Released upon loan closure',
        result: 'SUCCESS',
      },
      tx,
    );

    return {
      success: true,
      loanId: updatedLoan.id,
      loanCode: updatedLoan.loanCode,
      status: updatedLoan.status,
      closedAt: now.toISOString(),
      releasedItemsCount: loan.jewelleryItems.length,
      packetCode: loan.packet!.packetCode,
      message:
        'Loan successfully closed and gold collateral released to borrower',
    };
  }

  /**
   * All-in-One Counter Loan Origination (Single-Screen / Naya Girvi Panel).
   * Atomically creates Loan, Jewellery Items, Photos, Appraisal, Packet, Safe Storage,
   * First-Month Interest deduction (if checked), Ledger entries, and Audit logs.
   */
  async getNextSerial() {
    return { serial: await this.ids.peekLoanSerial() };
  }

  async checkSerialAvailability(rawSerial: string) {
    const trimmed = rawSerial.trim();
    if (!trimmed) {
      return { exists: false, serial: '' };
    }
    let normalized: string;
    try {
      normalized = this.ids.normalizeSerial(trimmed);
    } catch {
      return { exists: false, serial: trimmed };
    }

    const existing = await this.prisma.loan.findUnique({
      where: { legacyPledgeNo: normalized },
      select: {
        id: true,
        loanCode: true,
        legacyPledgeNo: true,
        principalAmount: true,
        status: true,
        createdAt: true,
        customer: {
          select: {
            id: true,
            customerCode: true,
            fullName: true,
            mobile: true,
            city: true,
          },
        },
      },
    });

    if (!existing) {
      return { exists: false, serial: normalized };
    }

    return {
      exists: true,
      serial: normalized,
      loan: {
        id: existing.id,
        loanCode: existing.loanCode,
        legacyPledgeNo: existing.legacyPledgeNo,
        principalAmount: Number(existing.principalAmount),
        status: existing.status,
        createdAt: existing.createdAt,
        customer: existing.customer,
      },
    };
  }

  private async deleteLoanCascade(loanId: string, tx: any) {
    await tx.biometricVerificationLog.deleteMany({ where: { loanId } });
    await tx.jewelleryPhoto.deleteMany({ where: { jewelleryItem: { loanId } } });
    await tx.jewelleryItem.deleteMany({ where: { loanId } });
    await tx.appraisal.deleteMany({ where: { loanId } });
    await tx.payment.deleteMany({ where: { loanId } });
    await tx.ledgerEntry.deleteMany({ where: { loanId } });
    await tx.packetMovement.deleteMany({ where: { packet: { loanId } } });
    await tx.packet.deleteMany({ where: { loanId } });
    await tx.documentVersion.deleteMany({ where: { document: { loanId } } });
    await tx.document.deleteMany({ where: { loanId } });
    await tx.notification.deleteMany({ where: { loanId } });
    await tx.loan.delete({ where: { id: loanId } });
  }

  verifySerialOverridePin(pin?: string) {
    this.ids.verifySerialOverridePin(pin);
    return { verified: true };
  }

  async counterOriginate(dto: CounterOriginationDto, actor: AuthenticatedUser) {
    if (!dto.jewelleryItems || dto.jewelleryItems.length === 0) {
      throw new BadRequestException(
        'At least one jewellery collateral item is required',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Resolve or auto-register customer
      let effectiveCustomer: {
        id: string;
        customerCode: string;
        fullName: string;
      };
      if (!dto.customerId) {
        const name = dto.customerFullName?.trim().replace(/\s+/g, ' ');
        if (!name) {
          throw new BadRequestException('Customer name or ID is required');
        }
        const mobile = dto.customerMobile?.trim() || null;
        const normalizedTargetName = name.toLowerCase();
        const candidates = await tx.customer.findMany({
          where: mobile
            ? { OR: [{ mobile }, { fullName: name }] }
            : { fullName: name },
          orderBy: { createdAt: 'asc' },
        });
        const matchedCustomer =
          candidates.find((c) => {
            const sameName =
              c.fullName.trim().replace(/\s+/g, ' ').toLowerCase() ===
              normalizedTargetName;
            if (!sameName) return false;
            if (!mobile || !c.mobile) return true;
            return c.mobile.trim() === mobile;
          }) ?? null;

        if (matchedCustomer) {
          const custUpdate: any = {};
          if (mobile && !matchedCustomer.mobile) custUpdate.mobile = mobile;
          if (dto.customerCity?.trim() && !matchedCustomer.city) {
            custUpdate.city = dto.customerCity.trim();
          }
          if (dto.customerPhotoUrl && dto.customerPhotoUrl.length > 50) {
            custUpdate.photoUrl =
              (await this.storage.normalizeAndStore(
                dto.customerPhotoUrl,
                'customers',
              )) ?? dto.customerPhotoUrl;
          }
          if (dto.customerSignatureUrl && dto.customerSignatureUrl.length > 50) {
            custUpdate.signatureUrl =
              (await this.storage.normalizeAndStore(
                dto.customerSignatureUrl,
                'signatures',
              )) ?? dto.customerSignatureUrl;
          }
          if (Object.keys(custUpdate).length > 0) {
            await tx.customer.update({
              where: { id: matchedCustomer.id },
              data: custUpdate,
            });
          }
          effectiveCustomer = matchedCustomer;
        } else {
          const customerCode = await this.ids.next('CUS', tx as any);
          const newCustomer = await tx.customer.create({
            data: {
              customerCode,
              fullName: name,
              mobile,
              guardianName: dto.customerGuardianName?.trim() || null,
              city: dto.customerCity?.trim() || null,
              photoUrl: dto.customerPhotoUrl
                ? await this.storage.normalizeAndStore(
                    dto.customerPhotoUrl,
                    'customers',
                  )
                : null,
              signatureUrl: dto.customerSignatureUrl
                ? await this.storage.normalizeAndStore(
                    dto.customerSignatureUrl,
                    'signatures',
                  )
                : null,
              createdById: actor.id,
            },
          });
          effectiveCustomer = newCustomer;
        }
      } else {
        const customer = await tx.customer.findUnique({
          where: { id: dto.customerId },
        });
        if (!customer) throw new NotFoundException('Customer not found');
        effectiveCustomer = customer;

        // Update customer photo or signature if newly provided
        const custUpdate: any = {};
        if (dto.customerPhotoUrl && dto.customerPhotoUrl.length > 50) {
          custUpdate.photoUrl =
            (await this.storage.normalizeAndStore(
              dto.customerPhotoUrl,
              'customers',
            )) ?? dto.customerPhotoUrl;
        }
        if (dto.customerSignatureUrl && dto.customerSignatureUrl.length > 50) {
          custUpdate.signatureUrl =
            (await this.storage.normalizeAndStore(
              dto.customerSignatureUrl,
              'signatures',
            )) ?? dto.customerSignatureUrl;
        }
        if (Object.keys(custUpdate).length > 0) {
          await tx.customer.update({
            where: { id: customer.id },
            data: custUpdate,
          });
        }
      }

      // 2. Issue sequential loanCode
      const loanCode = await this.ids.next('GL', tx as any);
      if (dto.legacyPledgeNo?.trim() && dto.overwriteSerial) {
        this.ids.verifySerialOverridePin(dto.serialOverridePin);
        const normalized = this.ids.normalizeSerial(dto.legacyPledgeNo);
        const existingLoan = await tx.loan.findUnique({
          where: { legacyPledgeNo: normalized },
          select: { id: true },
        });
        if (existingLoan) {
          await this.deleteLoanCascade(existingLoan.id, tx);
        }
      }
      const serialClaim = await this.ids.claimLoanSerial(
        dto.legacyPledgeNo,
        dto.serialOverridePin,
        tx,
      );

      // 3. Compute dates and tenure
      const sanctionedDate = dto.sanctionedDate
        ? new Date(dto.sanctionedDate)
        : new Date();
      const tenureMonths = dto.tenureMonths ?? 12;
      const maturityDate = new Date(sanctionedDate);
      maturityDate.setMonth(maturityDate.getMonth() + tenureMonths);

      // 4. Create Loan
      const loan = await tx.loan.create({
        data: {
          loanCode,
          legacyPledgeNo: serialClaim.serial,
          customerId: effectiveCustomer.id,
          principalAmount: dto.principalAmount,
          interestRate: dto.interestRate,
          interestType: dto.interestType ?? 'MONTHLY_SIMPLE',
          sanctionedDate,
          maturityDate,
          status: 'ACTIVE',
          createdById: actor.id,
          approvedById: actor.id,
        },
      });

      // 5. Create Jewellery Items & Photos
      let totalNetWeight = 0;
      let totalGrossWeight = 0;
      let totalValuation = 0;

      for (let i = 0; i < dto.jewelleryItems.length; i++) {
        const it = dto.jewelleryItems[i];
        const itemCode = this.ids.jewelleryItemCode(loanCode, i + 1);
        totalNetWeight += it.netWeight;
        totalGrossWeight += it.grossWeight;
        totalValuation += it.valuation;

        const item = await tx.jewelleryItem.create({
          data: {
            itemCode,
            loanId: loan.id,
            metalType: it.metalType ?? 'GOLD',
            category: it.category || 'Ornaments',
            description: it.description,
            grossWeight: it.grossWeight,
            stoneWeight: it.stoneWeight ?? 0,
            netWeight: it.netWeight,
            purityKarat: it.purityKarat || '22K',
            fineness:
              it.fineness ??
              (it.purityKarat === '24K'
                ? 999
                : it.purityKarat === '18K'
                  ? 750
                  : 916),
            valuationRate: it.valuationRate,
            valuation: it.valuation,
            status: 'PLEDGED',
            ownershipDeclaration: true,
          },
        });

        if (it.photos && it.photos.length > 0) {
          for (const photo of it.photos) {
            if (photo && photo.length > 50) {
              const fileUrl =
                (await this.storage.normalizeAndStore(photo, 'jewellery')) ??
                photo;
              await tx.jewelleryPhoto.create({
                data: {
                  jewelleryItemId: item.id,
                  fileUrl,
                  angle: 'counter_capture',
                  capturedById: actor.id,
                },
              });
            }
          }
        }
      }

      // 6. Create Appraisal (LOCKED)
      await tx.appraisal.create({
        data: {
          loanId: loan.id,
          appraiserId: actor.id,
          approvedById: actor.id,
          approvedAt: new Date(),
          status: 'LOCKED',
          goldRateSource: 'Counter Gold Rate',
          goldRateValue: dto.jewelleryItems[0]?.valuationRate ?? 0,
          goldRateAt: new Date(),
          notes:
            dto.notes ??
            'Counter appraisal confirmed and locked at origination',
        },
      });

      // 7. Create Packet & Safe Vault Location
      const packetCode = await this.ids.next('PKT', tx as any);
      let defaultBoxLabel = `Box-${loanCode.slice(-4)}`;
      if (effectiveCustomer.customerCode) {
        const boxSource = /\d+$/.test(serialClaim.serial)
          ? serialClaim.serial
          : effectiveCustomer.customerCode;
        const match = boxSource.match(/\d+$/);
        if (match) {
          const num = parseInt(match[0], 10);
          if (!isNaN(num)) {
            const remainder = num % 100;
            defaultBoxLabel = `Box ${remainder === 0 ? 100 : remainder}`;
          }
        }
      }
      const label = dto.storageLocationLabel?.trim() || defaultBoxLabel;

      const location = await tx.storageLocation.upsert({
        where: {
          branch_safe_locker_shelf_position: {
            branch: 'Main Branch',
            safe: 'Main Vault',
            locker: label,
            shelf: 'A',
            position: '1',
          },
        },
        create: {
          branch: 'Main Branch',
          safe: 'Main Vault',
          locker: label,
          shelf: 'A',
          position: '1',
          label,
        },
        update: {},
      });

      const packet = await tx.packet.create({
        data: {
          packetCode,
          loanId: loan.id,
          status: 'STORED',
          storageLocationId: location.id,
          sealedAt: new Date(),
          storedAt: new Date(),
          createdById: actor.id,
        },
      });

      await tx.packetMovement.create({
        data: {
          packetId: packet.id,
          toLocationId: location.id,
          reason: 'Initial safe storage at counter origination',
          movedById: actor.id,
          returned: true,
        },
      });

      // 8. Disbursement Ledger Entry
      await tx.ledgerEntry.create({
        data: {
          loanId: loan.id,
          type: 'DISBURSEMENT',
          amount: dto.principalAmount,
          balanceAfter: dto.principalAmount,
          createdById: actor.id,
          reason: `Counter loan sanctioned (${dto.paymentMode ?? 'CASH'})`,
        },
      });

      // 9. First Month Interest deduction if enabled
      let firstMonthInterest = 0;
      let netCashDisbursed = dto.principalAmount;

      if (dto.deductFirstMonthInterest) {
        const monthlyRate = dto.interestRate / 100 / 12;
        firstMonthInterest = Math.round(dto.principalAmount * monthlyRate);
        netCashDisbursed = dto.principalAmount - firstMonthInterest;

        const paymentCode = await this.ids.next('PAY', tx as any);
        const payment = await tx.payment.create({
          data: {
            paymentCode,
            loanId: loan.id,
            amount: firstMonthInterest,
            mode: dto.paymentMode ?? 'CASH',
            principalComponent: 0,
            interestComponent: firstMonthInterest,
            penaltyComponent: 0,
            otherCharges: 0,
            cashierId: actor.id,
            receiptNumber: paymentCode,
            transactionRef: dto.transactionRef,
            notes: 'First month interest deducted at counter disbursement',
          },
        });

        await tx.ledgerEntry.create({
          data: {
            loanId: loan.id,
            type: 'INTEREST_PAID',
            amount: firstMonthInterest,
            balanceAfter: dto.principalAmount,
            relatedPaymentId: payment.id,
            createdById: actor.id,
            reason:
              'First month interest deducted from principal at disbursement',
          },
        });
      }

      // 10. Audit Logs
      await this.audit.log(
        {
          entityType: 'Loan',
          entityId: loan.id,
          action: 'LOAN_COUNTER_ORIGINATED',
          userId: actor.id,
          roleAtTime: actor.role,
          newValue: {
            loanCode,
            serialNumber: serialClaim.serial,
            customerId: dto.customerId,
            principalAmount: dto.principalAmount,
            netCashDisbursed,
            itemsCount: dto.jewelleryItems.length,
            box: label,
            deductFirstMonthInterest: Boolean(dto.deductFirstMonthInterest),
          },
          result: 'SUCCESS',
        },
        tx,
      );

      if (serialClaim.overridden) {
        await this.audit.log(
          {
            entityType: 'Loan',
            entityId: loan.id,
            action: 'LOAN_SERIAL_OVERRIDDEN',
            userId: actor.id,
            roleAtTime: actor.role,
            oldValue: { expectedSerial: serialClaim.expectedSerial },
            newValue: { serialNumber: serialClaim.serial },
            reason: 'Owner-authorised exceptional serial edit',
            result: 'SUCCESS',
          },
          tx,
        );
      }

      await this.audit.log(
        {
          entityType: 'Packet',
          entityId: packet.id,
          action: 'PACKET_STORED',
          userId: actor.id,
          roleAtTime: actor.role,
          newValue: { packetCode, location: label },
          result: 'SUCCESS',
        },
        tx,
      );

      return {
        success: true,
        loanId: loan.id,
        loanCode: loan.loanCode,
        legacyPledgeNo: loan.legacyPledgeNo,
        customerId: effectiveCustomer.id,
        customerName: effectiveCustomer.fullName,
        packetCode: packet.packetCode,
        storageLocation: label,
        principalAmount: dto.principalAmount,
        netCashDisbursed,
        totalNetWeight,
        totalGrossWeight,
        totalValuation,
        message:
          'Counter loan created and collateral sealed in vault successfully',
      };
    });
  }

  /**
   * Form No 9 (Rule 16) Pledge Return / Release Receipt (Sod Pawti).
   * Atomically records payment (Principal + Interest), marks loan CLOSED,
   * releases ornaments from vault, and returns receipt response.
   */
  async settleAndReleaseForm9(
    dto: Form9SodReturnDto,
    actor: AuthenticatedUser,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const loan = await tx.loan.findUnique({
        where: { id: dto.loanId },
        include: { customer: true, ledgerEntries: { select: { type: true, amount: true } } },
      });
      if (!loan) throw new NotFoundException('Loan not found');
      const now = dto.returnDate ? new Date(dto.returnDate) : new Date();
      const principal = dto.principalRefund;
      const interest = dto.interestRefund;
      if (Math.round(principal * 100) !== Math.round(principalBalance(loan.ledgerEntries) * 100)) {
        throw new BadRequestException('The principal payment must match the outstanding balance');
      }
      const totalAmount = principal + interest;
      // 1. Generate Payment Code & Receipt Number
      const paymentCode = await this.ids.next('PAY', tx as any);
      const receiptNumber =
        dto.receiptNo?.trim() || `REC-${Date.now().toString().slice(-6)}`;

      // 2. Record Payment
      const payment = await tx.payment.create({
        data: {
          paymentCode,
          loanId: loan.id,
          amount: totalAmount,
          principalComponent: principal,
          interestComponent: interest,
          penaltyComponent: 0,
          otherCharges: 0,
          mode: dto.paymentMode || 'CASH',
          cashierId: actor.id,
          receiptNumber,
          paymentDate: now,
          notes: dto.notes
            ? `${dto.notes} [Form 9 Sod Receipt]`
            : 'Form 9 (Rule 16) Pledge Return Receipt',
          lifecycle: 'ACTIVE',
        },
      });

      // Keep the payment total and its principal allocation in the ledger.
      await tx.ledgerEntry.create({
        data: {
          loanId: loan.id,
          type: 'PAYMENT',
          amount: totalAmount,
          balanceAfter: 0,
          reason: 'Pledge Return Settlement (Form 9 Rule 16)',
          relatedPaymentId: payment.id,
          createdById: actor.id,
        },
      });

      await tx.ledgerEntry.create({
        data: { loanId: loan.id, type: 'PRINCIPAL_PAID', amount: principal, balanceAfter: 0,
          relatedPaymentId: payment.id, createdById: actor.id },
      });
      const closure = await this.closeInTransaction(tx, loan.id, dto, actor, now);
      return {
        success: true,
        loanId: loan.id,
        loanCode: loan.loanCode,
        legacyPledgeNo: loan.legacyPledgeNo,
        customerName: loan.customer.fullName,
        receiptNumber,
        paymentCode,
        principalRefund: principal,
        interestRefund: interest,
        totalAmount,
        returnDate: now.toISOString(),
        itemsReleasedCount: closure.releasedItemsCount,
        message:
          'Pledge return receipt Form 9 processed successfully. Loan settled and gold released.',
      };
    });
  }

  async updateBox(
    idOrCode: string,
    rawBoxLabel: string,
    actor: AuthenticatedUser,
  ) {
    const trimmed = (rawBoxLabel ?? '').trim();
    if (!trimmed) {
      throw new BadRequestException('Box number is required');
    }
    const label = /^\d+$/.test(trimmed) ? `Box ${trimmed}` : trimmed;

    const loan = await this.prisma.loan.findFirst({
      where: { OR: [{ id: idOrCode }, { loanCode: idOrCode }] },
      include: { packet: { include: { storageLocation: true } } },
    });
    if (!loan) throw new NotFoundException('Loan not found');

    return this.prisma.$transaction(async (tx) => {
      const location = await tx.storageLocation.upsert({
        where: {
          branch_safe_locker_shelf_position: {
            branch: 'Main Branch',
            safe: 'Main Vault',
            locker: label,
            shelf: 'A',
            position: '1',
          },
        },
        create: {
          branch: 'Main Branch',
          safe: 'Main Vault',
          locker: label,
          shelf: 'A',
          position: '1',
          label: `Main Vault · ${label}`,
        },
        update: {},
      });

      if (loan.packet) {
        const previousLabel = loan.packet.storageLocation?.locker ?? null;
        await tx.packet.update({
          where: { id: loan.packet.id },
          data: { storageLocationId: location.id },
        });
        await tx.packetMovement.create({
          data: {
            packetId: loan.packet.id,
            fromLocationId: loan.packet.storageLocationId,
            toLocationId: location.id,
            reason: `Box changed from ${previousLabel || 'Unassigned'} to ${label}`,
            movedById: actor.id,
            returned: true,
          },
        });
      } else {
        const packetCode = await this.ids.next('PKT', tx as any);
        await tx.packet.create({
          data: {
            packetCode,
            loanId: loan.id,
            storageLocationId: location.id,
            status: 'STORED',
            sealedAt: new Date(),
            storedAt: new Date(),
            createdById: actor.id,
          },
        });
      }

      await this.audit.log(
        {
          entityType: 'Loan',
          entityId: loan.id,
          action: 'PACKET_BOX_UPDATED',
          userId: actor.id,
          roleAtTime: actor.role,
          oldValue: { box: loan.packet?.storageLocation?.locker ?? null },
          newValue: { box: label },
          result: 'SUCCESS',
        },
        tx,
      );

      return { success: true, box: label };
    });
  }
}
