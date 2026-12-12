import ProductSchema, { productFaq } from './components/ProductSchema';
import { Footer, Header } from './components/Chrome';
import StripDemo from './components/StripDemo';
import Studio from './components/Studio';
import SendToPC from './components/SendToPC';
import { ArrowDownToLine, ArrowUpRight, Check, Monitor, Play } from 'lucide-react';
import './studio.css';

import { existsSync } from 'node:fs';
import LaunchActions from './components/LaunchActions';


import Keys from './components/Keys';

import StriderPricing from './components/StriderPricing';
import { landingPages } from './landing-pages';

import { APP_VERSION, CHECKOUT_URL, DOWNLOAD_URL, SUPPORT_EMAIL, VIDEO_SRC, VIDEO_POSTER, PRICE, TRIAL_DAYS } from './site';

const FAQ: { q: string; a: React.ReactNode }[] = [
  {
    q: 'Can Strider lose my windows?',
    a: (
      <p>
        Strider restores the previous window positions when you quit. If Strider crashes, it tries to restore your windows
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
        The two-key shortcuts use CapsLock, which may overlap with custom keyboard mappings. Shift+CapsLock still toggles Caps Lock. Every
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
        The desktop app has no usage analytics or tracking. It contacts Dodo Payments for licence activation and checks. The <a href="/privacy/">privacy policy</a> has the details.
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
      <main id="main" className="home">
        <ProductSchema />
        <section className="intro-stage" aria-labelledby="hero-title">
          <div className="intro-copy wrap">
            <a className="release-link" href="/release-notes/"><span>v{APP_VERSION}</span> Meet Quick Pair <ArrowUpRight size={15} aria-hidden/></a>
            <h1 id="hero-title">One screen. <span>More room.</span></h1>
            <p>Strider is a scrolling window manager for Windows. Pair two apps, glide to the next, or see them all at once.</p>
            <div className="intro-links">
              <a href={DOWNLOAD_URL} download className="btn btn-primary"><ArrowDownToLine aria-hidden/> Download for Windows</a>
              <a className="btn" href="#demo"><Play aria-hidden/> Try the live demo</a>
            </div>
            <div className="fineprint">{TRIAL_DAYS} days free · No card required · <a href="#pricing">${PRICE} once</a></div>
            <SendToPC />
          </div>
          <Studio />
          <div className="safety-row wrap"><span><Monitor aria-hidden/>Windows 10 &amp; 11 x64</span><span><Check aria-hidden/>No admin rights</span><span><Check aria-hidden/>Restores on quit</span><a href="/guide/#install">Unsigned installer · Verify SHA-256</a></div>
        </section>
        <section id="how" className="band story" aria-labelledby="how-title">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">How it works</span>
              <h2 id="how-title">Keep the work in front of you.</h2>
              <p className="lede">A brief, a browser and an editor fit on one laptop. You decide how much space each one gets.</p>
            </div>
            <div className="workflow">
              <a href="/guides/split-screen-windows/"><span>01 / Quick Pair</span><strong>Write with a reference.</strong><p>Put your draft on the left and your source on the right. Give the draft two thirds of the screen and swap sides when you need to.</p><ArrowUpRight aria-hidden/></a>
              <a href="/features/capslock-shortcuts/"><span>02 / Scrolling strip</span><strong>Check one more thing.</strong><p>Open a chat or a terminal. It joins the strip without shrinking your work. Hold CapsLock and tap an arrow to glide back.</p><ArrowUpRight aria-hidden/></a>
              <a href="/guides/save-window-layouts/"><span>03 / Saved layouts</span><strong>Start here tomorrow.</strong><p>Save this arrangement as Writing. Next time, open your apps and choose Writing from the tray to put them back in place.</p><ArrowUpRight aria-hidden/></a>
            </div>
            {(VIDEO_SRC || existsSync('public/media/strider-workspace.mp4')) &&
              <figure className="real-film"><video controls playsInline preload="none" poster={VIDEO_POSTER || '/media/strider-workspace.webp'} aria-label="Recorded Strider walkthrough on Windows">
                <source src={VIDEO_SRC || '/media/strider-workspace.mp4'} type="video/mp4"/>
                <track src="/media/strider-workspace.vtt" kind="captions" srcLang="en" label="English"/>
              </video><figcaption>On a real Windows desktop. Watch the strip grow, then switch to Bento Grid.</figcaption></figure>}
          </div>
        </section>
        <section className="demo-section" id="demo" aria-labelledby="demo-title">
          <div className="wrap">
            <div className="section-head">
              <h2 id="demo-title">Take the strip for a spin.</h2>
              <p className="lede">Open a window, change its width, then try Bento Grid. This demo runs in your browser and leaves your desktop alone.</p>
            </div>
            <div className="desk-frame">
              <StripDemo />
            </div>
            <LaunchActions downloadUrl={DOWNLOAD_URL} checkoutUrl={CHECKOUT_URL} location="demo" />
          </div>
        </section>

        <section id="features" className="band" aria-labelledby="features-title">
          <div className="wrap feature-duo">
            <div>
              <span className="eyebrow">Your desktop, your rules</span>
              <h2 id="features-title">Set it up once.</h2>
              <p className="lede">Keep chat pinned to the edge. Stack terminals in one column. Give your browser a default width or tell Strider to leave an app alone.</p>
              <p>Each monitor gets its own strip. Switch to fixed zones for precise placement, or pause tiling from the tray.</p>
              <a href="/guide/#settings">Explore settings →</a>
            </div>
            <img width="780" height="700" src="/strider-settings-preview.webp" alt="Strider settings on Windows" loading="lazy" decoding="async"/>
          </div>
        </section>
        <section id="shortcuts" aria-labelledby="shortcuts-title">
          <div className="wrap keys-panel">
            <div><h2 id="shortcuts-title">Less reaching for the mouse.</h2>
              <p>Hold CapsLock to see the shortcut sheet. Prefer Ctrl+Alt? Change it in Settings.</p>
              <a href="/shortcuts/">See all shortcuts →</a>
            </div>
            <div>{[['Move between windows','CapsLock+→'],['Search open windows','CapsLock+Space'],['Fit windows in Bento Grid','CapsLock+B'],['Undo a layout change','CapsLock+U']].map(([label,combo]) => <div key={label}><span>{label}</span><Keys combo={combo}/></div>)}</div>
          </div>
        </section>

        <section id="pricing" aria-labelledby="pricing-title">
          <div className="wrap pricing-wrap">
            <div className="section-head">
              <h2 id="pricing-title">Try it free. Buy it once.</h2>
              <p className="lede">Use every feature for 14 days. No card, no automatic charge, no subscription.</p>
            </div>
            <StriderPricing />
          </div>
        </section>

        <section aria-labelledby="comparison-title">
          <div className="wrap">
            <div className="section-head"><h2 id="comparison-title">Find your Windows workflow.</h2></div>
            <div className="learn-links">
              {Object.entries(landingPages).map(([path,[title]]) => <a key={path} href={'/'+path+'/'}>{title} <ArrowUpRight size={16} aria-hidden/></a>)}
            </div>
          </div>
        </section>
        <section id="faq" className="band" aria-labelledby="faq-title">
          <div className="wrap" style={{ maxWidth: 860 }}>
            <div className="section-head">
              <span className="eyebrow">FAQ</span>
              <h2 id="faq-title">Questions, answered.</h2>
            </div>
            <div className="faq">
              {productFaq.map(([question, answer]) => (
                <details key={question}>
                  <summary>{question}</summary>
                  <div className="answer"><p>{answer}</p></div>
                </details>
              ))}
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
              Get your screen back.
            </h2>
            <p className="lede">
              Start with two open apps. Pair them in Settings → Windows.
            </p>
            <LaunchActions downloadUrl={DOWNLOAD_URL} checkoutUrl={CHECKOUT_URL} location="closing" />
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
