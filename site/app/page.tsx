import Image from 'next/image';
import { ArrowDown, ArrowUpRight, Columns3, Grid2X2, Keyboard, Layers } from 'lucide-react';
import { Download, Footer, Logo } from './components/Chrome';
import Schema from './components/Schema';
import Keys from './components/Keys';
import KeyStage from './components/KeyStage';
import Versus from './components/Versus';
import ProductMark from './components/ProductMark';
import LaunchStage from './components/LaunchStage';
import StripDemo from './components/StripDemo';
import { FAQ } from './faq';
import { APP_VERSION, INSTALLER_SIZE, REPO_URL } from './site';
import SectionNav from './components/SectionNav';
import './direct.css';
import './product.css';

const shortcuts = [
  ['Move between windows', 'CapsLock+→'],
  ['Find an open window', 'CapsLock+Space'],
  ['Switch to Bento Grid', 'CapsLock+B'],
];

const MORE = [
  ['Scratchpad', 'Keep one window, such as notes or music, a key press away.'],
  ['Fill the screen', 'One key shows exactly two, three, four or one windows.'],
  ['Zones', 'Fixed areas for a wide monitor, from ready layouts or your own grid.'],
  ['Stacks and tabs', 'Share a column between windows, or put them behind tabs.'],
  ['Rules', 'Give an app its own width, edge or workspace, or leave it alone.'],
  ['Undo', 'Step back through your last 30 changes on each display.'],
  ['Overview and search', 'See live pictures of your windows, or type part of a title.'],
  ['Backup', 'Put your settings and layouts in one file and open it on another PC.'],
];

export default function Home() {
  return (
    <>
      <main id="main" className="launch-home product">
        <Schema />
        <div className="product-rail">
          <header>
            <a href="/" className="brand"><Logo />Strider</a>
            <a className="version" href="/release-notes/">{APP_VERSION}</a>
          </header>
          <div className="art"><ProductMark /></div>
          <div className="pitch">
            <h1>A scrolling window manager <em>for Windows.</em></h1>
            <p>Arrange windows in a continuous horizontal workspace, navigate with keyboard shortcuts, and keep each application at a practical width.</p>
            <div className="purchase-row">
              <Download />
              <a href={REPO_URL} className="btn buy-link" rel="noopener noreferrer">Source code</a>
            </div>
            <p className="fine-print">Free and open source · MIT license · No account</p>
          </div>
          <div className="rail-links">
            <a href="/install/">Windows 10 &amp; 11 · x64 · {INSTALLER_SIZE}</a>
            <a href="#demo" className="mobile-demo">Try the demo <ArrowDown size={14} aria-hidden /></a>
            <a href="/guide/" className="desk-guide">User guide <ArrowUpRight size={14} aria-hidden /></a>
          </div>
        </div>
        <div className="chapters">
          <SectionNav />
          <section className="wrap launch-wrap launch-section launch-demo" id="demo" aria-labelledby="demo-heading">
            <div className="chapter-label">Interactive demo</div>
            <h2 id="demo-heading">Keep your workspace in view.</h2>
            <p className="lead">Arrange applications along a scrolling strip without forcing every window to fit on one screen. Switch to Bento Grid for an overview.</p>
            <div className="launch-demo-frame"><StripDemo /></div>
            <div className="demo-notes"><span>Built with Rust and Win32</span><a href="/engineering/">Inside Strider <ArrowUpRight size={15} aria-hidden /></a></div>
          </section>
        <section className="wrap launch-wrap launch-section compare-strip" id="compare" aria-labelledby="compare-title">
          <div className="launch-heading">
            <h2 id="compare-title">How layouts handle additional windows</h2>
            <p>Compare how scrolling and conventional tiling layouts allocate space as more windows open.</p>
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
            <h2 id="features-title">Workspaces that adapt to your workflow.</h2>
            <p>Every display has nine workspaces you can name. Press <Keys combo="CapsLock+F1 to F9" /> to switch. Working across two screens? Press <Keys combo="CapsLock+M" /> to move a window to the other display, even when it’s empty.</p>
          </div>
          <div className="launch-bento">
            <a className="launch-tile launch-tile-pair" href="/guides/split-screen-windows/">
              <div className="launch-tile-copy">
                <Grid2X2 size={23} aria-hidden />
                <h3>Quick Pair</h3>
                <p>Choose two windows and adjust the split. Give your code two thirds of the screen and keep the preview in the rest.</p>
              </div>
              <div className="launch-tile-media">
                <Image src="/media/home.webp" width={1440} height={900} alt="Strider’s Home screen with two selected apps and the width control" />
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
                <h3>Saved layouts</h3>
                <p>One key opens the apps you use together and puts them back in place. Link a layout to your monitors and it returns when you dock. Display profiles are in beta.</p>
              </div>
              <div className="launch-tile-media">
                <Image src="/media/workspaces.webp" width={1440} height={900} alt="Strider’s Workspaces screen, with a name and window count for each workspace" />
              </div>
              <ArrowUpRight className="launch-tile-link" size={23} aria-hidden />
            </a>
            <div className="launch-tile launch-tile-meeting">
              <div className="launch-tile-copy">
                <h3>Present without interruptions</h3>
                <p>Pause tiling for a call. Move windows by hand while you share your screen, then let Strider resume automatically. It can also pause by itself during calls and slideshows.</p>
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
                <p>Hold CapsLock to see the shortcuts. Change any Ctrl+Alt shortcut, or give a command a second one.</p>
              </div>
              <dl>{shortcuts.map(([label, combo]) => (
                <div key={label}><dt>{label}</dt><dd><Keys combo={combo} /></dd></div>
              ))}</dl>
              <ArrowUpRight className="launch-tile-link" size={23} aria-hidden />
            </a>
          </div>
          <dl className="more-features">{MORE.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
        </section>

        <section className="wrap launch-wrap launch-section guides" aria-labelledby="guides-title">
          <div className="chapter-label">Field guide</div>
          <h2 id="guides-title">Guides and comparisons</h2>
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
        <section id="faq" className="wrap launch-wrap launch-section launch-faq" aria-labelledby="faq-title">
          <h2 id="faq-title">Before you download</h2>
          <div className="faq">
            {FAQ.map(([question, answer]) => (
              <details key={question}><summary>{question}</summary><div className="answer"><p>{answer}</p></div></details>
            ))}
          </div>
        </section>
        <section className="wrap launch-wrap launch-section closing" aria-labelledby="closing-title">
          <h2 id="closing-title">Set up your workspace</h2>
          <p>Explore installation requirements, configure your preferred layout, and save a workspace for later.</p>
          <Download />
          <a href="/install/">Installation guide and checksum</a>
        </section>
        <Footer />
        </div>
      </main>
    </>
  );
}
