import type { Response } from 'express';
import { PrismaService } from '../../prisma/prisma.service.js';
import { StorageService, StorageCategory } from './storage.service.js';
export interface UploadedFilePayload {
    buffer: Buffer;
    originalname: string;
    mimetype?: string;
    size?: number;
}
export declare class StorageController {
    private readonly storageService;
    private readonly prisma;
    constructor(storageService: StorageService, prisma: PrismaService);
    uploadFile(file: UploadedFilePayload, category?: StorageCategory): Promise<{
        url: string;
        originalName: string;
        size: number | undefined;
    }>;
    serveLocalUpload(category: string, year: string, month: string, file: string, res: Response): Promise<void>;
}
