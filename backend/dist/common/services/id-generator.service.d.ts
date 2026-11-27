import { PrismaService } from '../../prisma/prisma.service.js';
export type IdPrefix = 'CUS' | 'GL' | 'PAY' | 'DOC' | 'BIO' | 'PKT' | 'SR';
export declare class IdGeneratorService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    next(prefix: IdPrefix, tx?: Pick<PrismaService, 'idSequence'>): Promise<string>;
    private serialOverridePin;
    private normalizeSerial;
    verifySerialOverridePin(pin?: string): void;
    private currentLoanSerialValue;
    peekLoanSerial(tx?: any): Promise<string>;
    claimLoanSerial(requested?: string, overridePin?: string, tx?: any): Promise<{
        serial: string;
        overridden: boolean;
        expectedSerial: string;
    }>;
    jewelleryItemCode(loanCode: string, sequenceInLoan: number): string;
}
