// Launch settings. Everything a launch needs to change lives in this one file.
// Each value can also be set as a Vercel environment variable (same name) without editing code.

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://striderwm.vercel.app';

export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'strider.support@gmail.com';

// Match the desktop product and preserve the licence return page.
// An empty override pauses sales. Sandbox links only work outside production.
const liveCheckout = 'https://checkout.dodopayments.com/buy/pdt_0NtYUZ44jYkBJ6uHroCaf?quantity=1&redirect_url=https%3A%2F%2Fstriderwm.vercel.app%2Fthanks%2F';
const override = process.env.NEXT_PUBLIC_CHECKOUT_URL;
export const CHECKOUT_URL =
  process.env.NODE_ENV === 'production' && override?.startsWith('https://test.checkout.dodopayments.com/')
    ? liveCheckout
    : override ?? liveCheckout;

/**
 * The company that sells the licence for you (the merchant of record), e.g. 'Dodo Payments'.
 * Shown on the pricing section, privacy policy and terms. Empty = "our payment provider".
 */
export const PAYMENT_PROVIDER = process.env.NEXT_PUBLIC_PAYMENT_PROVIDER || 'Dodo Payments';
export const PROVIDER = PAYMENT_PROVIDER || 'our payment provider';
export const PROVIDER_START = PAYMENT_PROVIDER || 'Our payment provider';

/** Direct download of the NSIS installer for Windows x64. */
export const APP_VERSION = '2.0.5';
export const DOWNLOAD_URL = process.env.NEXT_PUBLIC_DOWNLOAD_URL || `/downloads/Strider_${APP_VERSION}_x64-setup.exe`;

/** The 30-second product video (an .mp4 in public/media). Empty = a placeholder pointing to the live demo. */
export const VIDEO_SRC = process.env.NEXT_PUBLIC_VIDEO_SRC || '';
export const VIDEO_POSTER = process.env.NEXT_PUBLIC_VIDEO_POSTER || '';

export const PRICE = 19;
export const LAUNCH_PRICE = 12;
export const LAUNCH_BUYERS = 500;
/** Last day of the launch price (inclusive, ISO date). After this day the site shows the full price. */
export const LAUNCH_ENDS = process.env.NEXT_PUBLIC_LAUNCH_ENDS || '2026-12-21';
export const TRIAL_DAYS = 14;

export const AUTHOR = 'Manikanta Sriram';
export const AUTHOR_URL = 'https://manikantasriram.vercel.app/';
export const REPO_URL = 'https://github.com/manikantasriram/strider';

export const TAGLINE = 'All your windows side by side. Nothing ever shrinks.';
export const DESCRIPTION =
  'Strider is a scrolling and tiling window manager for Windows 10 and 11. Arrange windows in a horizontal strip, Bento Grid or custom zones. Try every feature free for 14 days.';
