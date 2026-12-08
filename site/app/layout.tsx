import type { Metadata, Viewport } from 'next';
import { DM_Sans, JetBrains_Mono } from 'next/font/google';
import HashScroll from './components/HashScroll';
import { SiteAnalytics } from './components/SiteAnalytics';
import { DESCRIPTION, SITE_URL } from './site';
import './globals.css';
import './responsive.css';
import './launch.css';

// Both fonts are self-hosted at build time, so visitors never contact Google.
// DM Sans for interface text. JetBrains Mono: keys and code only.
const dmSans = DM_Sans({ subsets: ['latin'], display: 'swap', variable: '--font-sans' });
const mono = JetBrains_Mono({ subsets: ['latin'], display: 'swap', variable: '--font-mono', weight: ['400', '500'] });

const title = 'Strider | Scrolling Window Manager for Windows 10 and 11';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: title, template: '%s | Strider' },
  description: DESCRIPTION,
  applicationName: 'Strider',
  verification: { google: process.env.NEXT_PUBLIC_GSC_VERIFICATION || "fUTZGYZEQnm_M990WsXkmx_NhukeEbEzxTjY2Hjwcmk" },
  authors: [{ name: 'Manikanta Sriram', url: 'https://manikantasriram.vercel.app/' }],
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" className={`${dmSans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        {children}
        <HashScroll />
        <SiteAnalytics />
      </body>
    </html>
  );
}
