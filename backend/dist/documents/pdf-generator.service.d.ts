export declare class PdfGeneratorService {
    private streamToBuffer;
    private drawHeader;
    generatePledgeAgreement(loan: any, renewalMeta?: {
        isRenewed?: boolean;
        customerPhotoUrl?: string | null;
        customerSignatureUrl?: string | null;
    }): Promise<Buffer>;
    generateJewelleryAnnexure(loan: any): Promise<Buffer>;
    generatePaymentReceipt(payment: any): Promise<Buffer>;
    generateClosureReceipt(loan: any): Promise<Buffer>;
    private drawDataUriImage;
    generateRenewalReceipt(loan: any, renewalData?: any): Promise<Buffer>;
    generateRenewalReleaseBill(loan: any, renewalData?: any): Promise<Buffer>;
}
