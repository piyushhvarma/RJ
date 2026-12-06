var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { Controller, Post, Get, UploadedFile, UseInterceptors, Body, Param, Res, UseGuards, BadRequestException, NotFoundException, } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import path from 'path';
import { realpath, stat } from 'node:fs/promises';
import { PrismaService } from '../../prisma/prisma.service.js';
import { JwtAuthGuard } from '../guards/jwt-auth.guard.js';
import { StorageService } from './storage.service.js';
let StorageController = class StorageController {
    storageService;
    prisma;
    constructor(storageService, prisma) {
        this.storageService = storageService;
        this.prisma = prisma;
    }
    async uploadFile(file, category = 'jewellery') {
        if (!file)
            throw new BadRequestException('No file provided');
        const url = await this.storageService.saveFile(file.buffer, category, file.originalname);
        return {
            url,
            originalName: file.originalname,
            size: file.size,
        };
    }
    async serveLocalUpload(category, year, month, file, res) {
        if (!['customers', 'jewellery', 'documents', 'signatures', 'kyc'].includes(category) ||
            !/^\d{4}$/.test(year) || !/^(0[1-9]|1[0-2])$/.test(month) ||
            !/^[\w-][\w .-]*\.(?:webp|jpe?g|png|pdf|bin)$/i.test(file)) {
            throw new NotFoundException();
        }
        const storage = this.prisma.getStorageInfo();
        const directory = storage.activeBook === 'book1' ? process.cwd() : path.dirname(storage.book2.path);
        const root = path.resolve(directory, 'uploads');
        const fullPath = await realpath(path.join(root, category, year, month, file)).catch(() => null);
        if (storage.activeBook === 'book2' && !storage.book2.isRemovable)
            throw new NotFoundException();
        if (!fullPath || !fullPath.startsWith(root + path.sep) || !(await stat(fullPath)).isFile()) {
            throw new NotFoundException();
        }
        res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "sandbox; default-src 'none'" });
        res.sendFile(fullPath, { cacheControl: false });
    }
};
__decorate([
    Post(),
    UseInterceptors(FileInterceptor('file', {
        limits: { fileSize: 15 * 1024 * 1024 },
    })),
    __param(0, UploadedFile()),
    __param(1, Body('category')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], StorageController.prototype, "uploadFile", null);
__decorate([
    Get(':category/:year/:month/:file'),
    __param(0, Param('category')),
    __param(1, Param('year')),
    __param(2, Param('month')),
    __param(3, Param('file')),
    __param(4, Res()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, Object]),
    __metadata("design:returntype", Promise)
], StorageController.prototype, "serveLocalUpload", null);
StorageController = __decorate([
    UseGuards(JwtAuthGuard),
    Controller('uploads'),
    __metadata("design:paramtypes", [StorageService, PrismaService])
], StorageController);
export { StorageController };
//# sourceMappingURL=storage.controller.js.map