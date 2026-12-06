'use client';

import { getSession, getActiveBook } from '@/lib/auth/session';
import { API_BASE_URL } from '@/lib/api/client';

export interface TelemetryPayload {
  eventType: 'SEARCH' | 'SCROLL' | 'CLICK' | 'PAGE_VIEW' | 'FILTER' | 'DRAFT_AUTOSAVE';
  pageUrl: string;
  details: Record<string, any>;
  timestamp?: string;
}

class TelemetryTracker {
  private queue: TelemetryPayload[] = [];
  private flushTimer: NodeJS.Timeout | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      // Flush before unload
      window.addEventListener('beforeunload', () => this.flushImmediate());

      // Auto-flush every 2 seconds
      this.flushTimer = setInterval(() => {
        if (this.queue.length > 0) {
          this.flushImmediate();
        }
      }, 2000);
    }
  }

  track(eventType: TelemetryPayload['eventType'], details: Record<string, any>) {
    if (typeof window === 'undefined' || !getSession()) return;

    this.queue.push({
      eventType,
      pageUrl: window.location.pathname,
      details,
      timestamp: new Date().toISOString(),
    });

    if (this.queue.length >= 20) {
      this.flushImmediate();
    }
  }

  trackSearch(query: string, resultsCount?: number) {
    if (!query || query.trim().length === 0) return;
    this.track('SEARCH', { queryLength: query.trim().length, resultsCount });
  }

  trackScroll(scrolledDepthPercent: number, targetElement?: string) {
    this.track('SCROLL', { depthPct: Math.round(scrolledDepthPercent), target: targetElement });
  }

  trackClick(elementName: string, meta?: Record<string, any>) {
    this.track('CLICK', { element: elementName, ...meta });
  }

  private flushImmediate() {
    if (this.queue.length === 0) return;
    const batch = [...this.queue];
    this.queue = [];

    if (!getSession()) return;
    void fetch(API_BASE_URL + '/audit/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-book': getActiveBook() },
      body: JSON.stringify({ events: batch }),
      keepalive: true,
    }).catch(() => {});
  }
}

export const telemetry = new TelemetryTracker();
