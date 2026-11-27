import { PrismaService } from '../prisma/prisma.service.js';
import { InterestService } from '../interest/interest.service.js';
export declare class DashboardService {
    private readonly prisma;
    private readonly interest;
    constructor(prisma: PrismaService, interest: InterestService);
    getSummary(): Promise<{
        kpis: {
            activeLoansCount: number;
            activeLoansPrincipal: number;
            totalLoansCount: number;
            totalLoansPrincipal: number;
            closedLoansCount: number;
            closedLoansPrincipal: number;
            totalCustomersCount: number;
            kycVerifiedCount: number;
            pledgedGoldNetWeightGrams: number;
            pledgedGoldGrossWeightGrams: number;
            pledgedGoldValuation: number;
            pledgedJewelleryItemsCount: number;
            packetsInVaultCount: number;
            sealedPacketsCount: number;
            createdPacketsCount: number;
            totalPacketsCount: number;
        };
        loanDistribution: {
            status: import("@prisma/client").$Enums.LoanStatus;
            count: number;
            principal: number;
        }[];
        collateralOverview: {
            pledged: {
                count: number;
                grossWeight: number;
                netWeight: number;
                valuation: number;
            };
            released: {
                count: number;
                grossWeight: number;
                netWeight: number;
                valuation: number;
            };
        };
        riskRadar: {
            count: number;
            totalShortfall: number;
            rateUpdatedAt: Date | null;
            items: {
                loanId: string;
                loanCode: string;
                serialNumber: string | null;
                customerId: string;
                customerName: string;
                principalOutstanding: number;
                interestDue: number;
                totalDue: number;
                currentValuation: number;
                shortfall: number;
            }[];
        };
        recentLoans: {
            customer: {
                id: string;
                customerCode: string;
                fullName: string;
                mobile: string | null;
            };
            id: string;
            createdAt: Date;
            status: import("@prisma/client").$Enums.LoanStatus;
            loanCode: string;
            principalAmount: number | null;
        }[];
        recentCustomers: {
            id: string;
            createdAt: Date;
            customerCode: string;
            fullName: string;
            mobile: string | null;
            kycStatus: import("@prisma/client").$Enums.VerificationStatus;
        }[];
    }>;
}
