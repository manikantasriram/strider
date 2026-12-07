'use client';

import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next';

/**
 * Vercel Web Analytics with every query string removed before a page view
 * is sent, so a licence key in the thank-you page's address can never reach
 * the analytics service.
 */
export function SiteAnalytics() {
  return (
    <Analytics
      beforeSend={(event: BeforeSendEvent) => {
        const url = new URL(event.url);
        url.search = '';
        return { ...event, url: url.toString() };
      }}
    />
  );
}
