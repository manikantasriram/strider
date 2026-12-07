import Link from 'next/link';
import ThemeToggle from './ThemeToggle';
import ScrollShadow from './ScrollShadow';
import { AUTHOR, AUTHOR_URL, SUPPORT_EMAIL } from '../site';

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

export function Header() {
  return (
    <header className="top" id="top">
      <ScrollShadow />
      <div className="wrap top-in">
        <Link href="/" className="brand" aria-label="Strider home">
          <Logo />
          Strider
        </Link>
        <nav className="nav" aria-label="Main">
          <a href="/#how">How it works</a>
          <a href="/#features">Features</a>
          <a href="/#shortcuts">Shortcuts</a>
          <a href="/#pricing">Pricing</a>
          <Link href="/guide/">Guide</Link>
          <a href="/#faq">FAQ</a>
        </nav>
        <div className="top-actions">
          <ThemeToggle />
          <a className="btn btn-primary btn-small" href="/#pricing">
            Get Strider
          </a>
        </div>
      </div>
    </header>
  );
}

const FOOT: { title: string; links: [string, string][] }[] = [
  {
    title: 'Product',
    links: [
      ['Download', '/#get'],
      ['Pricing', '/#pricing'],
      ['Features', '/#features'],
      ['Release notes', '/release-notes/'],
    ],
  },
  {
    title: 'Help',
    links: [
      ['User guide', '/guide/'],
      ['Keyboard shortcuts', '/shortcuts/'],
      ['FAQ', '/#faq'],
      ['Support', '/support/'],
    ],
  },
  {
    title: 'Company',
    links: [
      ['About', '/about/'],
      ['Privacy policy', '/privacy/'],
      ['Terms and refunds', '/terms/'],
    ],
  },
];

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="foot-grid">
          <div className="foot-brand">
            <Link href="/" className="brand" aria-label="Strider home">
              <Logo />
              Strider
            </Link>
            <p>A scrolling window manager for Windows 10 and 11. Every window side by side, at a size you can work in.</p>
          </div>
          {FOOT.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h4>{col.title}</h4>
              <ul>
                {col.links.map(([label, href]) => (
                  <li key={href}>
                    {/* Links to a section of the home page are plain links, so the browser
                        scrolls to the section; in-app navigation would leave you at the top. */}
                    {href.includes('#') ? <a href={href}>{label}</a> : <Link href={href}>{label}</Link>}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="foot-base">
          <span>
            © 2026 <a href={AUTHOR_URL}>{AUTHOR}</a>. Strider is not affiliated with Microsoft.
          </span>
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
        </div>
      </div>
    </footer>
  );
}

/** A plain reading page: guide, privacy, terms and the rest. */
export function LegalPage({
  title,
  updated,
  intro,
  children,
}: {
  title: string;
  updated?: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <Header />
      <main id="main" className="doc">
        <div className="wrap" style={{ maxWidth: 780 }}>
          <h1>{title}</h1>
          {updated && <p className="updated">Last updated {updated}</p>}
          {intro && <p className="intro">{intro}</p>}
          {children}
        </div>
      </main>
      <Footer />
    </>
  );
}
