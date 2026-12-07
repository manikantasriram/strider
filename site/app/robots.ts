import type { MetadataRoute } from 'next';
import { SITE_URL } from './site';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: ['*', 'Googlebot', 'Bingbot', 'GPTBot', 'ClaudeBot', 'Google-Extended', 'PerplexityBot'], allow: '/' },
    sitemap: new URL('/sitemap.xml', SITE_URL).toString(),
  };
}
