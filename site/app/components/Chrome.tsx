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

const NAV = [
  ['How it works', '/#how'],
  ['Features', '/#features'],
  ['Shortcuts', '/#shortcuts'],
  ['Pricing', '/#pricing'],
  ['Guide', '/guide/'],
  ['FAQ', '/#faq'],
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
          <a className="btn btn-primary btn-small" href="/#pricing">
            Buy Strider
          </a>
          <details className="mobile-menu">
            <summary className="menu-trigger" aria-label="Open navigation">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </summary>
            <nav className="menu-links" aria-label="Main"><NavLinks /></nav>
          </details>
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
            <a href="/" className="brand" aria-label="Strider home">
              <Logo />
              Strider
            </a>
            <p>Strider is a scrolling window manager for Windows 10 and 11. Keep your apps in view at the widths you choose.</p>
          </div>
          {FOOT.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h4>{col.title}</h4>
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
