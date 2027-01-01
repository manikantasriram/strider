'use client';

import { Analytics as Visits } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';

// Page addresses only: no query strings, no section names, no custom events.
function bare<T extends { url: string }>(event: T): T {
  const url = new URL(event.url);
  return { ...event, url: url.origin + url.pathname };
}

export function Analytics() {
  return <>
    <Visits beforeSend={bare} />
    <SpeedInsights beforeSend={bare} />
  </>;
}
