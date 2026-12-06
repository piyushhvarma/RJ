import { BadRequestException, Controller, Post, Get, Body, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { TelemetryService, TelemetryEvent } from './telemetry.service.js';
import { CurrentUser, type AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';

@UseGuards(JwtAuthGuard)
@Controller('audit/telemetry')
export class TelemetryController {
  constructor(private readonly telemetry: TelemetryService) {}

  @Post()
  async ingestEvents(@Body() body: { events: TelemetryEvent[] }, @Req() req: Request, @CurrentUser() actor: AuthenticatedUser) {
    const ip = req.ip || req.socket.remoteAddress;
    const ua = req.headers['user-agent'];
    const events = Array.isArray(body?.events) ? body.events : [];
    if (!events.length || events.length > 20 || events.some(ev =>
      !ev || typeof ev.pageUrl !== 'string' || ev.pageUrl.length > 512 ||
      !['SEARCH', 'SCROLL', 'CLICK', 'PAGE_VIEW', 'FILTER', 'DRAFT_AUTOSAVE'].includes(ev.eventType) ||
      !ev.details || typeof ev.details !== 'object' || Array.isArray(ev.details) ||
      JSON.stringify(ev.details).length > 2048)) {
      throw new BadRequestException('Invalid telemetry batch');
    }
    return this.telemetry.recordEvents(events, actor.id, ip, ua);
  }

  @Get('live')
  async getLiveFeed(@Query('limit') limit?: string, @Query('type') type?: string) {
    const lim = limit ? parseInt(limit, 10) : 100;
    return this.telemetry.getRecentEvents(lim, type);
  }
}
