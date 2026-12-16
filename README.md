# Strider

**A scrolling window manager for Windows 10 and 11.**

Arrange open windows on a horizontal strip, pair two apps or restore a saved workspace. Built with Rust, Win32, Tauri and React for Windows x64.

**Strider 1.0.0** · [Website and demo](https://striderwm.vercel.app/) · [Compatibility](https://striderwm.vercel.app/install/#compatibility) · [Guide](https://striderwm.vercel.app/guide/) · [Support](https://striderwm.vercel.app/support/)

## Availability

Strider costs $12 USD once. [Check availability](https://striderwm.vercel.app/install/). Dodo Payments handles checkout and sends the Windows installer after payment. If you bought an earlier edition, keep your receipt and [contact support](https://striderwm.vercel.app/support/#previous) before buying again.

Requires Windows 10 build 19041 or newer or Windows 11 on x64, with Edge WebView2 Runtime. **Photoshop, Premiere Pro and After Effects have reported tiling issues.** Fixed-size windows, tool palettes, elevated apps, games and custom windows may stay outside the strip. Multi-monitor profiles are in beta. Review [known limits](https://striderwm.vercel.app/install/#compatibility) before buying.

### Compatibility checks

Our [hosted Windows run](https://github.com/manikantasriram/strider/actions/runs/49079191079/job/150970084230) measured Quick Pair on Notepad, Paint, Chrome, Edge, Firefox and PowerShell ISE. Each main window resized from approximately half to two thirds of the work area. A [follow-up run](https://github.com/manikantasriram/strider/actions/runs/49079938828/job/150972429119) verified Visual Studio Code. PowerShell ISE was intermittent across runs. Firefox stayed full width in an earlier first-run session. Finish startup, restore the window and try again. Windows in S mode does not support the standalone installer.

These checks use a Windows Server 2025 desktop. Test the final Windows installer on Windows 10 and 11, including multi-display and high-DPI setups, before publishing. See [test evidence and limitations](docs/store-launch.md#test-evidence).

## New in 1.0

- **Automation** links a workspace to the first managed window of an app. Switching focus between already-open apps leaves the layout alone.
- **Adaptive width** uses 67%, 50% or 33% of a display based on usable width and scaling. Create a rule in Automation.
- **Displays** links a workspace to the current monitor arrangement. Choose Apply now to check it. A matching setup can restore open windows when reconnected.
- **Windows integration** uses a per-user installer and optional startup at sign-in. Startup is off by default. To stop Strider, choose Quit from the tray. Closing Settings leaves it running.

## A workspace that fits your screen · 1.0.0

![Strider Home with Quick Pair, Quick restore and Open windows](site/public/media/home.webp)

- **Full screen** — Settings opens maximized after onboarding. Press **F11** or use the sidebar button for full screen. **Esc** exits. Restore the window to resize it down to 420 × 400 logical pixels.
- **Compact view** — The sidebar folds to icons in narrow windows. Expand it for labels and timers. Tiles wrap under Quick Pair. [Compare the layouts](https://striderwm.vercel.app/#features).
- **Open windows** — Filter by title, app or display. Press **Enter** to switch to the first match or select a result to edit it. **Esc** clears an active filter first.
- **Quick restore** — Apply up to three saved layouts directly from Home, with your pinned workspace first. Apply only moves matching windows that are already open.

## Your workspace, one shortcut

1. On **Home**, arrange two open windows or use **Workspaces** to preview one of six starter templates. Adjust the split before applying it.
2. In **Workspaces**, name the current arrangement and choose **Save current layout**. Use **Apply** for open windows. **Start** asks before launching supported apps and restoring the arrangement.
3. Pin one workspace to **CapsLock+L** or **Ctrl+Alt+Shift+W**. Use **CapsLock+K** or **Ctrl+Alt+Shift+K** to open the floating command bar. Ctrl+K still searches inside Settings.

**What opens?** Start recognizes selected standard installations including VS Code, Chrome, Edge, Firefox, Notepad, Paint, desktop Office, VLC, OBS, Spotify and Slack. Review the list before starting. Strider starts up to eight missing apps, once per executable. Open other apps yourself. Apply again if an app takes more than eight seconds to appear. Files, browser tabs, URLs and command arguments are never replayed by Strider. An app may resume its own previous session.

**Small details** · Home’s Timeline restores recent arrangements for the same monitor and virtual desktop during this session. Focus centres the current window and dims others. Smart Snap resolves gaps between zones. The eye button masks titles in Home, templates and search only. It cannot hide other apps from screen recording. The sidebar timer tracks 25 or 5 minutes. Use Settings → General to back up preferences on this PC.

**Share a split** · Copy the text from a template preview into Workspaces → Share a split on another PC. It contains the ratio only. Window titles, paths and local settings stay on the original device.

- **Ctrl+K** in Settings finds open windows, saved layouts, actions and settings. Use the arrow keys and Enter to choose or Escape to close.
- **General → Workspace presets** switches between Compact, Deep work and Present. Restore your initial appearance in the same settings session.
- **Workspaces → Saved layouts** filters by name or app. Star favorites on this PC. Replacing or deleting a layout asks for confirmation.
- Click a window tile to edit its settings without switching apps. Choose **Bring to front** to focus it.

## Quick Pair

Open **Home** in Strip mode. On one display choose two unpinned windows, drag the divider to choose a split between 25% and 75% or use a preset, then select **Pair windows**. Swap exchanges the selections. Undo with the default Ctrl+Alt+U. Save the result in **Workspaces**.

[Try the interactive workspace](https://striderwm.vercel.app/#demo) · [Split-screen guide](https://striderwm.vercel.app/guides/split-screen-windows/) · [Restore a saved layout](https://striderwm.vercel.app/guides/save-window-layouts/)

## Daily use

- **Move between windows:** `Ctrl+Alt+←` / `Ctrl+Alt+→`, or click any window, or hold `Ctrl+Alt` and turn the mouse wheel.
- **Settings:** left-click the tray icon. Every change applies immediately and is saved automatically, so there's no Save button.
- **Saved layouts, pause, rescue or quit:** right-click the tray icon. Select a saved layout to arrange its currently open windows.
- **See where you are:** the dot island appears at the bottom of the screen whenever the strip moves. Hold `Ctrl+Alt` to keep it up, or hover it and click a dot.

## Keyboard shortcuts

**Two keys for everything:** hold `CapsLock` and press one key.

| CapsLock + | Action | CapsLock + | Action |
|---|---|---|---|
| `←` `→` `↑` `↓` | Focus left / right / up / down | `W` `A` `S` `D` | Move up / left / down / right |
| `R` / `E` | Cycle width forward / back | `F` | Full width |
| `C` | Centre | `B` | Bento grid / pop out all |
| `[` / `]` | Stack into left / right column | `X` | Pop out of the stack |
| `T` | Tabs on/off | `,` / `.` | Pin left / right |
| `M` | Next display | `Z` / `Tab` | Zones on/off / next zone layout |
| `O` | Overview | `Space` | Jump search |
| `U` | Undo | `G` | Go to the window asking for attention |
| `/` | Focus mode | `Enter` | Float / unfloat |
| `=` / `-` / `0` | Taller / shorter / equal heights | `1`…`9`, `Home`, `End` | Jump to a window |

Hold `CapsLock` on its own to see the list on screen. Turn the CapsLock key off in Shortcuts if you need Caps Lock as it was.

**Ctrl+Alt shortcuts** work too, and can all be changed (or set to a Vim, niri or PaperWM preset) in **Shortcuts**. If Windows or another app already uses a combination, Strider tells you and keeps the previous one. If a *default* is taken, it adds `Win`, and takes the default back as soon as it is free.

| Keys | Action |
|---|---|
| `Ctrl+Alt+←` / `→` | Focus the window to the left / right |
| `Ctrl+Alt+↑` / `↓` | Focus up / down inside a stack (or switch tabs) |
| `Ctrl+Alt+Shift+` arrows | Move the window left / right / up / down |
| `Ctrl+Alt+Home` / `End` | Focus the first / last window |
| `Ctrl+Alt+1` … `9` | Jump to window 1–9 |
| `Ctrl+Alt+R` / `Shift+R` | Cycle width forward / backward |
| `Ctrl+Alt+F` | Full width (again to go back) |
| `Ctrl+Alt+C` | Centre the window |
| `Ctrl+Alt+[` / `]` | Stack into the left / right column |
| `Ctrl+Alt+Shift+]` / `Shift+[` | Pop out of the stack to the right / left |
| `Ctrl+Alt+=` / `-` | Taller / shorter in the stack |
| `Ctrl+Alt+0` | Equalise heights in the stack |
| `Ctrl+Alt+Shift+T` | Tabs on/off for this stack |
| `Ctrl+Alt+B` | **Bento**: every window in one screen-filling grid (again: Focus, then Columns) |
| `Ctrl+Alt+Z` | **Zones** on/off for this display |
| `Ctrl+Alt+Shift+Z` | Next zone layout |
| `Ctrl+Alt+Shift+B` | **Pop out all**: every window side by side again |
| `Ctrl+Alt+P` / `Shift+P` | Pin to the left / right edge (again to unpin) |
| `Ctrl+Alt+T` | Float / unfloat the window |
| `Ctrl+Alt+N` | Send the window to the next display |
| `Ctrl+Alt+Shift+O` / `Shift+D` | Focus border / dim inactive on/off |
| `Ctrl+Alt+O` | Overview of every window |
| `Ctrl+Alt+J` | Jump search |
| `Ctrl+Alt+U` | Undo the last layout change |
| `Ctrl+Alt+G` | Go to the window asking for attention |
| `Ctrl+Alt+Shift+F` | Focus mode on/off |
| hold `Ctrl+Alt` | Show every shortcut |
| `Ctrl+Alt` + mouse wheel | Pan the strip; it snaps to the nearest window |
| `Ctrl+Alt+Shift+Q` | Quit and put every window back |

With the mouse, you can:
- drag a window's edge to resize it (Strider keeps the new size; in a bento grid the neighbour adjusts live);
- drag a window by its title bar to move it along the strip or onto another display.

## Settings

| Page | What's there |
|---|---|
| **Settings → General** | Start with Windows, pause, restore layout, gaps, alignment (nearest edge or centre), keep original height, wheel panning, touchpad swipes, width presets, animation speed |
| **Workspaces** | Saved layouts, app startup, pinned workspace, favourites, pair templates and shared splits |
| **Home** | Your strips live, with each app's icon: click a window to shape it (width, pin, move, stack, full width, next display, app rule), Focus and Timeline |
| **Appearance** | Your Windows accent colour, focus border (colour, thickness), dim inactive (amount), dot island on/off and its full style |
| **Shortcuts** | The CapsLock key and its list, keymap presets, and every Ctrl+Alt shortcut with conflict detection |
| **Layouts** | Pick the zone layout (with live previews) or a custom grid, and whether Shift is needed to pick a zone while dragging |
| **Automation → Rules** | Per-app rules (float, width, slot, pin left/right), one-click app chips, and the list of windows that float automatically |
| **Automation → Displays** | Turn Strider on or off for each connected display; display profiles (beta) |
| **Settings → About** | Version, status, support email, bug report, automation help and "bring back off-screen windows" |

## Development

Use Windows x64, the Windows SDK and MSVC C++ build tools, stable Rust with the MSVC target, Node 22 and WebView2. The root Cargo workspace includes the core engine, layout math and Windows platform layer. The Tauri desktop entry point lives in app/src-tauri. Run the following from the repository root in PowerShell.

```powershell
node --test scripts/workspace.test.mjs
cargo test --locked -p strider-core -p strider-layout -p strider-platform
cd app
npm ci
npm run tauri -- dev
```

The [Windows build workflow](.github/workflows/windows-release.yml) validates the Rust desktop app and builds the direct installer from that run’s executable. It runs install, update and removal checks before it publishes the private installer artifact. Its separately named MSIX is an internal compatibility fixture.

For Dodo fulfillment, use the ZIP and SHA-256 checksum from the passing workflow for the release commit. Attach the ZIP to the live Strider product as a Digital Files entitlement. Verify a completed test-mode checkout, receipt and gated download. Confirm the same entitlement and one-time price on the live product before enabling `NEXT_PUBLIC_DODO_SALES_LIVE=true` on the production site and redeploying. The checkout return page only directs buyers to their receipt, and the static website never contains the installer.

## Website

```sh
cd site
npm ci
npm run build
cd ..
python scripts/check-checkout-site.py
```

Vercel deploys main. Use develop for integration. The [site configuration](site/README.md) defaults to prelaunch until Dodo fulfillment is verified and sales are enabled.

## Privacy and removal

Window information, layouts and preferences are processed locally. Back up settings before switching editions. Choose Quit in the tray, then remove Strider from Windows Settings → Apps. See the [privacy policy](https://striderwm.vercel.app/privacy/) and [removal help](https://striderwm.vercel.app/support/#uninstall).

## License

Copyright © 2026 Manikanta Sriram. All rights reserved. See [LICENSE](LICENSE).
