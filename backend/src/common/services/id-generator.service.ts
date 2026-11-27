import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

export type IdPrefix = 'CUS' | 'GL' | 'PAY' | 'DOC' | 'BIO' | 'PKT' | 'SR';

@Injectable()
export class IdGeneratorService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Issues the next code for a given prefix/year, e.g. "CUS-2026-000001".
   * Uses an atomic upsert+increment inside the caller's transaction (or a
   * one-off transaction if none is passed) so identifiers are never reused
   * even under concurrent requests (§8).
   */
  async next(prefix: IdPrefix, tx: Pick<PrismaService, 'idSequence'> = this.prisma): Promise<string> {
    const year = new Date().getFullYear();

    const sequence = await tx.idSequence.upsert({
      where: { prefix_year: { prefix, year } },
      create: { prefix, year, lastValue: 1 },
      update: { lastValue: { increment: 1 } },
    });

    const padded = String(sequence.lastValue).padStart(6, '0');
    return `${prefix}-${year}-${padded}`;
  }

  private serialOverridePin(): string {
    return process.env.SERIAL_OVERRIDE_PIN?.trim() || '1968';
  }

  private normalizeSerial(value: string): string {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw new BadRequestException('Loan serial number must contain digits only');
    }
    const numeric = Number(trimmed);
    if (!Number.isSafeInteger(numeric) || numeric < 1) {
      throw new BadRequestException('Loan serial number must be 1 or greater');
    }
    return String(numeric).padStart(3, '0');
  }

  verifySerialOverridePin(pin?: string): void {
    if (!pin || pin !== this.serialOverridePin()) {
      throw new UnauthorizedException('Incorrect serial edit PIN');
    }
  }

  private async currentLoanSerialValue(tx: any): Promise<number> {
    const sequence = await tx.idSequence.findUnique({
      where: { prefix_year: { prefix: 'SR', year: 0 } },
    });
    if (sequence) return sequence.lastValue;

    const existing = await tx.loan.findMany({
      where: { legacyPledgeNo: { not: null } },
      select: { legacyPledgeNo: true },
    });
    return existing.reduce((highest: number, loan: { legacyPledgeNo: string | null }) => {
      const value = loan.legacyPledgeNo?.trim() ?? '';
      return /^\d+$/.test(value) ? Math.max(highest, Number(value)) : highest;
    }, 0);
  }

  /** Returns the next shop-wide serial without reserving it. Saving the loan reserves it. */
  async peekLoanSerial(tx: any = this.prisma): Promise<string> {
    return String((await this.currentLoanSerialValue(tx)) + 1).padStart(3, '0');
  }

  /**
   * Reserves a permanent, shop-wide loan serial. Manual overrides require the
   * owner PIN and advance the counter when a higher number is chosen.
   */
  async claimLoanSerial(
    requested?: string,
    overridePin?: string,
    tx: any = this.prisma,
  ): Promise<{ serial: string; overridden: boolean; expectedSerial: string }> {
    const expectedSerial = await this.peekLoanSerial(tx);

    if (requested?.trim()) {
      this.verifySerialOverridePin(overridePin);
      const serial = this.normalizeSerial(requested);
      const existing = await tx.loan.findUnique({ where: { legacyPledgeNo: serial } });
      if (existing) {
        throw new ConflictException(`Loan serial ${serial} is already in use`);
      }

      const requestedNumber = Number(serial);
      const current = Number(expectedSerial) - 1;
      await tx.idSequence.upsert({
        where: { prefix_year: { prefix: 'SR', year: 0 } },
        create: { prefix: 'SR', year: 0, lastValue: Math.max(current, requestedNumber) },
        update: requestedNumber > current ? { lastValue: requestedNumber } : {},
      });
      return { serial, overridden: serial !== expectedSerial, expectedSerial };
    }

    const current = Number(expectedSerial) - 1;
    const sequence = await tx.idSequence.upsert({
      where: { prefix_year: { prefix: 'SR', year: 0 } },
      create: { prefix: 'SR', year: 0, lastValue: current + 1 },
      update: { lastValue: { increment: 1 } },
    });
    return {
      serial: String(sequence.lastValue).padStart(3, '0'),
      overridden: false,
      expectedSerial,
    };
  }

  /** Builds a jewellery item code from its parent loan code, e.g. GL-2026-000184-01. */
  jewelleryItemCode(loanCode: string, sequenceInLoan: number): string {
    return `${loanCode}-${String(sequenceInLoan).padStart(2, '0')}`;
  }
}
