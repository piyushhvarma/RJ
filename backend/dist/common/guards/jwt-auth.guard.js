var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, UnauthorizedException, ServiceUnavailableException, } from '@nestjs/common';
import { getActiveBook } from '../../prisma/book-context.js';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service.js';
let JwtAuthGuard = class JwtAuthGuard {
    jwtService;
    prisma;
    constructor(jwtService, prisma) {
        this.jwtService = jwtService;
        this.prisma = prisma;
    }
    async canActivate(context) {
        const request = context.switchToHttp().getRequest();
        const authHeader = request.headers['authorization'];
        const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
        if (!token)
            throw new UnauthorizedException('Authentication required');
        try {
            const payload = await this.jwtService.verifyAsync(token, { algorithms: ['HS256'] });
            if (payload.book !== getActiveBook() || typeof payload.sub !== 'string') {
                throw new UnauthorizedException();
            }
            const owner = await this.prisma.user.findUnique({
                where: { id: payload.sub },
                select: { id: true, employeeCode: true, active: true, role: true },
            });
            if (!owner?.active || owner.role !== 'OWNER' || payload.role !== 'OWNER') {
                throw new UnauthorizedException('Owner access required');
            }
            request.user = { id: owner.id, employeeCode: owner.employeeCode, role: owner.role };
            return true;
        }
        catch (error) {
            if (error instanceof ServiceUnavailableException)
                throw error;
            throw new UnauthorizedException('Invalid or expired session');
        }
    }
};
JwtAuthGuard = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [JwtService,
        PrismaService])
], JwtAuthGuard);
export { JwtAuthGuard };
//# sourceMappingURL=jwt-auth.guard.js.map