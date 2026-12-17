// Launch settings. Everything a launch needs to change lives in this one file.
// Each value can also be set as a Vercel environment variable (same name) without editing code.

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://striderwm.vercel.app';

export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'strider.support@gmail.com';

export const APP_VERSION = '1.0.0';
export const PRICE = 12;
export const PAYMENT_PROVIDER = 'Dodo Payments';
const STRIDER_PRODUCT = 'pdt_0NtYUZ44jYkBJ6uHroCaf';

export function resolveCheckoutUrl(enabled: string | undefined, siteUrl: string) {
  if (enabled !== 'true') return '';
  const checkout = new URL('/buy/' + STRIDER_PRODUCT, 'https://checkout.dodopayments.com');
  checkout.searchParams.set('quantity', '1');
  checkout.searchParams.set('redirect_url', new URL('/thanks/', siteUrl).href);
  return checkout.href;
}

// The static download and checkout are independent. Disable checkout explicitly for maintenance.
export const DOWNLOAD_URL = '/windows/Strider_1.0.0_x64-setup.exe';
export const INSTALLER_SHA256 = '9d315ae13a42b59212497c0e9deaf08c402e09e1718d2c421952fbe065dbcc34';
export const CHECKOUT_URL = resolveCheckoutUrl(process.env.NEXT_PUBLIC_DODO_SALES_LIVE ?? "true", SITE_URL);
export const PURCHASE_URL = CHECKOUT_URL || '/install/';

/** The 30-second product video (an .mp4 in public/media). Empty = a placeholder pointing to the live demo. */
export const VIDEO_SRC = process.env.NEXT_PUBLIC_VIDEO_SRC || '';
export const VIDEO_POSTER = process.env.NEXT_PUBLIC_VIDEO_POSTER || '';

export const AUTHOR = 'Manikanta Sriram';
export const AUTHOR_URL = 'https://manikantasriram.vercel.app/';
export const REPO_URL = 'https://github.com/manikantasriram/strider';

export const TAGLINE = 'One screen. More room.';
export const DESCRIPTION =
  'Arrange apps on a scrolling desktop for Windows 10 and 11. Split your screen, save window layouts and switch with shortcuts. Try Strider free for 7 days.';
