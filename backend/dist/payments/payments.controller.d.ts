import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { PaymentsService } from './payments.service.js';
import { ReceivePaymentDto } from './dto/receive-payment.dto.js';
export declare class PaymentsController {
    private readonly paymentsService;
    constructor(paymentsService: PaymentsService);
    receive(dto: ReceivePaymentDto, user: AuthenticatedUser): Promise<{
        id: string;
        paymentCode: string;
        amount: number;
        paymentDate: Date;
        mode: import("@prisma/client").$Enums.PaymentMode;
        principalComponent: number;
        interestComponent: number;
        penaltyComponent: number;
        otherCharges: number;
        cashierId: string;
        receiptNumber: string;
        transactionRef: string | null;
        notes: string | null;
        lifecycle: import("@prisma/client").$Enums.RecordLifecycle;
        createdAt: Date;
        loanId: string;
    }>;
    findAll(loanId?: string, q?: string, page?: number, limit?: number): Promise<{
        items: {
            id: string;
            paymentCode: string;
            amount: number;
            paymentDate: Date;
            mode: import("@prisma/client").$Enums.PaymentMode;
            principalComponent: number;
            interestComponent: number;
            penaltyComponent: number;
            otherCharges: number;
            cashierId: string;
            receiptNumber: string;
            transactionRef: string | null;
            notes: string | null;
            lifecycle: import("@prisma/client").$Enums.RecordLifecycle;
            createdAt: Date;
            loanId: string;
        }[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
        aggregates: {
            totalAmount: number;
            totalPrincipal: number;
            totalInterest: number;
        };
    } | {
        items: {
            id: string;
            paymentCode: string;
            loanId: string;
            receiptNumber: string;
            amount: number;
            principalComponent: number;
            interestComponent: number;
            penaltyComponent: number;
            otherCharges: number;
            mode: "CASH";
            paymentDate: Date;
            notes: string;
            createdById: string;
            createdAt: Date;
            loan: {
                customer: {
                    id: string;
                    customerCode: string;
                    fullName: string;
                    mobile: string | null;
                };
                id: string;
                loanCode: string;
                status: import("@prisma/client").$Enums.LoanStatus;
            };
        }[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
        aggregates: {
            totalAmount: number;
            totalPrincipal: number;
            totalInterest: number;
        };
    }>;
}
