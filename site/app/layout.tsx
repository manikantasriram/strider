import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { Analytics } from './components/Analytics';
import { AUTHOR, AUTHOR_URL, DESCRIPTION, SITE_URL, TITLE } from './site';
import './globals.css';

// The app's two typefaces, one per theme. Only the one in use is downloaded.
const light = localFont({ src: '../node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2', weight: '400 900', variable: '--light-font', preload: false });
const dark = localFont({ src: '../node_modules/@fontsource-variable/ibm-plex-sans/files/ibm-plex-sans-latin-wght-normal.woff2', weight: '100 700', variable: '--dark-font', preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: '%s | Strider' },
  description: DESCRIPTION,
  applicationName: 'Strider',
  verification: { google: process.env.NEXT_PUBLIC_GSC_VERIFICATION || 'fUTZGYZEQnm_M990WsXkmx_NhukeEbEzxTjY2Hjwcmk' },
  authors: [{ name: AUTHOR, url: AUTHOR_URL }],
  creator: AUTHOR,
  alternates: { canonical: '/' },
  openGraph: { type: 'website', siteName: 'Strider', title: TITLE, description: DESCRIPTION, locale: 'en_US' },
  twitter: { card: 'summary_large_image' },
  category: 'technology',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#2463eb' },
    { media: '(prefers-color-scheme: dark)', color: '#111317' },
  ],
  colorScheme: 'light dark',
};

// Runs before the first paint: the saved choice, else the system setting.
const setTheme = `(function(){var t;try{t=localStorage.getItem('theme')}catch(e){}if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" className={`${light.variable} ${dark.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: setTheme }} /></head>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
