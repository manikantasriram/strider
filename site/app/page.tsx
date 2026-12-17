import Image from 'next/image';
import { ArrowDown, ArrowUpRight, Columns3, Grid2X2, Keyboard, Layers, ShieldCheck } from 'lucide-react';
import { Footer, Logo } from './components/Chrome';
import { DownloadButtons } from './components/GetButtons';
import ProductSchema, { productFaq } from './components/ProductSchema';
import Keys from './components/Keys';
import KeyStage from './components/KeyStage';
import Versus from './components/Versus';
import ProductMark from './components/ProductMark';
import LaunchStage from './components/LaunchStage';
import StripDemo from './components/StripDemo';
import StriderPricing from './components/StriderPricing';
import { CHECKOUT_URL, PRICE, SUPPORT_EMAIL } from './site';
import SectionNav from './components/SectionNav';
import './direct.css';
import './product.css';

const shortcuts = [
  ['Move between windows', 'CapsLock+→'],
  ['Find an open window', 'CapsLock+Space'],
  ['Switch to Bento Grid', 'CapsLock+B'],
];

export default function Home() {
  return (
    <>
      <main id="main" className="launch-home product">
        <ProductSchema />
        <div className="product-rail">
          <header>
            <a href="/" className="brand"><Logo />Strider</a>
            <a className="version" href="/release-notes/">1.0.0 · Build 2 <ArrowUpRight size={14} aria-hidden /></a>
          </header>
          <div className="art"><ProductMark /></div>
          <div className="pitch">
            <h1>A scrolling window manager <em>for Windows.</em></h1>
            <p>Open a terminal without shrinking your editor. Scroll to your browser or send it to a second screen with one shortcut.</p>
            <div className="purchase-row">
              <DownloadButtons />
              <a href={CHECKOUT_URL || "#pricing"} className="btn buy-link">{CHECKOUT_URL ? `Buy for $${PRICE}` : "Pricing"}</a>
            </div>
            <p className="fine-print">Free for 7 days from download · No card required</p>
          </div>
          <div className="rail-links">
            <a href="/install/">Windows 10 &amp; 11 · x64 · 4.59 MB</a>
            <a href="#demo" className="mobile-demo">Try the demo <ArrowDown size={14} aria-hidden /></a>
            <a href="/guide/" className="desk-guide">User guide <ArrowUpRight size={14} aria-hidden /></a>
          </div>
        </div>
        <div className="chapters">
          <SectionNav />
          <section className="wrap launch-wrap launch-section launch-demo" id="demo" aria-labelledby="demo-heading">
            <div className="chapter-label">Interactive demo</div>
            <h2 id="demo-heading">Open more. Keep your space.</h2>
            <p className="lead">Open a terminal next to your code. Your editor keeps its width. Move along the strip with the arrows, or choose Grid to see every window at once.</p>
            <div className="launch-demo-frame"><StripDemo /></div>
            <div className="demo-notes"><span>Built with Rust and Win32</span><a href="/engineering/">Inside Strider <ArrowUpRight size={15} aria-hidden /></a></div>
          </section>
        <section className="wrap launch-wrap launch-section compare-strip" id="compare" aria-labelledby="compare-title">
          <div className="launch-heading">
            <h2 id="compare-title">What happens to the fifth window?</h2>
            <p>Add two more apps below. Watch how much of a document you can still read in each layout.</p>
          </div>
          <Versus />
        </section>
        <section className="wrap launch-wrap layout-preview launch-section lesson" id="keys" aria-labelledby="keys-title">
          <div>
            <h2 id="keys-title">Switch apps without losing your place.</h2>
            <p>Writing with a browser open? Hold <Keys combo="CapsLock" /> and tap an arrow to check a source. Tap the opposite arrow to go straight back to your draft.</p>
            <p>Lost a window? Press <Keys combo="CapsLock+Space" /> and start typing its name.</p>
            <a href="/shortcuts/">Explore shortcuts <ArrowUpRight size={16} aria-hidden /></a>
          </div>
          <KeyStage />
        </section>
        <section className="wrap launch-wrap layout-preview launch-section modes" id="layouts" aria-labelledby="layouts-title">
          <div>
            <h2 id="layouts-title">One desktop, three ways to work.</h2>
            <p>Scroll while you work. Pair a spreadsheet with a report to check the numbers. When it’s time to share your screen, switch to Bento Grid to see everything at once.</p>
            <a href="/guide/">Set up your first layout <ArrowUpRight size={16} aria-hidden /></a>
          </div>
          <LaunchStage />
        </section>

        <section className="wrap launch-wrap launch-section launch-features" id="features" aria-labelledby="features-title">
          <div className="launch-heading">
            <h2 id="features-title">Back at your desk in one shortcut.</h2>
            <p>Save the apps you use together as a workspace. Working across two screens? Press <Keys combo="CapsLock+M" /> to move a window to the other display, even when it’s empty.</p>
          </div>
          <div className="launch-bento">
            <a className="launch-tile launch-tile-pair" href="/guides/split-screen-windows/">
              <div className="launch-tile-copy">
                <Grid2X2 size={23} aria-hidden />
                <h3>Quick Pair</h3>
                <p>Choose two windows and adjust the split. Give your code two thirds of the screen and keep the preview in the rest.</p>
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

        <section className="wrap launch-wrap launch-section guides" aria-labelledby="guides-title">
          <div className="chapter-label">Field guide</div>
          <h2 id="guides-title">Start with your workday.</h2>
          <div className="topics">
            {[
              ['Split screen on Windows', '/guides/split-screen-windows/'],
              ['Save a layout for your second monitor', '/guides/save-window-layouts/'],
              ['Compare Strider and FancyZones', '/vs/fancyzones-alternative/'],
              ['Find a Windows alternative to niri', '/vs/niri-for-windows/'],
              ['Check which Windows apps work', '/install/#compatibility'],
              ['See the latest changes', '/release-notes/'],
            ].map(([title, url]) => <a key={url} href={url}>{title}<ArrowUpRight size={17} aria-hidden /></a>)}
          </div>
        </section>
        <section id="pricing" className="launch-pricing" aria-labelledby="pricing-title">
          <div className="wrap launch-wrap launch-section">
            <div className="launch-heading">
              <div>
                <h2 id="pricing-title">Seven days free. Then $12 once.</h2>
                <p>Try Strider with the apps you rely on. Keep your setup on one PC with a single purchase. No subscription or automatic charge.</p>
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
          <h2 id="closing-title">Give your next window more room.</h2>
          <p>Open two windows you use every day. Pair them, adjust the split and save your first workspace.</p>
          <DownloadButtons />
          <a href="/install/">Installation guide and checksum</a>
        </section>
        <Footer />
        </div>
      </main>
    </>
  );
}
