var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Injectable } from '@nestjs/common';
import sharp from 'sharp';
let StorageService = class StorageService {
    async optimizeBuffer(buffer, category, originalFilename) {
        if (category === 'signatures') {
            const data = await sharp(buffer)
                .png({ quality: 90, compressionLevel: 8 })
                .toBuffer();
            return { data, contentType: 'image/png', extension: 'png' };
        }
        if (category === 'documents') {
            const pdf = buffer.subarray(0, 5).toString() === '%PDF-';
            return { data: buffer, contentType: pdf ? 'application/pdf' : 'application/octet-stream', extension: pdf ? 'pdf' : 'bin' };
        }
        const data = await sharp(buffer)
            .rotate()
            .resize(1920, 1920, { fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 80, effort: 4 })
            .toBuffer();
        return { data, contentType: 'image/webp', extension: 'webp' };
    }
    async saveFile(input, category, originalFilename) {
        let rawBuffer;
        if (typeof input === 'string') {
            const matches = input.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
            if (matches) {
                rawBuffer = Buffer.from(matches[2], 'base64');
            }
            else {
                rawBuffer = Buffer.from(input, 'base64');
            }
        }
        else {
            rawBuffer = input;
        }
        const { data, contentType } = await this.optimizeBuffer(rawBuffer, category, originalFilename);
        return `data:${contentType};base64,${data.toString('base64')}`;
    }
    async normalizeAndStore(value, category, originalFilename) {
        if (!value || typeof value !== 'string')
            return undefined;
        if (value.startsWith('http://') || value.startsWith('https://') || value.startsWith('/uploads/')) {
            return value;
        }
        if (value.startsWith('data:image/') || value.startsWith('data:application/')) {
            return this.saveFile(value, category, originalFilename);
        }
        return value;
    }
};
StorageService = __decorate([
    Injectable()
], StorageService);
export { StorageService };
//# sourceMappingURL=storage.service.js.map