import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { IdGeneratorService } from '../common/services/id-generator.service.js';
import { AuditService } from '../audit/audit.service.js';
import { StorageService } from '../common/storage/storage.service.js';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { CreateCustomerDto } from './dto/create-customer.dto.js';
import { AddCustomerDocumentDto } from './dto/add-customer-document.dto.js';
import { SearchCustomersDto } from './dto/search-customers.dto.js';
import { UpdateCustomerDto } from './dto/update-customer.dto.js';

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ids: IdGeneratorService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
  ) {}

  async create(dto: CreateCustomerDto, actor: AuthenticatedUser) {
    const photoUrl = await this.storage.normalizeAndStore(dto.photoUrl, 'customers');
    const aadhaarFileUrl = await this.storage.normalizeAndStore(dto.aadhaarFileUrl, 'kyc');

    return this.prisma.$transaction(async (tx) => {
      const customerCode = await this.ids.next('CUS', tx as any);

      const customer = await tx.customer.create({
        data: {
          customerCode,
          fullName: dto.fullName,
          guardianName: dto.guardianName,
          dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
          mobile: dto.mobile,
          alternateMobile: dto.alternateMobile,
          address: dto.address,
          city: dto.city,
          state: dto.state,
          pincode: dto.pincode,
          occupation: dto.occupation,
          photoUrl: photoUrl ?? dto.photoUrl,
          createdById: actor.id,
        },
      });

      if (dto.aadhaarNumber) {
        const clean = dto.aadhaarNumber.replace(/\D/g, '');
        const masked = clean.length >= 4 ? `XXXX-XXXX-${clean.slice(-4)}` : dto.aadhaarNumber;
        const documentCode = await this.ids.next('DOC', tx as any);
        await tx.customerDocument.create({
          data: {
            documentCode,
            customerId: customer.id,
            docType: 'AADHAAR',
            docNumberMasked: masked,
            fileUrl: aadhaarFileUrl ?? dto.aadhaarFileUrl ?? '',
            // A number typed at registration is recorded, not verified. Staff verify it
            // from the customer page, with the card in hand.
            verificationStatus: 'PENDING',
          },
        });
      }

      await this.audit.log(
        {
          entityType: 'Customer',
          entityId: customer.id,
          action: 'CUSTOMER_REGISTERED',
          userId: actor.id,
          roleAtTime: actor.role,
          newValue: { customerCode, fullName: dto.fullName, mobile: dto.mobile },
          result: 'SUCCESS',
        },
        tx,
      );

      return customer;
    });
  }

  async updatePhoto(id: string, rawPhotoUrl: string, actor: AuthenticatedUser) {
    const customer = await this.prisma.customer.findUnique({ where: { id } });
    if (!customer) throw new NotFoundException('Customer not found');

    const photoUrl = (await this.storage.normalizeAndStore(rawPhotoUrl, 'customers')) ?? rawPhotoUrl;

    const updated = await this.prisma.customer.update({
      where: { id },
      data: { photoUrl },
    });

    await this.audit.log({
      entityType: 'Customer',
      entityId: id,
      action: 'CUSTOMER_PHOTO_UPDATED',
      userId: actor.id,
      roleAtTime: actor.role,
      result: 'SUCCESS',
    });

    return updated;
  }

  async addDocument(id: string, dto: AddCustomerDocumentDto, actor: AuthenticatedUser) {
    const customer = await this.prisma.customer.findUnique({ where: { id } });
    if (!customer) throw new NotFoundException('Customer not found');

    const fileUrl = (await this.storage.normalizeAndStore(dto.fileUrl, 'kyc')) ?? dto.fileUrl;

    const documentCode = await this.ids.next('DOC');
    let docNumberMasked = dto.docNumber;
    const clean = dto.docNumber.replace(/\D/g, '');
    if (dto.docType === 'AADHAAR' && clean.length >= 4) {
      docNumberMasked = `XXXX-XXXX-${clean.slice(-4)}`;
    } else if (dto.docType === 'PAN' && dto.docNumber.length >= 4) {
      docNumberMasked = `XXXXXX${dto.docNumber.slice(-4)}`;
    }

    const status = dto.verificationStatus ?? 'VERIFIED';

    const [doc] = await this.prisma.$transaction([
      this.prisma.customerDocument.create({
        data: {
          documentCode,
          customerId: id,
          docType: dto.docType,
          docNumberMasked,
          fileUrl,
          issueDate: dto.issueDate ? new Date(dto.issueDate) : undefined,
          expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : undefined,
          verificationStatus: status,
          verifiedById: actor.id,
          verifiedAt: new Date(),
        },
      }),
      this.prisma.customer.update({
        where: { id },
        data: { kycStatus: status },
      }),
    ]);

    await this.audit.log({
      entityType: 'Customer',
      entityId: id,
      action: 'CUSTOMER_DOCUMENT_ADDED',
      userId: actor.id,
      roleAtTime: actor.role,
      newValue: { documentCode, docType: dto.docType, docNumberMasked },
      result: 'SUCCESS',
    });

    return doc;
  }

  async findById(id: string, actor?: AuthenticatedUser) {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
      include: {
        documents: { orderBy: { createdAt: 'desc' } },
        biometric: true,
        loans: {
          orderBy: [{ sanctionedDate: 'asc' }, { createdAt: 'asc' }],
          include: {
            jewelleryItems: {
              include: { photos: true },
            },
            packet: {
              include: { storageLocation: true },
            },
            payments: {
              orderBy: { paymentDate: 'desc' },
              take: 5,
            },
          },
        },
      },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    const normalizedName = customer.fullName.trim().replace(/\s+/g, ' ').toLowerCase();
    const customerMobile = customer.mobile?.trim() || null;
    const siblingCandidates = await this.prisma.customer.findMany({
      where: {
        id: { not: customer.id },
        fullName: { contains: customer.fullName.trim() },
      },
      select: { id: true, fullName: true, mobile: true },
    });
    const siblingIds = siblingCandidates
      .filter((s) => {
        const sameName =
          s.fullName.trim().replace(/\s+/g, ' ').toLowerCase() === normalizedName;
        if (!sameName) return false;
        const sibMobile = s.mobile?.trim() || null;
        if (!customerMobile || !sibMobile) return true;
        return sibMobile === customerMobile;
      })
      .map((s) => s.id);

    const mergedLoans =
      siblingIds.length > 0
        ? await this.prisma.loan.findMany({
            where: { customerId: { in: [customer.id, ...siblingIds] } },
            orderBy: [{ sanctionedDate: 'asc' }, { createdAt: 'asc' }],
            include: {
              jewelleryItems: {
                include: { photos: true },
              },
              packet: {
                include: { storageLocation: true },
              },
              payments: {
                orderBy: { paymentDate: 'desc' },
                take: 5,
              },
            },
          })
        : customer.loans;

    const mergedCustomer = {
      ...customer,
      loans: mergedLoans,
    };

    if (actor) {
      // Stamp read-access audit log for customer dossier
      await this.audit.log({
        entityType: 'Customer',
        entityId: customer.id,
        action: 'CUSTOMER_VIEWED',
        userId: actor.id,
        roleAtTime: actor.role,
        newValue: {
          customerCode: customer.customerCode,
          fullName: customer.fullName,
          totalLoans: mergedLoans.length,
          activeLoans: mergedLoans.filter((l) => l.status === 'ACTIVE' || l.status === 'OVERDUE').length,
        },
        result: 'SUCCESS',
      });
    }

    return mergedCustomer;
  }

  async getAccessHistory(id: string) {
    return this.prisma.auditLog.findMany({
      where: {
        entityType: 'Customer',
        entityId: id,
      },
      orderBy: { timestamp: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            role: true,
            email: true,
          },
        },
      },
      take: 50,
    });
  }

  async search(dto: SearchCustomersDto = {}, actor?: AuthenticatedUser) {
    const page = Math.max(1, dto.page ? Number(dto.page) : 1);
    const limit = Math.max(1, Math.min(100, dto.limit ? Number(dto.limit) : 25));
    const skip = (page - 1) * limit;

    const where: any = {};

    if (dto.kycStatus) {
      where.kycStatus = dto.kycStatus;
    }

    if (dto.q && dto.q.trim().length > 0) {
      const q = dto.q.trim();
      // Find matching loans once, instead of a nested loan and ornament search per customer,
      // which took over a minute on a book with 26,000 loans. Capped: a word such as "gold"
      // matches most loans and is not a useful customer search.
      const loanMatches = await this.prisma.loan.findMany({
        where: {
          OR: [
            { legacyPledgeNo: { contains: q } },
            { loanCode: { contains: q } },
            { jewelleryItems: { some: { description: { contains: q } } } },
          ],
        },
        select: { customerId: true },
        distinct: ['customerId'],
        take: 1000,
      });
      where.OR = [
        { fullName: { contains: q } },
        { mobile: { contains: q } },
        { customerCode: { contains: q } },
        { guardianName: { contains: q } },
        { city: { contains: q } },
        ...(loanMatches.length ? [{ id: { in: loanMatches.map((l) => l.customerId) } }] : []),
      ];
    }

    if (dto.statusFilter === 'ACTIVE_DUE') {
      where.loans = {
        some: { status: { in: ['ACTIVE', 'OVERDUE'] } },
      };
    } else if (dto.statusFilter === 'NIL') {
      where.loans = {
        none: { status: { in: ['ACTIVE', 'OVERDUE'] } },
      };
    }

    const orderBy: any = dto.sortBy === 'fullName'
      ? { fullName: dto.sortOrder === 'desc' ? 'desc' : 'asc' }
      : { createdAt: dto.sortOrder === 'asc' ? 'asc' : 'desc' };

    const [items, total] = await Promise.all([
      this.prisma.customer.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: {
          _count: { select: { loans: true, documents: true } },
          biometric: { select: { status: true } },
          loans: {
            select: {
              id: true,
              loanCode: true,
              legacyPledgeNo: true,
              principalAmount: true,
              status: true,
              sanctionedDate: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
          },
        },
      }),
      this.prisma.customer.count({ where }),
    ]);

    const enrichedItems = items.map((c) => {
      const activeLoans = (c.loans || []).filter(
        (l) => l.status === 'ACTIVE' || l.status === 'OVERDUE',
      );
      const activeBalance = activeLoans.reduce((sum, l) => sum + (l.principalAmount || 0), 0);
      const latestLoan = c.loans && c.loans.length > 0 ? c.loans[0] : null;

      return {
        ...c,
        activeLoansCount: activeLoans.length,
        activeBalance,
        isNil: activeLoans.length === 0,
        lastPledgeDate: latestLoan?.sanctionedDate || latestLoan?.createdAt || null,
        legacyPledgeNo: latestLoan?.legacyPledgeNo || null,
      };
    });

    if (dto.q && dto.q.trim().length > 0 && actor) {
      // Stamp search-query audit log
      await this.audit.log({
        entityType: 'CustomerSearch',
        entityId: actor.id,
        action: 'CUSTOMER_SEARCHED',
        userId: actor.id,
        roleAtTime: actor.role,
        newValue: { query: dto.q.trim(), totalMatches: total },
        result: 'SUCCESS',
      });
    }

    return {
      items: enrichedItems,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async update(id: string, dto: UpdateCustomerDto, actor: AuthenticatedUser) {
    const customer = await this.prisma.customer.findUnique({ where: { id } });
    if (!customer) throw new NotFoundException('Customer not found');

    const updateData: any = {};
    if (dto.fullName !== undefined) updateData.fullName = dto.fullName.trim();
    if (dto.guardianName !== undefined) updateData.guardianName = dto.guardianName?.trim() || null;
    if (dto.dateOfBirth !== undefined) updateData.dateOfBirth = dto.dateOfBirth ? new Date(dto.dateOfBirth) : null;
    if (dto.mobile !== undefined) updateData.mobile = dto.mobile?.trim() || null;
    if (dto.alternateMobile !== undefined) updateData.alternateMobile = dto.alternateMobile?.trim() || null;
    if (dto.address !== undefined) updateData.address = dto.address?.trim() || null;
    if (dto.city !== undefined) updateData.city = dto.city?.trim() || null;
    if (dto.state !== undefined) updateData.state = dto.state?.trim() || null;
    if (dto.pincode !== undefined) updateData.pincode = dto.pincode?.trim() || null;
    if (dto.occupation !== undefined) updateData.occupation = dto.occupation?.trim() || null;

    if (dto.photoUrl !== undefined) {
      const normalizedPhoto = await this.storage.normalizeAndStore(dto.photoUrl, 'customers');
      updateData.photoUrl = normalizedPhoto ?? dto.photoUrl;
    }

    const updated = await this.prisma.customer.update({
      where: { id },
      data: updateData,
    });

    await this.audit.log({
      entityType: 'Customer',
      entityId: id,
      action: 'CUSTOMER_UPDATED',
      userId: actor.id,
      roleAtTime: actor.role,
      oldValue: {
        fullName: customer.fullName,
        mobile: customer.mobile,
        address: customer.address,
        guardianName: customer.guardianName,
      },
      newValue: updateData,
      result: 'SUCCESS',
    });

    return updated;
  }
}

