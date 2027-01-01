import type { Metadata } from 'next';
import { Doc } from '../components/Chrome';
import Keys from '../components/Keys';

export const metadata: Metadata = {
  title: 'User guide',
  description: 'Learn to use Strider on Windows 10 and 11: the strip, grid, zones, workspaces, scratchpad, saved layouts, rules, displays and scripts.',
  alternates: { canonical: '/guide/' },
};

/* eslint-disable @next/next/no-img-element */
const TOC = [['strip', 'The strip'], ['widths', 'Widths'], ['quick-pair', 'Pairs'], ['stacks', 'Stacks and tabs'], ['bento', 'Bento Grid, fill and zones'], ['workspaces', 'Workspaces'], ['scratchpad', 'Scratchpad'], ['layouts', 'Saved layouts'], ['find', 'Finding windows'], ['rules', 'Rules'], ['two-displays', 'More than one display'], ['settings', 'Settings'], ['scripts', 'Scripts and links'], ['safety', 'Getting windows back']];

export default function Guide() {
  return (
    <Doc title="User guide" intro="Everything here also works from Strider’s own window, so learn the keys at your own pace.">
      <nav className="card toc" aria-label="On this page"><strong>On this page</strong><ol>{TOC.map(([id, label]) => <li key={id}><a href={`#${id}`}>{label}</a></li>)}</ol></nav>

      <h2 id="strip">The strip</h2>
      <p>Your windows sit side by side on one long strip. A new window opens to the right of the one you’re using, and closing one closes the gap. Nothing else changes size.</p>
      <ul>
        <li>Go to the next window: <Keys combo="CapsLock+← / →" />, or click it.</li>
        <li>Move a window: <Keys combo="CapsLock+A / D" />, or drag its title bar.</li>
        <li>Slide the strip: hold <Keys combo="Ctrl+Alt" /> and turn the mouse wheel, or swipe with three fingers on a precision touchpad.</li>
      </ul>
      <p>Home shows the same strip as a map. Select a window there to resize, move, pin, stack or float it.</p>
      <img className="doc-shot" src="/media/home.webp" width={1920} height={1200} loading="lazy" decoding="async" alt="Strider’s Home screen with the strip and the controls for the selected window" />

      <h2 id="widths">Widths</h2>
      <p><Keys combo="CapsLock+R" /> steps a window through 25, 33, 50, 66 and 75% of the screen. Change the steps under Settings, General. <Keys combo="CapsLock+F" /> makes it full width and back, and <Keys combo="CapsLock+C" /> centers it. You can also drag an edge to any width.</p>
      <p>Some apps refuse to go below a certain size. Strider leaves them at their smallest and arranges the rest around them.</p>

      <h2 id="quick-pair">Pairs</h2>
      <p>Use Quick Pair on Home. Pick an app for each side, drag the divider anywhere from 25 to 75%, and choose Pair windows. Both windows need to be tiled, on the same display and not pinned.</p>

      <h2 id="stacks">Stacks and tabs</h2>
      <p><Keys combo="CapsLock+[ / ]" /> puts a window in the column beside it, so they share the height. <Keys combo="CapsLock+T" /> turns that stack into tabs, and <Keys combo="CapsLock+X" /> takes the window back out.</p>

      <h2 id="bento">Bento Grid, fill and zones</h2>
      <p><Keys combo="CapsLock+B" /> shows Bento Grid, with every window on the screen. Press it again for one large window beside the rest, and again for columns. Drag any edge and its neighbor makes room. <Keys combo="Ctrl+Alt+Shift+B" /> puts them all back on the strip.</p>
      <p><Keys combo="CapsLock+V" /> sizes your windows so that exactly two fill the screen. Keep pressing for three, four and one.</p>
      <p><Keys combo="CapsLock+Z" /> swaps the strip for zones, which are fixed areas of the screen. Choose a zone layout, or make your own grid, on the Layouts page. Hold Shift while you drag a window to drop it into a zone.</p>

      <h2 id="workspaces">Workspaces</h2>
      <p>Every display has nine numbered workspaces. <Keys combo="CapsLock+F1 to F9" /> shows one, and <Keys combo="Ctrl+Win+Alt+1 to 9" /> sends the window you’re using there. The other workspaces keep their windows arranged, out of sight. Give them names on the Workspaces page.</p>
      <img className="doc-shot" src="/media/workspaces.webp" width={1920} height={1200} loading="lazy" decoding="async" alt="The Workspaces page with saved layouts and templates" />

      <h2 id="scratchpad">Scratchpad</h2>
      <p>The scratchpad is one window that appears on top of everything when you press <Keys combo="CapsLock+P" /> and hides when you press it again. Notes, music and a terminal work well. Press <Keys combo="CapsLock+I" /> in any window to make it the scratchpad.</p>

      <h2 id="layouts">Saved layouts</h2>
      <p>Save what’s on screen on the Workspaces page. Apply puts windows that are already open back in place. Start opens the missing apps first. Strider can open common desktop apps, but not the files or browser tabs you had in them.</p>
      <p>Pin a layout to start it from anywhere with <Keys combo="CapsLock+L" />. You can also share one as a file.</p>

      <h2 id="find">Finding windows</h2>
      <ul>
        <li><Keys combo="CapsLock+Space" /> searches by title or app.</li>
        <li><Keys combo="CapsLock+O" /> shows a live picture of each window.</li>
        <li><Keys combo="CapsLock+G" /> goes to the window asking for your attention.</li>
        <li><Keys combo="CapsLock+K" /> opens the command bar, which finds windows, layouts, settings and commands.</li>
        <li>The dots at the bottom of the screen stand for your windows. Click one to go there, or drag it to reorder.</li>
      </ul>

      <h2 id="rules">Rules</h2>
      <p>Under Automation, Rules, you can say how an app should open: never tiled, always tiled, at a width, at a place in the strip, or pinned to an edge. A rule can apply only to windows with certain words in the title. You can also restore a layout when an app opens.</p>

      <h2 id="two-displays">More than one display</h2>
      <p>Each display has its own strip. <Keys combo="CapsLock+M" /> sends a window to the next display and <Keys combo="CapsLock+N" /> moves you there. If you unplug a display, its windows move to your main one, and they go back when you reconnect it. Under Automation, Displays, you can leave a display alone or link the displays connected now to a saved layout. Display links are in beta, because docks don’t always identify a monitor the same way twice.</p>

      <h2 id="settings">Settings</h2>
      <p>Changes apply as you make them. Appearance holds the theme, border, glow, dimming and dots. Settings, General holds startup, pausing, gaps, the mouse and touchpad, widths, animation and the space kept free at the screen edges.</p>
      <p>Save a backup under Settings, General to keep your settings, shortcuts, rules and layouts in one file. Open that file on another PC to use them there.</p>

      <h2 id="scripts">Scripts and links</h2>
      <p>These commands control the Strider that’s already running. Each shortcut has a name, such as <code>focus-left</code>, <code>width-up</code>, <code>fill</code> or <code>workspace-2</code>.</p>
      <div className="scroll"><table>
        <thead><tr><th scope="col">Command</th><th scope="col">What it does</th></tr></thead>
        <tbody>
          <tr><td><code>strider-app --cmd bento</code></td><td>Run a command</td></tr>
          <tr><td><code>strider-app --focus code</code></td><td>Switch to an app</td></tr>
          <tr><td><code>strider-app --layout Coding</code></td><td>Restore a saved layout</td></tr>
          <tr><td><code>strider-app --layout-save Coding</code></td><td>Save what’s on screen</td></tr>
          <tr><td><code>strider-app --layout-file coding.json</code></td><td>Arrange windows from a layout file</td></tr>
          <tr><td><code>strider-app --notify "Build finished"</code></td><td>Show a message</td></tr>
          <tr><td><code>strider-app --rescue</code></td><td>Bring back windows left off screen</td></tr>
        </tbody>
      </table></div>
      <p>Strider is installed in <code>%LOCALAPPDATA%\Programs\Strider</code>. Links such as <code>strider://bento</code> run the same commands from a browser or launcher. They can’t quit Strider or save anything.</p>

      <h2 id="safety">Getting windows back</h2>
      <ul>
        <li>Pausing or quitting puts your windows back where they were.</li>
        <li>If Strider is closed by force, it brings back windows left off screen when it next starts.</li>
        <li>To do that yourself, right-click Strider’s tray icon and choose Bring back off-screen windows.</li>
        <li><Keys combo="CapsLock+U" /> undoes up to 30 changes on each display.</li>
      </ul>
    </Doc>
  );
}
