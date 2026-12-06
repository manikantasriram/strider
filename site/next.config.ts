import type { NextConfig } from 'next';

// Static export: plain HTML/CSS plus the small demo script, served from Vercel's CDN.
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
};

export default nextConfig;
