# Strider

**A scrolling window manager for Windows 10 and 11.**

Your windows sit side by side on one endless horizontal strip, each at a useful
size. You move along the strip with the keyboard, mouse wheel or touchpad
instead of digging through overlapping windows. It's inspired by PaperWM,
niri and ChainYourMac, built natively for Windows.

Version **1.2.0** · Built by [Manikanta Sriram](https://manikantasriram.vercel.app/)

---

## Contents

1. [What it does](#what-it-does)
2. [Install](#install)
3. [Daily use](#daily-use)
4. [Keyboard shortcuts](#keyboard-shortcuts)
5. [Settings](#settings)
6. [Automation](#automation)
7. [Safety: your windows always come back](#safety-your-windows-always-come-back)
8. [How it works](#how-it-works)
9. [Project layout](#project-layout)
10. [Build from source](#build-from-source)
11. [Testing](#testing)
12. [Known limits and roadmap](#known-limits-and-roadmap)
13. [License](#license)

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
| **Stubborn apps** | An app that refuses to get short enough for a stack turns that stack into tabs, with a short notice explaining why. |
| **Floating** | Dialogs, tool windows and pop-ups float on top automatically. Any window can be floated out of the strip and back. |
| **Per-app rules** | Make an app always float, always open at a set width, take a fixed slot, or open pinned left or right. |
| **Keep original height** | Optionally let windows keep the height they opened with instead of filling the screen top to bottom. |
| **Multiple displays** | One strip per display. Send a window to the next display with one key or by dragging it across. Strider can be turned off for a single display, such as a presentation screen. |
| **Session restore** | Window order, widths, stacks, tabs and pins come back after a restart. |
| **Robust** | Strider recovers on its own after sleep, resume, unlock, display changes and an Explorer restart. A frozen app never slows it down. |
| **Starts with Windows** | On by default, so Strider runs quietly in the tray from sign-in with your saved settings. One switch turns it off. |

## Install

1. Run `Strider_1.0.0_x64-setup.exe`. It installs for your account only (no admin rights) into
   `%LOCALAPPDATA%\Strider\` and adds a **Strider** shortcut to the Start menu.
2. Strider starts in the **tray** (bottom-right of the taskbar), and your open windows line up on the strip.
3. From now on it starts with Windows automatically. Turn that off in **Settings → General → Startup** if you prefer.

To uninstall: **Windows Settings → Apps → Strider**, or run `%LOCALAPPDATA%\Strider\uninstall.exe`.

Requirements: Windows 10 (1809+) or Windows 11, x64. WebView2 (included in Windows 11, and installed automatically on Windows 10 if missing).

## Daily use

- **Move between windows:** `Ctrl+Alt+←` / `Ctrl+Alt+→`, or click any window, or hold `Ctrl+Alt` and turn the mouse wheel.
- **Settings:** left-click the tray icon. Every change applies immediately and is saved automatically, so there's no Save button.
- **Pause, rescue or quit:** right-click the tray icon.
- **See where you are:** the dot island appears at the bottom of the screen whenever the strip moves. Hold `Ctrl+Alt` to keep it up, or hover it and click a dot.
- **Quit:** `Ctrl+Alt+Shift+Q` or tray → Quit. Every window goes back exactly where it was before Strider took over.

## Keyboard shortcuts

All shortcuts can be changed in **Settings → Hotkeys**. If Windows or another app already uses a combination, Strider tells you and keeps the previous one. If a *default* is taken, it adds `Win` automatically.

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
| `Ctrl+Alt` + mouse wheel | Pan the strip; it snaps to the nearest window |
| `Ctrl+Alt+Shift+Q` | Quit and put every window back |

With the mouse, you can:
- drag a window's edge to resize it (Strider keeps the new size; in a bento grid the neighbour adjusts live);
- drag a window by its title bar to move it along the strip or onto another display.

## Settings

| Page | What's there |
|---|---|
| **General** | Start with Windows, pause, restore layout, gaps, alignment (nearest edge or centre), keep original height, wheel panning, width presets, animation speed |
| **Zones** | Pick the zone layout (with live previews) or a custom grid, and whether Shift is needed to pick a zone while dragging |
| **Look** | Focus border (colour, thickness), dim inactive (amount), dot island on/off and its full style: dot size, focused-dot width, spacing, corner radii, colours |
| **Hotkeys** | Every action and its shortcut, with conflict detection |
| **Rules** | Per-app rules (float, width, slot, pin left/right) and the list of windows that float automatically |
| **Displays** | Turn Strider on or off for each connected display |
| **About** | Version, status, automation help and "bring back off-screen windows" |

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
| `app/` | The tray app and settings window (Tauri 2, React 19, Vite, Motion). |
| `docs/` | Design document and the animation spike notes. |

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

## Testing

- **Unit tests:** 100 tests across the layout engine, settings (including hostile or broken files), session matching, animation curves, the bento grid, live grid resizing and the dot island's drawing, springs and hit-testing.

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

  Version 1.2.0 adds bento layouts, reflow, fullscreen, stubborn-stack and tab tear-off checks, plus 9 zone checks (zones on/off, Priority sizes, focus/move between zones, shared zones, new windows, layout cycling, Shift+drag snapping, drag without Shift, bento from zones): 73 end-to-end checks in all.

## Known limits and roadmap

- Tested on a single monitor. Multi-display behaviour is implemented and code-reviewed but not yet tested on real multi-monitor hardware.
- Raw 3- and 4-finger touchpad gestures aren't supported yet (Ctrl+Alt + two-finger scroll works).
- **Planned:**
  - an overview mode (zoom out to see the whole strip);
  - jump-to-window search, an on-screen shortcut sheet, undo, and saved layouts;
  - auto-updates and a signed installer.

## License

Copyright © 2026 Manikanta Sriram. All rights reserved. See [LICENSE](LICENSE).
