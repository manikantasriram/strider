import ThemeToggle from './ThemeToggle';
import { AUTHOR, AUTHOR_URL, COFFEE_URL, DOWNLOAD_URL, REPO_URL, SUPPORT_EMAIL } from '../site';

// Plain links throughout: the browser loads each page itself, so a click always
// lands, even in a tab opened before a deploy.

export function Logo() {
  return <svg className="logo" viewBox="0 0 27 21" aria-hidden><rect x="0" y="3.5" width="6" height="14" rx="1.5" /><rect x="8" width="11" height="21" rx="2" /><rect x="21" y="3.5" width="6" height="14" rx="1.5" /></svg>;
}

export function Download({ children = 'Download for Windows' }: { children?: React.ReactNode }) {
  return <a className="button primary" href={DOWNLOAD_URL}>{children}</a>;
}

export function Header() {
  return (
    <header className="top wrap">
      <a href="/" className="brand"><Logo />Strider</a>
      <nav aria-label="Main">
        <a href="/#features">Features</a>
        <a href="/shortcuts/">Shortcuts</a>
        <a href="/guide/">Guide</a>
        <a href="/about/">About</a>
        <a href={REPO_URL}>Source code</a>
      </nav>
      <ThemeToggle />
    </header>
  );
}

const LINKS: [string, [string, string][]][] = [
  ['Strider', [['Install', '/install/'], ['What’s new', '/release-notes/'], ['How it’s built', '/engineering/'], ['About', '/about/']]],
  ['Help', [['User guide', '/guide/'], ['Shortcuts', '/shortcuts/'], ['Support', '/support/'], ['Uninstall', '/support/#uninstall']]],
  ['Guides', [['Split your screen', '/guides/split-screen-windows/'], ['Save window layouts', '/guides/save-window-layouts/'], ['CapsLock shortcuts', '/features/capslock-shortcuts/'], ['Grid', '/features/bento-grid/']]],
  ['Compared with', [['FancyZones', '/vs/fancyzones-alternative/'], ['GlazeWM and komorebi', '/vs/glazewm-komorebi/'], ['niri', '/vs/niri-for-windows/'], ['PaperWM', '/vs/paperwm-for-windows/']]],
];

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="foot-links">
          {LINKS.map(([title, links]) => (
            <nav key={title} aria-label={title}>
              <h2>{title}</h2>
              <ul>{links.map(([label, href]) => <li key={href}><a href={href}>{label}</a></li>)}</ul>
            </nav>
          ))}
        </div>
        <div className="foot-base">
          <p>Made by <a href={AUTHOR_URL}>{AUTHOR}</a>. <a href={COFFEE_URL}>Buy me a coffee</a>.</p>
          <p><a href="/privacy/">Privacy</a> <a href="/terms/">MIT License</a> <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p>
          <p>Not affiliated with Microsoft.</p>
        </div>
      </div>
    </footer>
  );
}

/** A reading page: guide, privacy, support and the rest. */
export function Doc({ title, intro, children }: { title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return <>
    <Header />
    <main id="main" className="doc">
      <h1>{title}</h1>
      {intro && <p className="intro">{intro}</p>}
      {children}
    </main>
    <Footer />
  </>;
}
