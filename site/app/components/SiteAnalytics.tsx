'use client';

import { useEffect } from 'react';
import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { track } from '@vercel/analytics';
import { CHECKOUT_URL, DOWNLOAD_URL } from '../site';

function withoutQuery<T extends { url: string }>(event: T): T {
  const url = new URL(event.url);
  url.search = '';
  url.hash = '';
  return { ...event, url: url.toString() };
}

// Optional for projects with custom events enabled. Never send URLs or user input.
function event(name: 'checkout_click' | 'demo_interaction' | 'trial_download_click') {
  if (process.env.NEXT_PUBLIC_ANALYTICS_EVENTS === '1') {
    try { track(name); } catch { /* Analytics must never block the download. */ }
  }
}

export function SiteAnalytics() {
  useEffect(() => {
    let tried = false;
    function click(e: MouseEvent) {
      if (!(e.target instanceof Element) || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (!tried && e.target.closest('#play button, #demo button')) {
        event('demo_interaction');
        tried = true;
      }
      const link = e.target.closest('a');
      if (!link) return;
      const href = link.getAttribute('href');
      if (href === DOWNLOAD_URL) event('trial_download_click');
      if (CHECKOUT_URL && href === CHECKOUT_URL) event('checkout_click');
    }
    document.addEventListener('click', click);
    return () => { document.removeEventListener('click', click); };
  }, []);
  return <>
    <Analytics beforeSend={(e: BeforeSendEvent) => withoutQuery(e)} />
    <SpeedInsights beforeSend={e => withoutQuery(e)} />
  </>;
}
