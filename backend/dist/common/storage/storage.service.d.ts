export type StorageCategory = 'customers' | 'jewellery' | 'documents' | 'signatures' | 'kyc';
export declare class StorageService {
    private optimizeBuffer;
    saveFile(input: Buffer | string, category: StorageCategory, originalFilename?: string): Promise<string>;
    normalizeAndStore(value: string | undefined | null, category: StorageCategory, originalFilename?: string): Promise<string | undefined>;
}
