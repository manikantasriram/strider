import type { MetadataRoute } from 'next';
import { landingPages } from './landing-pages';
import { SITE_URL } from './site';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ['', 'about', 'engineering', 'install', 'guide', 'shortcuts', 'support', 'release-notes', 'privacy', 'terms', ...Object.keys(landingPages)];
  return pages.map(path => ({ url: new URL(path ? `/${path}/` : '/', SITE_URL).toString() }));
}
