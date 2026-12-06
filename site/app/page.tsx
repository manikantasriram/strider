import { Footer, Header } from './components/Chrome';
import StripDemo from './components/StripDemo';
import { BentoArt, StacksArt, StripArt, WidthsArt, ZonesArt, icons } from './components/Diagrams';
import { BuyButton, DownloadButtons } from './components/GetButtons';
import LaunchPrice, { LaunchNote } from './components/LaunchPrice';
import { PROVIDER, DEVICES_PER_LICENCE, LAUNCH_BUYERS, SUPPORT_EMAIL, TAGLINE, TRIAL_DAYS, VIDEO_POSTER, VIDEO_SRC } from './site';

const Check = (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m4.5 10.5 3.5 3.5 7.5-8" />
  </svg>
);

const ARRANGE = [
  {
    art: <StripArt />,
    title: 'One strip, every window at a useful size',
    body: [
      'Every normal window joins a horizontal strip. New windows open to the right of the one you are using, and closing a window closes the gap. Windows past the edge of the screen stay live, so switching to them is instant.',
      'Each display and each virtual desktop gets its own strip.',
    ],
    keys: [
      ['Ctrl+Alt+← →', 'move along the strip'],
      ['Ctrl+Alt+Shift+← →', 'carry a window with you'],
    ],
  },
  {
    art: <WidthsArt />,
    title: 'Widths you pick, not widths you get',
    body: [
      'Cycle a window through width presets (25, 33, 50, 66 and 75 percent, all editable), make it full width, or centre it. Drag an edge to any width and Strider keeps it.',
      'If an app refuses a size, it keeps its own width and the rest of the strip flows around it.',
    ],
    keys: [
      ['Ctrl+Alt+R', 'cycle width'],
      ['Ctrl+Alt+F', 'full width'],
      ['Ctrl+Alt+C', 'centre'],
    ],
  },
  {
    art: <StacksArt />,
    title: 'Stacks and tabs',
    body: [
      'Stack windows on top of each other in one column, make one taller or shorter, or turn the stack into tabs with a clickable tab bar.',
      'An app that will not get short enough for a stack turns that stack into tabs, with a short notice explaining why.',
    ],
    keys: [
      ['Ctrl+Alt+[ ]', 'stack left or right'],
      ['Ctrl+Alt+Shift+T', 'tabs on or off'],
    ],
  },
  {
    art: <BentoArt />,
    title: 'Bento: everything on one screen',
    body: [
      'One key arranges every window into a single grid that exactly fills the screen. Press again for Focus (one big tile) and then Columns. Windows that open or close re-flow the grid, and dragging a tile edge resizes its neighbour live.',
      'Pop out all puts every window back on the strip at its own width.',
    ],
    keys: [
      ['Ctrl+Alt+B', 'bento, then focus, then columns'],
      ['Ctrl+Alt+Shift+B', 'pop out all'],
    ],
  },
  {
    art: <ZonesArt />,
    title: 'Zones, when you want a fixed layout',
    body: [
      'Turn a display into fixed zones: Priority (a wide centre), main and side, columns, rows, or any grid up to 6 by 6. Hold Shift while dragging a window to see the zones and drop it into one.',
      'Windows that share a zone switch with Ctrl+Alt+↑ and ↓, and new windows join the emptiest zone.',
    ],
    keys: [
      ['Ctrl+Alt+Z', 'zones on or off'],
      ['Ctrl+Alt+Shift+Z', 'next zone layout'],
    ],
  },
];

const FIND = [
  { icon: icons.island, title: 'Dot island', body: 'A small pill at the bottom of the screen with one dot per window. Hover a dot to see its title, click to jump, drag to reorder. It shows up when the strip moves and hides itself again.' },
  { icon: icons.overview, title: 'Overview', isNew: true, body: 'Zoom out to see the whole strip at once, then pick the window you want.' },
  { icon: icons.search, title: 'Jump search', isNew: true, body: 'Type part of a window’s name and go straight to it, wherever it is on the strip.' },
  { icon: icons.keys, title: 'Shortcut sheet', isNew: true, body: 'Bring every shortcut up on screen when you forget one. Every shortcut can be changed in Settings.' },
  { icon: icons.gestures, title: 'Touchpad gestures', isNew: true, body: 'Swipe along the strip with your touchpad. Panning glides with momentum and settles on the nearest window.' },
  { icon: icons.attention, title: 'Attention flag', isNew: true, body: 'When a window off to the side wants you, its dot lights up, so a finished build or a new message is never lost.' },
];

const SETUP = [
  { icon: icons.layouts, title: 'Saved layouts', isNew: true, body: 'Save an arrangement of windows and bring it back later in one step.' },
  { icon: icons.rules, title: 'Per-app rules', body: 'Make an app always float, always open at a set width, take a fixed slot, or open pinned to an edge.' },
  { icon: icons.restore, title: 'Session restore', body: 'Window order, widths, stacks, tabs and pins come back after a restart.' },
  { icon: icons.pin, title: 'Pinning', body: 'Pin a window to the left or right edge. It stays put while the rest of the strip scrolls past.' },
  { icon: icons.focus, title: 'Focus border and dimming', body: 'An optional coloured ring round the focused window, and optional dimming of the rest.' },
  { icon: icons.floating, title: 'Dialogs float on their own', body: 'Dialogs, tool windows and pop-ups float on top automatically, and games or videos in fullscreen are never moved.' },
  { icon: icons.displays, title: 'Multiple displays', body: 'One strip per display. Send a window to the next display with one key, or turn Strider off for a presentation screen.' },
];

const COMPARE: [string, string, string, string, string][] = [
  ['Runs on', 'Windows 10 and 11', 'Windows 10 and 11', 'Windows (a separate macOS edition exists)', 'macOS only'],
  ['Scrolling strip of windows', 'Yes, it is the core idea', 'No', 'Yes, one of several layouts (single monitor)', 'Yes'],
  ['Fixed zones', 'Yes, with Shift+drag snapping', 'Yes, it is the core idea, with a visual zone editor', 'Tiling layouts such as BSP, columns, rows and grid', 'Varies by app'],
  ['Stacks, tabs and a fit-to-screen grid', 'Yes', 'No', 'Stacks; grid layout', 'Varies by app'],
  ['How you set it up', 'Settings app; works on first run', 'Settings app and zone editor', 'Config file, command line and a separate hotkey program', 'Varies by app'],
  ['Price', '14-day trial, then a one-time licence', 'Free and open source', 'Free for personal use; paid licence for use at work', 'From free to a one-time licence'],
];

const FAQ: { q: string; a: React.ReactNode }[] = [
  {
    q: 'Can Strider lose my windows?',
    a: (
      <>
        <p>
          No. When you quit, every window goes back to the place and size it had before Strider started. If Strider crashes, it restores your windows
          before it closes, and if it is ever killed outright, the next start brings back any window it had moved off screen.
        </p>
      </>
    ),
  },
  {
    q: 'What happens when the trial ends?',
    a: (
      <p>
        You get {TRIAL_DAYS} days with every feature. After that Strider asks for a licence key before it arranges windows again. Your settings and
        layouts are kept, so adding a key carries on where you left off.
      </p>
    ),
  },
  {
    q: 'How many PCs can I use one licence on?',
    a: <p>Two of your own PCs. If you replace a PC, deactivate the old one in Strider’s settings, or email support and we will free the slot.</p>,
  },
  {
    q: 'Microsoft Store or direct download?',
    a: (
      <p>
        It is the same app. The Store version installs and updates through the Microsoft Store and is signed by Microsoft. The direct download is a
        standard installer that needs no admin rights. A licence works with either.
      </p>
    ),
  },
  {
    q: 'What do I need to run it?',
    a: <p>Windows 10 (version 1809 or later) or Windows 11 on a 64-bit Intel or AMD PC. Strider uses WebView2 for its settings window, which Windows 11 already has and Windows 10 installs automatically.</p>,
  },
  {
    q: 'Does it work with games and fullscreen video?',
    a: <p>Yes. Anything in fullscreen, including games and browsers in F11, is left alone. Strider re-tiles it when it leaves fullscreen.</p>,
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
        Yes. If Strider is not right for you, email {SUPPORT_EMAIL} within 14 days of buying for a full refund. See <a href="/terms/">terms and refunds</a>.
      </p>
    ),
  },
  {
    q: 'Can I script it?',
    a: (
      <p>
        Yes. Every shortcut is also a command you can run from a script, a launcher or a <code>strider://</code> link, for example{' '}
        <code>strider-app.exe --cmd bento</code>.
      </p>
    ),
  },
];

export default function Home() {
  return (
    <>
      <Header />
      <main id="main">
        <section className="hero" aria-labelledby="hero-title">
          <div className="wrap">
            <h1 id="hero-title" className="display">
              {TAGLINE.split('. ').map((line, i, all) => (
                <span key={line} className="line">
                  {i < all.length - 1 ? `${line}.` : line}{' '}
                </span>
              ))}
            </h1>
            <p className="lede">
              Strider puts every window on one endless horizontal strip, each at a size you can actually work in. Glide along it with the keyboard,
              mouse wheel or touchpad. For Windows 10 and 11.
            </p>
            <div className="cta-row">
              <DownloadButtons />
              <BuyButton />
            </div>
            <p className="cta-note">Free for {TRIAL_DAYS} days with every feature. Then one payment, no subscription.</p>
          </div>
        </section>

        <div className="demo-wrap" id="demo">
          <div className="wide">
            <h2 className="sr-only">Try the strip</h2>
            <StripDemo />
          </div>
        </div>

        <section className="video" aria-labelledby="video-title">
          <div className="wrap video-grid">
            <div className="section-head" style={{ marginBottom: 0 }}>
              <h2 id="video-title">See it on a real desktop</h2>
              <p className="sub">Thirty seconds of Strider moving real apps: the strip, widths, stacks, bento and zones.</p>
            </div>
            <div className="video-frame">
              {VIDEO_SRC ? (
                <video controls preload="none" playsInline poster={VIDEO_POSTER || undefined} aria-label="Strider product tour">
                  <source src={VIDEO_SRC} type="video/mp4" />
                </video>
              ) : (
                <div className="video-placeholder">
                  <div>
                    <strong>The tour video is on its way</strong>
                    <span>
                      Meanwhile, <a href="#demo">try the live strip</a> above. It runs the same layouts.
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        <section id="features" aria-labelledby="arrange-title">
          <div className="wrap">
            <div className="section-head">
              <h2 id="arrange-title">Arrange windows five ways</h2>
              <p className="lede">Mix them freely. A strip for focused work, bento when you need the whole picture, zones for a fixed setup.</p>
            </div>
            <div className="rows">
              {ARRANGE.map((f) => (
                <article className="row-f" key={f.title}>
                  <div className="art">{f.art}</div>
                  <div>
                    <h3>{f.title}</h3>
                    {f.body.map((p) => (
                      <p key={p.slice(0, 24)} className="sub">
                        {p}
                      </p>
                    ))}
                    <div className="keys">
                      {f.keys.map(([k, what]) => (
                        <span key={k}>
                          <kbd>{k}</kbd> {what}
                        </span>
                      ))}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="find-title" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <div className="section-head">
              <h2 id="find-title">Always know where you are</h2>
            </div>
            <div className="list2">
              {FIND.map((f) => (
                <div className="item" key={f.title}>
                  {f.icon}
                  <div>
                    <h3>
                      {f.title}
                      {f.isNew && <span className="tag">New in 2.0</span>}
                    </h3>
                    <p>{f.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="setup-title" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <div className="section-head">
              <h2 id="setup-title">Set it up once</h2>
              <p className="sub">Every change in Settings applies straight away and is saved for you. Strider starts with Windows and sits quietly in the tray.</p>
            </div>
            <div className="list2">
              {SETUP.map((f) => (
                <div className="item" key={f.title}>
                  {f.icon}
                  <div>
                    <h3>
                      {f.title}
                      {f.isNew && <span className="tag">New in 2.0</span>}
                    </h3>
                    <p>{f.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="band" aria-labelledby="safety-title">
          <div className="wrap safety">
            <div className="section-head">
              <h2 id="safety-title">Your windows always come back</h2>
              <p>
                A window manager should never leave you hunting for a window. Strider was built around that from the first line of code, and it stays
                out of the way of the apps it arranges.
              </p>
            </div>
            <ul>
              <li>
                <h3>Quit puts everything back</h3>
                <p>From the hotkey or the tray, every window returns to the exact place and size it had before Strider started.</p>
              </li>
              <li>
                <h3>Crashes and force-quits are covered</h3>
                <p>
                  A crash restores your windows before Strider closes. If it is killed outright, the next start brings back anything left off screen, and
                  tray → Bring back off-screen windows does it any time.
                </p>
              </li>
              <li>
                <h3>A frozen app never slows it down</h3>
                <p>Strider never waits on a hung app and never hands it keyboard focus. The app keeps its place until it recovers.</p>
              </li>
              <li>
                <h3>Nothing injected into your apps</h3>
                <p>
                  Strider is written in Rust and uses documented Windows APIs only: no DLL injection and no hooks inside other programs. Windows glide in
                  time with your display’s refresh, and it recovers by itself after sleep, unlocking, display changes and an Explorer restart.
                </p>
              </li>
            </ul>
          </div>
        </section>

        <section id="compare" aria-labelledby="compare-title">
          <div className="wrap">
            <div className="section-head">
              <h2 id="compare-title">How it compares</h2>
              <p className="lede">Good tools, each built around a different idea. Here is where Strider fits.</p>
            </div>
            <div className="table-scroll" role="region" aria-labelledby="compare-title" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    <td />
                    <th scope="col" className="col-us">
                      Strider
                    </th>
                    <th scope="col">PowerToys FancyZones</th>
                    <th scope="col">komorebi</th>
                    <th scope="col">Scrolling window managers for Mac</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARE.map(([k, ...v]) => (
                    <tr key={k}>
                      <th scope="row">{k}</th>
                      <td className="col-us">{v[0]}</td>
                      <td>{v[1]}</td>
                      <td>{v[2]}</td>
                      <td>{v[3]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="fine">
              Based on each project’s public documentation in December 2026. FancyZones is part of Microsoft PowerToys; komorebi is by LGUG2Z; Mac
              examples include Paneru, OmniWM and Chain Your Mac. Names belong to their owners. Spotted something out of date? Email {SUPPORT_EMAIL}.
            </p>
          </div>
        </section>

        <section id="pricing" aria-labelledby="pricing-title">
          <div className="wrap">
            <div className="section-head">
              <h2 id="pricing-title">One price, yours to keep</h2>
            </div>
            <div className="price-box">
              <div className="price-main">
                <h3>Strider licence</h3>
                <div className="price">
                  <LaunchPrice />
                </div>
                <LaunchNote buyers={LAUNCH_BUYERS} />
                <div className="cta-row">
                  <BuyButton primary />
                </div>
                <p className="cta-note">Secure checkout by {PROVIDER}, which handles payment, tax and your receipt.</p>
              </div>
              <div className="price-side">
                <ul className="checks">
                  <li>
                    {Check}
                    <span>Start with a {TRIAL_DAYS}-day free trial with every feature. No card needed.</span>
                  </li>
                  <li>
                    {Check}
                    <span>One payment. No subscription, no account.</span>
                  </li>
                  <li>
                    {Check}
                    <span>Use it on {DEVICES_PER_LICENCE} of your PCs.</span>
                  </li>
                  <li>
                    {Check}
                    <span>Works with the Microsoft Store version and the direct download.</span>
                  </li>
                  <li>
                    {Check}
                    <span>Full refund within 14 days if it is not for you.</span>
                  </li>
                  <li>
                    {Check}
                    <span>Email support from the developer.</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section id="faq" aria-labelledby="faq-title">
          <div className="wrap" style={{ maxWidth: 860 }}>
            <div className="section-head">
              <h2 id="faq-title">Questions</h2>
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
              Something else? Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. You will hear back from the developer.
            </p>
          </div>
        </section>

        <section id="get" className="closing" aria-labelledby="get-title" style={{ paddingTop: 0 }}>
          <div className="wrap closing-box">
            <div>
              <h2 id="get-title">Give your windows some room</h2>
              <p className="sub" style={{ marginTop: 10 }}>
                Free for {TRIAL_DAYS} days. Windows 10 and 11.
              </p>
            </div>
            <div className="cta-row" style={{ marginTop: 0 }}>
              <DownloadButtons />
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
