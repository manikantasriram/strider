import type { MetadataRoute } from 'next';
import { ARTICLES } from './articles';
import { SITE_URL } from './site';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ['install', 'guide', 'shortcuts', 'release-notes', 'about', 'engineering', 'support', 'privacy', 'terms', ...Object.keys(ARTICLES)];
  return [`${SITE_URL}/`, ...pages.map(path => `${SITE_URL}/${path}/`)].map(url => ({ url }));
}
