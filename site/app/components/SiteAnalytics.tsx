'use client';

import { useEffect } from 'react';
import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { track } from '@vercel/analytics';
import { DOWNLOAD_URL, CHECKOUT_URL } from '../site';

function withoutQuery<T extends { url: string }>(event: T): T {
  const url = new URL(event.url);
  url.search = '';
  url.hash = '';
  return { ...event, url: url.toString() };
}

// Optional for projects with custom events enabled. Never send URLs or user input.
function event(name: 'download_click' | 'checkout_click' | 'demo_interaction') {
  if (process.env.NEXT_PUBLIC_ANALYTICS_EVENTS === '1') {
    try { track(name); } catch { /* Analytics must never block the download. */ }
  }
}

export function SiteAnalytics() {
  useEffect(() => {
    let timer: number | undefined, tried = false;
    function click(e: MouseEvent) {
      if (!(e.target instanceof Element) || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (!tried && e.target.closest('#play button, #demo button')) {
        event('demo_interaction');
        tried = true;
      }
      const link = e.target.closest('a');
      if (!link) return;
      const href = link.getAttribute('href');
      if (CHECKOUT_URL && href === CHECKOUT_URL) event('checkout_click');
      if (!DOWNLOAD_URL || href !== DOWNLOAD_URL) return;
      event('download_click');
      // Keep the native anchor and file download. A page visit is an intent signal,
      // not a confirmed install. Do not disturb licence keys or external downloads.
      if (link.origin !== location.origin || link.target || /^\/(install|thanks)(\/|$)/.test(location.pathname)) return;
      link.download = '';
      const current = location.href;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (current === location.href) window.location.assign('/install/');
      }, 750);
    }
    document.addEventListener('click', click);
    return () => { document.removeEventListener('click', click); clearTimeout(timer); };
  }, []);
  return <>
    <Analytics beforeSend={(e: BeforeSendEvent) => withoutQuery(e)} />
    <SpeedInsights beforeSend={e => withoutQuery(e)} />
  </>;
}
