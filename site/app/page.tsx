import ProductSchema, { productFaq } from './components/ProductSchema';
import { Footer, Header } from './components/Chrome';
import StripDemo from './components/StripDemo';
import Studio from './components/Studio';
import KeyStage from './components/KeyStage';
import WorkspacePreview from './components/WorkspacePreview';
import SendToPC from './components/SendToPC';
import { ArrowUpRight, Check, Monitor, Play } from 'lucide-react';
import './studio.css';
import './store.css';

import { existsSync } from 'node:fs';
import LaunchActions from './components/LaunchActions';


import Keys from './components/Keys';

import StriderPricing from './components/StriderPricing';
import { landingPages } from './landing-pages';

import { APP_VERSION, STORE_STATUS, STORE_URL, SUPPORT_EMAIL, VIDEO_SRC, VIDEO_POSTER, PRICE } from './site';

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
    q: 'I have an earlier version. Do I need to pay again?',
    a: <p>Keep your existing receipt and contact <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> before buying. Previous purchases do not automatically appear in a Microsoft account.</p>,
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
        The desktop app has no usage analytics or tracking. The Store edition keeps your layouts on your PC. Microsoft handles purchase and delivery. The <a href="/privacy/">privacy policy</a> has the details.
      </p>
    ),
  },
  {
    q: 'Can I get a refund?',
    a: (
      <p>
        Microsoft handles refund requests for Store purchases. Check your Microsoft order history for eligibility. See <a href="/terms/">purchase terms</a>.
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
          <div className="hero-grid wrap">
          <div className="intro-copy">
            <a className="release-link" href="/release-notes/"><span>v{APP_VERSION}</span> Automatic workspaces <ArrowUpRight size={15} aria-hidden/></a>
            <h1 id="hero-title">Your desk. <span>One shortcut.</span></h1>
            <p>Strider is a scrolling window manager for Windows. Link a layout to your editor or desk display. Strider puts the windows you already have open back in place.</p>
            <div className="intro-links">
              <a href={STORE_URL || '#pricing'} className="btn btn-primary"><Monitor aria-hidden/> {STORE_URL ? 'Download for Windows' : STORE_STATUS}</a>
              <a className="btn" href="#play"><Play aria-hidden/> Try the demo</a>
            </div>
            <div className="fineprint">{STORE_URL ? 'One-time purchase' : <>Planned price · ${PRICE} USD once</>} · <a href="/install/#compatibility">Check app compatibility</a></div>
            <SendToPC />
          </div>
          <KeyStage />
          </div>
          <div className="safety-row wrap"><span><Monitor aria-hidden/>Windows 10 &amp; 11 x64</span><span><Check aria-hidden/>No admin rights</span><span><Check aria-hidden/>Restores on quit</span><a href="/install/#compatibility">Adobe app limitations</a></div>
        </section>
        <section id="how" className="band story" aria-labelledby="how-title">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">How it works</span>
              <h2 id="how-title">Try it on a virtual desktop.</h2>
              <p className="lede">Swipe between apps, pair two windows or fit all three in a Bento grid. Your own desktop stays untouched.</p>
            </div>
            <Studio />
            <div className="workflow">
              <a href="/guides/split-screen-windows/"><span>01 / Quick Pair</span><strong>Write with a reference.</strong><p>Put your draft on the left and your source on the right. Drag the divider in Settings to give either app 25% to 75% of the screen.</p><ArrowUpRight aria-hidden/></a>
              <a href="/features/capslock-shortcuts/"><span>02 / Scrolling strip</span><strong>Check one more thing.</strong><p>Open a chat or a terminal. It joins the strip without shrinking your work. Hold CapsLock and tap an arrow to glide back.</p><ArrowUpRight aria-hidden/></a>
              <a href="/guides/save-window-layouts/"><span>03 / Saved layouts</span><strong>Start here tomorrow.</strong><p>Save your layout in Workspaces and pin it. Press CapsLock+L to launch supported apps and restore the arrangement.</p><ArrowUpRight aria-hidden/></a>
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
            <LaunchActions location="demo" />
          </div>
        </section>

        <section id="features" className="band" aria-labelledby="features-title">
          <WorkspacePreview />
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
              <h2 id="pricing-title">One purchase. Your whole workspace.</h2>
              <p className="lede">Explore the browser demo before buying. The desktop app has no subscription or trial.</p>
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
              Start with two open apps. Pair them in Home.
            </p>
            <LaunchActions location="closing" />
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
