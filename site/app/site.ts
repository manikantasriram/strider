// Everything a release needs to change on the site lives in this file.

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://striderwm.vercel.app';
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'strider.support@gmail.com';

export const APP_VERSION = '1.1.1';
export const INSTALLER_NAME = `Strider_${APP_VERSION}_x64-setup.exe`;
export const REPO_URL = 'https://github.com/manikantasriram/strider';
export const DOWNLOAD_URL = `${REPO_URL}/releases/download/v${APP_VERSION}/${INSTALLER_NAME}`;
// Set from the finished installer; scripts/verify-release.mjs checks both.
export const INSTALLER_SHA256: string = 'ce365118cfa1f336d2a01648e49f37b2c0782f1cc0fd29379365d5983a3aece7';
export const INSTALLER_SIZE: string = '4.5 MB';

export const AUTHOR = 'Manikanta Sriram';
export const AUTHOR_URL = 'https://manikantasriram.vercel.app/';
export const COFFEE_URL = 'https://buymeacoffee.com/manikantasriram';

export const TITLE = 'Strider: a scrolling window manager for Windows 11 and 10';
export const DESCRIPTION =
  'Strider puts your windows side by side on one long strip, so opening another app never shrinks the rest. Free, open source, for Windows 10 and 11.';
