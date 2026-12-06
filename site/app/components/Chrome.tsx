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
          <a href="/#demo">Try it</a>
          <a href="/#features">Features</a>
          <a href="/#compare">Compare</a>
          <a href="/#pricing">Pricing</a>
          <a href="/#faq">FAQ</a>
        </nav>
        <div className="top-actions">
          <ThemeToggle />
          <a className="btn btn-primary btn-small" href="/#get">
            Get Strider
          </a>
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap foot-in">
        <div>
          <p>
            Built by <a href={AUTHOR_URL}>{AUTHOR}</a>
          </p>
          <p style={{ marginTop: 6 }}>© 2026 {AUTHOR}. Strider is not affiliated with Microsoft.</p>
        </div>
        <nav aria-label="Footer">
          <Link href="/privacy/">Privacy</Link>
          <Link href="/terms/">Terms and refunds</Link>
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
        </nav>
      </div>
    </footer>
  );
}

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main id="main" className="doc">
        <div className="wrap" style={{ maxWidth: 780 }}>
          <h1>{title}</h1>
          <p className="updated">Last updated {updated}</p>
          {children}
        </div>
      </main>
      <Footer />
    </>
  );
}
