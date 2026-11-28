var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
function csvRow(values) {
    return values.map(value => {
        if (typeof value === 'number')
            return String(value);
        const text = String(value ?? '');
        const prefix = /^\s*[=+@-]|^[\t\r\n]/.test(text) ? "'" : '';
        return '"' + prefix + text.replaceAll('"', '""') + '"';
    }).join(',');
}
function round2(n) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
}
let ReportsService = class ReportsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async getDailyOperations(dateStr) {
        const targetDate = dateStr ? new Date(dateStr) : new Date();
        const startOfDay = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 0, 0, 0, 0);
        const endOfDay = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 23, 59, 59, 999);
        const now = new Date();
        const d3 = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
        const d7 = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
        const [newLoansToday, paymentsToday, closedLoansToday, packetsStoredToday, packetsReleasedToday, activeLoans, dueTodayLoans, due3DaysLoans, due7DaysLoans, latestCashRecon, latestPhysicalRecon,] = await Promise.all([
            this.prisma.loan.aggregate({
                where: {
                    sanctionedDate: { gte: startOfDay, lte: endOfDay },
                    status: { not: 'DRAFT' },
                },
                _count: { id: true },
                _sum: { principalAmount: true },
            }),
            this.prisma.payment.findMany({
                where: {
                    paymentDate: { gte: startOfDay, lte: endOfDay },
                    lifecycle: 'ACTIVE',
                },
                select: {
                    amount: true,
                    mode: true,
                    principalComponent: true,
                    interestComponent: true,
                    penaltyComponent: true,
                    otherCharges: true,
                },
            }),
            this.prisma.loan.aggregate({
                where: {
                    status: 'CLOSED',
                    updatedAt: { gte: startOfDay, lte: endOfDay },
                },
                _count: { id: true },
                _sum: { principalAmount: true },
            }),
            this.prisma.packet.count({
                where: {
                    storedAt: { gte: startOfDay, lte: endOfDay },
                },
            }),
            this.prisma.packet.count({
                where: {
                    releasedAt: { gte: startOfDay, lte: endOfDay },
                },
            }),
            this.prisma.loan.findMany({
                where: { status: 'ACTIVE' },
                select: {
                    id: true,
                    principalAmount: true,
                    interestRate: true,
                    maturityDate: true,
                    sanctionedDate: true,
                },
            }),
            this.prisma.loan.findMany({
                where: {
                    status: 'ACTIVE',
                    maturityDate: {
                        gte: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0),
                        lte: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59),
                    },
                },
                select: { id: true, loanCode: true, principalAmount: true, maturityDate: true, customer: { select: { fullName: true, mobile: true } } },
            }),
            this.prisma.loan.findMany({
                where: {
                    status: 'ACTIVE',
                    maturityDate: { gte: now, lte: d3 },
                },
                select: { id: true, loanCode: true, principalAmount: true, maturityDate: true, customer: { select: { fullName: true, mobile: true } } },
            }),
            this.prisma.loan.findMany({
                where: {
                    status: 'ACTIVE',
                    maturityDate: { gte: now, lte: d7 },
                },
                select: { id: true, loanCode: true, principalAmount: true, maturityDate: true, customer: { select: { fullName: true, mobile: true } } },
            }),
            this.prisma.auditLog.findFirst({
                where: { entityType: 'DailyCashReconciliation' },
                orderBy: { timestamp: 'desc' },
            }),
            this.prisma.auditLog.findFirst({
                where: { entityType: 'PhysicalInventoryReconciliation' },
                orderBy: { timestamp: 'desc' },
            }),
        ]);
        let cashCollections = 0;
        let upiCollections = 0;
        let bankCollections = 0;
        let otherCollections = 0;
        let totalPaymentsAmount = 0;
        let totalPrincipalRecovered = 0;
        let totalRealizedInterest = 0;
        for (const p of paymentsToday) {
            totalPaymentsAmount += p.amount;
            totalPrincipalRecovered += p.principalComponent;
            totalRealizedInterest += p.interestComponent;
            if (p.mode === 'CASH')
                cashCollections += p.amount;
            else if (p.mode === 'UPI')
                upiCollections += p.amount;
            else if (p.mode === 'BANK_TRANSFER')
                bankCollections += p.amount;
            else
                otherCollections += p.amount;
        }
        let dailyUnrealizedAccrual = 0;
        for (const l of activeLoans) {
            const p = l.principalAmount ?? 0;
            const r = l.interestRate ?? 18;
            dailyUnrealizedAccrual += (p * (r / 100)) / 365;
        }
        const overdueBuckets = {
            b1_7: { count: 0, exposure: 0, label: '1–7 days' },
            b8_30: { count: 0, exposure: 0, label: '8–30 days' },
            b31_90: { count: 0, exposure: 0, label: '31–90 days' },
            b90Plus: { count: 0, exposure: 0, label: '90+ days' },
        };
        for (const l of activeLoans) {
            if (l.maturityDate && l.maturityDate < now) {
                const diffMs = now.getTime() - l.maturityDate.getTime();
                const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
                const amt = l.principalAmount ?? 0;
                if (days >= 1 && days <= 7) {
                    overdueBuckets.b1_7.count++;
                    overdueBuckets.b1_7.exposure += amt;
                }
                else if (days >= 8 && days <= 30) {
                    overdueBuckets.b8_30.count++;
                    overdueBuckets.b8_30.exposure += amt;
                }
                else if (days >= 31 && days <= 90) {
                    overdueBuckets.b31_90.count++;
                    overdueBuckets.b31_90.exposure += amt;
                }
                else if (days > 90) {
                    overdueBuckets.b90Plus.count++;
                    overdueBuckets.b90Plus.exposure += amt;
                }
            }
        }
        const cashDisbursements = newLoansToday._sum.principalAmount ?? 0;
        const latestReconVal = latestCashRecon?.newValue;
        const openingCash = latestReconVal?.closingCash ?? 100000;
        const expectedClosingCash = openingCash + cashCollections - cashDisbursements;
        return {
            asOf: targetDate.toISOString(),
            summary: {
                newLoans: {
                    count: newLoansToday._count.id,
                    amount: newLoansToday._sum.principalAmount ?? 0,
                },
                paymentsReceived: {
                    count: paymentsToday.length,
                    totalAmount: round2(totalPaymentsAmount),
                    cash: round2(cashCollections),
                    upi: round2(upiCollections),
                    bankTransfer: round2(bankCollections),
                    other: round2(otherCollections),
                    principalRecovered: round2(totalPrincipalRecovered),
                },
                loansClosed: {
                    count: closedLoansToday._count.id,
                    principalAmount: closedLoansToday._sum.principalAmount ?? 0,
                },
                packetsStored: packetsStoredToday,
                packetsReleased: packetsReleasedToday,
            },
            interestToday: {
                realized: round2(totalRealizedInterest),
                unrealizedEstimated: round2(dailyUnrealizedAccrual),
                note: 'Realized interest is actual cash/UPI collected today via payments. Unrealized interest is daily calculated accrual across active portfolio.',
            },
            cashReconciliation: {
                openingCash: round2(openingCash),
                cashCollections: round2(cashCollections),
                cashDisbursements: round2(cashDisbursements),
                expectedClosingCash: round2(expectedClosingCash),
                lastRecordedPhysicalCash: latestReconVal?.actualPhysicalCash ?? null,
                lastVariance: latestReconVal?.variance ?? null,
                lastReconciledAt: latestCashRecon?.timestamp ?? null,
                status: latestCashRecon?.result ?? 'PENDING_PHYSICAL_COUNT',
            },
            dueLoans: {
                dueToday: dueTodayLoans,
                due3Days: due3DaysLoans,
                due7Days: due7DaysLoans,
            },
            overdueBuckets,
            inventoryReconciliation: {
                lastPhysicalCount: latestPhysicalRecon?.newValue?.actualCount ?? null,
                lastExpectedCount: latestPhysicalRecon?.oldValue?.expectedCount ?? null,
                lastVariance: latestPhysicalRecon?.newValue?.variance ?? null,
                lastReconciledAt: latestPhysicalRecon?.timestamp ?? null,
                status: latestPhysicalRecon?.result ?? 'VERIFIED',
            },
        };
    }
    async recordDailyCashReconciliation(dto, actor) {
        const today = new Date();
        const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0);
        const endOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59);
        const [disbursementsToday, cashPaymentsToday] = await Promise.all([
            this.prisma.loan.aggregate({
                where: {
                    sanctionedDate: { gte: startOfDay, lte: endOfDay },
                    status: { not: 'DRAFT' },
                },
                _sum: { principalAmount: true },
            }),
            this.prisma.payment.aggregate({
                where: {
                    paymentDate: { gte: startOfDay, lte: endOfDay },
                    mode: 'CASH',
                    lifecycle: 'ACTIVE',
                },
                _sum: { amount: true },
            }),
        ]);
        const cashCollections = cashPaymentsToday._sum.amount ?? 0;
        const cashDisbursements = disbursementsToday._sum.principalAmount ?? 0;
        const expectedClosingCash = dto.openingCash + cashCollections - cashDisbursements;
        const variance = round2(dto.actualPhysicalCash - expectedClosingCash);
        const hasDiscrepancy = Math.abs(variance) > 1.0;
        const audit = await this.prisma.auditLog.create({
            data: {
                entityType: 'DailyCashReconciliation',
                entityId: `RECON-${today.toISOString().split('T')[0]}`,
                action: 'DAILY_CASH_RECONCILIATION',
                userId: actor.id,
                roleAtTime: actor.role,
                oldValue: {
                    openingCash: dto.openingCash,
                    expectedClosingCash,
                    cashCollections,
                    cashDisbursements,
                },
                newValue: {
                    actualPhysicalCash: dto.actualPhysicalCash,
                    closingCash: dto.actualPhysicalCash,
                    variance,
                },
                reason: dto.notes ?? (hasDiscrepancy ? 'Cash variance detected' : 'Physical cash matched expected closing balance'),
                result: hasDiscrepancy ? 'VARIANCE_FLAGGED' : 'MATCH',
            },
        });
        return {
            success: true,
            openingCash: dto.openingCash,
            cashCollections,
            cashDisbursements,
            expectedClosingCash,
            actualPhysicalCash: dto.actualPhysicalCash,
            variance,
            result: audit.result,
            auditId: audit.id,
        };
    }
    async recordPhysicalInventoryReconciliation(dto, actor) {
        const expectedStoredPackets = await this.prisma.packet.count({
            where: { status: 'STORED' },
        });
        const variance = dto.actualPhysicalPackets - expectedStoredPackets;
        const isMatched = variance === 0;
        const audit = await this.prisma.auditLog.create({
            data: {
                entityType: 'PhysicalInventoryReconciliation',
                entityId: `VAULT-RECON-${new Date().toISOString().split('T')[0]}`,
                action: 'PHYSICAL_INVENTORY_RECONCILIATION',
                userId: actor.id,
                roleAtTime: actor.role,
                oldValue: { expectedCount: expectedStoredPackets },
                newValue: { actualCount: dto.actualPhysicalPackets, variance },
                reason: dto.notes ?? (isMatched ? 'Vault physical audit verified with database' : 'Physical packet count mismatch!'),
                result: isMatched ? 'MATCH' : 'VARIANCE_FLAGGED',
            },
        });
        return {
            success: true,
            expectedStoredPackets,
            actualPhysicalPackets: dto.actualPhysicalPackets,
            variance,
            result: audit.result,
            auditId: audit.id,
        };
    }
    async getFinancialPortfolio(query) {
        const targetDate = query?.asOfDate ? new Date(query.asOfDate) : new Date();
        const activeLoans = await this.prisma.loan.findMany({
            where: { status: 'ACTIVE' },
            include: {
                jewelleryItems: { select: { valuation: true } },
            },
        });
        let totalActivePrincipal = 0;
        let totalUnrealizedInterestAccrued = 0;
        const ltvBands = {
            under50: { count: 0, principal: 0, label: 'Under 50% (Very Safe)' },
            b50_75: { count: 0, principal: 0, label: '50% – 75% (Standard)' },
            b75_85: { count: 0, principal: 0, label: '75% – 85% (RBI Warning Threshold)' },
            above85: { count: 0, principal: 0, label: 'Above 85% (High Risk)' },
        };
        for (const l of activeLoans) {
            const p = l.principalAmount ?? 0;
            totalActivePrincipal += p;
            const startDate = l.sanctionedDate ?? l.createdAt;
            const days = Math.max(0, Math.round((targetDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
            const rate = l.interestRate ?? 18;
            const accrued = (p * (rate / 12 / 100) * days) / 30;
            totalUnrealizedInterestAccrued += accrued;
            const itemValuation = l.jewelleryItems.reduce((sum, item) => sum + (item.valuation || 0), 0);
            const ltv = itemValuation > 0 ? (p / itemValuation) * 100 : 70;
            if (ltv < 50) {
                ltvBands.under50.count++;
                ltvBands.under50.principal += p;
            }
            else if (ltv <= 75) {
                ltvBands.b50_75.count++;
                ltvBands.b50_75.principal += p;
            }
            else if (ltv <= 85) {
                ltvBands.b75_85.count++;
                ltvBands.b75_85.principal += p;
            }
            else {
                ltvBands.above85.count++;
                ltvBands.above85.principal += p;
            }
        }
        const [paymentsAgg, normalClosedLoansAgg, auctionedLoansAgg, totalDisbursedAgg] = await Promise.all([
            this.prisma.payment.aggregate({
                where: { lifecycle: 'ACTIVE' },
                _sum: {
                    amount: true,
                    principalComponent: true,
                    interestComponent: true,
                    penaltyComponent: true,
                    otherCharges: true,
                },
                _count: { id: true },
            }),
            this.prisma.loan.aggregate({
                where: { status: 'CLOSED' },
                _count: { id: true },
                _sum: { principalAmount: true },
            }),
            this.prisma.loan.aggregate({
                where: { status: 'AUCTIONED' },
                _count: { id: true },
                _sum: { principalAmount: true },
            }),
            this.prisma.loan.aggregate({
                where: { status: { not: 'DRAFT' } },
                _count: { id: true },
                _sum: { principalAmount: true },
            }),
        ]);
        const periodicTrendsResult = await this.getPeriodicTrends({ groupBy: 'month', limit: 12 });
        const monthlyTrends = periodicTrendsResult.rows.map((r) => ({
            month: r.period,
            collectedInterest: r.interestCollected,
            principalReceived: r.principalRepaid,
            capitalDisbursed: r.capitalLent,
            releasedPrincipal: r.releasedPrincipal,
            netCashFlow: r.netCashFlow,
        }));
        const capitalLentTotal = totalDisbursedAgg._sum.principalAmount ?? 0;
        const capitalReceivedTotal = paymentsAgg._sum.principalComponent ?? 0;
        const totalCollectedInterest = paymentsAgg._sum.interestComponent ?? 0;
        const totalFeesCollected = (paymentsAgg._sum.penaltyComponent ?? 0) + (paymentsAgg._sum.otherCharges ?? 0);
        const netCashFlow = (capitalReceivedTotal + totalCollectedInterest + totalFeesCollected) - capitalLentTotal;
        const badDebtWriteOff = 0;
        const lendingProfit = round2(totalCollectedInterest + totalFeesCollected - badDebtWriteOff);
        return {
            asOf: targetDate.toISOString(),
            interest: {
                totalRealizedCollected: round2(totalCollectedInterest),
                totalUnrealizedAccruedActiveBook: round2(totalUnrealizedInterestAccrued),
                activePrincipalBook: round2(totalActivePrincipal),
                note: 'Realized Interest represents actual cash received in payments. Unrealized Interest Accrued represents active interest owed across live loans as of this date.',
            },
            capitalSummary: {
                capitalLent: {
                    amount: round2(capitalLentTotal),
                    loanCount: totalDisbursedAgg._count.id,
                },
                capitalReceived: {
                    amount: round2(capitalReceivedTotal),
                    paymentCount: paymentsAgg._count.id,
                },
                activeOutstandingPrincipal: round2(totalActivePrincipal),
                netCashFlow: round2(netCashFlow),
            },
            loansClosedSummary: {
                normalClosure: {
                    count: normalClosedLoansAgg._count.id,
                    principal: normalClosedLoansAgg._sum.principalAmount ?? 0,
                },
                auctionClosure: {
                    count: auctionedLoansAgg._count.id,
                    principal: auctionedLoansAgg._sum.principalAmount ?? 0,
                },
            },
            profitAndLoss: {
                realizedInterestIncome: round2(totalCollectedInterest),
                feesAndPenalties: round2(totalFeesCollected),
                badDebtWriteOffs: badDebtWriteOff,
                netLendingProfit: lendingProfit,
                disclaimer: 'Lending-side operating margin only. Does not include showroom overhead (rent, staff salaries, electricity, insurance).',
            },
            ltvDistribution: ltvBands,
            monthlyTrends: [...monthlyTrends].reverse(),
        };
    }
    async getCashBook(params) {
        let start;
        let end;
        if (params?.startDate && params?.endDate) {
            start = new Date(params.startDate);
            start.setHours(0, 0, 0, 0);
            end = new Date(params.endDate);
            end.setHours(23, 59, 59, 999);
        }
        else if (params?.date) {
            const d = new Date(params.date);
            start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
            end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
        }
        else {
            const now = new Date();
            start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
            end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        }
        const toLocalDateParts = (dt) => {
            const y = dt.getFullYear();
            const m = String(dt.getMonth() + 1).padStart(2, '0');
            const d = String(dt.getDate()).padStart(2, '0');
            return {
                dateStr: `${y}-${m}-${d}`,
                dateFormatted: `${d}/${m}/${String(y).slice(-2)}`,
            };
        };
        const [disbursementEntries, legacyLoansWithoutLedger, payments] = await Promise.all([
            this.prisma.ledgerEntry.findMany({
                where: {
                    type: 'DISBURSEMENT',
                    createdAt: { gte: start, lte: end },
                    loan: { status: { not: 'DRAFT' } },
                },
                include: {
                    loan: {
                        include: {
                            customer: { select: { id: true, fullName: true, mobile: true } },
                        },
                    },
                },
                orderBy: { createdAt: 'asc' },
            }),
            this.prisma.loan.findMany({
                where: {
                    status: { not: 'DRAFT' },
                    sanctionedDate: { gte: start, lte: end },
                    ledgerEntries: { none: { type: 'DISBURSEMENT' } },
                },
                include: {
                    customer: { select: { id: true, fullName: true, mobile: true } },
                },
                orderBy: { sanctionedDate: 'asc' },
            }),
            this.prisma.payment.findMany({
                where: {
                    lifecycle: 'ACTIVE',
                    paymentDate: { gte: start, lte: end },
                },
                include: {
                    loan: {
                        include: {
                            customer: { select: { id: true, fullName: true, mobile: true } },
                        },
                    },
                },
                orderBy: { paymentDate: 'asc' },
            }),
        ]);
        const rows = [];
        for (const entry of disbursementEntries) {
            const dt = entry.createdAt;
            const { dateStr, dateFormatted } = toLocalDateParts(dt);
            const loanDt = entry.loan.sanctionedDate || entry.loan.createdAt;
            const loanDateFormatted = toLocalDateParts(loanDt).dateFormatted;
            const rLower = (entry.reason || '').toLowerCase();
            const desc = rLower.includes('renewal')
                ? 'Renew Top-Up'
                : rLower.includes('top-up')
                    ? 'Extra Money'
                    : 'Pledge';
            rows.push({
                id: `disb-${entry.id}`,
                date: dateStr,
                dateFormatted,
                account: entry.loan.customer.fullName,
                refPNo: entry.loan.legacyPledgeNo || entry.loan.loanCode,
                loanCode: entry.loan.loanCode,
                customerId: entry.loan.customerId,
                description: desc,
                loanDate: loanDateFormatted,
                interest: 0,
                debit: round2(entry.amount || 0),
                credit: 0,
                rawTimestamp: dt.getTime(),
            });
        }
        for (const d of legacyLoansWithoutLedger) {
            const dt = d.sanctionedDate || d.createdAt;
            const { dateStr, dateFormatted } = toLocalDateParts(dt);
            rows.push({
                id: `disb-${d.id}`,
                date: dateStr,
                dateFormatted,
                account: d.customer.fullName,
                refPNo: d.legacyPledgeNo || d.loanCode,
                loanCode: d.loanCode,
                customerId: d.customerId,
                description: 'Pledge',
                loanDate: dateFormatted,
                interest: 0,
                debit: round2(d.principalAmount || 0),
                credit: 0,
                rawTimestamp: dt.getTime(),
            });
        }
        for (const p of payments) {
            const dt = p.paymentDate;
            const { dateStr, dateFormatted } = toLocalDateParts(dt);
            const loanDt = p.loan?.sanctionedDate;
            const loanDtFormatted = loanDt ? toLocalDateParts(loanDt).dateFormatted : null;
            if (p.interestComponent > 0) {
                rows.push({
                    id: `pay-int-${p.id}`,
                    date: dateStr,
                    dateFormatted,
                    account: p.loan?.customer?.fullName || 'Pledge Interest',
                    refPNo: p.loan?.legacyPledgeNo || p.loan?.loanCode || '—',
                    loanCode: p.loan?.loanCode,
                    customerId: p.loan?.customerId,
                    description: 'Int.',
                    loanDate: loanDtFormatted,
                    interest: round2(p.interestComponent),
                    debit: 0,
                    credit: round2(p.interestComponent),
                    rawTimestamp: dt.getTime(),
                });
            }
            if (p.principalComponent > 0) {
                rows.push({
                    id: `pay-prc-${p.id}`,
                    date: dateStr,
                    dateFormatted,
                    account: p.loan?.customer?.fullName || 'Customer Principal',
                    refPNo: p.loan?.legacyPledgeNo || p.loan?.loanCode || '—',
                    loanCode: p.loan?.loanCode,
                    customerId: p.loan?.customerId,
                    description: 'Prc.',
                    loanDate: loanDtFormatted,
                    interest: 0,
                    debit: 0,
                    credit: round2(p.principalComponent),
                    rawTimestamp: dt.getTime() + 1,
                });
            }
        }
        rows.sort((a, b) => a.rawTimestamp - b.rawTimestamp);
        const dateMap = new Map();
        for (const r of rows) {
            let group = dateMap.get(r.date);
            if (!group) {
                group = {
                    date: r.date,
                    dateFormatted: r.dateFormatted,
                    rows: [],
                    totalInterest: 0,
                    totalDebit: 0,
                    totalCredit: 0,
                    netCapitalTransfer: 0,
                };
                dateMap.set(r.date, group);
            }
            group.rows.push(r);
            group.totalInterest = round2(group.totalInterest + r.interest);
            group.totalDebit = round2(group.totalDebit + r.debit);
            group.totalCredit = round2(group.totalCredit + r.credit);
            group.netCapitalTransfer = round2(group.totalCredit - group.totalDebit);
        }
        const dailyGroups = Array.from(dateMap.values());
        const availableDates = dailyGroups.map((g) => ({
            date: g.date,
            dateFormatted: g.dateFormatted,
            entriesCount: g.rows.length,
            totalDebit: g.totalDebit,
            totalCredit: g.totalCredit,
        }));
        const grandTotalDebit = rows.reduce((s, r) => s + r.debit, 0);
        const grandTotalCredit = rows.reduce((s, r) => s + r.credit, 0);
        const grandTotalInterest = rows.reduce((s, r) => s + r.interest, 0);
        return {
            title: 'FORM NO 7 (RULE 18) - CASH BOOK / PLEDGE ROKAD',
            startDate: start.toISOString().split('T')[0],
            endDate: end.toISOString().split('T')[0],
            availableDates,
            dailyGroups,
            rows,
            grandTotals: {
                debit: round2(grandTotalDebit),
                credit: round2(grandTotalCredit),
                interest: round2(grandTotalInterest),
                netBalance: round2(grandTotalCredit - grandTotalDebit),
            },
        };
    }
    async getCapitalRegister(params) {
        const opening = Number(params?.openingBalance) || 20050700;
        let start;
        let end;
        if (params?.startDate && params?.endDate) {
            start = new Date(params.startDate);
            start.setHours(0, 0, 0, 0);
            end = new Date(params.endDate);
            end.setHours(23, 59, 59, 999);
        }
        else {
            const now = new Date();
            start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
            end = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
        }
        const [disbursements, payments] = await Promise.all([
            this.prisma.loan.findMany({
                where: {
                    status: { not: 'DRAFT' },
                    sanctionedDate: { gte: start, lte: end },
                },
                select: {
                    sanctionedDate: true,
                    principalAmount: true,
                },
                orderBy: { sanctionedDate: 'asc' },
            }),
            this.prisma.payment.findMany({
                where: {
                    lifecycle: 'ACTIVE',
                    paymentDate: { gte: start, lte: end },
                },
                select: {
                    paymentDate: true,
                    principalComponent: true,
                },
                orderBy: { paymentDate: 'asc' },
            }),
        ]);
        const map = new Map();
        for (const d of disbursements) {
            const dt = (d.sanctionedDate || new Date()).toISOString().split('T')[0];
            const entry = map.get(dt) || { pledgedAmount: 0, refundAmount: 0 };
            entry.pledgedAmount += d.principalAmount || 0;
            map.set(dt, entry);
        }
        for (const p of payments) {
            const dt = p.paymentDate.toISOString().split('T')[0];
            const entry = map.get(dt) || { pledgedAmount: 0, refundAmount: 0 };
            entry.refundAmount += p.principalComponent || 0;
            map.set(dt, entry);
        }
        const sortedDates = Array.from(map.keys()).sort();
        let runningBalance = opening;
        const rows = sortedDates.map((dateStr) => {
            const entry = map.get(dateStr);
            const dParts = dateStr.split('-');
            const dateFormatted = `${dParts[2]}/${dParts[1]}/${dParts[0].slice(-2)}`;
            runningBalance = runningBalance - entry.pledgedAmount + entry.refundAmount;
            return {
                date: dateStr,
                dateFormatted,
                pledgedAmount: round2(entry.pledgedAmount),
                refundAmount: round2(entry.refundAmount),
                currentBalance: round2(runningBalance),
            };
        });
        const totalPledged = rows.reduce((s, r) => s + r.pledgedAmount, 0);
        const totalRefunded = rows.reduce((s, r) => s + r.refundAmount, 0);
        return {
            title: 'THE CAPITAL ACCOUNT REGISTER',
            actReference: 'Maharashtra Money Lenders Act As Per Form No. 13 Rule No. 19',
            openingBalance: opening,
            totalPledged: round2(totalPledged),
            totalRefunded: round2(totalRefunded),
            closingBalance: round2(runningBalance),
            rows,
        };
    }
    async getPeriodicTrends(params) {
        const validGroupBys = ['day', 'month', 'year'];
        const groupBy = validGroupBys.includes(params?.groupBy || '') ? params.groupBy : 'month';
        const charFormat = { day: '%Y-%m-%d', month: '%Y-%m', year: '%Y' }[groupBy];
        function boundary(value, end = false) {
            if (!value)
                return undefined;
            const utc = Date.parse(value + 'T00:00:00Z');
            if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 10) !== value)
                throw new BadRequestException('Invalid report date');
            return utc - 19800000 + (end ? 86400000 - 1 : 0);
        }
        const start = boundary(params?.startDate);
        const end = boundary(params?.endDate, true);
        if (start !== undefined && end !== undefined && start > end)
            throw new BadRequestException('Invalid date range');
        const startIso = start === undefined ? undefined : new Date(start).toISOString();
        const endIso = end === undefined ? undefined : new Date(end).toISOString();
        const bounds = [start, end].filter((n) => n !== undefined);
        const dateFilter = (column) => (start === undefined ? '' : ' AND ' + column + ' >= ?') +
            (end === undefined ? '' : ' AND ' + column + ' <= ?');
        const period = (column) => `strftime('${charFormat}', ${column} / 1000, 'unixepoch', '+330 minutes')`;
        const defaultLimit = groupBy === 'day' ? 30 : groupBy === 'year' ? 10 : 24;
        const limit = params?.limit ?? (bounds.length ? undefined : defaultLimit);
        if (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 1 || limit > 365))
            throw new BadRequestException('Limit must be between 1 and 365');
        const [disbursements, payments, closures, jewelleryReleases] = await Promise.all([
            this.prisma.$queryRawUnsafe(`
        SELECT 
          ${period('sanctionedDate')} as period,
          CAST(COUNT(id) AS REAL) as "loansDisbursedCount",
          ROUND(COALESCE(SUM("principalAmount"), 0), 2) as "capitalLent"
        FROM loans
        WHERE status != 'DRAFT' AND "sanctionedDate" IS NOT NULL ${dateFilter('sanctionedDate')}
        GROUP BY period
        ORDER BY period DESC
        ;
      `, ...bounds),
            this.prisma.$queryRawUnsafe(`
        SELECT 
          ${period('paymentDate')} as period,
          CAST(COUNT(id) AS REAL) as "paymentsCount",
          ROUND(COALESCE(SUM("principalComponent"), 0), 2) as "principalRepaid",
          ROUND(COALESCE(SUM("interestComponent"), 0), 2) as "interestCollected",
          ROUND(COALESCE(SUM("penaltyComponent" + "otherCharges"), 0), 2) as "penaltiesAndFees",
          ROUND(COALESCE(SUM(amount), 0), 2) as "totalCashReceived"
        FROM payments
        WHERE lifecycle = 'ACTIVE' ${dateFilter('paymentDate')}
        GROUP BY period
        ORDER BY period DESC
        ;
      `, ...bounds),
            this.prisma.$queryRawUnsafe(`
        WITH closed_loans AS (
          SELECT 
            l.id,
            l."principalAmount",
            MAX(j."releasedAt") as "closureDate"
          FROM loans l
          JOIN jewellery_items j ON j."loanId" = l.id
          WHERE l.status = 'CLOSED' AND j."releasedAt" IS NOT NULL
          GROUP BY l.id, l."principalAmount"
        )
        SELECT 
          ${period('closureDate')} as period,
          CAST(COUNT(id) AS REAL) as "loansClosedCount",
          ROUND(COALESCE(SUM("principalAmount"), 0), 2) as "releasedPrincipal"
        FROM closed_loans
        WHERE 1=1 ${dateFilter('closureDate')}
        GROUP BY period
        ORDER BY period DESC
        ;
      `, ...bounds),
            this.prisma.$queryRawUnsafe(`
        SELECT 
          ${period('releasedAt')} as period,
          CAST(COUNT(id) AS REAL) as "itemsReleasedCount",
          ROUND(COALESCE(SUM("netWeight"), 0), 3) as "netWeightReleased",
          ROUND(COALESCE(SUM("valuation"), 0), 2) as "releasedValuation"
        FROM jewellery_items
        WHERE "releasedAt" IS NOT NULL ${dateFilter('releasedAt')}
        GROUP BY period
        ORDER BY period DESC
        ;
      `, ...bounds),
        ]);
        const map = new Map();
        const ensureRow = (p) => {
            if (!map.has(p)) {
                map.set(p, {
                    period: p,
                    loansDisbursedCount: 0,
                    capitalLent: 0,
                    paymentsCount: 0,
                    principalRepaid: 0,
                    interestCollected: 0,
                    penaltiesAndFees: 0,
                    totalCashReceived: 0,
                    loansClosedCount: 0,
                    releasedPrincipal: 0,
                    itemsReleasedCount: 0,
                    netWeightReleased: 0,
                    releasedValuation: 0,
                    netCashFlow: 0,
                });
            }
            return map.get(p);
        };
        for (const d of disbursements) {
            const row = ensureRow(d.period);
            row.loansDisbursedCount = d.loansDisbursedCount;
            row.capitalLent = d.capitalLent;
        }
        for (const p of payments) {
            const row = ensureRow(p.period);
            row.paymentsCount = p.paymentsCount;
            row.principalRepaid = p.principalRepaid;
            row.interestCollected = p.interestCollected;
            row.penaltiesAndFees = p.penaltiesAndFees;
            row.totalCashReceived = p.totalCashReceived;
        }
        for (const c of closures) {
            const row = ensureRow(c.period);
            row.loansClosedCount = c.loansClosedCount;
            row.releasedPrincipal = c.releasedPrincipal;
        }
        for (const j of jewelleryReleases) {
            const row = ensureRow(j.period);
            row.itemsReleasedCount = j.itemsReleasedCount;
            row.netWeightReleased = j.netWeightReleased;
            row.releasedValuation = j.releasedValuation;
        }
        const rows = Array.from(map.values()).map((r) => ({
            ...r,
            netCashFlow: round2(r.totalCashReceived - r.capitalLent),
        }));
        rows.sort((a, b) => b.period.localeCompare(a.period));
        if (limit !== undefined)
            rows.splice(limit);
        const summary = rows.reduce((acc, r) => {
            acc.totalCapitalLent += r.capitalLent;
            acc.totalLoansDisbursed += r.loansDisbursedCount;
            acc.totalPrincipalRepaid += r.principalRepaid;
            acc.totalPaymentsCount += r.paymentsCount;
            acc.totalInterestCollected += r.interestCollected;
            acc.totalPenaltiesAndFees += r.penaltiesAndFees;
            acc.totalCashReceived += r.totalCashReceived;
            acc.totalLoansClosed += r.loansClosedCount;
            acc.totalReleasedPrincipal += r.releasedPrincipal;
            acc.totalItemsReleased += r.itemsReleasedCount;
            acc.totalNetWeightReleased += r.netWeightReleased;
            acc.totalNetCashFlow += r.netCashFlow;
            return acc;
        }, {
            totalCapitalLent: 0,
            totalLoansDisbursed: 0,
            totalPrincipalRepaid: 0,
            totalPaymentsCount: 0,
            totalInterestCollected: 0,
            totalPenaltiesAndFees: 0,
            totalCashReceived: 0,
            totalLoansClosed: 0,
            totalReleasedPrincipal: 0,
            totalItemsReleased: 0,
            totalNetWeightReleased: 0,
            totalNetCashFlow: 0,
        });
        summary.totalCapitalLent = round2(summary.totalCapitalLent);
        summary.totalPrincipalRepaid = round2(summary.totalPrincipalRepaid);
        summary.totalInterestCollected = round2(summary.totalInterestCollected);
        summary.totalPenaltiesAndFees = round2(summary.totalPenaltiesAndFees);
        summary.totalCashReceived = round2(summary.totalCashReceived);
        summary.totalReleasedPrincipal = round2(summary.totalReleasedPrincipal);
        summary.totalNetWeightReleased = round2(summary.totalNetWeightReleased);
        summary.totalNetCashFlow = round2(summary.totalNetCashFlow);
        return {
            asOf: new Date().toISOString(),
            groupBy,
            startDate: startIso,
            endDate: endIso,
            summary,
            rows,
        };
    }
    async getCustodyReport() {
        const [goldPledged, silverPledged, releasedGold, releasedSilver, purityGroups, categoryGroups, boxLocations, latestPhysicalRecon, activeLoansPrincipal,] = await Promise.all([
            this.prisma.jewelleryItem.aggregate({
                where: { status: 'PLEDGED', metalType: 'GOLD' },
                _sum: { netWeight: true, grossWeight: true, valuation: true },
                _count: { id: true },
            }),
            this.prisma.jewelleryItem.aggregate({
                where: { status: 'PLEDGED', metalType: 'SILVER' },
                _sum: { netWeight: true, grossWeight: true, valuation: true },
                _count: { id: true },
            }),
            this.prisma.jewelleryItem.aggregate({
                where: { status: 'RELEASED', metalType: 'GOLD' },
                _sum: { netWeight: true, grossWeight: true, valuation: true },
                _count: { id: true },
            }),
            this.prisma.jewelleryItem.aggregate({
                where: { status: 'RELEASED', metalType: 'SILVER' },
                _sum: { netWeight: true, grossWeight: true, valuation: true },
                _count: { id: true },
            }),
            this.prisma.jewelleryItem.groupBy({
                by: ['purityKarat', 'metalType'],
                where: { status: 'PLEDGED' },
                _count: { id: true },
                _sum: { netWeight: true, grossWeight: true, valuation: true },
                orderBy: { _sum: { netWeight: 'desc' } },
            }),
            this.prisma.jewelleryItem.groupBy({
                by: ['category'],
                where: { status: 'PLEDGED' },
                _count: { id: true },
                _sum: { netWeight: true, grossWeight: true, valuation: true },
                orderBy: { _count: { id: 'desc' } },
                take: 20,
            }),
            this.prisma.storageLocation.findMany({
                where: { safe: 'Vault', locker: 'Box' },
                include: {
                    packets: {
                        where: { status: 'STORED' },
                        select: { id: true, packetCode: true },
                    },
                },
                orderBy: { position: 'asc' },
            }),
            this.prisma.auditLog.findFirst({
                where: { entityType: 'PhysicalInventoryReconciliation' },
                orderBy: { timestamp: 'desc' },
            }),
            this.prisma.loan.aggregate({
                where: { status: 'ACTIVE' },
                _sum: { principalAmount: true },
            }),
        ]);
        const goldMarketRatePerGram = 7500;
        const silverMarketRatePerGram = 92;
        const goldNetGrams = goldPledged._sum.netWeight ?? 0;
        const silverNetGrams = silverPledged._sum.netWeight ?? 0;
        const goldEstimatedMarketVal = goldNetGrams * goldMarketRatePerGram;
        const silverEstimatedMarketVal = silverNetGrams * silverMarketRatePerGram;
        const totalCollateralMarketValue = goldEstimatedMarketVal + silverEstimatedMarketVal;
        const totalExposurePrincipal = activeLoansPrincipal._sum.principalAmount ?? 0;
        const overallMarginOfSafety = totalCollateralMarketValue > 0
            ? round2(((totalCollateralMarketValue - totalExposurePrincipal) / totalCollateralMarketValue) * 100)
            : 0;
        const boxMap = new Map();
        for (let i = 1; i <= 100; i++)
            boxMap.set(i, 0);
        for (const loc of boxLocations) {
            const boxNum = parseInt(loc.position, 10);
            if (!isNaN(boxNum) && boxNum >= 1 && boxNum <= 100) {
                boxMap.set(boxNum, loc.packets.length);
            }
        }
        const boxOccupancy = Array.from(boxMap.entries()).map(([boxNum, packetCount]) => ({
            box: String(boxNum).padStart(2, '0'),
            packetCount,
            isOverloaded: packetCount > 30,
            status: packetCount > 30 ? 'OVERLOADED' : packetCount > 20 ? 'BUSY' : 'NORMAL',
        }));
        const totalVaultPackets = boxOccupancy.reduce((sum, b) => sum + b.packetCount, 0);
        return {
            asOf: new Date().toISOString(),
            goldPledged: {
                count: goldPledged._count.id,
                grossWeight: round2(goldPledged._sum.grossWeight ?? 0),
                netWeight: round2(goldNetGrams),
                valuation: round2(goldPledged._sum.valuation ?? 0),
                estimatedMarketValue: round2(goldEstimatedMarketVal),
            },
            silverPledged: {
                count: silverPledged._count.id,
                grossWeight: round2(silverPledged._sum.grossWeight ?? 0),
                netWeight: round2(silverNetGrams),
                valuation: round2(silverPledged._sum.valuation ?? 0),
                estimatedMarketValue: round2(silverEstimatedMarketVal),
            },
            releasedCustody: {
                goldNetWeight: round2(releasedGold._sum.netWeight ?? 0),
                goldCount: releasedGold._count.id,
                silverNetWeight: round2(releasedSilver._sum.netWeight ?? 0),
                silverCount: releasedSilver._count.id,
            },
            marginOfSafety: {
                totalCollateralMarketValue: round2(totalCollateralMarketValue),
                totalExposurePrincipal: round2(totalExposurePrincipal),
                safetyMarginPercent: overallMarginOfSafety,
                goldSpotRateUsed: goldMarketRatePerGram,
                silverSpotRateUsed: silverMarketRatePerGram,
            },
            purityBreakdown: purityGroups.map((g) => ({
                purity: g.purityKarat,
                metalType: g.metalType,
                count: g._count.id,
                grossWeight: round2(g._sum.grossWeight ?? 0),
                netWeight: round2(g._sum.netWeight ?? 0),
                valuation: round2(g._sum.valuation ?? 0),
            })),
            categoryBreakdown: categoryGroups.map((g) => ({
                category: g.category,
                count: g._count.id,
                grossWeight: round2(g._sum.grossWeight ?? 0),
                netWeight: round2(g._sum.netWeight ?? 0),
                valuation: round2(g._sum.valuation ?? 0),
            })),
            boxes: {
                totalBoxes: 100,
                totalPacketsInVault: totalVaultPackets,
                occupancy: boxOccupancy,
            },
            physicalReconciliation: {
                lastAuditAt: latestPhysicalRecon?.timestamp ?? null,
                expectedPackets: latestPhysicalRecon?.oldValue?.expectedCount ?? totalVaultPackets,
                actualPhysicalCount: latestPhysicalRecon?.newValue?.actualCount ?? totalVaultPackets,
                variance: latestPhysicalRecon?.newValue?.variance ?? 0,
                status: latestPhysicalRecon?.result ?? 'MATCH',
            },
        };
    }
    async getCustomerReport() {
        const [totalCustomers, missingMobile, missingKycDocs, kycStats, topBorrowers] = await Promise.all([
            this.prisma.customer.count(),
            this.prisma.customer.count({
                where: {
                    OR: [{ mobile: null }, { mobile: '' }, { mobile: { startsWith: 'UNKNOWN' } }, { mobile: '0000000000' }],
                },
            }),
            this.prisma.customer.count({
                where: {
                    documents: { none: {} },
                },
            }),
            this.prisma.customer.groupBy({
                by: ['kycStatus'],
                _count: { id: true },
            }),
            this.prisma.customer.findMany({
                where: {
                    loans: { some: { status: 'ACTIVE' } },
                },
                select: {
                    id: true,
                    customerCode: true,
                    fullName: true,
                    mobile: true,
                    kycStatus: true,
                    loans: {
                        where: { status: 'ACTIVE' },
                        select: { id: true, loanCode: true, principalAmount: true },
                    },
                },
                take: 50,
            }),
        ]);
        const rankedBorrowers = topBorrowers
            .map((c) => {
            const activeExposure = c.loans.reduce((sum, l) => sum + (l.principalAmount || 0), 0);
            return {
                id: c.id,
                customerCode: c.customerCode,
                fullName: c.fullName,
                mobile: c.mobile,
                kycStatus: c.kycStatus,
                activeLoansCount: c.loans.length,
                activeExposure: round2(activeExposure),
            };
        })
            .sort((a, b) => b.activeExposure - a.activeExposure)
            .slice(0, 10);
        const verified = kycStats.find((s) => s.kycStatus === 'VERIFIED')?._count.id ?? 0;
        const pending = kycStats.find((s) => s.kycStatus === 'PENDING')?._count.id ?? 0;
        return {
            asOf: new Date().toISOString(),
            acquisition: {
                totalCustomers,
                kycVerified: verified,
                kycPending: pending,
                kycVerifiedRate: totalCustomers > 0 ? round2((verified / totalCustomers) * 100) : 0,
            },
            kycMissingTracker: {
                missingMobileCount: missingMobile,
                missingMobilePercent: totalCustomers > 0 ? round2((missingMobile / totalCustomers) * 100) : 0,
                missingKycDocsCount: missingKycDocs,
                missingKycDocsPercent: totalCustomers > 0 ? round2((missingKycDocs / totalCustomers) * 100) : 0,
            },
            topBorrowers: rankedBorrowers,
        };
    }
    async getStaffAccountabilityReport() {
        const [cashierCollections, auditLogs, exceptions] = await Promise.all([
            this.prisma.payment.groupBy({
                by: ['cashierId', 'mode'],
                where: { lifecycle: 'ACTIVE' },
                _count: { id: true },
                _sum: { amount: true, principalComponent: true, interestComponent: true },
            }),
            this.prisma.auditLog.findMany({
                take: 50,
                orderBy: { timestamp: 'desc' },
                include: {
                    user: { select: { id: true, name: true, role: true } },
                },
            }),
            this.prisma.biometricVerificationLog.findMany({
                where: { fallbackUsed: true },
                take: 50,
                orderBy: { timestamp: 'desc' },
                include: {
                    customer: { select: { fullName: true, customerCode: true } },
                },
            }),
        ]);
        const cashierIds = [...new Set(cashierCollections.map((c) => c.cashierId))];
        const users = await this.prisma.user.findMany({
            where: { id: { in: cashierIds } },
            select: { id: true, name: true, email: true, role: true },
        });
        const userMap = new Map(users.map((u) => [u.id, u]));
        const cashierMap = new Map();
        for (const c of cashierCollections) {
            if (!cashierMap.has(c.cashierId)) {
                const u = userMap.get(c.cashierId);
                cashierMap.set(c.cashierId, {
                    cashierId: c.cashierId,
                    cashierName: u?.name ?? 'Unknown account',
                    role: u?.role ?? 'OWNER',
                    totalCollected: 0,
                    receiptsCount: 0,
                    modes: { CASH: 0, UPI: 0, BANK_TRANSFER: 0, OTHER: 0 },
                });
            }
            const record = cashierMap.get(c.cashierId);
            record.totalCollected += c._sum.amount ?? 0;
            record.receiptsCount += c._count.id;
            if (record.modes[c.mode] !== undefined) {
                record.modes[c.mode] += c._sum.amount ?? 0;
            }
        }
        return {
            asOf: new Date().toISOString(),
            cashierCollections: Array.from(cashierMap.values()).map((c) => ({
                ...c,
                totalCollected: round2(c.totalCollected),
            })),
            employeeActivity: auditLogs.map((a) => ({
                id: a.id,
                action: a.action,
                entityType: a.entityType,
                entityId: a.entityId,
                performedBy: a.user?.name ?? a.userId,
                role: a.roleAtTime,
                result: a.result,
                reason: a.reason,
                timestamp: a.timestamp.toISOString(),
            })),
            exceptionsAndOverrides: exceptions.map((e) => ({
                id: e.id,
                type: 'BIOMETRIC_FALLBACK',
                customerName: e.customer.fullName,
                customerCode: e.customer.customerCode,
                reason: e.fallbackReason,
                authorizedById: e.verifiedById,
                timestamp: e.timestamp.toISOString(),
            })),
        };
    }
    async generateCsv(reportType, query) {
        const timestamp = new Date().toISOString();
        switch (reportType) {
            case 'periodic-trends': {
                const trends = await this.getPeriodicTrends({
                    groupBy: query?.groupBy || 'month',
                    startDate: query?.startDate,
                    endDate: query?.endDate,
                });
                const rows = [
                    `# RADHIKA JEWELLERS - CAPITAL CASH FLOW & RELEASE BREAKDOWN (${trends.groupBy.toUpperCase()}-WISE)`,
                    `# Generated As Of: ${timestamp}`,
                    `# Date Filter: ${trends.startDate || 'Beginning of time'} to ${trends.endDate || 'Present'}`,
                    `# Summary: Total Lent: INR ${trends.summary.totalCapitalLent} across ${trends.summary.totalLoansDisbursed} loans | Total Received: INR ${trends.summary.totalCashReceived} (Principal: INR ${trends.summary.totalPrincipalRepaid} + Interest: INR ${trends.summary.totalInterestCollected} + Fees: INR ${trends.summary.totalPenaltiesAndFees}) | Total Released: INR ${trends.summary.totalReleasedPrincipal} across ${trends.summary.totalLoansClosed} closed loans (${trends.summary.totalNetWeightReleased}g gold) | Net Cash Flow: INR ${trends.summary.totalNetCashFlow}`,
                    `\nPeriod,Loans Disbursed,Capital Lent (INR),Payments Count,Principal Repaid (INR),Realized Interest (INR),Fees & Penalties (INR),Total Cash Received (INR),Loans Closed,Released Principal (INR),Jewellery Items Released,Net Gold Weight Released (g),Released Collateral Valuation (INR),Net Cash Flow (INR)`,
                    ...trends.rows.map((r) => [
                        `"${r.period}"`,
                        r.loansDisbursedCount,
                        r.capitalLent,
                        r.paymentsCount,
                        r.principalRepaid,
                        r.interestCollected,
                        r.penaltiesAndFees,
                        r.totalCashReceived,
                        r.loansClosedCount,
                        r.releasedPrincipal,
                        r.itemsReleasedCount,
                        r.netWeightReleased,
                        r.releasedValuation,
                        r.netCashFlow,
                    ].join(',')),
                ];
                return rows.join('\n');
            }
            case 'daily-operations': {
                const data = await this.getDailyOperations();
                const rows = [
                    `# RADHIKA JEWELLERS - DAILY OPERATIONS REPORT`,
                    `# Generated As Of: ${timestamp}`,
                    `Metric,Count,Amount (INR)`,
                    `New Loans Disbursed Today,${data.summary.newLoans.count},${data.summary.newLoans.amount}`,
                    `Total Payments Received,${data.summary.paymentsReceived.count},${data.summary.paymentsReceived.totalAmount}`,
                    `Cash Collections,-,${data.summary.paymentsReceived.cash}`,
                    `UPI Collections,-,${data.summary.paymentsReceived.upi}`,
                    `Bank Transfer Collections,-,${data.summary.paymentsReceived.bankTransfer}`,
                    `Realized Interest Collected Today,-,${data.interestToday.realized}`,
                    `Unrealized Estimated Accrual Today,-,${data.interestToday.unrealizedEstimated}`,
                    `Loans Closed Today,${data.summary.loansClosed.count},${data.summary.loansClosed.principalAmount}`,
                    `Packets Stored Today,${data.summary.packetsStored},-`,
                    `Packets Released Today,${data.summary.packetsReleased},-`,
                    `Overdue 1-7 Days,${data.overdueBuckets.b1_7.count},${data.overdueBuckets.b1_7.exposure}`,
                    `Overdue 8-30 Days,${data.overdueBuckets.b8_30.count},${data.overdueBuckets.b8_30.exposure}`,
                    `Overdue 31-90 Days,${data.overdueBuckets.b31_90.count},${data.overdueBuckets.b31_90.exposure}`,
                    `Overdue 90+ Days,${data.overdueBuckets.b90Plus.count},${data.overdueBuckets.b90Plus.exposure}`,
                ];
                return rows.join('\n');
            }
            case 'financial-portfolio': {
                const data = await this.getFinancialPortfolio();
                const rows = [
                    `# RADHIKA JEWELLERS - FINANCIAL & PORTFOLIO REPORT`,
                    `# Generated As Of: ${timestamp}`,
                    `Metric,Value (INR),Notes`,
                    `Realized Collected Interest,${data.interest.totalRealizedCollected},Actual cash collected via payments`,
                    `Unrealized Accrued Interest Active Book,${data.interest.totalUnrealizedAccruedActiveBook},Interest owed across live portfolio`,
                    `Active Principal Book,${data.interest.activePrincipalBook},Live loan capital`,
                    `Total Capital Disbursed,${data.capitalSummary.capitalLent.amount},Total lent across ${data.capitalSummary.capitalLent.loanCount} loans`,
                    `Total Capital Repaid,${data.capitalSummary.capitalReceived.amount},Total principal recovered`,
                    `Net Cash Flow,${data.capitalSummary.netCashFlow},Liquidity balance`,
                    `Lending Profit,${data.profitAndLoss.netLendingProfit},Realized interest + fees`,
                    `\n# LTV Risk Bands`,
                    `Band,Count,Principal (INR)`,
                    `Under 50%,${data.ltvDistribution.under50.count},${data.ltvDistribution.under50.principal}`,
                    `50% - 75%,${data.ltvDistribution.b50_75.count},${data.ltvDistribution.b50_75.principal}`,
                    `75% - 85% (RBI Warning),${data.ltvDistribution.b75_85.count},${data.ltvDistribution.b75_85.principal}`,
                    `Above 85% (Critical),${data.ltvDistribution.above85.count},${data.ltvDistribution.above85.principal}`,
                ];
                return rows.join('\n');
            }
            case 'custody': {
                const data = await this.getCustodyReport();
                const rows = [
                    `# RADHIKA JEWELLERS - GOLD/SILVER CUSTODY & VAULT REPORT`,
                    `# Generated As Of: ${timestamp}`,
                    `Category,Count,Net Weight (g),Valuation (INR)`,
                    `Gold Pledged,${data.goldPledged.count},${data.goldPledged.netWeight},${data.goldPledged.valuation}`,
                    `Silver Pledged,${data.silverPledged.count},${data.silverPledged.netWeight},${data.silverPledged.valuation}`,
                    `Total Collateral Market Value,-,-,${data.marginOfSafety.totalCollateralMarketValue}`,
                    `Total Principal Exposure,-,-,${data.marginOfSafety.totalExposurePrincipal}`,
                    `Portfolio Margin of Safety Percent,-,-,${data.marginOfSafety.safetyMarginPercent}%`,
                    `\n# Purity Breakdown`,
                    `Purity,Metal,Count,Net Weight (g)`,
                    ...data.purityBreakdown.map((p) => csvRow([p.purity, p.metalType, p.count, p.netWeight])),
                    `\n# Box Occupancy Matrix (100 Boxes)`,
                    `Box Number,Packet Count,Status`,
                    ...data.boxes.occupancy.map((b) => `Box-${b.box},${b.packetCount},${b.status}`),
                ];
                return rows.join('\n');
            }
            case 'customers': {
                const data = await this.getCustomerReport();
                const rows = [
                    `# RADHIKA JEWELLERS - CUSTOMER & CONCENTRATION REPORT`,
                    `# Generated As Of: ${timestamp}`,
                    `Metric,Value`,
                    `Total Customers,${data.acquisition.totalCustomers}`,
                    `KYC Verified,${data.acquisition.kycVerified} (${data.acquisition.kycVerifiedRate}%)`,
                    `KYC Pending,${data.acquisition.kycPending}`,
                    `Missing Mobile Numbers,${data.kycMissingTracker.missingMobileCount}`,
                    `Missing KYC ID Proof,${data.kycMissingTracker.missingKycDocsCount}`,
                    `\n# Top Borrowers (Concentration Risk)`,
                    `Customer Code,Name,Mobile,Active Loans,Exposure (INR)`,
                    ...data.topBorrowers.map((b) => csvRow([b.customerCode, b.fullName, b.mobile, b.activeLoansCount, b.activeExposure])),
                ];
                return rows.join('\n');
            }
            case 'staff': {
                const data = await this.getStaffAccountabilityReport();
                const rows = [
                    `# RADHIKA JEWELLERS - OWNER ACTIVITY REPORT`,
                    `# Generated As Of: ${timestamp}`,
                    `Recorded By,Account Type,Receipts Count,Cash (INR),UPI (INR),Bank (INR),Total Collected (INR)`,
                    ...data.cashierCollections.map((c) => csvRow([c.cashierName, c.role, c.receiptsCount, c.modes.CASH, c.modes.UPI, c.modes.BANK_TRANSFER, c.totalCollected])),
                    `\n# Exceptions & Overrides`,
                    `Customer Code,Customer Name,Type,Reason,Timestamp`,
                    ...data.exceptionsAndOverrides.map((e) => csvRow([e.customerCode, e.customerName, e.type, e.reason, e.timestamp])),
                ];
                return rows.join('\n');
            }
            default:
                throw new BadRequestException(`Unknown report type for export: ${reportType}`);
        }
    }
    async getPortfolioHealth() {
        return this.getFinancialPortfolio();
    }
    async getGoldStockAudit() {
        return this.getCustodyReport();
    }
    async getBorrowerAudit() {
        return this.getCustomerReport();
    }
    async getCollectionsSummary() {
        const data = await this.getDailyOperations();
        return {
            totalCount: data.summary.paymentsReceived.count,
            totalAmount: data.summary.paymentsReceived.totalAmount,
            totalPrincipalRecovered: data.summary.paymentsReceived.principalRecovered,
            totalInterestEarned: data.interestToday.realized,
            modes: [
                { mode: 'CASH', count: 0, amount: data.summary.paymentsReceived.cash, principal: 0, interest: 0 },
                { mode: 'UPI', count: 0, amount: data.summary.paymentsReceived.upi, principal: 0, interest: 0 },
                { mode: 'BANK_TRANSFER', count: 0, amount: data.summary.paymentsReceived.bankTransfer, principal: 0, interest: 0 },
            ],
        };
    }
};
ReportsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], ReportsService);
export { ReportsService };
//# sourceMappingURL=reports.service.js.map