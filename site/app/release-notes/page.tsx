import type { Metadata } from 'next';
import { LegalPage } from '../components/Chrome';

export const metadata: Metadata = {
  title: 'Release notes',
  description: 'Release notes for Strider on Windows, including layout improvements, licence behaviour, and installer updates.',
  alternates: { canonical: '/release-notes/' },
};

const RELEASES: { version: string; date: string; items: string[] }[] = [
  {
    version: '2.0.9',
    date: '13 December 2026',
    items: [
      'After the tour, Settings opens maximized. Use F11 or the full screen button to hide the taskbar. Press Escape to return.',
      'Home adapts to your window. Wide screens show the layout and workspace controls side by side. Narrow windows get a folding sidebar and tiles that wrap.',
      'Search Open windows by title, app or display. Select a result to edit it, or press Enter to switch to the first match.',
      'Quick restore puts up to three saved workspaces on Home, with your pinned layout first. Apply arranges open windows. To launch supported apps, choose Start in Workspaces.',
    ],
  },
  {
    version: '2.0.8',
    date: '13 December 2026',
    items: [
      'Home brings together Quick Pair, Focus, window controls and a reversible layout timeline for each display.',
      'Preview six templates and share a split ratio. Pin a workspace to CapsLock+L to launch supported apps and arrange matching windows. Open unsupported apps manually.',
      'Press CapsLock+K to open the floating command bar. Filter shortcuts by name or key.',
      'Smart Snap now chooses the nearest zone when you drop between cells.',
      'Hide window titles inside Home, templates and search. Start a 25 or 5 minute timer or back up settings on this PC.',
    ],
  },
  {
    version: '2.0.7',
    date: '12 December 2026',
    items: [
      'Quick Pair puts two unpinned windows on the same display side by side in Strip mode. Drag the divider from 25% to 75% or pick a preset in Settings → Windows.',
      'Swap the two selections before applying. The split can be undone in one step, including when both windows came from the same tab group.',
      'A stale or invalid pair leaves the existing layout intact.',
      'Use Ctrl+K in Settings to switch windows, apply saved layouts and find commands.',
      'Star and filter saved layouts. Confirm before replacing or deleting one.',
      'Try Compact, Deep work or Present under General, then restore your previous look in the same session.',
      'Already on 2.0.7? If Settings has no Ctrl+K button, quit Strider from the tray and reinstall the current build.',
    ],
  },
  {
    version: '2.0.6',
    date: '8 December 2026',
    items: [
      'The first-run tour now lets you scroll, try Bento and save a layout using your own windows.',
      'Apply any of your ten most recent saved layouts directly from the system tray.',
      'The app shows a quiet reminder in Settings when three days or fewer remain in the trial.',
      'The website and app show the same $12 one-time Personal licence.',
    ],
  },
  {
    version: '2.0.5',
    date: '8 December 2026',
    items: [
      'Restored Windows PC identification for local trials and licence activation.',
    ],
  },
  {
    version: '2.0.4',
    date: '8 December 2026',
    items: [
      'Settings now uses DM Sans and the same light and dark colours as the Strider website.',
      'Keyboard focus is easier to see in Settings. System reduced-motion preferences remain supported.',
      'The Windows WebView limits scripts, images, fonts and network connections to the sources the app needs.',
    ],
  },
  {
    version: '2.0.3',
    date: '7 December 2026',
    items: [
      'Restored the full 14-day trial and direct Windows download.',
      'Updated the licence checks and limited the Personal licence to one active PC.',
    ],
  },
  {
    version: '2.0.2',
    date: '7 December 2026',
    items: [
      'Licences are now sold and checked through Dodo Payments. After paying you land on a page with your key and the steps to activate it.',
      'A licence is for one PC at a time. Deactivate it on the old PC to move it.',
      'The support email in the app opens your mail program in one click.',
    ],
  },
  {
    version: '2.0.1',
    date: '7 December 2026',
    items: [
      'If Strider ever crashes, it writes what happened to a crash log after putting your windows back, so support can find the cause.',
      'Code clean-up with no change in behaviour, tested again on real windows.',
    ],
  },
  {
    version: '2.0.0',
    date: '6 December 2026',
    items: [
      'Two-key shortcuts: hold CapsLock and press one key for any action.',
      'Overview of every window as live thumbnails, and jump search by name.',
      'Undo the last 30 layout changes on each display.',
      'Saved layouts, and display profiles (beta) that come back when you plug the same screens in.',
      'Focus mode, attention dots for windows that flash, and keymap presets (Default, Vim, niri, PaperWM).',
      'A new settings app with a live picture of your strips and each app’s real icon.',
      'A 14-day free trial, then a one-time licence.',
      'Fixed: bento could hide a window that refused to get shorter; the busy cursor over Strider’s tab bars; a focus border left on screen after maximizing.',
    ],
  },
  {
    version: '1.2.0',
    date: '2 December 2026',
    items: ['Zones: Priority, main and side, columns, rows and custom grids, with Shift+drag to drop a window into a zone.'],
  },
  {
    version: '1.1.0',
    date: '2 December 2026',
    items: ['Bento Focus and Columns layouts, grid reflow, fullscreen windows left alone, stubborn apps turned into tabs, and tab tear-off.'],
  },
  {
    version: '1.0.0',
    date: '30 November 2026',
    items: [
      'First release: the strip, widths, stacks and tabs, bento grid with live resizing, pinning, the dot island, focus border and dimming, per-app rules, session restore and the settings app.',
    ],
  },
];

export default function ReleaseNotes() {
  return (
    <LegalPage
      title="Release notes"
      intro="Strider launched on 7 December 2026. Every version and what it changed is below; updates within version 2 are free for every licence."
    >
      <div style={{ marginTop: 48 }}>
        {RELEASES.map((r) => (
          <article className="release-entry" key={r.version} id={`v${r.version}`}>
            <h2 style={{ margin: 0 }}>Strider {r.version}</h2>
            <span className="date">{r.date}</span>
            <ul>
              {r.items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </LegalPage>
  );
}
