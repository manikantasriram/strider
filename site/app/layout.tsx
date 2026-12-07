import type { Metadata, Viewport } from 'next';
import { Archivo } from 'next/font/google';
import { SiteAnalytics } from './components/SiteAnalytics';
import { ANALYTICS, DESCRIPTION, SITE_URL } from './site';
import './globals.css';

// Self-hosted at build time (visitors never contact Google). The width axis gives the extra-wide headlines.
const archivo = Archivo({ subsets: ['latin'], display: 'swap', variable: '--font-archivo', axes: ['wdth'] });

const title = 'Strider: a scrolling window manager for Windows';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: title, template: '%s | Strider' },
  description: DESCRIPTION,
  applicationName: 'Strider',
  authors: [{ name: 'Manikanta Sriram', url: 'https://manikantasriram.vercel.app/' }],
  keywords: [
    'scrolling window manager',
    'window manager for windows',
    'tiling window manager windows 11',
    'paperwm for windows',
    'niri for windows',
    'fancyzones alternative',
    'window tiling',
    'windows productivity',
  ],
  alternates: { canonical: '/' },
  openGraph: { type: 'website', url: '/', siteName: 'Strider', title, description: DESCRIPTION, locale: 'en_US' },
  twitter: { card: 'summary_large_image', title, description: DESCRIPTION },
  robots: { index: true, follow: true },
  category: 'technology',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#eef1f6' },
    { media: '(prefers-color-scheme: dark)', color: '#0f1727' },
  ],
  colorScheme: 'light dark',
};

// Runs before first paint: the saved choice, else the system setting.
const themeScript = `(function(){try{var d=document.documentElement;var t=localStorage.getItem('theme');if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}d.setAttribute('data-theme',t)}catch(e){}})()`;

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Strider',
  operatingSystem: 'Windows 10, Windows 11',
  applicationCategory: 'UtilitiesApplication',
  description: DESCRIPTION,
  url: SITE_URL,
  offers: { '@type': 'Offer', price: '19.00', priceCurrency: 'USD' },
  author: { '@type': 'Person', name: 'Manikanta Sriram', url: 'https://manikantasriram.vercel.app/' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" className={archivo.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        {children}
        {/* Vercel Web Analytics: cookieless page-view counts; no personal data */}
        {ANALYTICS && <SiteAnalytics />}
      </body>
    </html>
  );
}
