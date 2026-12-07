import ProductSchema, { productFaq } from './components/ProductSchema';
import { Footer, Header } from './components/Chrome';
import StripDemo from './components/StripDemo';
import Versus from './components/Versus';
import Keys from './components/Keys';
import TourVideo from './components/TourVideo';
import { BentoArt, StacksArt, StripArt, WidthsArt, ZonesArt, icons } from './components/Diagrams';
import { DownloadButtons } from './components/GetButtons';
import StriderPricing from './components/StriderPricing';
import { landingPages } from './landing-pages';
import { SHORTCUT_GROUPS } from './shortcuts-data';
import { PROVIDER, SUPPORT_EMAIL } from './site';

const Check = (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m4.5 10.5 3.5 3.5 7.5-8" />
  </svg>
);

const Shield = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 3 5 6v5c0 4.4 2.9 8.3 7 10 4.1-1.7 7-5.6 7-10V6l-7-3Z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

/** Windows gliding past on a tilted plane in the hero. Drawn twice so the loop is seamless. */
const DEPTH = [340, 520, 300, 420, 560, 360, 480, 320];
function Depth() {
  const set = DEPTH.map((w, i) => (
    <div key={i} className={`depth-win${i === 1 ? ' on' : ''}`} style={{ width: w }}>
      <i />
      <s />
      <s style={{ width: `${55 + ((i * 13) % 30)}%` }} />
      <s style={{ width: `${35 + ((i * 17) % 40)}%` }} />
    </div>
  ));
  return (
    <div className="depth" aria-hidden>
      <div className="depth-plane">
        <div className="depth-track">
          {set}
          {set}
        </div>
      </div>
    </div>
  );
}

const STEPS = [
  {
    title: 'A new window never covers another',
    body: 'Open an app and its window lands right after the one you are using. Nothing is covered and nothing is squeezed to make room.',
  },
  {
    title: 'Glide to any window',
    body: 'Press a key, turn the wheel with Ctrl+Alt held, or click a dot in the island. The strip glides until the window you want is in view.',
  },
  {
    title: 'Tomorrow starts where you left off',
    body: 'Order, widths, stacks and pins come back after a restart. Quit Strider and every window goes back exactly where it was before.',
  },
];

const ARRANGE = [
  {
    art: <StripArt />,
    title: 'One strip, every window at a useful size',
    body: 'Every normal window joins a horizontal strip. Windows past the edge of the screen stay live, so switching to them is instant. Each display and each virtual desktop gets its own strip.',
    keys: [
      ['Ctrl+Alt+← / →', 'move along'],
      ['Ctrl+Alt+Shift+← / →', 'carry a window'],
    ],
  },
  {
    art: <WidthsArt />,
    title: 'Widths you choose',
    body: 'Cycle a window through width presets, make it full width, or centre it. Drag an edge to any width and Strider keeps it. An app that refuses a size keeps its own width and the rest flows around it.',
    keys: [
      ['Ctrl+Alt+R', 'cycle width'],
      ['Ctrl+Alt+F', 'full width'],
    ],
  },
  {
    art: <StacksArt />,
    title: 'Stacks and tabs',
    body: 'Put windows on top of each other in one column, make one taller or shorter, or turn the column into tabs with a clickable tab bar.',
    keys: [
      ['Ctrl+Alt+[ / ]', 'stack'],
      ['Ctrl+Alt+Shift+T', 'tabs'],
    ],
  },
  {
    art: <BentoArt />,
    title: 'Bento: everything on one screen',
    body: 'One key fits every window into a single grid that exactly fills the screen. Press again for Focus, one big tile, then Columns. Drag a tile edge and its neighbour gives up the space live.',
    keys: [
      ['Ctrl+Alt+B', 'bento'],
      ['Ctrl+Alt+Shift+B', 'pop out all'],
    ],
  },
  {
    art: <ZonesArt />,
    title: 'Zones, for a fixed layout',
    body: 'Give a display fixed zones: a wide centre, main and side, columns, rows, or any grid up to 6 by 6. Hold Shift while dragging a window to drop it into one.',
    keys: [
      ['Ctrl+Alt+Z', 'zones on or off'],
      ['Ctrl+Alt+Shift+Z', 'next layout'],
    ],
  },
];

const MORE = [
  { icon: icons.island, title: 'Dot island', body: 'One dot per window at the bottom of the screen. Hover for a title, click to jump, drag to reorder.' },
  { icon: icons.overview, title: 'Overview', isNew: true, body: 'Zoom out to see every window as a live thumbnail, then pick one with the keys or a click.' },
  { icon: icons.search, title: 'Jump search', isNew: true, body: 'Type a few letters of a window’s title or app and go straight to it, even one hidden in a tab.' },
  { icon: icons.layouts, title: 'Saved layouts', isNew: true, body: 'Save the arrangement on screen as “Coding” or “Meetings” and bring it back in one click.' },
  { icon: icons.attention, title: 'Attention', isNew: true, body: 'A window that flashes its taskbar button gets a red dot, so a finished build is never missed.' },
  { icon: icons.rules, title: 'Per-app rules', body: 'Make an app always float, open at a set width, take a fixed slot, or open pinned to an edge.' },
  { icon: icons.pin, title: 'Pin to an edge', body: 'Pin a window to the left or right edge. It stays put while the rest of the strip scrolls past.' },
  { icon: icons.displays, title: 'One strip per display', body: 'Send a window to the next display with one key, or turn Strider off for a presentation screen.' },
  { icon: icons.floating, title: 'Dialogs and games left alone', body: 'Dialogs and pop-ups float on top by themselves, and anything in fullscreen is never moved.' },
];

const SPECS: [string, string][] = [
  ['Runs on', 'Windows 10 (1809 or later) and Windows 11, 64-bit'],
  ['Built with', 'Rust, documented Windows APIs only'],
  ['Footprint', 'About 19 MB of memory, 0% CPU when idle'],
  ['Permissions', 'None. Installs for your account, no admin'],
];

// Real customer quotes only, with their permission. The section stays hidden while this is empty.
const QUOTES: { quote: string; name: string; role: string }[] = [];

const FAQ: { q: string; a: React.ReactNode }[] = [
  {
    q: 'Can Strider lose my windows?',
    a: (
      <p>
        No. When you quit, every window goes back to the place and size it had before Strider started. If Strider crashes, it restores your windows
        before it closes, and if it is ever killed outright, the next start brings back any window it had moved off screen.
      </p>
    ),
  },
  {
    q: 'How do I download and activate Strider?',
    a: (
      <p>
        Download the Windows installer to start your 14-day trial. To keep using Strider, buy a licence from Dodo Payments and enter the key from your receipt under Settings → Licence.
      </p>
    ),
  },
  {
    q: 'How many PCs can I use one licence on?',
    a: <p>One PC at a time. If you get a new PC, deactivate Strider on the old one in its settings and activate it on the new one, or email support and we will free it for you.</p>,
  },
  {
    q: 'Do the shortcuts clash with my other apps?',
    a: (
      <p>
        The two-key shortcuts use CapsLock, which no app uses as a shortcut key, so they never clash. Shift+CapsLock still toggles Caps Lock. Every
        Ctrl+Alt shortcut can be changed, and Strider tells you if one is already taken.
      </p>
    ),
  },
  {
    q: 'Does it work with games and fullscreen video?',
    a: <p>Yes. Anything in fullscreen, including games and browsers in F11, is left alone. Strider tiles it again when it leaves fullscreen.</p>,
  },
  {
    q: 'Does Strider collect any data?',
    a: (
      <p>
        No. Strider has no analytics or tracking. The only time it goes online is to check a licence key, and then it sends only the key and a device
        name. The <a href="/privacy/">privacy policy</a> has the details.
      </p>
    ),
  },
  {
    q: 'Can I get a refund?',
    a: (
      <p>
        Yes. If Strider is not right for you, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> within 14 days of buying for a full refund.
        See <a href="/terms/">terms and refunds</a>.
      </p>
    ),
  },
  {
    q: 'Can I script it?',
    a: (
      <p>
        Yes. Every shortcut is also a command you can run from a script, a launcher or a <code>strider://</code> link, for example{' '}
        <code>strider-app.exe --cmd bento</code>. The <a href="/guide/#automation">guide</a> lists them.
      </p>
    ),
  },
];

export default function Home() {
  return (
    <>
      <Header />
      <main id="main">
        <ProductSchema />
        <section className="hero" aria-labelledby="hero-title">
          <div className="wrap">
            <a href="/release-notes/" className="release">
              <b>New</b> Strider 2.0 is here →
            </a>
            <span className="eyebrow">Scrolling window manager for Windows</span>
            <h1 id="hero-title" className="display">
              Strider for Windows
            </h1>
            <p className="lede">
              Strider lines your windows up on one endless strip, each at a size you can actually work in. Open ten apps or forty: none of them shrinks,
              and none sits on top of another.
            </p>
            <div className="cta-row">
              <DownloadButtons />
              <a className="btn" href="#demo">
                Try the live demo
              </a>
            </div>
            <p className="cta-note">Free 14-day trial. Windows 10 and 11.</p>
          </div>
          <Depth />
        </section>

        <section className="desk" id="demo" aria-labelledby="demo-title" style={{ paddingTop: 0 }}>
          <div className="wide">
            <h2 id="demo-title" className="sr-only">
              Try the strip
            </h2>
            <div className="desk-frame">
              <StripDemo />
            </div>
            <div className="chips" aria-label="Keys in the demo">
              <span>
                <kbd>←</kbd>
                <kbd>→</kbd> focus
              </span>
              <span>
                <kbd>Shift</kbd>
                <kbd>←</kbd> move
              </span>
              <span>
                <kbd>R</kbd> width
              </span>
              <span>
                <kbd>F</kbd> full width
              </span>
              <span>
                <kbd>[</kbd>
                <kbd>]</kbd> stack
              </span>
              <span>
                <kbd>B</kbd> bento
              </span>
              <span>
                <kbd>Z</kbd> zones
              </span>
            </div>
            <div className="trust">
              <span>{Shield} Written in Rust</span>
              <span>{Shield} No injection into other apps</span>
              <span>{Shield} No tracking, ever</span>
              <span>{Shield} No admin rights needed</span>
              <span>{Shield} Your windows always come back</span>
            </div>
          </div>
        </section>

        <section id="how" aria-labelledby="how-title">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">How it works</span>
              <h2 id="how-title">Tiling makes windows smaller. Strider makes room.</h2>
              <p className="lede">
                A tiling grid gives every window a slice of one screen, so each new app makes the others smaller. Strider lays windows side by side
                on a strip that keeps going past the edge. Open a few and see.
              </p>
            </div>
            <Versus />
            <div className="steps">
              {STEPS.map((s, i) => (
                <div key={s.title}>
                  <span className="num">0{i + 1}</span>
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="band" aria-labelledby="features-title">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">Features</span>
              <h2 id="features-title">The scrolling layout from Linux, built for Windows.</h2>
              <p className="lede">
                If you have used a scrolling window manager on Linux, you already know how this works. Strider adds what you expect from a Windows
                app: a real settings window, a tray icon, and nothing to configure before it is useful.
              </p>
            </div>
            <div className="feature-rows">
              {ARRANGE.map((f) => (
                <article className="card feature-row" key={f.title}>
                  <div className="art">{f.art}</div>
                  <div>
                    <h3>{f.title}</h3>
                    <p>{f.body}</p>
                    <div className="keyline">
                      {f.keys.map(([k, what]) => (
                        <span key={k}>
                          <Keys combo={k} /> {what}
                        </span>
                      ))}
                    </div>
                  </div>
                </article>
              ))}
            </div>
            <div className="grid3">
              {MORE.map((f) => (
                <div className="card" key={f.title}>
                  {f.icon}
                  <h3>
                    {f.title}
                    {f.isNew && <span className="new">New in 2.0</span>}
                  </h3>
                  <p>{f.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="shortcuts" aria-labelledby="shortcuts-title">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">Shortcuts</span>
              <h2 id="shortcuts-title">Two keys for everything.</h2>
              <p className="lede">
                Hold CapsLock and press one key. No app uses CapsLock as a shortcut key, so nothing clashes, and Shift+CapsLock still types capitals.
                Prefer Ctrl+Alt, Vim keys or a niri layout? One click in Settings.
              </p>
            </div>
            <div className="shortcut-grid">
              {SHORTCUT_GROUPS.slice(0, 4).map((g) => (
                <div className="card shortcut-card" key={g.title}>
                  <h3>{g.title}</h3>
                  <p>{g.about}</p>
                  <ul className="shortcut-list">
                    {g.items.map((s) => (
                      <li key={s.what}>
                        <span>{s.what}</span>
                        <Keys combo={s.caps || s.ctrlAlt} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="caps-note">
              Every shortcut, with its Ctrl+Alt version, is on the <a href="/shortcuts/">shortcuts page</a>. In the app, hold CapsLock for a
              second to see them all on screen.
            </p>
          </div>
        </section>

        <section className="band" aria-labelledby="specs-title" style={{ padding: '72px 0' }}>
          <div className="wrap">
            <h2 id="specs-title" className="sr-only">
              Specifications
            </h2>
            <dl className="specs">
              {SPECS.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section aria-labelledby="comparison-title">
          <div className="wrap">
            <h2 id="comparison-title">Compare Windows window managers</h2>
            <div className="table-scroll">
              <table>
                <thead><tr><th scope="col">App</th><th scope="col">Layout</th><th scope="col">Setup</th></tr></thead>
                <tbody>
                  <tr><th scope="row">Strider</th><td>Scrolling strip, Bento Grid and Zones</td><td>Native Settings with per-app rules</td></tr>
                  <tr><th scope="row">GlazeWM</th><td>Automatic tiling workspaces</td><td>YAML configuration</td></tr>
                  <tr><th scope="row">komorebi</th><td>Automatic tiling with multiple layout modes</td><td>Configuration and command-line tooling</td></tr>
                  <tr><th scope="row">Microsoft FancyZones</th><td>Manual snapping to predefined zones</td><td>PowerToys layout editor</td></tr>
                </tbody>
              </table>
            </div>
            <ul>
              {Object.entries(landingPages).map(([path, [title]]) => <li key={path}><a href={`/${path}/`}>{title}</a></li>)}
            </ul>
          </div>
        </section>

        <section aria-labelledby="safety-title">
          <div className="wrap">
            <h2 id="safety-title">Your windows and data stay yours</h2>
            <p>Strider restores your windows when you quit and does not inject code into other apps. The desktop app does not collect telemetry. Dodo Payments handles purchases and licence checks.</p>
            <p>Windows may show a SmartScreen prompt for the unsigned installer. Check the SHA-256 checksum from the <a href="/guide/">installation guide</a> before you run it.</p>
          </div>
        </section>

        <section aria-labelledby="install-faq">
          <div className="wrap">
            <h2 id="install-faq">Installing and licensing Strider</h2>
            {productFaq.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}
          </div>
        </section>

        <section id="pricing" aria-labelledby="pricing-title">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">Pricing</span>
              <h2 id="pricing-title">One payment, no subscription.</h2>
              <p className="lede">Try Strider free for 14 days. One payment keeps it running on one PC.</p>
            </div>
            <StriderPricing />
            <p className="cta-note">Secure checkout by {PROVIDER}. The 14-day refund policy is in the <a href="/terms/">terms</a>.</p>
          </div>
        </section>

        {QUOTES.length > 0 && (
          <section aria-labelledby="quotes-title" style={{ paddingTop: 0 }}>
            <div className="wrap">
              <div className="section-head">
                <h2 id="quotes-title">From people who use it.</h2>
              </div>
              <div className="quotes">
                {QUOTES.map((q) => (
                  <figure className="card" key={q.name}>
                    <blockquote>“{q.quote}”</blockquote>
                    <figcaption>
                      {q.name}, {q.role}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>
          </section>
        )}

        <section id="faq" className="band" aria-labelledby="faq-title">
          <div className="wrap" style={{ maxWidth: 860 }}>
            <div className="section-head">
              <span className="eyebrow">FAQ</span>
              <h2 id="faq-title">Questions, answered.</h2>
            </div>
            <div className="faq">
              {FAQ.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <div className="answer">{f.a}</div>
                </details>
              ))}
            </div>
            <p className="fine">
              Something else? Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> and you will hear back from the developer.
            </p>
          </div>
        </section>

        <section id="get" className="closing" aria-labelledby="get-title">
          <div className="wrap">
            <h2 id="get-title" className="display">
              Give your windows some room.
            </h2>
            <p className="lede" style={{ marginTop: 22 }}>
              Free 14-day trial. Windows 10 and 11.
            </p>
            <div className="cta-row">
              <DownloadButtons />
            </div>
          </div>
        </section>
      </main>
      <Footer />
      <TourVideo />
    </>
  );
}
