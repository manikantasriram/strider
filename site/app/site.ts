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

// Enable only after the tested 1.0 installer is attached to this live Dodo product.
export const CHECKOUT_URL = resolveCheckoutUrl(process.env.NEXT_PUBLIC_DODO_SALES_LIVE, SITE_URL);
export const PURCHASE_URL = CHECKOUT_URL || '/install/';

/** The 30-second product video (an .mp4 in public/media). Empty = a placeholder pointing to the live demo. */
export const VIDEO_SRC = process.env.NEXT_PUBLIC_VIDEO_SRC || '';
export const VIDEO_POSTER = process.env.NEXT_PUBLIC_VIDEO_POSTER || '';

export const AUTHOR = 'Manikanta Sriram';
export const AUTHOR_URL = 'https://manikantasriram.vercel.app/';
export const REPO_URL = 'https://github.com/manikantasriram/strider';

export const TAGLINE = 'One screen. More room.';
export const DESCRIPTION =
  'Strider is a scrolling window manager for Windows 10 and 11. Pair apps, automate saved layouts and restore workspaces when you reconnect a display.';
