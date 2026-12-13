> Historical archive for the standalone 2.x edition. For the current Microsoft Store edition, see [Store launch](store-launch.md).

# Strider 2.0

## 2.0.2 (7 December 2026)

- **Licences through Dodo Payments.** The Buy button opens Dodo's checkout; after paying you land on a page with your key and how to activate it. Keys are checked with Dodo (test mode until the store opens).
- The Buy button no longer opens strider.app, a site Strider doesn't own.

## 2.0.1 (7 December 2026)

A maintenance release with no change in what Strider does.

- **Crash log.** If Strider ever crashes, it writes what happened to `%APPDATA%\Strider\crash.log`, after putting your windows back. Send that file to strider.support@gmail.com.
- **Code clean-up.** Removed code that nothing used and tightened what each part of the code can reach, so the compiler flags dead code from now on. Corrected the package metadata: the licence field now says proprietary, matching the LICENSE file.
- **Tested** on the release build (139/139), the licence suite (18/18), 8 back-to-back restarts and the owner's own windows (11/11). Details in [test-log-2.0.md](test-log-2.0.md).

## 2.0.0

Strider 2.0 is the first paid release: everything below is free for 14 days,
then a one-time licence ($19, $12 at launch) keeps it going. No subscription.

## New

**Find and move faster**
- **Two-key shortcuts.** Hold CapsLock and press one key for any action:
  arrows to focus, W A S D to move, B for a bento grid (again to pop
  everything out), U to undo, O for the overview, Space to search. CapsLock
  isn't a shortcut key in any app, so nothing clashes. Shift+CapsLock still
  toggles Caps Lock, and the CapsLock key can be turned off.
- **Overview** (CapsLock+O): every window at once as live thumbnails; pick
  one with the arrow keys, by typing, or with a click.
- **Jump search** (CapsLock+Space): type a few letters of a window's title
  or app and press Enter, even for a window hidden in a tab.
- **Shortcut sheet:** hold CapsLock (or Ctrl+Alt) for a second to see every
  shortcut; a first-run tip says so.
- **Keymap presets:** Default, Vim (H J K L), niri-style or PaperWM-style
  Ctrl+Alt shortcuts in one click.

**Arrange with confidence**
- **Undo** (CapsLock+U): the last 30 layout changes on each display.
- **Saved layouts:** save the arrangement on screen as "Coding" or
  "Meetings" and bring it back in one click (or from a script with
  `--layout "Coding"`). Windows are matched by app and title.
- **Display profiles** (beta): remember an arrangement for a set of
  screens; plug the same screens in again and it comes back.
- **Focus mode** (CapsLock+/): the window you're working in goes to the
  middle at a comfortable width and everything else dims.
- **Attention:** a window that flashes its taskbar button gets a red dot
  in the island and a notice; CapsLock+G takes you there.
- **Touchpad swipes** (experimental): three- and four-finger swipes on a
  precision touchpad.

**A new settings app**
- Designed like macOS System Settings: a translucent Mica sidebar with
  coloured icons and search, rounded cards, smooth switches, and your
  Windows accent colour.
- **Windows page:** your strips live, with each app's real icon. Click a
  window to bring it forward and shape it: width, pin, move, stack, tabs,
  full width, next display, or a rule for its app.
- **Rules page:** one-click chips for the apps you have open.
- **Licence page** and a **one-minute tour** on first run.
- Pages change in about 0.2 s, in light or dark mode.

**Licensing**
- 14-day trial with everything unlocked; one-time licence through Dodo
  Payments; works offline for 14 days after each daily check.
- When the trial ends, Strider puts every window back where it was, keeps
  its tray icon and opens the Licence page. Turning the clock back or
  editing the licence file doesn't extend the trial.

**Microsoft Store**
- An MSIX package (`packaging/build-msix.ps1`) that starts with Windows
  through a declared startup task.

## Fixed

- **Bento hid a window** when an app refused to get shorter than half the
  screen (the Claude desktop app does): that cell turned into tabs. Now the
  app gets its own full-height column and every window stays visible.
- **The busy cursor** showed over Strider's tab bars and other surfaces when
  switching windows: they now use the normal arrow.
- **The focus border stayed on screen** after you maximized a tiled window,
  and over Strider's own settings window. A maximized window is now left
  alone (no border, no re-tiling) until you restore it.
- **Hotkeys that silently needed Win.** If a default shortcut was taken
  once (for example by a second copy of Strider), Strider used to keep the
  Win version for good. It now takes the default back when it's free.
- **Jump search** moved to Ctrl+Alt+J: Ctrl+Alt+Space is often owned by
  other apps (such as the Claude app's quick entry).

## Performance

Measured on the release build with six windows tiled, on a 1920×1080 display
at 60 Hz (8-core laptop):

| | Result |
|---|---|
| CPU while idle (60 s, no input) | **0 %** |
| CPU while windows glide (60 moves) | **0.8 %** of the PC |
| Memory | **19 MB** working set (2.3 MB private) |
| Animation frames | **456 frames over 40 animations, 0 late** (60 fps) |
| Settings window | unloaded when closed: no WebView2 left running |
| 600 actions in a row | no memory, handle, GDI or USER object growth |

Not measured: 144 Hz (no high-refresh display was available).

## Tested

Every feature was tested in repeated full rounds until a round passed with
no failures, on debug and release builds, then on the owner's own windows.
The full log, case by case, is in [test-log-2.0.md](test-log-2.0.md).

## Known limits

- Display profiles and other multi-display behaviour are marked beta: they
  were tested on a single display.
- Touchpad swipes are experimental: they need Windows' own three- and
  four-finger swipes set to "Nothing".
- The live store isn't connected yet: the build uses a test store until
  the Dodo product ID is added to `config/license.json`.
