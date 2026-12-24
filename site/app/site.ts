// Launch settings. Everything a launch needs to change lives in this one file.
// Each value can also be set as a Vercel environment variable (same name) without editing code.

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://striderwm.vercel.app';

export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'strider.support@gmail.com';

export const APP_VERSION = '1.0.0';
export const PRICE = 0;
export const PAYMENT_PROVIDER = 'None — free and open source';
export function resolveCheckoutUrl(_enabled: string | undefined, _siteUrl: string) {
  // Checkout is permanently disabled in the free and open-source edition.
  return '';
}

// The published download is a legacy trial installer. A locally tested replacement is not yet published or checksum-verified online.
export const DOWNLOAD_URL = '/windows/Strider_1.0.0_x64-setup.exe';
export const INSTALLER_SHA256 = '196af824cf54212e80915df519d3a178a214377c26091bdf7d92272ae22a5ac3';
export const CHECKOUT_URL = '';
export const PURCHASE_URL = '/install/';

/** The 30-second product video (an .mp4 in public/media). Empty = a placeholder pointing to the live demo. */
export const VIDEO_SRC = process.env.NEXT_PUBLIC_VIDEO_SRC || '';
export const VIDEO_POSTER = process.env.NEXT_PUBLIC_VIDEO_POSTER || '';

export const AUTHOR = 'Manikanta Sriram';
export const AUTHOR_URL = 'https://manikantasriram.vercel.app/';
export const REPO_URL = 'https://github.com/manikantasriram/strider';

export const TAGLINE = 'One screen. More room.';
export const DESCRIPTION =
  'Strider is a keyboard-first scrolling window manager for Windows 10 and 11 by Manikanta Sriram. Arrange windows with Quick Pair and Bento Grid, navigate with CapsLock shortcuts, and move windows between displays. The free MIT-licensed edition passed local dual-monitor tests but is not yet publicly released; the published installer remains a legacy trial build.';
