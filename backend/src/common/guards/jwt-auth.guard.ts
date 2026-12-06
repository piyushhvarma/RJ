import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { getActiveBook } from '../../prisma/book-context.js';
import { JwtService } from '@nestjs/jwt';

import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader: string | undefined = request.headers['authorization'];

    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    if (!token) throw new UnauthorizedException('Authentication required');

    try {
      // Every privileged mutation in this app writes an AuditLog row keyed
      // to request.user.id, so a forged/expired token must never reach a
      // handler (§85 — authorization is enforced server-side, not by the UI).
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
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new UnauthorizedException('Invalid or expired session');
    }
  }
}
