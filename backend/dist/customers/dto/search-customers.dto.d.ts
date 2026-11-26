import { VerificationStatus } from '@prisma/client';
export declare class SearchCustomersDto {
    q?: string;
    page?: number;
    limit?: number;
    kycStatus?: VerificationStatus;
    sortBy?: 'fullName' | 'createdAt';
    sortOrder?: 'asc' | 'desc';
    statusFilter?: 'ALL' | 'ACTIVE_DUE' | 'NIL';
}
