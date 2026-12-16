import Image from 'next/image';
import { ArrowDownRight, ArrowUpRight, Columns3, Grid2X2, Keyboard, Layers, Monitor, ShieldCheck } from 'lucide-react';
import { Footer, Header } from './components/Chrome';
import { DownloadButtons } from './components/GetButtons';
import ProductSchema, { productFaq } from './components/ProductSchema';
import Keys from './components/Keys';
import LaunchStage from './components/LaunchStage';
import StripDemo from './components/StripDemo';
import StriderPricing from './components/StriderPricing';
import { PRICE, SUPPORT_EMAIL } from './site';
import './direct.css';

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
          <div className="wrap launch-wrap launch-hero-grid">
            <div className="launch-intro">
              <p className="launch-specific"><Monitor size={16} aria-hidden /> Windows 10 &amp; 11 · x64</p>
              <h1 id="hero-title">More room.<em>Less juggling.</em></h1>
              <p className="launch-subtitle">Strider puts your open apps on a scrolling strip. Keep each one at the width you choose, then bring the next into view with a shortcut.</p>
              <div className="launch-buttons">
                <DownloadButtons />
                <a className="btn launch-secondary" href="#demo">Try the demo <ArrowDownRight size={18} aria-hidden /></a>
              </div>
              <p className="launch-meta">${PRICE} USD once <span aria-hidden="true">·</span> <a href="/install/#compatibility">Check compatibility</a></p>
            </div>
            <LaunchStage />
          </div>
        </section>

        <section className="launch-demo" id="demo" aria-labelledby="demo-title">
          <div className="wrap launch-wrap launch-section">
            <div className="launch-heading">
              <h2 id="demo-title">Open another window.</h2>
              <p>See how the strip makes room. Try the width controls, drag a window, or fit everything together with Bento Grid.</p>
            </div>
            <div className="launch-demo-frame"><StripDemo /></div>
          </div>
        </section>

        <section className="wrap launch-wrap launch-section launch-features" id="features" aria-labelledby="features-title">
          <div className="launch-heading">
            <h2 id="features-title">Arrange your desk once.</h2>
            <p>Start with the apps you already have open. Switch layouts as the work changes, then save the ones you want to reuse.</p>
          </div>
          <div className="launch-bento">
            <a className="launch-tile launch-tile-pair" href="/guides/split-screen-windows/">
              <div className="launch-tile-copy">
                <Grid2X2 size={23} aria-hidden />
                <h3>Quick Pair</h3>
                <p>Give your editor more space and keep the reference beside it. Drag the divider to adjust the split.</p>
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
                <h2 id="pricing-title">Make it your workspace.</h2>
                <p>One purchase for Strider on Windows. No subscription or desktop trial.</p>
              </div>
              <p className="launch-local"><ShieldCheck size={19} aria-hidden /> Layouts stay on your PC.</p>
            </div>
            <StriderPricing />
          </div>
        </section>

        <section id="faq" className="wrap launch-wrap launch-section launch-faq" aria-labelledby="faq-title">
          <h2 id="faq-title">Questions before you buy?</h2>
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
