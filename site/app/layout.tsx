import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Outfit } from 'next/font/google';
import { SiteAnalytics } from './components/SiteAnalytics';
import HashScroll from './components/HashScroll';
import { ANALYTICS, DESCRIPTION, SITE_URL } from './site';
import './globals.css';

// Both fonts are self-hosted at build time, so visitors never contact Google.
// Outfit: a clean geometric sans for everything. JetBrains Mono: keys and code only.
const outfit = Outfit({ subsets: ['latin'], display: 'swap', variable: '--font-sans' });
const mono = JetBrains_Mono({ subsets: ['latin'], display: 'swap', variable: '--font-mono', weight: ['400', '500'] });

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
    { media: '(prefers-color-scheme: light)', color: '#f5f6f8' },
    { media: '(prefers-color-scheme: dark)', color: '#0b0d12' },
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
    <html lang="en" data-theme="dark" className={`${outfit.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        {children}
        <HashScroll />
        {/* Vercel Web Analytics and Speed Insights: cookieless, no personal data, no query strings */}
        {ANALYTICS && <SiteAnalytics />}
      </body>
    </html>
  );
}
