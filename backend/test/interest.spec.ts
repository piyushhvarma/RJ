import { describe, expect, it } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { InterestService } from '../src/interest/interest.service.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';

/**
 * Interest is the number the jeweller tells the customer, so every expected
 * value below is worked out by hand in the comment beside it.
 *
 * MONTHLY_SIMPLE: P × (annual% / 12 / 100) × days / 30
 * DAILY_SIMPLE:   P × (annual% / 100) × days / 365
 * Penalty:        P × (penalty% / 100) × overdue days / 365, only past the grace days
 */

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d);

type Entry = { type: string; amount: number; balanceAfter: number; createdAt: Date };
type Paid = { interestComponent?: number; penaltyComponent?: number; otherCharges?: number; paymentDate?: Date };

function loan(opts: {
  principal: number;
  rate?: number | null;
  type?: string | null;
  sanctioned: Date;
  maturity?: Date | null;
  status?: string;
  ledger?: Entry[];
  payments?: Paid[];
  processingCharges?: number;
  otherCharges?: number;
  scheme?: { interestRate: number; interestType: string; config?: object } | null;
}) {
  return {
    id: 'loan-1',
    loanCode: 'GL-2026-000001',
    status: opts.status ?? 'ACTIVE',
    principalAmount: opts.principal,
    interestRate: opts.rate === undefined ? 24 : opts.rate,
    interestType: opts.type === undefined ? 'MONTHLY_SIMPLE' : opts.type,
    sanctionedDate: opts.sanctioned,
    maturityDate: opts.maturity ?? null,
    processingCharges: opts.processingCharges ?? 0,
    otherCharges: opts.otherCharges ?? 0,
    createdAt: opts.sanctioned,
    updatedAt: opts.sanctioned,
    scheme: opts.scheme ?? null,
    ledgerEntries: opts.ledger ?? [
      { type: 'DISBURSEMENT', amount: opts.principal, balanceAfter: opts.principal, createdAt: opts.sanctioned },
    ],
    payments: (opts.payments ?? []).map(p => ({
      interestComponent: 0, penaltyComponent: 0, otherCharges: 0, paymentDate: opts.sanctioned, ...p,
    })),
  };
}

function service(record: ReturnType<typeof loan> | null) {
  const prisma = { loan: { findFirst: async () => record } } as unknown as PrismaService;
  return new InterestService(prisma);
}

describe('settlement quote', () => {
  it('charges one month of monthly interest after 30 days', async () => {
    // 50,000 × 2% × 30/30 = 1,000
    const q = await service(loan({ principal: 50000, sanctioned: day(2026, 1, 1) }))
      .calculateSettlementQuote('loan-1', day(2026, 1, 31));
    expect(q.daysElapsed).toBe(30);
    expect(q.monthlyInterestRate).toBe(2);
    expect(q.interestDue).toBe(1000);
    expect(q.totalDue).toBe(51000);
  });

  it('charges interest per day, not per completed month', async () => {
    // 50,000 × 2% × 45/30 = 1,500
    const q = await service(loan({ principal: 50000, sanctioned: day(2026, 1, 1) }))
      .calculateSettlementQuote('loan-1', day(2026, 2, 15));
    expect(q.interestDue).toBe(1500);
  });

  it('charges a full year of daily simple interest', async () => {
    // 1,00,000 × 12% × 365/365 = 12,000
    const q = await service(loan({ principal: 100000, rate: 12, type: 'DAILY_SIMPLE', sanctioned: day(2025, 1, 1) }))
      .calculateSettlementQuote('loan-1', day(2026, 1, 1));
    expect(q.interestDue).toBe(12000);
  });

  it('charges nothing on the day the loan is given', async () => {
    const q = await service(loan({ principal: 75000, sanctioned: day(2026, 3, 10) }))
      .calculateSettlementQuote('loan-1', day(2026, 3, 10));
    expect(q.interestDue).toBe(0);
    expect(q.totalDue).toBe(75000);
  });

  it('charges less interest after part of the principal is repaid', async () => {
    // 1,00,000 for 30 days (1 Jan to 31 Jan) = 2,000
    // 60,000 for 30 days (31 Jan to 2 Mar)  = 1,200
    const q = await service(loan({
      principal: 100000,
      sanctioned: day(2026, 1, 1),
      ledger: [
        { type: 'DISBURSEMENT', amount: 100000, balanceAfter: 100000, createdAt: day(2026, 1, 1) },
        { type: 'PRINCIPAL_PAID', amount: 40000, balanceAfter: 60000, createdAt: day(2026, 1, 31) },
      ],
    })).calculateSettlementQuote('loan-1', day(2026, 3, 2));
    expect(q.epochs.map(e => [e.principal, e.days, e.accruedInterest])).toEqual([[100000, 30, 2000], [60000, 30, 1200]]);
    expect(q.principalOutstanding).toBe(60000);
    expect(q.interestDue).toBe(3200);
  });

  it('charges interest on a top-up only from the day it was given', async () => {
    // 1,00,000 for 60 days (1 Jan to 2 Mar) = 4,000
    // 1,50,000 for 30 days (2 Mar to 1 Apr) = 3,000
    // Charging the top-up from 1 Jan would wrongly give 9,000.
    const q = await service(loan({
      principal: 150000,
      sanctioned: day(2026, 1, 1),
      ledger: [
        { type: 'DISBURSEMENT', amount: 100000, balanceAfter: 100000, createdAt: day(2026, 1, 1) },
        { type: 'DISBURSEMENT', amount: 50000, balanceAfter: 150000, createdAt: day(2026, 3, 2) },
      ],
    })).calculateSettlementQuote('loan-1', day(2026, 4, 1));
    expect(q.principalOutstanding).toBe(150000);
    expect(q.interestDue).toBe(7000);
  });

  it('subtracts interest already paid, and never goes below zero', async () => {
    const base = { principal: 50000, sanctioned: day(2026, 1, 1) };
    const partly = await service(loan({ ...base, payments: [{ interestComponent: 400 }] }))
      .calculateSettlementQuote('loan-1', day(2026, 1, 31));
    expect(partly.totalInterestPaid).toBe(400);
    expect(partly.interestDue).toBe(600);

    const over = await service(loan({ ...base, payments: [{ interestComponent: 1500 }] }))
      .calculateSettlementQuote('loan-1', day(2026, 1, 31));
    expect(over.interestDue).toBe(0);
  });

  it('marks a loan overdue but adds no penalty inside the 7 grace days', async () => {
    const q = await service(loan({ principal: 100000, sanctioned: day(2026, 1, 1), maturity: day(2026, 1, 31) }))
      .calculateSettlementQuote('loan-1', day(2026, 2, 5));
    expect(q.isOverdue).toBe(true);
    expect(q.overdueDays).toBe(5);
    expect(q.penaltyDue).toBe(0);
  });

  it('adds a 3% yearly penalty for every overdue day once grace is over', async () => {
    // 20 days late: 1,00,000 × 3% × 20/365 = 164.38
    // Interest 1 Jan 2025 to 21 Jan 2026 is 385 days: 1,00,000 × 2% × 385/30 = 25,666.67
    const q = await service(loan({ principal: 100000, sanctioned: day(2025, 1, 1), maturity: day(2026, 1, 1) }))
      .calculateSettlementQuote('loan-1', day(2026, 1, 21));
    expect(q.overdueDays).toBe(20);
    expect(q.penaltyDue).toBe(164.38);
    expect(q.interestDue).toBe(25666.67);
    expect(q.totalDue).toBe(125831.05);
  });

  it('subtracts penalty already paid', async () => {
    const q = await service(loan({
      principal: 100000, sanctioned: day(2025, 1, 1), maturity: day(2026, 1, 1), payments: [{ penaltyComponent: 100 }],
    })).calculateSettlementQuote('loan-1', day(2026, 1, 21));
    expect(q.penaltyDue).toBe(64.38);
  });

  it("uses the scheme's own grace days and penalty rate", async () => {
    const scheme = { interestRate: 24, interestType: 'MONTHLY_SIMPLE', config: { gracePeriodDays: 30, penaltyRate: 6 } };
    const inGrace = await service(loan({ principal: 100000, sanctioned: day(2025, 1, 1), maturity: day(2026, 1, 1), scheme }))
      .calculateSettlementQuote('loan-1', day(2026, 1, 21));
    expect(inGrace.penaltyDue).toBe(0);

    // 40 days late at 6%: 1,00,000 × 6% × 40/365 = 657.53
    const late = await service(loan({ principal: 100000, sanctioned: day(2025, 1, 1), maturity: day(2026, 1, 1), scheme }))
      .calculateSettlementQuote('loan-1', day(2026, 2, 10));
    expect(late.penaltyDue).toBe(657.53);
  });

  it('adds unpaid processing and other charges to the total', async () => {
    // 250 + 50 charged, 100 paid: 200 still due
    const q = await service(loan({
      principal: 50000, sanctioned: day(2026, 1, 1), processingCharges: 250, otherCharges: 50, payments: [{ otherCharges: 100 }],
    })).calculateSettlementQuote('loan-1', day(2026, 1, 31));
    expect(q.otherChargesDue).toBe(200);
    expect(q.totalDue).toBe(51200);
  });

  it('shows nothing due on a closed loan', async () => {
    const q = await service(loan({
      principal: 50000, sanctioned: day(2026, 1, 1), status: 'CLOSED',
      payments: [{ interestComponent: 1000, paymentDate: day(2026, 1, 31) }],
    })).calculateSettlementQuote('loan-1', day(2026, 6, 1));
    expect(q.principalOutstanding).toBe(0);
    expect(q.totalDue).toBe(0);
    expect(q.totalInterestPaid).toBe(1000);
  });

  it("falls back to the scheme's rate, then to 18% a year", async () => {
    // Scheme 12% daily: 1,00,000 × 12% × 73/365 = 2,400
    const fromScheme = await service(loan({
      principal: 100000, rate: null, type: null, sanctioned: day(2026, 1, 1),
      scheme: { interestRate: 12, interestType: 'DAILY_SIMPLE' },
    })).calculateSettlementQuote('loan-1', day(2026, 3, 15));
    expect(fromScheme.interestRate).toBe(12);
    expect(fromScheme.interestDue).toBe(2400);

    // 18% monthly simple: 1,00,000 × 1.5% × 30/30 = 1,500
    const fallback = await service(loan({ principal: 100000, rate: null, type: null, sanctioned: day(2026, 1, 1) }))
      .calculateSettlementQuote('loan-1', day(2026, 1, 31));
    expect(fallback.interestRate).toBe(18);
    expect(fallback.interestDue).toBe(1500);
  });

  it('reports a missing loan', async () => {
    await expect(service(null).calculateSettlementQuote('nope')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('payment allocation', () => {
  // Due on 21 Jan 2026: charges 200, penalty 164.38, interest 25,666.67, principal 1,00,000
  const overdue = () => loan({
    principal: 100000, sanctioned: day(2025, 1, 1), maturity: day(2026, 1, 1), processingCharges: 200,
  });

  it('pays charges, then penalty, then interest, then principal', async () => {
    const a = await service(overdue()).allocatePayment('loan-1', 30000, day(2026, 1, 21));
    expect(a).toEqual({
      amount: 30000,
      otherCharges: 200,
      penaltyComponent: 164.38,
      interestComponent: 25666.67,
      principalComponent: 3968.95, // 30,000 − 200 − 164.38 − 25,666.67
      remainingUnallocated: 0,
    });
  });

  it('stops at charges when the payment is small', async () => {
    const a = await service(overdue()).allocatePayment('loan-1', 150, day(2026, 1, 21));
    expect(a.otherCharges).toBe(150);
    expect(a.penaltyComponent + a.interestComponent + a.principalComponent).toBe(0);
  });

  it('leaves anything above the full settlement unallocated', async () => {
    // Full settlement is 1,26,031.05
    const a = await service(overdue()).allocatePayment('loan-1', 130000, day(2026, 1, 21));
    expect(a.principalComponent).toBe(100000);
    expect(a.remainingUnallocated).toBe(3968.95);
  });
});
