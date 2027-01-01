import ThemeToggle from './ThemeToggle';
import MobileNavigation from './MobileNavigation';
import ScrollShadow from './ScrollShadow';
import { ArrowUpRight } from 'lucide-react';
import { REPO_URL, AUTHOR, AUTHOR_URL, COFFEE_URL, DOWNLOAD_URL, SUPPORT_EMAIL } from '../site';

export function Logo() {
  return (
    <svg viewBox="0 0 1024 1024" aria-hidden>
      <rect width="1024" height="1024" rx="224" fill="#1d2b44" />
      <rect x="96" y="272" width="176" height="480" rx="48" fill="#5d7396" />
      <rect x="336" y="176" width="352" height="672" rx="64" fill="#5b9bff" />
      <rect x="752" y="272" width="176" height="480" rx="48" fill="#5d7396" />
    </svg>
  );
}

export function Download({ children = 'Download for Windows' }: { children?: React.ReactNode }) {
  return <a className="btn btn-primary" href={DOWNLOAD_URL}>{children} <ArrowUpRight aria-hidden /></a>;
}

const NAV = [
  ['Demo', '/#demo'],
  ['Shortcuts', '/#keys'],
  ['Layouts', '/#layouts'],
  ['Features', '/#features'],
  ['FAQ', '/#faq'],
  ['Guide', '/guide/'],
] as const;

function NavLinks() {
  return NAV.map(([label, href]) => <a href={href} key={href}>{label}</a>);
}

export function Header() {
  return (
    <header className="top" id="top">
      <ScrollShadow />
      <div className="wrap top-in">
        <a href="/" className="brand" aria-label="Strider home">
          <Logo />
          Strider
        </a>
        <nav className="nav" aria-label="Main">
          <NavLinks />
        </nav>
        <div className="top-actions">
          <ThemeToggle />
          <a className="btn btn-primary btn-small" href={REPO_URL}>
            <span className="nav-buy-full">Source code</span>
            <span className="nav-buy-mobile">GitHub</span>
          </a>
          <MobileNavigation links={NAV} />
        </div>
      </div>
    </header>
  );
}

const FOOT: { title: string; links: [string, string][] }[] = [
  {
    title: 'Product',
    links: [
      ['Install Strider', '/install/'],
      ['Features', '/#features'],
      ['What’s new', '/release-notes/'],
    ],
  },
  {
    title: 'Help',
    links: [
      ['User guide', '/guide/'],
      ['Keyboard shortcuts', '/shortcuts/'],
      ['Support', '/support/'],
      ['Uninstall', '/support/#uninstall'],
    ],
  },
  {
    title: 'Company',
    links: [
      ['About Strider & creator', '/about/'],
      ['Engineering', '/engineering/'],
      ['Support the creator', COFFEE_URL],
      ['Privacy policy', '/privacy/'],
      ['MIT license', '/terms/'],
    ],
  },
];

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="foot-grid">
          <div className="foot-brand">
            <a href="/" className="brand" aria-label="Strider home">
              <Logo />
              Strider
            </a>
            <p>Strider is a scrolling window manager for Windows 10 and 11, with keyboard navigation, flexible layouts, and nine workspaces on every display.</p><p>Created by <a href={AUTHOR_URL}>{AUTHOR}</a>. <a href="/about/">Meet the creator</a>. <a href={COFFEE_URL} target="_blank" rel="noopener noreferrer">Buy me a coffee</a>.</p>
          </div>
          {FOOT.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h2>{col.title}</h2>
              <ul>
                {col.links.map(([label, href]) => (
                  <li key={href}>
                    {/* Plain links: the browser loads each page itself (and scrolls to a
                        section), so a click always lands, even on a tab opened before a deploy. */}
                    <a href={href}>{label}</a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="foot-base">
          <span>
            © 2026–2027 <a href={AUTHOR_URL}>{AUTHOR}</a>. Strider is not affiliated with Microsoft.
          </span>
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
        </div>
      </div>
    </footer>
  );
}

/** A plain reading page: guide, privacy, terms and the rest. */
export function Doc({ title, intro, children }: { title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main id="main" className="doc">
        <div className="wrap" style={{ maxWidth: 780 }}>
          <h1>{title}</h1>
          {intro && <p className="intro">{intro}</p>}
          {children}
        </div>
      </main>
      <Footer />
    </>
  );
}
