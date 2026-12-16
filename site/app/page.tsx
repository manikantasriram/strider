import Image from 'next/image';
import { ArrowRight, ArrowUpRight, Columns3, Grid2X2, Layers, Monitor } from 'lucide-react';
import { Footer, Header } from './components/Chrome';
import { DownloadButtons } from './components/GetButtons';
import ProductSchema, { productFaq } from './components/ProductSchema';
import Keys from './components/Keys';
import StripDemo from './components/StripDemo';
import StriderPricing from './components/StriderPricing';
import { PRICE, SUPPORT_EMAIL } from './site';
import './direct.css';

const features = [
  { Icon: Columns3, title: 'Scroll between windows', copy: 'Keep apps at the widths you choose. Move sideways through the strip as more windows open.', href: '/features/capslock-shortcuts/' },
  { Icon: Grid2X2, title: 'Pair or tile a whole display', copy: 'Put two windows side by side with Quick Pair, or bring the whole strip into view with Bento Grid.', href: '/features/bento-grid/' },
  { Icon: Layers, title: 'Return to a saved workspace', copy: 'Reuse window layouts and link a workspace to a display. Display profiles are in beta.', href: '/guides/save-window-layouts/' },
];

const shortcuts = [
  ['Move between windows', 'CapsLock+→'],
  ['Search open windows', 'CapsLock+Space'],
  ['Fit windows in Bento Grid', 'CapsLock+B'],
  ['Undo a layout change', 'CapsLock+U'],
];

export default function Home() {
  return (
    <>
      <Header />
      <main id="main" className="direct-home">
        <ProductSchema />
        <section className="direct-hero">
          <div className="wrap direct-wrap">
            <div className="direct-intro">
              <div>
                <p className="direct-kicker"><Monitor size={16} aria-hidden /> Windows 10 &amp; 11 · x64</p>
                <h1>Put every window<br className="direct-break" /> in its place.</h1>
              </div>
              <div className="direct-intro-actions">
                <p>Strider is a scrolling window manager. Arrange your apps once, move between them with shortcuts and bring layouts back when you need them.</p>
                <div className="direct-buttons">
                  <DownloadButtons />
                  <a className="btn" href="#demo">Try the demo <ArrowRight size={17} aria-hidden /></a>
                </div>
                <p className="direct-meta">${PRICE} USD once · <a href="/install/#compatibility">Check app compatibility</a></p>
              </div>
            </div>
            <figure className="direct-shot">
              <div className="direct-shot-bar">
                <span><Columns3 size={17} aria-hidden /> Strider</span>
                <a href="/release-notes/">Version 1.0 <ArrowUpRight size={15} aria-hidden /></a>
              </div>
              <Image src="/strider-settings-preview.webp" alt="Strider settings showing a workspace with a visual overview of open windows" width={960} height={720} preload />
            </figure>
          </div>
        </section>

        <section className="direct-section wrap direct-wrap" id="features" aria-labelledby="features-title">
          <h2 id="features-title">A layout for the way you work.</h2>
          <div className="direct-features">
            {features.map(({ Icon, title, copy, href }) => (
              <a className="direct-feature" key={title} href={href}>
                <Icon size={24} strokeWidth={1.7} aria-hidden />
                <h3>{title}</h3>
                <p>{copy}</p>
                <ArrowUpRight size={18} aria-hidden />
              </a>
            ))}
          </div>
        </section>

        <section className="direct-demo" id="demo" aria-labelledby="demo-title">
          <div className="direct-section wrap direct-wrap">
            <h2 id="demo-title">Try the scrolling workspace.</h2>
            <p className="direct-lede">Add a window, adjust its width or switch to Bento Grid. This demo runs in your browser.</p>
            <div className="direct-demo-frame"><StripDemo /></div>
          </div>
        </section>

        <section id="shortcuts" className="direct-section direct-shortcuts wrap direct-wrap" aria-labelledby="shortcuts-title">
          <div>
            <h2 id="shortcuts-title">Move faster with CapsLock.</h2>
            <p className="direct-lede">Hold CapsLock to see the shortcut sheet. You can also set your own Ctrl+Alt shortcuts.</p>
            <a href="/shortcuts/">See all shortcuts <ArrowUpRight size={16} aria-hidden /></a>
          </div>
          <dl>{shortcuts.map(([label, combo]) => (
            <div key={label}><dt>{label}</dt><dd><Keys combo={combo} /></dd></div>
          ))}</dl>
        </section>

        <section id="pricing" className="direct-section wrap direct-wrap" aria-labelledby="pricing-title">
          <h2 id="pricing-title">Pay once. Put Strider to work.</h2>
          <p className="direct-lede">No subscription or desktop trial. You can try the browser demo anytime.</p>
          <StriderPricing />
        </section>

        <section id="faq" className="direct-section direct-faq wrap direct-wrap" aria-labelledby="faq-title">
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
