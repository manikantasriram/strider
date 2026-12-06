// Launch settings. Everything a launch needs to change lives in this one file.
// Each value can also be set as a Vercel environment variable (same name) without editing code.

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://striderwm.vercel.app';

export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'strider.support@gmail.com';

/**
 * Lemon Squeezy checkout link for the Strider licence.
 * Leave empty and every Buy button shows "Coming soon".
 * Paste the product's "Share" link here, e.g. https://YOURSTORE.lemonsqueezy.com/buy/xxxxxxxx-xxxx-...
 */
export const CHECKOUT_URL = process.env.NEXT_PUBLIC_CHECKOUT_URL || '';

/** Microsoft Store page, e.g. https://apps.microsoft.com/detail/9XXXXXXXXXXX. Empty = "Coming soon". */
export const STORE_URL = process.env.NEXT_PUBLIC_STORE_URL || '';

/** Direct download of the NSIS installer (e.g. a GitHub release asset). Empty = "Coming soon". */
export const DOWNLOAD_URL = process.env.NEXT_PUBLIC_DOWNLOAD_URL || '';

/** The 30-second product video (an .mp4 in public/media). Empty = a placeholder pointing to the live demo. */
export const VIDEO_SRC = process.env.NEXT_PUBLIC_VIDEO_SRC || '';
export const VIDEO_POSTER = process.env.NEXT_PUBLIC_VIDEO_POSTER || '';

export const PRICE = 19;
export const LAUNCH_PRICE = 12;
export const LAUNCH_BUYERS = 500;
/** Last day of the launch price (inclusive, ISO date). After this day the site shows the full price. */
export const LAUNCH_ENDS = process.env.NEXT_PUBLIC_LAUNCH_ENDS || '2026-12-24';
export const TRIAL_DAYS = 14;
export const DEVICES_PER_LICENCE = 2;

export const AUTHOR = 'Manikanta Sriram';
export const AUTHOR_URL = 'https://manikantasriram.vercel.app/';
export const REPO_URL = 'https://github.com/manikantasriram/strider';

export const TAGLINE = 'All your windows side by side. Nothing ever shrinks.';
export const DESCRIPTION =
  'Strider is a scrolling window manager for Windows 10 and 11. Your windows sit side by side on one endless strip, each at a useful size, and you glide along it with the keyboard, mouse wheel or touchpad.';
