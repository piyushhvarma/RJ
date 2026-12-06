import {
  Controller,
  Post,
  Get,
  UploadedFile,
  UseInterceptors,
  Body,
  Param,
  Res,
  UseGuards,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import path from 'path';
import { realpath, stat } from 'node:fs/promises';
import { PrismaService } from '../../prisma/prisma.service.js';
import { JwtAuthGuard } from '../guards/jwt-auth.guard.js';
import { StorageService, StorageCategory } from './storage.service.js';

export interface UploadedFilePayload {
  buffer: Buffer;
  originalname: string;
  mimetype?: string;
  size?: number;
}

@UseGuards(JwtAuthGuard)
@Controller('uploads')
export class StorageController {
  constructor(private readonly storageService: StorageService, private readonly prisma: PrismaService) {}

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 15 * 1024 * 1024 }, // 15MB max file size
    }),
  )
  async uploadFile(
    @UploadedFile() file: UploadedFilePayload,
    @Body('category') category: StorageCategory = 'jewellery',
  ) {
    if (!file) throw new BadRequestException('No file provided');

    const url = await this.storageService.saveFile(file.buffer, category, file.originalname);
    return {
      url,
      originalName: file.originalname,
      size: file.size,
    };
  }

  /**
   * Local disk fallback serving endpoint.
   * Only used when Cloudflare R2 credentials are not set in .env.
   */
  @Get(':category/:year/:month/:file')
  async serveLocalUpload(
    @Param('category') category: string,
    @Param('year') year: string,
    @Param('month') month: string,
    @Param('file') file: string,
    @Res() res: Response,
  ) {
    if (!['customers', 'jewellery', 'documents', 'signatures', 'kyc'].includes(category) ||
        !/^\d{4}$/.test(year) || !/^(0[1-9]|1[0-2])$/.test(month) ||
        !/^[\w-][\w .-]*\.(?:webp|jpe?g|png|pdf|bin)$/i.test(file)) {
      throw new NotFoundException();
    }

    const storage = this.prisma.getStorageInfo();
    const directory = storage.activeBook === 'book1' ? process.cwd() : path.dirname(storage.book2.path);
    const root = path.resolve(directory, 'uploads');
    const fullPath = await realpath(path.join(root, category, year, month, file)).catch(() => null);
    if (storage.activeBook === 'book2' && !storage.book2.isRemovable) throw new NotFoundException();
    if (!fullPath || !fullPath.startsWith(root + path.sep) || !(await stat(fullPath)).isFile()) {
      throw new NotFoundException();
    }
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "sandbox; default-src 'none'" });
    res.sendFile(fullPath, { cacheControl: false });
  }
}
