import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { getActiveBook } from '../prisma/book-context.js';
import { PrismaService } from '../prisma/prisma.service.js';
import * as fs from 'node:fs';
import * as path from 'node:path';

export interface TelemetryEvent {
  id?: string;
  timestamp: string;
  eventType: 'SEARCH' | 'SCROLL' | 'CLICK' | 'PAGE_VIEW' | 'FILTER' | 'DRAFT_AUTOSAVE';
  pageUrl: string;
  userId?: string;
  userEmail?: string;
  book?: string;
  details: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class TelemetryService {
  private readonly logger = new Logger(TelemetryService.name);
  constructor(private readonly prisma: PrismaService) {}
  private readonly recentEvents: TelemetryEvent[] = [];
  private readonly MAX_RECENT = 1000;


  /**
   * High-throughput recording of user interactions (search, scroll, clicks).
   */
  async recordEvents(events: TelemetryEvent[], userId: string, ipAddress?: string, userAgent?: string) {
    const today = new Date().toISOString().slice(0, 10);
    const book = getActiveBook();
    const directory = path.join(path.dirname(this.prisma.getStorageInfo()[book].path), 'telemetry');
    const logFilePath = path.join(directory, 'telemetry_' + today + '.jsonl');
    const enriched = events.map(ev => ({
      id: randomUUID(), timestamp: new Date().toISOString(), book, userId, ipAddress, userAgent,
      pageUrl: ev.pageUrl.split(/[?#]/, 1)[0], eventType: ev.eventType,
      details: Object.fromEntries(Object.entries(ev.details).filter(([key, value]) =>
        (['queryLength', 'resultsCount', 'depthPct'].includes(key) && Number.isFinite(value)) ||
        (['element', 'target'].includes(key) && typeof value === 'string' && /^[A-Z]{1,16}$/.test(value)))),
    }));

    // 1. Maintain in-memory circular buffer for instant real-time inspection
    for (const ev of enriched) {
      this.recentEvents.push(ev);
      if (this.recentEvents.length > this.MAX_RECENT) {
        this.recentEvents.shift();
      }
    }

    // 2. Append directly to rolling JSONL file
    const lines = enriched.map((ev) => JSON.stringify(ev)).join('\n') + '\n';
    try {
      await fs.promises.mkdir(directory, { recursive: true });
      await fs.promises.appendFile(logFilePath, lines, 'utf8');
    } catch (err) {
      this.logger.error(`Failed to write telemetry log: ${(err as Error).message}`);
    }

    return { recorded: enriched.length };
  }

  getRecentEvents(limit = 100, eventType?: string): TelemetryEvent[] {
    let list = this.recentEvents.filter(ev => ev.book === getActiveBook());
    if (eventType) {
      list = list.filter((e) => e.eventType === eventType);
    }
    return list.slice(-(Number.isFinite(limit) ? Math.max(1, Math.min(limit, this.MAX_RECENT)) : 100)).reverse();
  }
}
