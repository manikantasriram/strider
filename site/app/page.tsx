import { Download, Footer, Header } from './components/Chrome';
import Compare from './components/Compare';
import Demo from './components/Demo';
import Keys from './components/Keys';
import Schema from './components/Schema';
import Shot from './components/Shot';
import { FAQ } from './faq';
import { REPO_URL } from './site';

const FEATURES: [string, [string, string][]][] = [
  ['Arrange', [
    ['Pair', 'Two windows side by side, split anywhere from 25 to 75%.'],
    ['Grid', 'Every window on one screen. Drag an edge and its neighbor makes room.'],
    ['Fill', 'One key shows exactly 1, 2, 3 or 4 windows across the screen.'],
    ['Zones', 'Fixed areas for a wide monitor, from ready layouts or your own grid.'],
    ['Stacks and tabs', 'Share a column between windows, or put them behind tabs.'],
  ]],
  ['Move', [
    ['Workspaces', 'Nine on every display, named for what you do there.'],
    ['Scratchpad', 'One window, such as notes or music, that a key shows and hides.'],
    ['Search', 'Type part of a title to jump to any window.'],
    ['Overview', 'Live pictures of every window on the display.'],
    ['Mouse and touchpad', 'Pan with the wheel, swipe, or let focus follow the pointer.'],
  ]],
  ['Keep', [
    ['Layouts', 'Save an arrangement. One key opens its apps and puts them back.'],
    ['Rules', 'Give an app its own width, edge or workspace, or leave it alone.'],
    ['Display profiles', 'Bring back a layout when you dock. This is still in beta.'],
    ['Undo', 'Step back through your last 30 changes.'],
    ['Backup', 'Put your settings and layouts in one file and open it on another PC.'],
  ]],
  ['Concentrate', [
    ['Focus mode', 'Center one window and dim the rest.'],
    ['Outline', 'A border or glow shows which window has the keyboard.'],
    ['Pausing', 'Stop for 15, 30 or 60 minutes, or by itself during calls and slideshows.'],
    ['Reserved edges', 'Keep part of the screen free for a widget, dock or camera.'],
  ]],
];

const KEYS: [string, string][] = [
  ['CapsLock+← / →', 'Go to the next window'],
  ['CapsLock+A / D', 'Move this window'],
  ['CapsLock+R', 'Change its width'],
  ['CapsLock+B', 'See every window in a grid'],
  ['CapsLock+V', 'Fill the screen'],
  ['CapsLock+F1 to F9', 'Show workspace 1 to 9'],
  ['CapsLock+P', 'Show or hide the scratchpad'],
  ['CapsLock+K', 'Find anything'],
];

export default function Home() {
  return <>
    <Schema />
    <div className="hero cap"><Header /></div>
    <main id="main">
    <div className="hero">
      <div className="pitch wrap">
        <h1>Stop shrinking your windows</h1>
        <p>Strider puts every window on one long strip. Open another app and nothing shrinks. Slide to the one you need with the keyboard, mouse or touchpad.</p>
        <div className="get"><Download /><span>Free and open source. Windows 10 and 11.</span></div>
      </div>
      <Demo />
    </div>
      <section className="wrap split">
        <div>
          <h2>The sixth app gets as much room as the first</h2>
          <p>Ordinary tiling cuts one screen into smaller and smaller pieces. Strider lets the strip run past the edge of the screen instead, and moves it just far enough to show the window you want.</p>
        </div>
        <Compare />
      </section>

      <section className="band">
        <div className="wrap">
          <h2>See the strip, change the strip</h2>
          <p className="lead">Strider’s own window is a map of your desktop. Pick a window to resize it, move it, pin it to an edge or send it to another workspace.</p>
          <Shot name="home" alt="Strider’s Home screen: six windows on the main display, and the controls for the selected one" />
        </div>
      </section>

      <section className="wrap split even">
        <div>
          <h2>Nine desks on every display</h2>
          <p>Give writing, code and calls a workspace each. Only one shows at a time. The others wait out of sight, arranged exactly as you left them, and come back after a restart.</p>
          <p><Keys combo="CapsLock+F1 to F9" /></p>
        </div>
        <Shot name="workspaces" alt="The Workspaces screen with named workspaces and how many windows each one holds" />
      </section>

      <section className="wrap split even flip">
        <div>
          <h2>Start the day with one key</h2>
          <p>Save the apps you use together as a layout and pin it. Strider opens the ones that are missing and puts them all in place. Share a layout as a file, or link it to an app or a pair of monitors.</p>
          <p><Keys combo="CapsLock+L" /></p>
        </div>
        <Shot name="layouts" alt="The Layouts screen with two saved layouts and ready-made templates" />
      </section>

      <section className="wrap features" id="features">
        <h2>Everything it does</h2>
        {FEATURES.map(([title, items]) => (
          <div key={title} className="feature-group">
            <h3>{title}</h3>
            <dl>{items.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
          </div>
        ))}
      </section>

      <section className="band" id="keys">
        <div className="wrap split">
          <div>
            <h2>Hold CapsLock, press one key</h2>
            <p>A key you never use becomes the one you use most. Nothing clashes with your apps, and every command also has a Ctrl+Alt shortcut you can change.</p>
            <p><a href="/shortcuts/">All shortcuts</a></p>
          </div>
          <dl className="keylist">{KEYS.map(([combo, what]) => <div key={combo}><dt><Keys combo={combo} /></dt><dd>{what}</dd></div>)}</dl>
        </div>
      </section>

      <section className="wrap faq" id="faq">
        <h2>Before you install</h2>
        <div>{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </section>

      <section className="wrap close">
        <h2>Give your windows some room</h2>
        <div className="get"><Download /><a href="/install/">Requirements and checksum</a><a href={REPO_URL}>Source code</a></div>
      </section>
    </main>
    <Footer />
  </>;
}
