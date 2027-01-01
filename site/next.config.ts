import type { NextConfig } from 'next';
import { INSTALLER_SHA256 } from './app/site';

// Never publish a page that offers the installer without its checksum.
if (process.env.VERCEL && !/^[a-f0-9]{64}$/.test(INSTALLER_SHA256)) {
  throw new Error('Set INSTALLER_SHA256 in app/site.ts to the released installer’s SHA-256.');
}

// Static export: plain HTML/CSS plus the small demo script, served from Vercel's CDN.
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
};

export default nextConfig;
