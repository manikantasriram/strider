// Everything a release needs to change on the site lives in this file.

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://striderwm.vercel.app';
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'strider.support@gmail.com';

export const APP_VERSION = '1.1.0';
export const INSTALLER_NAME = `Strider_${APP_VERSION}_x64-setup.exe`;
export const REPO_URL = 'https://github.com/manikantasriram/strider';
export const DOWNLOAD_URL = `${REPO_URL}/releases/download/v${APP_VERSION}/${INSTALLER_NAME}`;
// Set from the finished installer; scripts/verify-release.mjs checks both.
export const INSTALLER_SHA256: string = '5ee0e45376170a11b4fcbed2b56638b8c60651b44424f6bd838548b9c8dc6f8e';
export const INSTALLER_SIZE: string = '4.5 MB';

export const AUTHOR = 'Manikanta Sriram';
export const AUTHOR_URL = 'https://manikantasriram.vercel.app/';
export const COFFEE_URL = 'https://buymeacoffee.com/manikantasriram';

export const TITLE = 'Strider: a scrolling window manager for Windows 11 and 10';
export const DESCRIPTION =
  'Strider puts your windows side by side on one long strip, so opening another app never shrinks the rest. Free, open source, for Windows 10 and 11.';
