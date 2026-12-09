import { describe, expect, it } from 'vitest';
import { convertArgs, convertResult, fromPaise, toPaise } from '../src/prisma/money.js';

describe('rupees and paise', () => {
  it('rounds to the nearest paisa, half away from zero', () => {
    expect(toPaise(50000)).toBe(5000000);
    expect(toPaise(1.005)).toBe(101); // 1.005 × 100 is 100.4999... in floating point
    expect(toPaise(-1.005)).toBe(-101);
    expect(toPaise(0.1 + 0.2)).toBe(30);
    expect(toPaise(12345.674)).toBe(1234567);
    expect(fromPaise(1234567)).toBe(12345.67);
  });

  it('refuses amounts that are not numbers', () => {
    expect(() => toPaise(Number.NaN)).toThrow();
    expect(() => toPaise(Infinity)).toThrow();
  });

  it('adds up exactly once stored as paise', () => {
    // 0.1 + 0.2 in rupees drifts; in paise it is exact.
    const paise = [10, 20, 30].reduce((a, b) => a + b, 0);
    expect(fromPaise(paise)).toBe(0.6);
  });
});

describe('what goes into the database', () => {
  it('converts amounts in a payment, its nested ledger entry is left to its own model', () => {
    const args = convertArgs('Payment', {
      data: { amount: 1250.5, principalComponent: 1000, interestComponent: 250.5, mode: 'CASH', receiptNumber: 'R1' },
    }) as any;
    expect(args.data).toMatchObject({ amount: 125050, principalComponent: 100000, interestComponent: 25050, mode: 'CASH' });
  });

  it('converts nested creates through relations', () => {
    const args = convertArgs('Loan', {
      data: {
        principalAmount: 75000,
        interestRate: 24,
        ledgerEntries: { create: [{ type: 'DISBURSEMENT', amount: 75000, balanceAfter: 75000 }] },
        jewelleryItems: { create: { netWeight: 10.5, valuationRate: 7100.25, valuation: 74552.63 } },
      },
    }) as any;
    expect(args.data.principalAmount).toBe(7500000);
    expect(args.data.interestRate).toBe(24); // a rate, not money
    expect(args.data.ledgerEntries.create[0]).toMatchObject({ amount: 7500000, balanceAfter: 7500000 });
    expect(args.data.jewelleryItems.create).toMatchObject({ netWeight: 10.5, valuationRate: 7100.25, valuation: 7455263 });
  });

  it('converts filters, including inside relations and AND/OR', () => {
    const args = convertArgs('Loan', {
      where: {
        principalAmount: { gte: 10000, lt: 50000 },
        OR: [{ otherCharges: 0 }, { processingCharges: { in: [100, 250.5] } }],
        payments: { some: { amount: { gt: 500 } } },
        customer: { is: { fullName: 'Ramesh' } },
      },
    }) as any;
    expect(args.where.principalAmount).toEqual({ gte: 1000000, lt: 5000000 });
    expect(args.where.OR).toEqual([{ otherCharges: 0 }, { processingCharges: { in: [10000, 25050] } }]);
    expect(args.where.payments).toEqual({ some: { amount: { gt: 50000 } } });
    expect(args.where.customer).toEqual({ is: { fullName: 'Ramesh' } });
  });

  it('converts increments but not multipliers', () => {
    const args = convertArgs('Loan', { where: { id: 'x' }, data: { principalAmount: { increment: 5000 }, otherCharges: { multiply: 2 } } }) as any;
    expect(args.data).toEqual({ principalAmount: { increment: 500000 }, otherCharges: { multiply: 2 } });
  });

  it('keeps nulls as nulls', () => {
    const args = convertArgs('Loan', { data: { principalAmount: null } }) as any;
    expect(args.data.principalAmount).toBeNull();
  });

  it('converts filters inside include', () => {
    const args = convertArgs('Loan', { include: { payments: { where: { amount: { gt: 1 } } }, customer: true } }) as any;
    expect(args.include.payments.where.amount).toEqual({ gt: 100 });
    expect(args.include.customer).toBe(true);
  });
});

describe('what comes out of the database', () => {
  it('turns paise back into rupees, through included relations', () => {
    const loan = convertResult('Loan', {
      principalAmount: 7500000,
      interestRate: 24,
      processingCharges: null,
      payments: [{ amount: 125050, interestComponent: 25050 }],
      ledgerEntries: [{ amount: 7500000, balanceAfter: 7500000 }],
      jewelleryItems: [{ valuation: 7455263, valuationRate: 7100.25, netWeight: 10.5 }],
    }) as any;
    expect(loan.principalAmount).toBe(75000);
    expect(loan.interestRate).toBe(24);
    expect(loan.processingCharges).toBeNull();
    expect(loan.payments[0]).toEqual({ amount: 1250.5, interestComponent: 250.5 });
    expect(loan.ledgerEntries[0]).toEqual({ amount: 75000, balanceAfter: 75000 });
    expect(loan.jewelleryItems[0]).toEqual({ valuation: 74552.63, valuationRate: 7100.25, netWeight: 10.5 });
  });

  it('converts sums and group totals', () => {
    const agg = convertResult('Payment', { _sum: { amount: 125050, principalComponent: null }, _count: { _all: 3 } }) as any;
    expect(agg._sum).toEqual({ amount: 1250.5, principalComponent: null });
    expect(agg._count).toEqual({ _all: 3 });

    const groups = convertResult('Loan', [{ status: 'ACTIVE', _sum: { principalAmount: 1000050 } }]) as any;
    expect(groups[0]._sum.principalAmount).toBe(10000.5);
  });

  it('follows a payment up to its loan and customer', () => {
    const payment = convertResult('Payment', {
      amount: 100, loan: { principalAmount: 500000, customer: { fullName: 'Sita' } },
    }) as any;
    expect(payment).toEqual({ amount: 1, loan: { principalAmount: 5000, customer: { fullName: 'Sita' } } });
  });
});
