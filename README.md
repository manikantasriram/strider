# Strider

**A scrolling window manager for Windows 10 and 11.**

Your windows sit side by side on one endless horizontal strip, each at a useful
size. You move along the strip with the keyboard, mouse wheel or touchpad
instead of digging through overlapping windows. It's inspired by PaperWM,
niri and ChainYourMac, built natively for Windows.

Version **2.0.9** · Built by [Manikanta Sriram](https://manikantasriram.vercel.app/) · [Release notes](https://striderwm.vercel.app/release-notes/) · [Website and live demo](https://striderwm.vercel.app/)

---

## A workspace that fits your screen · 2.0.9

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

[Try the interactive workspace](https://striderwm.vercel.app/#play) · [Split-screen guide](https://striderwm.vercel.app/guides/split-screen-windows/) · [Restore a saved layout](https://striderwm.vercel.app/guides/save-window-layouts/)

## Contents

1. [What it does](#what-it-does)
2. [Install](#install)
3. [Daily use](#daily-use)
4. [Keyboard shortcuts](#keyboard-shortcuts)
5. [Settings](#settings)
6. [Automation](#automation)
7. [Safety: your windows always come back](#safety-your-windows-always-come-back)
8. [How licensing works](#how-licensing-works)
9. [Privacy: what leaves your PC](#privacy-what-leaves-your-pc)
10. [Troubleshooting](#troubleshooting)
11. [How it works](#how-it-works)
12. [Project layout](#project-layout)
13. [Build from source](#build-from-source)
14. [Releasing](#releasing)
15. [Testing](#testing)
16. [Version history](#version-history)
17. [Known limits and roadmap](#known-limits-and-roadmap)
18. [License](#license)

---

## What it does

| Area | Feature |
|---|---|
| **The strip** | Every normal window joins a horizontal strip. New windows open right of the one you're using, and closing a window closes the gap. Each display and each virtual desktop gets its own strip. |
| **Widths** | Cycle each window through width presets (25 / 33 / 50 / 66 / 75 % by default, all editable), go full width, or centre it. An app that refuses a size keeps its own width and the rest re-flow around it. |
| **Stacks and tabs** | Stack windows on top of each other in one column, make one taller or shorter, equalise heights, or turn a stack into **tabs** with a clickable tab bar. |
| **Bento grid** | One key arranges **every window into a single grid that fits the screen**, with no scrolling. Press again to cycle **Grid → Focus (big tile) → Columns**. Windows that open or close re-flow the grid so it always fits one screen. Drag any tile's edge and the neighbouring tile gives up the space **live**, so the grid always fills exactly one screen. **Pop out all** puts every window back side by side at its own width. |
| **Zones** (FancyZones-style) | Turn a display into fixed zones: Priority (wide centre), Main + side, columns, rows or any grid up to 6 x 6. Every window lives in a zone; windows sharing a zone switch with `Ctrl+Alt+Up/Down`. **Hold Shift while dragging** a window to see the zones and drop it into one. New windows join the emptiest zone. |
| **Pinning** | Pin a window to the **left or right edge**; it stays put while the rest of the strip scrolls past. |
| **Dot island** | A small indicator at the bottom of the screen with one dot per window. The focused window's dot stretches into a pill, off-screen dots are dimmer, and hovering a dot shows that window's title. Click a dot to jump to it, or drag one to reorder. It fades in, glides with spring motion and hides itself. Size, spacing, corner radii and colours are all adjustable. |
| **Focus border and dimming** | An optional coloured ring round the focused window, and an optional dimming of every other window. |
| **Smooth motion** | Windows glide into place, and a retarget mid-slide carries on at speed. **Ctrl+Alt + mouse wheel** or a two-finger touchpad swipe pans the strip with momentum, then snaps to the nearest window. |
| **Fullscreen left alone** | Games, videos and browsers in F11 are never moved; Strider re-tiles them when they leave fullscreen. |
| **Stubborn apps** | An app that refuses to get short enough for a stack turns that stack into tabs, with a short notice explaining why. In a bento grid it gets its own full-height column instead, so every window stays visible. |
| **Two-key shortcuts** | **Hold CapsLock and press one key** for any action: arrows focus, `W A S D` move, `B` bento / pop out all, `U` undo, `O` overview, `Space` search. No app uses CapsLock as a shortcut key, so nothing clashes. `Shift+CapsLock` still toggles Caps Lock. |
| **Overview** | `CapsLock+O` (or `Ctrl+Alt+O`) shows every window at once as live thumbnails; arrow keys, typing or a click picks one. |
| **Jump search** | `CapsLock+Space` (or `Ctrl+Alt+J`) finds any window by typing a few letters of its title or app. |
| **Shortcut sheet** | Hold `CapsLock` (or `Ctrl+Alt`) for a second and every shortcut appears on screen. |
| **Undo** | `CapsLock+U` / `Ctrl+Alt+U` takes back the last 30 layout changes on each display. |
| **Saved layouts** | Save the arrangement on screen under a name ("Coding", "Meetings") and bring it back in one click; windows are matched by app and title. |
| **Display profiles** (beta) | Remember an arrangement for a set of screens; plugging the same screens in again restores it. |
| **Attention** | A window that flashes its taskbar button gets a red dot in the island, a badge in settings and a notice; `CapsLock+G` / `Ctrl+Alt+G` goes to it. |
| **Focus mode** | `CapsLock+/` / `Ctrl+Alt+Shift+F` centres the window at a comfortable width and dims everything else; again to leave. |
| **Home** | Select a window to change its width, pin it, move it, stack it or create a rule. Choose Bring to front to switch to it. |
| **Keymap presets** | One click for Default, Vim (`H J K L`), niri-style or PaperWM-style shortcuts. |
| **Touchpad swipes** (experimental, off by default) | Three- and four-finger swipes on a precision touchpad: pan the strip, overview, move windows, bento. Parked for 2.0: it needs Windows' own three- and four-finger swipes set to "Nothing", and it hasn't had a final hardware test. Two-finger scrolling with `Ctrl+Alt` held works everywhere. |
| **Floating** | Dialogs, tool windows and pop-ups float on top automatically. Any window can be floated out of the strip and back. |
| **Per-app rules** | Make an app always float, always open at a set width, take a fixed slot, or open pinned left or right. |
| **Keep original height** | Optionally let windows keep the height they opened with instead of filling the screen top to bottom. |
| **Multiple displays** | One strip per display. Send a window to the next display with one key or by dragging it across. Strider can be turned off for a single display, such as a presentation screen. |
| **Session restore** | Window order, widths, stacks, tabs and pins come back after a restart. |
| **Robust** | Strider recovers on its own after sleep, resume, unlock, display changes and an Explorer restart. A frozen app never slows it down. |
| **Starts with Windows** | On by default, so Strider runs quietly in the tray from sign-in with your saved settings. One switch turns it off. |

## Install

1. Download and run [Strider_2.0.9_x64-setup.exe](https://striderwm.vercel.app/downloads/Strider_2.0.9_x64-setup.exe) for Windows x64. It installs for your account only (no admin rights) into
   `%LOCALAPPDATA%\Strider\` and adds a **Strider** shortcut to the Start menu.
2. Strider starts in the **tray** (bottom-right of the taskbar), and your open windows line up on the strip.
3. From now on it starts with Windows automatically. Turn that off in **Settings → General → Startup** if you prefer.

To uninstall: **Windows Settings → Apps → Strider**, or run `%LOCALAPPDATA%\Strider\uninstall.exe`.

Requirements: Windows 10 (1809+) or Windows 11, x64. WebView2 (included in Windows 11, and installed automatically on Windows 10 if missing).

On first run, Settings opens a short tour. Open two apps to try scrolling and Bento, then save the arrangement. To upgrade, exit Strider from the tray and run the 2.0.7 installer. Your settings stay in your Windows profile.

To check the download, run `Get-FileHash .\Strider_2.0.9_x64-setup.exe -Algorithm SHA256` in PowerShell and compare the result with the [published SHA-256 checksum](https://striderwm.vercel.app/downloads/SHA256SUMS.txt).

### Pricing and licence

- **14 days free**, with every feature.
- Personal costs **$12 USD once** for one PC and includes 2.x updates.
- Buy from the link in **Settings → Licence**, then paste the key from your receipt email there. Payments and keys are handled by [Dodo Payments](https://dodopayments.com).
- The licence is checked online about once a day and keeps working **offline for 14 days** after the last check.
- To move it to another PC, press **Deactivate** in Settings → Licence on the old one first.
- When the trial ends, Strider puts every window back where it was, keeps its tray icon, and opens the Licence page.
- Help: **strider.support@gmail.com**.

### Microsoft Store build (not used for now)

`pwsh packaging/build-msix.ps1` packs an MSIX from a release build (`cd app; npx tauri build`). The package is a full-trust desktop app that starts with Windows through a declared `StartupTask` (not the registry Run key). Before submitting, replace `YourPublisher.Strider`, the `CN=0000...` publisher and `Your Publisher Name` in `packaging/msix/AppxManifest.xml` with your Partner Center identity; the Store signs the package.

### Package managers

Release manifests are in [packaging/winget](packaging/winget) and [packaging/scoop](packaging/scoop). After the WinGet community source accepts the submission, use `winget install --id ManikantaSriram.Strider -e`. To install from a local copy of the Scoop manifest, run `scoop install ./packaging/scoop/strider.json`. The website provides a direct download and checksum.

## Daily use

- **Move between windows:** `Ctrl+Alt+←` / `Ctrl+Alt+→`, or click any window, or hold `Ctrl+Alt` and turn the mouse wheel.
- **Settings:** left-click the tray icon. Every change applies immediately and is saved automatically, so there's no Save button.
- **Saved layouts, pause, rescue or quit:** right-click the tray icon. Select a saved layout to arrange its currently open windows.
- **See where you are:** the dot island appears at the bottom of the screen whenever the strip moves. Hold `Ctrl+Alt` to keep it up, or hover it and click a dot.
- **Quit:** `Ctrl+Alt+Shift+Q` or tray → Quit. Every window goes back exactly where it was before Strider took over.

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
| **Settings → Licence** | Trial status, buy, enter or deactivate a key, support |
| **Settings → About** | Version, status, support email, bug report, automation help and "bring back off-screen windows" |

The sidebar search finds a page by what's on it ("trial", "gap", "zones").

Settings are stored in `%APPDATA%\Strider\settings.json` and the saved layout in `%LOCALAPPDATA%\Strider\session.json`. Neither needs editing by hand.

## Automation

Every hotkey action can also be run from a script, launcher or link. A second launch hands the command to the running copy:

```powershell
& "$env:LOCALAPPDATA\Strider\strider-app.exe" --cmd bento
```

```powershell
Start-Process "strider://pop-out-all"
```

Action names are the ids shown on the Hotkeys page, such as `focus-left`, `width-up`, `stack-right`, `bento`, `pop-out-all` and `next-display`.

Saved layouts can be scripted too:

```powershell
& "$env:LOCALAPPDATA\Strider\strider-app.exe" --layout-save "Coding"
```

```powershell
& "$env:LOCALAPPDATA\Strider\strider-app.exe" --layout "Coding"
```

## Safety: your windows always come back

Strider never leaves a window stranded:

- **Quit** (hotkey, tray, or `Ctrl+C` in the terminal version) puts every window back to its original place and size.
- **Crash:** a panic hook restores windows before the process ends.
- **Killed mid-run:** windows Strider had parked off-screen are brought back on the next start. You can also do it any time with
  tray → *Bring back off-screen windows*, or:

  ```powershell
  & "$env:LOCALAPPDATA\Strider\strider-app.exe" --rescue
  ```
- **Frozen apps:** Strider never waits on a hung app, never gives one keyboard focus, and keeps its place until it recovers.

## How licensing works

Strider is paid software with a free trial. The rules, step by step:

1. **Trial (days 1–14).** The first time Strider runs, it records the start of a 14-day trial. Every feature works during the trial; nothing is held back.
2. **Buying.** Settings → Licence has a **Buy** button that opens the Dodo Payments checkout in your browser. After paying, Dodo emails you a licence key.
3. **Activating.** Paste the key into Settings → Licence and press **Activate**. Strider sends the key and your PC's name (so you can tell your PCs apart in the Dodo customer portal) to Dodo. Dodo returns an *instance id* for this PC, which Strider keeps. A licence works on **one PC at a time**.
4. **Daily check.** About once a day Strider asks Dodo whether the key is still valid (not refunded or revoked). If the PC is offline, the licence keeps working for **14 days after the last successful check**, so travelling or a dead network never locks you out.
5. **Moving to a new PC.** Press **Deactivate** on the old PC. That frees the activation, and the key can then be used on the new PC.
6. **When the trial ends without a licence**, Strider **does not hold your windows hostage**:
   - it puts every window back exactly where it was before Strider arranged it;
   - it stops arranging windows but stays in the tray;
   - it opens the Licence page.
   Entering a key starts it again at once.

**Licence integrity.** Strider binds its licence record to the PC and keeps signed trial markers in more than one location. It pauses window management when the record fails validation. The 14-day trial begins at first launch.

**For the developer:** the store settings are compiled in from [`config/license.json`](config/license.json):

| Field | Meaning |
|---|---|
| `provider` | Dodo Payments for release builds. Debug builds also support a mock provider. |
| `dodo.environment` | `"live"` for production. Test builds require the matching sandbox product. |
| `dodo.product_id` | The Dodo product id. Must be filled in before launch. |
| `checkout_url` | The page the Buy button opens: Dodo's checkout for the product, with `redirect_url` set to the website's `/thanks/` page, which shows the buyer their key and how to activate it. |
| `price`, `launch_price`, `launch_note` | Text shown on the Licence page. |

Debug builds can switch back to the mock store with the environment variable `STRIDER_LICENSE_PROVIDER=mock` (the licence test suite does this); release builds ignore it. With the mock provider, keys starting `STRIDER-TEST-VALID-` activate, `STRIDER-TEST-LIMIT` reports the activation limit and `STRIDER-TEST-REVOKED` reports a revoked key. Debug builds also accept `--license` commands and a fake clock (`STRIDER_FAKE_NOW`) for testing. Release builds have neither.

## Privacy: what leaves your PC

- **Nothing about your windows ever leaves your PC.** Titles, apps, layouts and settings stay in local files.
- The **only** network traffic is the licence:
  - activation sends your key and your PC's name;
  - the daily check and deactivation send your key and the instance id.
  All of it goes to Dodo Payments over HTTPS.
- Strider has no analytics, telemetry, ads or crash uploads. A bug report is a draft email that you send yourself.

## Troubleshooting

| Problem | What to do |
|---|---|
| A window disappeared | Tray → *Bring back off-screen windows*, or run `strider-app.exe --rescue`. Quitting Strider also puts every window back. |
| A shortcut does nothing | Shortcuts shows any shortcut another app has taken. Pick another, or use the CapsLock version of it. |
| I need Caps Lock as it was | Use `Shift+CapsLock`, or turn the CapsLock key off in Shortcuts. |
| An app won't sit in the strip properly | Automation → Rules: make it always float, or give it a fixed width. |
| A game or video moved | It shouldn't: true fullscreen is left alone. If an app fakes fullscreen, add a "float" rule for it. |
| Strider stopped arranging windows | Check the tray menu isn't on *Paused*, and that Settings → Licence shows an active trial or licence. |
| Touchpad swipes don't work | They're experimental: turn them on in Settings → General, and set Windows' three- and four-finger swipes to "Nothing" (Windows Settings → Bluetooth & devices → Touchpad). |
| Strider closed by itself | Start it again from the Start menu; your windows were put back first. Then send `%APPDATA%\Strider\crash.log` to support: it says exactly where it happened. | Settings → About → *Report a bug*, or email **strider.support@gmail.com**. |

## How it works

Strider is a Rust program that uses documented Windows APIs only. It has no DLL injection and no hooks inside other apps.

```
 Tray + settings window (Tauri 2 + React)        ← thread T1
          │  commands (channel + wake message)
          ▼
 Window-manager core (strider-core)              ← thread T2
   • WinEvent hooks: windows opening, closing, focus, drags
   • RegisterHotKey for shortcuts
   • pure layout engine (strider-layout) → target rectangles
   • SetWindowPos (async) to place windows; parking off-screen
   • overlays: focus border, dimming, tab bars, dot island
 Low-level mouse hook (Ctrl+Alt + wheel only)    ← thread T3
 Animation clock (DwmFlush, 60–144 Hz)           ← thread T4
```

- **Layout** is pure Rust with no Windows dependency, so it's fully unit-tested. The strip is a list of columns, and each column holds one or more tiles with height weights.
- **Off-screen windows** are parked just outside the visible area, never minimised, so they stay live and switch instantly.
- **The dot island** is drawn by Strider itself into a per-pixel-alpha bitmap with anti-aliased shapes and spring physics, so it's smooth at any display scaling.
- **Virtual desktops** use the documented `IVirtualDesktopManager`.
- `unsafe` code is confined to the `strider-platform` crate, and every block is commented with why it's sound.

The full design lives in [docs/DESIGN.md](docs/DESIGN.md).

## Project layout

| Path | What it is |
|---|---|
| `crates/layout` | Pure Rust: strip model, layout maths, bento grid, tile/float rules, parking. No Windows dependency. |
| `crates/platform` | Thin safe wrappers over Win32 (`windows` crate 0.62): events, hotkeys, window placement, overlays, the dot island, mouse hook. The only crate with `unsafe`. |
| `crates/core` | The window manager: event handling, actions, settings, session restore, animation, live grid resizing, rescue. |
| `crates/strider` | `strider.exe`, a terminal front end (handy for development and testing). |
| `crates/testwin` | `strider-testwin.exe N`: plain coloured windows for safe testing (can simulate a frozen app or a minimum width). |
| `crates/probe` | Developer tool: list windows with Strider's verdict, watch window events, list monitors. |
| `app/` | The tray app and settings window (Tauri 2, React 19, Vite, Motion). `app/src-tauri` is the Rust side (tray, licence enforcement, commands the UI calls); `app/src` is the React UI (`App.jsx` pages, `api.js` bridge with a mock for browser development, `styles.css`). |
| `config/license.json` | Store settings compiled into the app (see [How licensing works](#how-licensing-works)). |
| `packaging/` | `build-msix.ps1` and `msix/AppxManifest.xml` for the Microsoft Store package. |
| `docs/DESIGN.md` | The full architecture and design decisions. |
| `docs/release-notes-2.0.md` | What's new, fixed and measured in 2.0. |
| `docs/test-log-2.0.md` | Every 2.0 test round, case by case, with the fix for every failure. |
| `docs/spike-animation.md` | Notes from the animation-timing experiment. |

Inside `crates/core/src`, the main files are `wm.rs` (actions, events, every command), `settings.rs` (settings file and defaults), `license.rs` (trial and licence), `layouts.rs` (saved layouts), `session.rs` (restore after restart), `anim.rs` (window motion) and `rescue.rs` (bringing back off-screen windows). Inside `crates/platform/src`, the main files are:
- `input.rs`: the CapsLock layer and the mouse hook;
- `host.rs`: the hidden message window;
- `island.rs`: the dot island;
- `overview.rs`, `search.rs`, `cheatsheet.rs` and `toast.rs`: the overview, jump search, shortcut sheet and notices;
- `overlay.rs` and `zone_overlay.rs`: the focus border, dimming and zones;
- `touchpad.rs`: raw touchpad input;
- `net.rs`: HTTPS for the licence;
- `package.rs`: the MSIX startup task.

## Build from source

Prerequisites: Rust (stable, MSVC toolchain), Visual Studio Build Tools with the C++ workload, Node.js 20+.

Install the app's packages (once):

```powershell
cd app; npm install
```

Build the installer (`target\release\bundle\nsis\Strider_<version>_x64-setup.exe`):

```powershell
cd app; npx tauri build
```

Quick debug build of the app:

```powershell
cd app; npx tauri build --debug --no-bundle
```

Try it safely on test windows only. Open five test windows, then run Strider limited to them:

```powershell
& .\target\debug\strider-testwin.exe 5
```

```powershell
& .\target\debug\strider.exe --only strider-testwin.exe --verbose
```

Work on the settings UI alone in a browser, with sample data, at http://localhost:5174:

```powershell
cd app; npm run dev
```

## Releasing

### Git branches

- `main` is the production branch. Vercel deploys the website from this branch.
- `develop` is the working branch for changes, installer builds and pre-release
  checks. Open release pull requests from `develop` into `main`, and keep
  `develop` after each merge.

These are the repository's two active branches. Check the [full branch
list](https://github.com/manikantasriram/strider/branches/all) before opening a
release pull request. Historical work, including `strider-trial-build`, is
preserved under `branch-archive/` tags.

### Release checklist

1. Bump the version in three places: `Cargo.toml` (workspace), `app/src-tauri/tauri.conf.json` and `app/package.json`.
2. Run the gates: `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets --all-features -- -D warnings`, `cargo test --workspace --exclude strider-app`.
3. Build the installer: `cd app; npx tauri build` → `target\release\bundle\nsis\Strider_<version>_x64-setup.exe`. It installs silently with `/S`.
4. (Later, not used for now) Build the Store package: `pwsh packaging/build-msix.ps1` → `target\msix\Strider_<version>_x64.msix`.
5. Before the first paid release:
   - set `provider` to `"dodo"` and fill in `product_id` and `checkout_url` in `config/license.json`;
   - (only when the Store is used) put your Partner Center identity into `packaging/msix/AppxManifest.xml`;
   - sign the installer with a code-signing certificate, or Windows SmartScreen warns people who download it. The Store signs the MSIX itself.
6. Update this README, the release notes and the test log in the same commit as the change.

## Testing

Every change is tested at three levels before it ships.

- **Unit tests:** 153 tests across the layout engine, settings (including hostile or broken files), session matching, animation curves, the bento grid, live grid resizing and the dot island's drawing, springs and hit-testing.

  ```powershell
  cargo test --workspace --exclude strider-app
  ```
- **Static checks:** both pass clean.

  ```powershell
  cargo fmt --all -- --check
  ```

  ```powershell
  cargo clippy --workspace --all-targets --all-features -- -D warnings
  ```
- **End-to-end audit:** 57 checks drive real keyboard and mouse input against `strider-testwin` windows and the real settings window. They cover:
  - adoption and gaps, focus, move, widths;
  - stacks, tabs, bento, live grid resizing and pins;
  - overlays and the dot island (show, hide, hover, click, drag);
  - animation timing, new and closed windows, quit/restore and session restore;
  - display-change and resume recovery, frozen apps, stubborn apps, drag resize and move, crash rescue;
  - every settings page, per-app rules, automation, single instance and WebView2 clean-up.

  Versions 1.1 and 1.2 added bento layouts, reflow, fullscreen, stubborn-stack and tab tear-off checks, plus 9 zone checks.

  Version 2.0 adds suites for:
  - the CapsLock layer, undo, focus mode, attention and keymap presets;
  - saved layouts;
  - licensing (trial, expiry, clock rollback, tampering, activation, offline grace);
  - stress (600 actions in a row with no memory or handle growth);
  - the busy cursor.

  That makes **15 suites and 139 checks** on release binaries, plus the licence suite on debug builds.
- **Real-window test:** 11 checks run with the installed app on real open windows (Chrome and others), covering:
  - bento and pop out;
  - CapsLock keys and undo;
  - the overview;
  - maximize and restore with no stale border;
  - the cursor while switching windows.
- **Results for 2.0.1:** the release round passed 139/139 (round 13.2 after a cursor-test fix for touch input), the licence suite 18/18, and the real-window test 11/11. 2.0.0 had the same results. Every round, every failure and its fix is in [docs/test-log-2.0.md](docs/test-log-2.0.md).
- **Performance (release, six windows, 60 Hz):**
  - 0 % CPU at idle;
  - 0.8 % of the PC while windows glide;
  - 19 MB of memory;
  - 0 late frames out of 456.

## Version history

| Version | Date | Highlights |
|---|---|---|
| **2.0.9** | 13 December 2026 | Full screen, compact sidebar, adaptable layouts, window search across displays and Quick restore |
| **2.0.8** | 13 December 2026 | Redesigned desktop, pinned workspaces, six templates, command bar, Smart Snap, Timeline and local backup |
| **2.0.7** | 12 December 2026 | Adjustable Quick Pair, Ctrl+K search, layout favorites, workspace presets, interactive web preview and installation guides. |
| **2.0.6** | 8 December 2026 | First-run tour and saved layouts from the tray. |
| **2.0.5** | 8 December 2026 | Windows identification fix for trial and licence activation. |
| **2.0.2** | 7 December 2026 | **Connected to Dodo Payments** (test mode while the account is verified), with **one PC per licence**: the app checks keys with Dodo's licence API and the Buy button opens Dodo's checkout for the Strider product. After paying, buyers land on the new website page `/thanks/`, which shows their key (read from the address bar in the browser only, never sent anywhere) and how to activate it. The Buy button no longer points at `strider.app`, a domain Strider doesn't own. The website now names Dodo Payments as the seller on its pricing, privacy and terms pages. Tested: a full test purchase with Dodo's test card (key shown on `/thanks/`, activated, refused on a second PC, deactivated), a real call to Dodo's test server with an unknown key, 154 unit tests including one that checks the shipped store settings, and the licence suite (18/18). | Code clean-up, no change in behaviour. Removed code nothing used (`Combo::with_ctrl`, `Island::body_rect`, and a `checkoutUrl` value sent to the settings window that it never read; the Buy button asks the app to open the checkout instead). Items in `strider-core` that were marked public but unreachable from outside the crate are now `pub(crate)`, so the compiler reports them if they ever become unused. Two needless path qualifications removed in the test-window tool. **New: a crash log.** If Strider ever crashes, the message, thread and a backtrace are written to `%APPDATA%\Strider\crash.log` (before, a release build had no console, so the message was lost); the crash handler now starts first thing, before any window is touched. Package metadata corrected: the licence field now says proprietary, matching the `LICENSE` file (it wrongly said MIT), and three crate descriptions no longer mention old development milestones. Every gate (fmt, clippy with warnings as errors, 153 unit tests), the full release audit (139/139 after one test fix), the licence suite (18/18), 8 back-to-back restarts and the live test on real windows (11/11) were rerun. |
| **2.0.0** | 6 December 2026 | First paid release: 14-day trial and a one-time licence; CapsLock two-key shortcuts; overview, jump search, shortcut sheet; undo; saved layouts and display profiles; focus mode; attention alerts; keymap presets; macOS-style settings app with a live Windows page; MSIX for the Microsoft Store. Fixes: bento hiding a stubborn window, busy cursor, stale focus border on maximize, Win-augmented hotkeys sticking. Full notes: [release-notes-2.0.md](docs/release-notes-2.0.md). |
| 1.2.0 | 2 December 2026 | Zones (FancyZones-style): Priority, Main + side, columns, rows and custom grids, with Shift+drag snapping. |
| 1.1.0 | 2 December 2026 | Bento Focus and Columns layouts, grid reflow, fullscreen windows left alone, stubborn-app tabs, tab tear-off. |
| 1.0.0 | 30 November 2026 | First release: the strip, widths, stacks and tabs, bento grid with live resizing, pinning, dot island, focus border and dimming, per-app rules, session restore, settings app. |

## Known limits and roadmap

- **Multiple displays** are implemented and code-reviewed, but tested on one display only, so display profiles are marked beta.
- **Touchpad swipes** are experimental and off by default (see the feature table).
- **Not built yet:** thumbnail-proxy window animation (judged too risky for 2.0), auto-updates.
- **Windows distribution:** Microsoft Store submission needs a Partner Center identity. The downloadable installer is unsigned.

## Website, search and launch

The static Next.js site in `site/` uses Tailwind CSS, Motion and a playable workspace preview. It slides between an editor, browser and a capture of Strider Settings, with a lazy-loaded Three.js parallax backdrop. The preview stays usable without WebGL and respects reduced-motion preferences. The website and Windows settings use DM Sans and matching light and dark palettes. The site includes crawlable comparison and feature pages, an XML sitemap, robots directives, social previews, product and FAQ structured data, and `llms.txt` summaries. Set `NEXT_PUBLIC_GSC_VERIFICATION` for Google Search Console ownership verification.

Personal is the live Dodo product. Keep the displayed USD price, app configuration and Dodo checkout in sync when changing the offer. Regional estimates are enabled per country using `STRIDER_PPP_RATE_<COUNTRY>` and optional `STRIDER_PPP_COUPON_<COUNTRY>`. Configure real discount codes in Dodo before advertising them.

The [launch kit](docs/launch/launch-kit.md) and [X posts](docs/launch/x-posts.md) are ready for review.

## License

Copyright © 2026 Manikanta Sriram. All rights reserved. See [LICENSE](LICENSE).
