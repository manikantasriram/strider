import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';
import { SUPPORT_EMAIL } from '../site';

export const metadata: Metadata = {
  title: 'User guide',
  description: 'Install Strider on Windows 10 or 11, arrange apps on the scrolling strip, and learn Bento Grid, custom zones, and keyboard navigation.',
  alternates: { canonical: '/guide/' },
};

export default function Guide() {
  return (
    <LegalPage title="User guide" intro="Install Strider, put your first apps on the strip, and choose the shortcuts and layouts that suit your workspace.">
      <nav className="card toc" aria-label="On this page">
        <strong>On this page</strong>
        <ol>
          <li><a href="#install">Install</a></li>
          <li><a href="#strip">The strip</a></li>
          <li><a href="#widths">Widths</a></li>
          <li><a href="#stacks">Stacks and tabs</a></li>
          <li><a href="#bento">Bento and zones</a></li>
          <li><a href="#find">Finding windows</a></li>
          <li><a href="#settings">Settings</a></li>
          <li><a href="#automation">Automation</a></li>
          <li><a href="#safety">Getting windows back</a></li>
          <li><a href="#store">Free edition and updates</a></li>
        </ol>
      </nav>

      <h2 id="install">1. Install</h2>
      <p>Check the <a href="/install/">download availability</a> first. You need Windows 10 version 2004 or newer, or Windows 11, on an x64 PC with Microsoft Edge WebView2 Runtime. The currently available installer is the legacy trial build; a free edition is being validated. Run Setup and launch Strider from Start.</p>
      <p>Close the old tray app before switching editions. Photoshop, Premiere Pro and After Effects have reported issues. <a href="/install/#compatibility">Read compatibility notes</a>.</p>
      <h2 id="strip">2. The strip</h2>
      <p>
        Every normal window joins one horizontal strip. New windows open to the right of the one you are using, and closing a window closes the
        gap. Windows past the edge of the screen stay live, so switching to them is instant.
      </p>
      <ul>
        <li>Move focus: <code>CapsLock+←/→</code> or <code>Ctrl+Alt+←/→</code>, or click any window.</li>
        <li>Move the window along the strip: <code>CapsLock+A/D</code> or <code>Ctrl+Alt+Shift+←/→</code>, or drag its title bar.</li>
        <li>Pan with the mouse: hold <code>Ctrl+Alt</code> and turn the wheel. The strip settles on the nearest window.</li>
        <li>Each display and each virtual desktop has its own strip. <code>CapsLock+M</code> sends a window to the next display.</li>
      </ul>

      <h3 id="quick-pair">Pair two windows</h3>
      <p>In Strip mode, go to Home. Pick two unpinned windows on the same display. Drag the divider from 25% to 75% or choose a preset, then select Pair windows. Swap reverses the choices. Press Ctrl+Alt+U to undo the last change with the default bindings.</p>
      <p><a href="/guides/split-screen-windows/">See the split-screen walkthrough</a> or <a href="/guides/save-window-layouts/">save and restore this arrangement</a>.</p>

      <h3>Find a window or saved layout</h3>
      <p>Press <code>Ctrl+K</code> in Settings. Type an app, a window title or a layout name. Use the arrow keys and Enter to choose a result. Press Escape to close search.</p>
      <h3>Start a workspace</h3>
      <p>Open Workspaces, preview a template and choose two windows. Select Apply split, name the result and save it. Pin your setup, then press <code>CapsLock+L</code> or <code>Ctrl+Alt+Shift+W</code> to start it from anywhere while tiling is on.</p>
      <p>Start can launch up to eight supported apps in standard install locations, including VS Code, Chrome, Edge, Firefox and desktop Office. Check the list before confirming. Open any other apps yourself. If a window opens slowly, select Apply again. Files, tabs and command arguments are not restored by Strider.</p>
      <p>Press <code>CapsLock+K</code> or <code>Ctrl+Alt+Shift+K</code> for the floating command bar. Press Escape to close it. On Home, use Timeline to restore recent arrangements on a display. The eye button masks titles inside Home, templates and search only. Share a single app if you need to keep your desktop private.</p>
      <p>In Workspaces, star a saved layout to keep it at the top. Under General, try Compact, Deep work or Present. Restore previous look brings back your original appearance during the same session.</p>
      <h3 id="two-displays">Move a window between screens</h3>
      <p>Press <code>Win+P</code> and choose <strong>Extend</strong>. In Strider Home, select a window and choose <strong>Next display</strong>. An empty screen appears in Home before you send the first window there.</p>
      <p>With two screens, press <code>CapsLock+M</code> or <code>Ctrl+Alt+N</code> again to bring the focused window back. To remember where apps belong when you dock, <a href="#automation">link a display profile</a>. Profiles are in beta.</p>
      <h2 id="widths">3. Widths</h2>
      <p>
        <code>CapsLock+R</code> cycles a window through width presets (25, 33, 50, 66 and 75% by default; edit them in Settings → General).{' '}
        <code>CapsLock+F</code> makes it full width and <code>CapsLock+C</code> centres it. Drag an edge to any width and Strider keeps it. An app
        that refuses a size keeps its own width and the rest of the strip flows around it.
      </p>

      <h2 id="stacks">4. Stacks and tabs</h2>
      <p>
        <code>CapsLock+[</code> or <code>]</code> puts the window into the column on its left or right, so they share the height.{' '}
        <code>CapsLock+=</code> and <code>-</code> make it taller or shorter, <code>CapsLock+0</code> evens them out, and <code>CapsLock+X</code>{' '}
        pops it back out. <code>CapsLock+T</code> turns the stack into tabs with a clickable tab bar.
      </p>

      <h2 id="bento">5. Bento and zones</h2>
      <p>
        <code>CapsLock+B</code> fits every window on the display into one grid that exactly fills the screen. Press again for Focus (one big tile),
        then Columns. Drag a tile edge and its neighbour gives up the space. <code>Ctrl+Alt+Shift+B</code> (or <code>CapsLock+B</code> once more)
        puts every window back on the strip.
      </p>
      <p>
        <code>CapsLock+Z</code> turns zones on for a display: fixed areas such as a wide centre, main and side, columns, rows or a grid up to 6 by 6.{' '}
        <code>CapsLock+Tab</code> picks the next layout. Hold Shift while dragging a window to see the zones and drop it into one.
      </p>

      <h2 id="find">6. Finding windows</h2>
      <ul>
        <li><strong>Dot island:</strong> one dot per window at the bottom of the screen. Hover for the title, click to jump, drag to reorder.</li>
        <li><strong>Overview</strong> (<code>CapsLock+O</code>): every window as a live thumbnail.</li>
        <li><strong>Jump search</strong> (<code>CapsLock+Space</code>): type part of a title or app name and press Enter.</li>
        <li><strong>Attention</strong> (<code>CapsLock+G</code>): go to the window flashing its taskbar button.</li>
        <li><strong>Undo</strong> (<code>CapsLock+U</code>): take back the last layout change, up to 30 per display.</li>
        <li><strong>Focus mode</strong> (<code>CapsLock+/</code>): centre the window at a comfortable width and dim the rest.</li>
      </ul>
      <p>
        Hold CapsLock for a second to see every shortcut on screen. The full list is on the <a href="/shortcuts/">shortcuts page</a>.
      </p>

      <h2 id="settings">7. Settings</h2>
      <h3>Fit Strider to your screen</h3>
      <p>After the tour, Settings opens maximized. Press <code>F11</code> or use the full screen button at the top of the sidebar. Press <code>Esc</code> to exit full screen. Restore the window and drag an edge to keep Strider beside another app. The top left button expands or collapses the sidebar.</p>
      <h3>Find a window or restore your desk</h3>
      <p>On Home, look beside Quick Pair or scroll below it in a narrow window. In Open windows, type part of a title, app or display name. Press Enter to switch to the first match, or select its name to adjust the window. Escape clears the filter first.</p>
      <p>Quick restore shows up to three saved layouts, with your pinned workspace first. Apply moves matching windows that are already open. To reopen supported apps too, choose Workspaces → Start.</p>
      <p>Click the tray icon. Every change applies at once and is saved for you.</p>
      <table>
        <tbody>
          <tr><th scope="row">Settings → General</th><td>Start with Windows, gaps, alignment, width presets, animation speed, wheel panning.</td></tr>
          <tr><th scope="row">Home</th><td>Pair windows, focus, edit a window or restore an earlier layout.</td></tr>
          <tr><th scope="row">Workspaces</th><td>Templates, saved layouts, startup shortcuts and shared splits.</td></tr>
          <tr><th scope="row">Appearance</th><td>Focus border, dimming, the dot island and your Windows accent colour.</td></tr>
          <tr><th scope="row">Shortcuts</th><td>The CapsLock key, presets (Default, Vim, niri, PaperWM) and every Ctrl+Alt shortcut.</td></tr>
          <tr><th scope="row">Layouts</th><td>Zone layouts with live previews, or a custom grid.</td></tr>
          <tr><th scope="row">Automation → Rules</th><td>Per-app rules: always float, a set width, a fixed slot, pinned left or right.</td></tr>
          <tr><th scope="row">Automation → Displays</th><td>Turn Strider off for a display, and display profiles (beta).</td></tr>
          <tr><th scope="row">Settings → About</th><td>Version, release notes, privacy and support.</td></tr>
        </tbody>
      </table>

      <h2 id="automation">8. Automation</h2>
      <h3>Link a workspace to an app</h3>
      <p>First save a layout in Workspaces. In Automation → When an app opens, choose an executable and that workspace, then Link app. Opening its first managed window arranges matching apps already on this desktop. Alt+Tab leaves your arrangement alone. Choose Remove to stop.</p>
      <p>For a single app, choose Add a rule → Adaptive width. New windows use 67% below 1200 logical pixels of usable width, 50% below 2200 and 33% on larger screens.</p>
      <h3>Use a different setup at your desk</h3>
      <p>Connect your monitors and choose Automation → Displays → Link displays. Strider matches the position, resolution, scaling and primary screen when the setup returns. Apply now tests the layout. Display profiles are in beta and monitor identifiers may change between docks.</p>
      <p>Run layout actions from a launcher with links such as <code>strider://bento</code> or <code>strider://pop-out-all</code>. Start workspaces from inside Strider. The names in Shortcuts include <code>focus-left</code>, <code>width-up</code> and <code>next-display</code>.</p>

      <h2 id="safety">9. Getting windows back</h2>
      <ul>
        <li>Quitting (<code>Ctrl+Alt+Shift+Q</code> or tray → Quit) asks Windows to restore the original window positions.</li>
        <li>If Strider detects a crash, it tries to restore your windows before closing and writes <code>%APPDATA%\Strider\crash.log</code>.</li>
        <li>If it is killed outright, the next start brings back windows left off screen. Tray → Bring back off-screen windows does it any time.</li>
        <li>Strider skips unresponsive windows and leaves fullscreen games and videos alone.</li>
      </ul>

      <h2 id="store">10. Free edition and updates</h2>
      <p>The upcoming free and open-source edition removes activation and payment requirements. The existing download is still a legacy trial build until the replacement is published. Use Settings → About → Updates → Check for updates. To install a pending update, choose Update and restart or quit from the tray with automatic installation enabled. <a href="/install/#updates">Review update settings</a>. To remove Strider, open Windows Settings → Apps → Installed apps and choose Uninstall. For help with an older installation, see <a href="/support/#uninstall">removal help</a> or email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
    </LegalPage>
  );
}
