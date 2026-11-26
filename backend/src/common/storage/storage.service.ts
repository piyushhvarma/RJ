import { Injectable } from '@nestjs/common';
import sharp from 'sharp';

export type StorageCategory = 'customers' | 'jewellery' | 'documents' | 'signatures' | 'kyc';

@Injectable()
export class StorageService {
  /**
   * Optimizes images (converts to WebP, resizes to max 1920px, removes metadata)
   * or passes through PDFs/signatures.
   */
  private async optimizeBuffer(
    buffer: Buffer,
    category: StorageCategory,
    originalFilename?: string,
  ): Promise<{ data: Buffer; contentType: string; extension: string }> {
    if (category === 'signatures') {
      // Signatures must retain PNG transparency
      const data = await sharp(buffer)
        .png({ quality: 90, compressionLevel: 8 })
        .toBuffer();
      return { data, contentType: 'image/png', extension: 'png' };
    }

    if (category === 'documents') {

      const pdf = buffer.subarray(0, 5).toString() === '%PDF-';
      return { data: buffer, contentType: pdf ? 'application/pdf' : 'application/octet-stream', extension: pdf ? 'pdf' : 'bin' };
    }

    // Default for customer & jewellery photos: High quality WebP (~80KB - 120KB)
    const data = await sharp(buffer)
      .rotate() // auto-orient by EXIF
      .resize(1920, 1920, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80, effort: 4 })
      .toBuffer();

    return { data, contentType: 'image/webp', extension: 'webp' };
  }

  /**
   * Embeds optimized media in the account record for offline use.
   */
  async saveFile(
    input: Buffer | string,
    category: StorageCategory,
    originalFilename?: string,
  ): Promise<string> {
    let rawBuffer: Buffer;

    if (typeof input === 'string') {
      // Decode Base64 dataURL (e.g. data:image/jpeg;base64,...)
      const matches = input.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      if (matches) {
        rawBuffer = Buffer.from(matches[2], 'base64');
      } else {
        rawBuffer = Buffer.from(input, 'base64');
      }
    } else {
      rawBuffer = input;
    }

    const { data, contentType } = await this.optimizeBuffer(rawBuffer, category, originalFilename);
    return `data:${contentType};base64,${data.toString('base64')}`;

  }

  /**
   * Helper that checks if a string is a base64 data URL.
   * Optimizes new captures while preserving legacy media links.
   * If already an HTTP/HTTPS URL, returns it unchanged.
   */
  async normalizeAndStore(
    value: string | undefined | null,
    category: StorageCategory,
    originalFilename?: string,
  ): Promise<string | undefined> {
    if (!value || typeof value !== 'string') return undefined;

    // Already an uploaded HTTP/HTTPS URL or local path
    if (value.startsWith('http://') || value.startsWith('https://') || value.startsWith('/uploads/')) {
      return value;
    }

    // Base64 data URL
    if (value.startsWith('data:image/') || value.startsWith('data:application/')) {
      return this.saveFile(value, category, originalFilename);
    }

    return value;
  }
}
