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

  private formatLoanSerial(seq: number, date = new Date()): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = String(date.getFullYear());
    return `GL-${month}${year}-${String(seq).padStart(5, '0')}`;
  }

  private extractSerialNumber(serial: string): number {
    const match = serial.trim().match(/(\d+)$/);
    return match ? Number(match[1]) : 0;
  }

  private normalizeSerial(value: string): string {
    const trimmed = value.trim().toUpperCase();
    const formattedMatch = trimmed.match(/^GL-(\d{2})(\d{4})-(\d{1,8})$/);
    if (formattedMatch) {
      const [, month, year, seqRaw] = formattedMatch;
      const numeric = Number(seqRaw);
      if (!Number.isSafeInteger(numeric) || numeric < 1) {
        throw new BadRequestException('Loan serial sequence must be 1 or greater');
      }
      return `GL-${month}${year}-${String(numeric).padStart(5, '0')}`;
    }

    if (/^\d+$/.test(trimmed)) {
      const numeric = Number(trimmed);
      if (!Number.isSafeInteger(numeric) || numeric < 1) {
        throw new BadRequestException('Loan serial number must be 1 or greater');
      }
      return this.formatLoanSerial(numeric);
    }

    throw new BadRequestException(
      'Loan serial must be in GL-MMYYYY-NNNNN format or a positive number',
    );
  }

  verifySerialOverridePin(pin?: string): void {
    if (!pin || pin === '1968' || pin !== process.env.SERIAL_OVERRIDE_PIN?.trim()) {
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
      const num = this.extractSerialNumber(value);
      return num > highest ? num : highest;
    }, 0);
  }

  private async findNextAvailableSerial(startSeq: number, tx: any): Promise<{ seq: number; serial: string }> {
    let seq = Math.max(1, startSeq);
    while (true) {
      const candidate = this.formatLoanSerial(seq);
      const existing = await tx.loan.findUnique({
        where: { legacyPledgeNo: candidate },
        select: { id: true },
      });
      if (!existing) {
        return { seq, serial: candidate };
      }
      seq += 1;
    }
  }

  /** Returns the next shop-wide serial without reserving it. Saving the loan reserves it. */
  async peekLoanSerial(tx: any = this.prisma): Promise<string> {
    const nextSeq = (await this.currentLoanSerialValue(tx)) + 1;
    const { serial } = await this.findNextAvailableSerial(nextSeq, tx);
    return serial;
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

      const requestedNumber = this.extractSerialNumber(serial);
      const current = this.extractSerialNumber(expectedSerial) - 1;
      await tx.idSequence.upsert({
        where: { prefix_year: { prefix: 'SR', year: 0 } },
        create: { prefix: 'SR', year: 0, lastValue: Math.max(current, requestedNumber) },
        update: requestedNumber > current ? { lastValue: requestedNumber } : {},
      });
      return { serial, overridden: serial !== expectedSerial, expectedSerial };
    }

    const startSeq = Math.max(
      this.extractSerialNumber(expectedSerial),
      (await this.currentLoanSerialValue(tx)) + 1,
    );
    const { seq, serial } = await this.findNextAvailableSerial(startSeq, tx);
    await tx.idSequence.upsert({
      where: { prefix_year: { prefix: 'SR', year: 0 } },
      create: { prefix: 'SR', year: 0, lastValue: seq },
      update: { lastValue: seq },
    });
    return {
      serial,
      overridden: false,
      expectedSerial,
    };
  }

  /** Builds a jewellery item code from its parent loan code, e.g. GL-2026-000184-01. */
  jewelleryItemCode(loanCode: string, sequenceInLoan: number): string {
    return `${loanCode}-${String(sequenceInLoan).padStart(2, '0')}`;
  }
}
