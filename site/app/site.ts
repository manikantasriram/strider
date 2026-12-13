// Launch settings. Everything a launch needs to change lives in this one file.
// Each value can also be set as a Vercel environment variable (same name) without editing code.

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://striderwm.vercel.app';

export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'strider.support@gmail.com';

// Only enable after Partner Center shows the listing as published.
export const APP_VERSION = '1.0.0';
const product = process.env.NEXT_PUBLIC_MICROSOFT_STORE_ID?.trim().toUpperCase();
export const STORE_URL = process.env.NEXT_PUBLIC_STORE_LIVE === 'true' && product && /^[A-Z0-9]{12}$/.test(product)
  ? 'https://apps.microsoft.com/detail/' + product
  : '';
export const STORE_LABEL = STORE_URL ? 'Get it from Microsoft Store' : 'Microsoft Store launch';
export const STORE_STATUS = STORE_URL ? 'Available on Microsoft Store' : 'Coming to Microsoft Store';
export const PRICE = 12;

/** The 30-second product video (an .mp4 in public/media). Empty = a placeholder pointing to the live demo. */
export const VIDEO_SRC = process.env.NEXT_PUBLIC_VIDEO_SRC || '';
export const VIDEO_POSTER = process.env.NEXT_PUBLIC_VIDEO_POSTER || '';

export const AUTHOR = 'Manikanta Sriram';
export const AUTHOR_URL = 'https://manikantasriram.vercel.app/';
export const REPO_URL = 'https://github.com/manikantasriram/strider';

export const TAGLINE = 'One screen. More room.';
export const DESCRIPTION =
  'Strider is a scrolling window manager for Windows 10 and 11. Pair apps, automate saved layouts and restore workspaces when you reconnect a display.';
