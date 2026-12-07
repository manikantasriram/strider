'use client';

import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';

/** Removes the query string, so a licence key in the thank-you page's address never leaves the browser. */
function withoutQuery<T extends { url: string }>(event: T): T {
  const url = new URL(event.url);
  url.search = '';
  return { ...event, url: url.toString() };
}

/**
 * Vercel Web Analytics (cookieless page views) and Speed Insights (real-world
 * loading speed). Both send addresses without their query string.
 */
export function SiteAnalytics() {
  return (
    <>
      <Analytics beforeSend={(event: BeforeSendEvent) => withoutQuery(event)} />
      <SpeedInsights beforeSend={(event) => withoutQuery(event)} />
    </>
  );
}
