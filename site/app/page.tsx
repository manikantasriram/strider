import Image from 'next/image';
import { Play, ArrowUpRight, Columns3, Grid2X2, Keyboard, Layers, ShieldCheck } from 'lucide-react';
import { Footer, Header, Logo } from './components/Chrome';
import { DownloadButtons } from './components/GetButtons';
import ProductSchema, { productFaq } from './components/ProductSchema';
import Keys from './components/Keys';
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
            <a className="product-emblem" href="/release-notes/" aria-label="What’s new in Strider 1.0"><Logo /></a>
            <h1 id="hero-title">A scrolling window manager<br /> for <em>Windows.</em></h1>
            <p className="launch-subtitle">Strider lines up your apps side by side. Scroll to the next window without shrinking the one you’re working in.</p>
            <div className="launch-buttons">
              <DownloadButtons />
              <a className="btn launch-secondary" href="#demo"><Play size={16} aria-hidden /> Try the demo</a>
            </div>
            <p className="launch-meta">Free for 7 days · ${PRICE} once · <a href="/install/#compatibility" aria-label="Check compatibility">Windows 10 &amp; 11 (x64)</a></p>
          </div>
        </section>
        <section className="wrap launch-wrap launch-demo" id="demo" aria-label="Try Strider in your browser">
          <div className="launch-demo-frame"><StripDemo /></div>
        </section>
        <div className="feature-ribbon" aria-hidden="true">
          <div>{[...highlights,...highlights].map((feature, i) => <span key={i}>{feature}</span>)}</div>
        </div>
        <section className="wrap launch-wrap layout-preview launch-section" id="layouts" aria-labelledby="layouts-title">
          <div>
            <h2 id="layouts-title">Your windows, three ways.</h2>
            <p>Scroll through a project, pair two apps for a comparison, or fit everything into a grid. Switch layouts below to see how the same three windows move.</p>
            <a href="/guide/">Read the guide <ArrowUpRight size={16} aria-hidden /></a>
          </div>
          <LaunchStage />
        </section>

        <section className="wrap launch-wrap launch-section launch-features" id="features" aria-labelledby="features-title">
          <div className="launch-heading">
            <h2 id="features-title">Make it yours.</h2>
            <p>Save a layout for each project. Bring it back when you open an app or reconnect a display.</p>
          </div>
          <div className="launch-bento">
            <a className="launch-tile launch-tile-pair" href="/guides/split-screen-windows/">
              <div className="launch-tile-copy">
                <Grid2X2 size={23} aria-hidden />
                <h3>Quick Pair</h3>
                <p>Drag the divider to give your editor more room without hiding your reference.</p>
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
                <p>Bring open windows into one view. Return to the strip when you need more room.</p>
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
                <p>Bring back your usual arrangement and link it to a display. Display profiles are in beta.</p>
              </div>
              <div className="launch-tile-media">
                <Image src="/media/displays.webp" width={1440} height={900} alt="Strider settings for linking a workspace to a display configuration" />
              </div>
              <ArrowUpRight className="launch-tile-link" size={23} aria-hidden />
            </a>
            <div className="launch-tile launch-tile-meeting">
              <div className="launch-tile-copy">
                <h3>Pause for a meeting</h3>
                <p>Step away from tiling for 15, 30 or 60 minutes. Strider resumes automatically.</p>
              </div>
              <div className="time-samples" aria-hidden="true"><span>15m</span><span>30m</span><span>60m</span></div>
            </div>
            <div className="launch-tile launch-tile-looks">
              <div className="launch-tile-copy">
                <h3>My presets</h3>
                <p>Save up to 12 combinations of spacing, dimming and motion. Switch from editing to presenting in a click.</p>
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
                <h2 id="pricing-title">One price. One PC.</h2>
                <p>Try every feature for seven days. No card required.</p>
              </div>
              <p className="launch-local"><ShieldCheck size={19} aria-hidden /> Layouts stay on your PC.</p>
            </div>
            <StriderPricing />
          </div>
        </section>

        <section id="faq" className="wrap launch-wrap launch-section launch-faq" aria-labelledby="faq-title">
          <h2 id="faq-title">Common questions</h2>
          <div className="faq">
            {productFaq.map(([question, answer]) => (
              <details key={question}><summary>{question}</summary><div className="answer"><p>{answer}</p></div></details>
            ))}
            <details><summary>I bought an earlier version. How do I get help?</summary><div className="answer"><p>Keep your receipt and <a href="/support/#previous">contact support with your order reference</a> before buying again.</p></div></details>
            <details><summary>Where can I ask about a refund?</summary><div className="answer"><p>Start with your Dodo Payments receipt or email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. See the <a href="/terms/">purchase terms</a>.</p></div></details>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
