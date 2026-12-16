import Image from 'next/image';
import { Play, ArrowUpRight, Columns3, Grid2X2, Keyboard, Layers, ShieldCheck } from 'lucide-react';
import { Footer, Header } from './components/Chrome';
import { DownloadButtons } from './components/GetButtons';
import ProductSchema, { productFaq } from './components/ProductSchema';
import Keys from './components/Keys';
import KeyStage from './components/KeyStage';
import Versus from './components/Versus';
import ProductMark from './components/ProductMark';
import LaunchStage from './components/LaunchStage';
import StripDemo from './components/StripDemo';
import StriderPricing from './components/StriderPricing';
import { PRICE, SUPPORT_EMAIL } from './site';
import './direct.css';

const highlights = ['Scrolling strip', 'Quick Pair', 'Bento Grid', 'Focus mode', 'Custom zones', 'Keyboard shortcuts', 'Saved workspaces', 'Display profiles', 'Timed pauses', 'Appearance presets'];

const shortcuts = [
  ['Move between windows', 'CapsLock+→'],
  ['Find an open window', 'CapsLock+Space'],
  ['Switch to Bento Grid', 'CapsLock+B'],
];

export default function Home() {
  return (
    <>
      <Header />
      <main id="main" className="launch-home">
        <ProductSchema />
        <section className="launch-hero" aria-labelledby="hero-title">
          <div className="wrap launch-wrap launch-intro">
            <ProductMark />
            <h1 id="hero-title">More windows.<br /> <em>Less Alt+Tab.</em></h1>
            <p className="launch-subtitle">Strider is a scrolling window manager for Windows. Keep your editor wide, your browser beside it and your notes one swipe away.</p>
            <div className="launch-buttons">
              <DownloadButtons />
              <a className="btn launch-secondary" href="#demo"><Play size={16} aria-hidden /> Try the demo</a>
            </div>
            <p className="launch-meta">Free for 7 days · No card · ${PRICE} once<span className="meta-divider"> · </span><a href="/install/#compatibility" aria-label="Check compatibility">Windows 10 &amp; 11 (x64)</a></p>
          </div>
        </section>
        <section className="wrap launch-wrap launch-demo" id="demo" aria-label="Try Strider in your browser">
          <div className="launch-demo-frame"><StripDemo /></div>
        </section>
        <div className="feature-ribbon" aria-hidden="true">
          <div>{[...highlights,...highlights].map((feature, i) => <span key={i}>{feature}</span>)}</div>
        </div>
        <section className="wrap launch-wrap launch-section compare-strip" aria-labelledby="compare-title">
          <div className="launch-heading">
            <h2 id="compare-title">Open one more app.</h2>
            <p>Your browser and notes fit side by side. Now add email, a terminal and a chat. Watch what happens to the space you have left.</p>
          </div>
          <Versus />
        </section>
        <section className="wrap launch-wrap layout-preview launch-section lesson" id="keys" aria-labelledby="keys-title">
          <div>
            <h2 id="keys-title">Find your place without the mouse.</h2>
            <p>Writing with a browser open? Hold <Keys combo="CapsLock" /> and tap an arrow to check a source. Tap the opposite arrow to go straight back to your draft.</p>
            <p>Lost a window? Press <Keys combo="CapsLock+Space" /> and start typing its name.</p>
            <a href="/shortcuts/">Explore shortcuts <ArrowUpRight size={16} aria-hidden /></a>
          </div>
          <KeyStage />
        </section>
        <section className="wrap launch-wrap layout-preview launch-section modes" id="layouts" aria-labelledby="layouts-title">
          <div>
            <h2 id="layouts-title">From a close-up to the big picture.</h2>
            <p>Scroll while you work. Pair a spreadsheet with a report to check the numbers. When it’s time to share your screen, switch to Bento Grid to see everything at once.</p>
            <a href="/guide/">Set up your first layout <ArrowUpRight size={16} aria-hidden /></a>
          </div>
          <LaunchStage />
        </section>

        <section className="wrap launch-wrap launch-section launch-features" id="features" aria-labelledby="features-title">
          <div className="launch-heading">
            <h2 id="features-title">Set up once. Pick up where you left off.</h2>
            <p>Save the apps you use together as a workspace. Strider can bring them back into place when you start work or plug in a monitor.</p>
          </div>
          <div className="launch-bento">
            <a className="launch-tile launch-tile-pair" href="/guides/split-screen-windows/">
              <div className="launch-tile-copy">
                <Grid2X2 size={23} aria-hidden />
                <h3>Quick Pair</h3>
                <p>Choose two windows and drag the divider. Give your code two thirds of the screen and keep the preview in the rest.</p>
              </div>
              <div className="launch-tile-media">
                <Image src="/media/home.webp" width={1440} height={900} alt="Strider Home showing two selected apps and the width control" />
              </div>
              <ArrowUpRight className="launch-tile-link" size={23} aria-hidden />
            </a>
            <a className="launch-tile launch-tile-grid" href="/features/bento-grid/">
              <div className="launch-tile-copy">
                <Columns3 size={23} aria-hidden />
                <h3>Bento Grid</h3>
                <p>Press CapsLock + B to see your open windows together. Pick the one you need and return to the strip.</p>
              </div>
              <div className="launch-grid-visual" aria-hidden="true">
                <span /><span /><span />
              </div>
              <ArrowUpRight className="launch-tile-link" size={23} aria-hidden />
            </a>
            <a className="launch-tile launch-tile-workspace" href="/guides/save-window-layouts/">
              <div className="launch-tile-copy">
                <Layers size={23} aria-hidden />
                <h3>Saved workspaces</h3>
                <p>Keep a layout for your laptop and another for your desk. Link each to its displays so the right one returns when you dock. Display profiles are in beta.</p>
              </div>
              <div className="launch-tile-media">
                <Image src="/media/displays.webp" width={1440} height={900} alt="Strider settings for linking a workspace to a display configuration" />
              </div>
              <ArrowUpRight className="launch-tile-link" size={23} aria-hidden />
            </a>
            <div className="launch-tile launch-tile-meeting">
              <div className="launch-tile-copy">
                <h3>Present without interruptions</h3>
                <p>Pause tiling for a call. Move windows by hand while you share your screen, then let Strider resume automatically.</p>
              </div>
              <div className="time-samples" aria-hidden="true"><span>15m</span><span>30m</span><span>60m</span></div>
            </div>
            <div className="launch-tile launch-tile-looks">
              <div className="launch-tile-copy">
                <h3>Switch from work to focus</h3>
                <p>Dim background windows for writing. Tighten the gaps for a busy dashboard. Save up to 12 looks and switch in a click.</p>
              </div>
              <div className="look-samples" aria-hidden="true"><i/><i/><i/><i/><i/></div>
            </div>
            <a className="launch-tile launch-tile-shortcuts" id="shortcuts" href="/shortcuts/">
              <div className="launch-tile-copy">
                <Keyboard size={23} aria-hidden />
                <h3>Shortcuts you can remap</h3>
                <p>Hold CapsLock to see the shortcuts, or set your own Ctrl+Alt bindings.</p>
              </div>
              <dl>{shortcuts.map(([label, combo]) => (
                <div key={label}><dt>{label}</dt><dd><Keys combo={combo} /></dd></div>
              ))}</dl>
              <ArrowUpRight className="launch-tile-link" size={23} aria-hidden />
            </a>
          </div>
        </section>

        <section id="pricing" className="launch-pricing" aria-labelledby="pricing-title">
          <div className="wrap launch-wrap launch-section">
            <div className="launch-heading">
              <div>
                <h2 id="pricing-title">Try it for a week.</h2>
                <p>Use every feature for seven days. If it fits the way you work, pay once for one PC.</p>
              </div>
              <p className="launch-local"><ShieldCheck size={19} aria-hidden /> Layouts stay on your PC.</p>
            </div>
            <StriderPricing />
          </div>
        </section>

        <section id="faq" className="wrap launch-wrap launch-section launch-faq" aria-labelledby="faq-title">
          <h2 id="faq-title">Before you download</h2>
          <div className="faq">
            {productFaq.map(([question, answer]) => (
              <details key={question}><summary>{question}</summary><div className="answer"><p>{answer}</p></div></details>
            ))}
            <details><summary>I bought an earlier version. How do I get help?</summary><div className="answer"><p>Keep your receipt and <a href="/support/#previous">contact support with your order reference</a> before buying again.</p></div></details>
            <details><summary>Where can I ask about a refund?</summary><div className="answer"><p>Start with your Dodo Payments receipt or email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. See the <a href="/terms/">purchase terms</a>.</p></div></details>
          </div>
        </section>
        <section className="wrap launch-wrap launch-section closing" aria-labelledby="closing-title">
          <h2 id="closing-title">Try it with your own apps.</h2>
          <p>Open two windows you use every day. Pair them, adjust the split and save your first workspace.</p>
          <DownloadButtons />
          <a href="/install/">Installation guide and checksum</a>
        </section>
      </main>
      <Footer />
    </>
  );
}
