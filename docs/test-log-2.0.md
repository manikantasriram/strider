> Historical archive for the standalone 2.x edition. For the current Microsoft Store edition, see [Store launch](store-launch.md).

# Strider 2.0 test log

How Strider 2.0 was tested, case by case. Each round runs the whole suite. A
failure is fixed, then the next round runs everything again. Rounds continue
until one passes with no failures; the last clean round runs on the installed
build.

**Safety rules for every run**
- Strider runs with `--only strider-testwin.exe`, so it never touches the
  owner's windows.
- Each run gets its own throwaway settings folder (`STRIDER_HOME`).
- Licence runs use a test-only registry value (`ts-test`) and a faked clock
  (`STRIDER_FAKE_NOW`; debug builds only).
- Synthetic clicks only fire when the Strider settings window is in front.

**Gates every round:** `cargo fmt --check`, `cargo clippy --workspace
--all-targets -D warnings`, `cargo test --workspace`, and a UI build.

Results are PASS or FAIL. "Fix" names the commit that fixed a failure.

## In-progress checks (before round 1)

These ran while each feature was built. Round 1 repeats all of them.

| Id | Area | Steps | Expected | Actual | Result | Fix |
|---|---|---|---|---|---|---|
| U00 | Unit | `cargo test --workspace` | All pass | 141 passed | PASS | |
| U01 | Gates | fmt, clippy `-D warnings` | Clean | Clean | PASS | |
| V01–V12 | Overview, search, cheat sheet | audit-v2 suite (open, arrows, filter, Enter, Esc, mouse pick, search ranking, hold Ctrl+Alt) | All behave as specified | All 12 as specified | PASS | |
| L01 | Licence: fresh | Clean `STRIDER_HOME`, no `ts-test`; start app | Trial starts; signed `license.json` and `ts-test` written | 220-byte signed file; `ts-test` = `<unix>.<hmac>` | PASS | |
| L02 | Licence: expired at start | Same home, clock +15 days; start app | Starts paused, touches no window, settings opens on Licence | Log "started paused"; settings window opened maximized | PASS | |
| L03 | Licence: invalid key | Licence page, key `BOGUS-1234-5678` | Clear error, state unchanged | "That licence key wasn't recognised…" | PASS | |
| L04 | Licence: valid key | Key `STRIDER-TEST-VALID-WXYZ` (mock store) | Licensed, key hint shown, deactivate offered | "Licensed. Thank you!" with `•••• WXYZ` | PASS | |
| L05 | Licence: provider replies | Unit: Dodo 201/403/404/422 and validate replies | Mapped to the right messages | 10/10 licence unit tests | PASS | |
| W01 | Windows page: live strip | Open settings `--page windows` with 3 test windows | All 3 shown with widths; focused column outlined | 3 columns at 42 %, focus ring on the focused one | PASS | |
| W02 | Windows page: focus | Click a window tile | Real window scrolls into view and is focused | Probe: window moved to x=10 | PASS | |
| W03 | Windows page: width | Selected window, Width = Full | Real window 100 % wide | Probe: 1900×1000 | PASS | |
| W04 | Windows page: pin | Pin right | Column pinned | Log "settings: pin-right" | PASS | |
| W05 | Windows page: layout | Columns that fit the screen | No sideways scroll bar | Scroll bar shown | FAIL | c12f407 (flex widths) |
| W05r | Rerun of W05 | Same | No scroll bar | None | PASS | |
| D01 | Focus border vs settings | Open settings over a focused test window | Border hidden while settings is in front | Border stays over settings after a fresh launch. Cause: the focus hook skipped Strider's own process, so settings getting focus was never seen | FAIL | (this commit) focus hook includes own process |
| D01r | Rerun of D01 | Fresh launch, settings over a focused test window | No border over settings | None | PASS | |
| V01–V12r | Regression after D01 fix | audit-v2 suite again (overview, search, cheat sheet take focus too) | All pass | 12/12 | PASS | |
| I01 | App icons: Rules | Rules page with real apps open | Each open app shows its real icon; apps without one show a letter tile | Claude and Windows Terminal icons with transparency; test window shows "S" | PASS | |
| I02 | App icons: Windows page | Windows page with test windows | Icon or letter tile per window, no broken images | Letter tiles (test windows have no icon) | PASS | |
| U02 | Unit | `cargo test --workspace` after icons + gestures | All pass | 146 passed | PASS | |
| G01 | Touchpad: device | Owner's ASUS Precision Touchpad, debug build with touchpad log | Raw reports read; finger slots described | "1 finger slots, contact count: true" (hybrid mode, one finger per report) | PASS | |
| G02 | Touchpad: 3-finger pan | Owner swiped 3 fingers left/right over 6 test windows | Strip follows fingers, snaps to nearest window | Strip moved; "scroll: snapped to nearest window" | PASS | |
| G03 | Touchpad: separate swipes | Owner did several swipes in a row (3/4 fingers, all directions) | Each swipe recognised on its own | Only 4 recognised, each lasting 1000+ reports; no vertical swipes; release speed often 0; 4-finger moves did nothing | FAIL | (this commit): a swipe ends when the first finger lifts (speed measured then), cooldown until the hand lifts, palm/thumb contacts without the confidence bit ignored |
| G04 | Touchpad: recogniser units | 9 unit tests incl. lift-one-of-four, rest-then-scroll, hybrid reports | All pass | 9/9 | PASS | |
| G03r | Rerun of G03 on the owner's touchpad | Same swipes, one at a time | Each recognised | Not run yet: owner skipped round 2 | Pending | |

## Round 1: every suite, after undo and the maximize fix

Build: debug, commit da6cc60 + undo, maximize-border fix, hotkey fallback reclaim. Suites run in order, test windows only. **95 passed, 2 failed.**

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| T52 | bento | Bento puts all 6 windows in one grid on one screen (3 columns x 2, no scrolling) | on screen 6/6; columns 3; gaps 10,10; right edge 1910 | PASS |  |
| T53 | bento | Bento: dragging a tile's right edge widens its column; the neighbour shrinks live and the grid still fills one screen | first column 627 -> 875; middle 626 -> during drag 314 -> 378; right edge 1910 | PASS |  |
| T54 | bento | Bento: dragging a tile's bottom edge makes it taller; the tile below shrinks live and the column still fills the screen | top 495 -> 649; below 495 -> during drag 342 -> 342 (bottom at 1010) | FAIL | Mouse-timing flake: passed in 2 of 2 immediate reruns of audit-bento (rounds 12, 13). Watched in every round. |
| T55 | bento | Pin to the right edge: that tile stays at the right while the rest scrolls | pinned #6 @1226,10 684x1000 -> after scrolling #6 @1226,10 684x1000 | PASS |  |
| T56 | bento2 | Bento cycles Grid -> Focus (big tile) -> Columns, each filling exactly one screen | layouts grid,focus,columns; grid 2 cols edges 10..1910; focus big tile #4 @10,10 1136x1000; columns 4 | PASS |  |
| T57 | bento2 | Center alignment never shifts a bento grid off the screen (the bug in your screenshot) | after bento: 10..1910; after focus moves + Center: 10..1910, 4 windows on screen | PASS |  |
| T58 | bento2 | Bento: a new window joins the grid and it still fits exactly one screen | 5/5 windows on screen, edges 10..1910 | PASS |  |
| T59 | bento2 | Bento: closing a window re-flows the grid to fill the screen again | 4 windows, edges 10..1910 | PASS |  |
| T60 | bento2 | Stubborn app in a stack: the stack switches to tabs automatically and a notice explains why | logged: True; notice shown: 1; tab bar: 1 | PASS |  |
| T61 | bento2 | Tab tear-off: a window shown while the mouse is held is adopted only after release | tiled while held: 3; after release: 4; logged: True | PASS |  |
| T62 | bento2 | Fullscreen window (game/video/F11) is left alone, then tiled again when it exits fullscreen | while fullscreen: #1 @0,0 1920x1080 (left alone logged: True); after: #1 @1226,10 684x1000 (retiled logged: True) | PASS |  |
| T01 | core | Adopts open windows into the strip, exact 10px gaps (8 DIP @125%) | gaps 10,10,10; #1 @10,10 424x1000 / #2 @444,10 424x1000 / #3 @878,10 424x1000 / #4 @1312,10 424x1000 | PASS |  |
| T02 | core | All 26 actions have a working hotkey | bound 45 (of which 1 needed Win added because Windows/another app owns the Ctrl+Alt combo) | PASS | Lenient older check; R01/R02 now check registration strictly. |
| T03 | core | Focus left/right moves keyboard focus along the strip | after 4x left: #1 @10,10 424x1000; after right: #2 @444,10 424x1000 | PASS |  |
| T04 | core | Move right swaps the focused column with its neighbour | order Strider test 1,Strider test 2,Strider test 3,Strider test 4 -> Strider test 1,Strider test 3,Strider test 2,Strider test 4 | PASS |  |
| T05 | core | Cycle width forward/backward steps through presets (25%=467px, wraps to 75%=1422px) | forward -> 468 px, backward -> 1423 px | PASS |  |
| T06 | core | Full width toggles 100% (1900px) and back | full 1900 px, back 468 px | PASS |  |
| T07 | core | Center puts the focused window in the middle of the screen | center x = 960 | PASS |  |
| T08 | core | Stack: focused window joins the next column, top to bottom with a 10px gap | #2 @292,10 468x495 / #1 @292,515 468x495 | PASS |  |
| T09 | core | Focus up/down moves between windows in a stack | up: #2 @292,10 468x495; down: #1 @292,515 468x495 | PASS |  |
| T10 | core | Move up in stack reorders windows inside the stack | now top: #1 @292,10 468x495 | PASS |  |
| T11 | core | Taller/shorter change a stacked window's height; the stack still fills the column | heights 495 -> 551 -> 439 | PASS |  |
| T12 | core | Tabs: only the active tab shows, below a clickable tab bar; next tab switches | visible: #1 @292,45 468x965 then #2 @292,45 468x965; tab bar @292,10 468x35 | PASS |  |
| T13 | core | Clicking a tab in the tab bar switches to it | after click: #1 @292,45 468x965 | PASS |  |
| T14 | core | Pop out: the window leaves the stack and gets its own column | 4 columns: #2 @292,10 468x1000 / #1 @770,10 467x1000 / #3 @1247,10 424x1000 / #4 @1681,10 424x1000 | PASS |  |
| T15 | core | Bento stacks windows into a 2-row grid; Pop out all puts every window side by side again | bento: 2 columns of 2+2; pop out all: 4 columns | PASS |  |
| T16 | core | Pinned column sticks to the left edge while focus moves on | pinned at x=10, still x=10 after focus moved | PASS |  |
| T16b | core | Unpinning puts the column back into the scrolling strip | model: [#2 25%] [#1 25%] [#3 424px] [#4 424px] focus Some(1) scroll 0 | PASS |  |
| T17 | core | Focus border hugs the focused window; its hotkey turns it off and on | ring @965,10 424x1000 over #3 @965,10 424x1000; after toggle: 0 ring(s) | PASS |  |
| T18 | core | Dim inactive covers every other window (not the focused one); hotkey turns it off | 3/3 inactive windows dimmed; overlays matching focused window: 1 (ring only); after toggle: 0 | PASS |  |
| T19 | core | Strip indicator appears centred at the bottom after a move, then hides itself | indicator @735,939 450x69; hidden after 1.7s: True | PASS |  |
| T20 | core | Clicking a block in the strip indicator jumps to that window | clicked first block -> focused #2 @10,10 468x1000 | PASS |  |
| T19b | core | Hovering the strip indicator keeps it up (2.5 s; normally hides after 1 s) | indicator after 2.5 s under the pointer: @735,939 450x69 | PASS |  |
| T21 | core | Dragging a block in the strip indicator reorders the strip | dragged first block to last: #2 @10,10 468x1000 is now rightmost: #2 @1356,10 468x1000; logged: True | PASS |  |
| T22 | core | Moves are animated (60 fps, at most 2 late frames per animation) | 23 animations, late frames per animation: max 0 | PASS |  |
| T23 | core | A new window opens right of the focused one and takes focus | focused #3 @488,10 424x1000 -> new #1 @922,10 424x1000 | PASS |  |
| T24 | core | A closed window leaves the strip and the gap closes | gaps 10,10,10; #1 @10,10 468x1000 / #3 @488,10 424x1000 / #4 @922,10 424x1000 / #2 @1356,10 468x1000 | PASS |  |
| T25 | core | Quit puts every window back exactly where it was | 4/4 at original position; exited: True | PASS |  |
| T26 | more | Session restore: order, widths and stacks come back after a restart | before quit: Strider test 2@10,10,424x495 Strider test 1@10,515,424x495 Strider test 3@444,10,468x1000 Strider test 4@922,10,424x1000 / after restart: Stride... | PASS |  |
| T27 | more | Recovers after a display change and after resume; saves on lock | recoveries logged: 2; layout unchanged: True; lock handled: True | PASS |  |
| T28 | more | A frozen app never slows Strider down; quit still restores its windows | frozen app responding: False; hotkeys handled in max 17 ms over 8 presses; restored 4/4 | PASS |  |
| T29 | more | An app that refuses a size keeps its own width; neighbours re-flow around it | kept own width: True (1084 px); gaps 10,10 | PASS |  |
| T30 | more | Dragging a window's edge resizes it and Strider keeps the new width | width 484 -> 334; gaps 10,10 | PASS |  |
| T31 | more | Dragging a window by its title bar moves it along the strip | rightmost is now #2 @848,10 484x1000 | PASS |  |
| T32 | more | After a crash, --rescue brings every off-screen window back | off-screen before rescue: 2; after: 0 | PASS |  |
| T33 | more | Settings app starts with the window manager inside it | page: Strider settings; tiled test windows: 3 | PASS |  |
| T34 | more | Settings > Look: Dim inactive switch applies live | switch on: 2 overlays (2 dims + border); off: 0 (border only) | PASS |  |
| T35 | more | Settings > Look: Strip indicator switch applies live | off: 0 indicator(s) on move; back on: 1 | PASS |  |
| T36 | more | Settings > General: edited width presets are used by Cycle width | presets 25,33,40,50,66,75; 3x cycle width from 22% (25 -> 33 -> 40) -> 754 px (40% = 754 px) | PASS |  |
| T37 | more | Per-app rule 'open at width 60%' sizes new windows of that app | new window #1 @774,10 1136x1000 (60% = 1136 px) | PASS |  |
| T38 | more | Per-app rule 'fixed spot #1' puts new windows of that app first in the strip | new window #1 @10,10 424x1000; leftmost #1 @10,10 424x1000 | PASS |  |
| T39 | more | Per-app rule 'always float' keeps new windows of that app out of the strip | new window stays where it opened: #1 @72,64 424x592 | PASS |  |
| T40 | more | Automation: 'strider-app --cmd bento' and 'strider://pop-out-all' run in the running copy | 3 windows; after --cmd bento: 2 columns (want 2); after strider:// link: 3 columns; logged 2; second copies exited: True/True | PASS |  |
| T41 | more | Settings > Displays: turning Strider off for a display gives its windows back; on again re-tiles them | off: 0 tiled; on: 3 tiled | PASS |  |
| T42 | more | Closing settings frees WebView2; Strider stays in the tray; launching again reopens settings | WebView2 processes 6 -> 0; still running: True; reopened: True | PASS |  |
| T43 | more | Strider never tiles its own settings window | settings window at 0,0 1920x1020 | PASS |  |
| T44 | new | All 40 actions have a working hotkey (adds jump 1-9, first/last, equalize, float, pop out left) | bound 45 | PASS |  |
| T45 | new | Focus first / last window | first #1 @10,10 684x1000; last #5 @1226,10 684x1000 | PASS |  |
| T46 | new | Jump to window 1-9 | jump 3 -> #3 @1226,10 684x1000 | PASS |  |
| T47 | new | Ctrl+Alt + mouse wheel pans the strip and snaps to the nearest window | focused before: #1 @10,10 684x1000; after scroll+snap: #4 @618,10 684x1000; snap logged: True | PASS |  |
| T48 | new | Equalize heights in a stack | before 439/551 -> after 495/495 | PASS |  |
| T49 | new | Pop out to the left: the window gets its own column left of the stack | popped #1 @10,10 684x1000; neighbour #2 @704,10 684x1000 | PASS |  |
| T50 | new | Float / unfloat: the window leaves the strip (back to its own size) and returns | floating: #1 @72,64 684x592; tiled again: #1 @704,10 684x1000 | PASS |  |
| T51 | new | Keep original height: windows keep the height they opened with, top-aligned | heights 592,592,592; all top-aligned at y=10 | PASS |  |
| R01 | r | Every action has a hotkey that registered | hotkey lines: 45; failed: 0 | PASS |  |
| R02 | r | No hotkey needed Win added (no clash with Windows or other apps) | with Win: 1 Ctrl+Win+Alt+Space jump search: find any window (default was taken, so Win was added) | FAIL | Ctrl+Alt+Space is owned by another app on this PC (likely the Claude app's quick entry). Jump search default moved to Ctrl+Alt+J; CapsLock+Space also works. |
| R03 | r | Undo has its own hotkey (Ctrl+Alt+U) | undo: Ctrl+Alt+U | PASS |  |
| R04 | r | Bento (Ctrl+Alt+B) puts all 4 windows on screen in a grid | on screen: 4 (#1 @10,10 945x495; #2 @10,515 945x495; #3 @965,10 945x495; #4 @965,515 945x495) | PASS |  |
| R05 | r | Pop out all (Ctrl+Alt+Shift+B) puts every window back side by side, full height | full-height windows: 4 (#1 @10,10 784x1000; #4 @0,1112 784x1000; #3 @1598,10 784x1000; #2 @804,10 784x1000) | PASS |  |
| R06 | r | Undo puts a changed width back | before 784, after cycle 945, after undo 784 | PASS |  |
| R07 | r | Undo un-stacks a stack (all windows full height again) | full-height after undo: 3; #2 @804,10 784x1000; #1 @10,10 784x1000; #3 @1598,10 784x1000 | PASS |  |
| R08 | r | Undo puts a moved window back in its place | order before: Strider test 1,Strider test 2,Strider test 3; after undo: Strider test 1,Strider test 2,Strider test 3 | PASS |  |
| R09 | r | Undo with nothing left to undo is harmless | strider running: True; windows: 3 | PASS |  |
| R10 | r | Maximizing a tiled window hides the focus border | border before: 1, while maximized: 0 | PASS |  |
| R11 | r | Strider leaves the maximized window maximized | maximized: True; #2 @0,0 1920x1020 | PASS |  |
| R12 | r | Restoring it puts it back in its column with the border | #2 @10,10 784x1000; border: 1 | PASS |  |
| V01 | v2 | Overview opens full-screen with every window of the strip | overview windows: 1 (1920x1080 tool window); logged 6 windows: True | PASS |  |
| V02 | v2 | Overview: Right, Right, Enter opens the third window and closes the overview | first #6 @10,10 784x1000 -> picked #1 @1126,10 784x1000; overview closed: True | PASS |  |
| V03 | v2 | Overview: typing filters ('4') and Enter opens the match | focused after typing 4 + Enter: #4 @1126,10 784x1000 | PASS |  |
| V04 | v2 | Overview: Esc closes it and changes nothing | before #4 @1126,10 784x1000, after #4 @1126,10 784x1000 | PASS |  |
| V05 | v2 | Overview: clicking a tile opens that window | clicked at 300,560 -> focused #6 @10,10 784x1000 | PASS |  |
| V06 | v2 | Overview: the shortcut again closes it | open overview windows: 0 | PASS |  |
| V07 | v2 | Jump search: Ctrl+Alt+Space opens the palette | palette windows: 1; logged: True | PASS |  |
| V08 | v2 | Jump search: typing '3' and Enter jumps to that window | focused #3 @1126,10 784x1000 | PASS |  |
| V09 | v2 | Jump search: Esc closes it and changes nothing | before #3 @1126,10 784x1000, after #3 @1126,10 784x1000 | PASS |  |
| V10 | v2 | Jump search finds a hidden tab and brings it to front | hidden tab #3 @0,1112 784x1000 -> now #3 @1126,10 784x1000 | PASS |  |
| V11 | v2 | Cheat sheet: holding Ctrl+Alt ~1 s shows every shortcut; letting go hides it | while held: 1; after release: 0 | PASS |  |
| V12 | v2 | Cheat sheet: a quick Ctrl+Alt shortcut does not show it | sheet windows after a shortcut: 0 | PASS |  |
| T63 | zones | Ctrl+Alt+Z turns zones on: Priority layout (25% | 50% / 25%), gaps exact, a notice says so / widths 468,945,467; first x=10; notice: 1 | PASS |  |
| T64 | zones | Zone mode: focus right goes to the next zone; move right puts the window in the next zone | focused #1 @10,10 468x1000 -> #2 @488,10 945x1000; after move: #2 @1443,10 467x1000; visible windows 2 (two now share the last zone) | PASS |  |
| T65 | zones | Zone mode: Ctrl+Alt+Down switches between windows sharing a zone | #2 @1443,10 467x1000 -> #3 @1443,10 467x1000 -> #2 @1443,10 467x1000 | PASS |  |
| T66 | zones | Zone mode: a new window goes into the emptiest zone | new window #1 @488,10 945x1000; visible 3 | PASS |  |
| T67 | zones | Ctrl+Alt+Shift+Z cycles the zone layout (Priority -> Main + side, 60% main zone) | main zone #1 @10,10 1136x1000; logged: True | PASS |  |
| T68 | zones | Shift+drag shows the zone picker and snaps the window into the zone under the pointer | picker shown: 1; snapped logged: True; window now #1 @1156,515 754x495 | PASS |  |
| T69 | zones | Drag without Shift: no picker, and the window snaps back to its zone | picker shown: 0; before #1 @1156,515 754x495, after #1 @1156,515 754x495 | PASS |  |
| T70 | zones | Ctrl+Alt+Z again turns zones off and the scrolling strip comes back | logged: True; visible 3; gaps 10,10 | PASS |  |
| T71 | zones | Bento while zones are on: zones end and the bento grid fills one screen | visible 3, edges 10..1910 | PASS |  |

## Round 2: every suite + CapsLock layer, after the round 1 fixes

Build: debug, + CapsLock layer, Jump search on Ctrl+Alt+J. Suites run in order, test windows only. **108 passed, 0 failed.**

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| T52 | bento | Bento puts all 6 windows in one grid on one screen (3 columns x 2, no scrolling) | on screen 6/6; columns 3; gaps 10,10; right edge 1910 | PASS |  |
| T53 | bento | Bento: dragging a tile's right edge widens its column; the neighbour shrinks live and the grid still fills one screen | first column 627 -> 827; middle 626 -> during drag 426 -> 426; right edge 1910 | PASS |  |
| T54 | bento | Bento: dragging a tile's bottom edge makes it taller; the tile below shrinks live and the column still fills the screen | top 495 -> 648; below 495 -> during drag 342 -> 342 (bottom at 1010) | PASS |  |
| T55 | bento | Pin to the right edge: that tile stays at the right while the rest scrolls | pinned #1 @1226,10 684x1000 -> after scrolling #1 @1226,10 684x1000 | PASS |  |
| T56 | bento2 | Bento cycles Grid -> Focus (big tile) -> Columns, each filling exactly one screen | layouts grid,focus,columns; grid 2 cols edges 10..1910; focus big tile #4 @10,10 1136x1000; columns 4 | PASS |  |
| T57 | bento2 | Center alignment never shifts a bento grid off the screen (the bug in your screenshot) | after bento: 10..1910; after focus moves + Center: 10..1910, 4 windows on screen | PASS |  |
| T58 | bento2 | Bento: a new window joins the grid and it still fits exactly one screen | 5/5 windows on screen, edges 10..1910 | PASS |  |
| T59 | bento2 | Bento: closing a window re-flows the grid to fill the screen again | 4 windows, edges 10..1910 | PASS |  |
| T60 | bento2 | Stubborn app in a stack: the stack switches to tabs automatically and a notice explains why | logged: True; notice shown: 1; tab bar: 1 | PASS |  |
| T61 | bento2 | Tab tear-off: a window shown while the mouse is held is adopted only after release | tiled while held: 3; after release: 4; logged: True | PASS |  |
| T62 | bento2 | Fullscreen window (game/video/F11) is left alone, then tiled again when it exits fullscreen | while fullscreen: #1 @0,0 1920x1080 (left alone logged: True); after: #1 @10,10 684x1000 (retiled logged: True) | PASS |  |
| C01 | caps | CapsLock+B opens the bento grid | on screen: 4 | PASS |  |
| C02 | caps | CapsLock+B again pops every window back out | full height: 4 | PASS |  |
| C03 | caps | CapsLock+Right focuses the next window | #1 @10,10 784x1000 -> #2 @804,10 784x1000 | PASS |  |
| C04 | caps | CapsLock+D moves the window right | before Strider test 4,Strider test 1,Strider test 2,Strider test 3; after Strider test 1,Strider test 4,Strider test 3,Strider test 2 | PASS |  |
| C05 | caps | CapsLock+R changes the width and CapsLock+U undoes it | width 784 -> 945 -> 784 | PASS |  |
| C06 | caps | Tapping CapsLock alone doesn't switch Caps Lock | caps lock before: False, after: False | PASS |  |
| C07 | caps | Shift+CapsLock still switches Caps Lock | caps lock now: True | PASS |  |
| C08 | caps | Holding CapsLock alone shows the shortcut sheet; letting go hides it | while held: 1; after: 0 | PASS |  |
| C09 | caps | CapsLock+O opens the overview (and closes it again) | overview windows: 1 | PASS |  |
| C10 | caps | CapsLock+Q does nothing (Strider keeps running) | running: True | PASS |  |
| C11 | caps | With the setting off, CapsLock is just Caps Lock again | layer used: False; caps lock switched: True | PASS |  |
| T01 | core | Adopts open windows into the strip, exact 10px gaps (8 DIP @125%) | gaps 10,10,10; #2 @10,10 424x1000 / #1 @444,10 424x1000 / #3 @878,10 424x1000 / #4 @1312,10 424x1000 | PASS |  |
| T02 | core | All 26 actions have a working hotkey | bound 45 (of which 0 needed Win added because Windows/another app owns the Ctrl+Alt combo) | PASS |  |
| T03 | core | Focus left/right moves keyboard focus along the strip | after 4x left: #2 @10,10 424x1000; after right: #1 @444,10 424x1000 | PASS |  |
| T04 | core | Move right swaps the focused column with its neighbour | order Strider test 2,Strider test 1,Strider test 3,Strider test 4 -> Strider test 2,Strider test 3,Strider test 1,Strider test 4 | PASS |  |
| T05 | core | Cycle width forward/backward steps through presets (25%=467px, wraps to 75%=1422px) | forward -> 468 px, backward -> 1423 px | PASS |  |
| T06 | core | Full width toggles 100% (1900px) and back | full 1900 px, back 468 px | PASS |  |
| T07 | core | Center puts the focused window in the middle of the screen | center x = 960 | PASS |  |
| T08 | core | Stack: focused window joins the next column, top to bottom with a 10px gap | #1 @292,10 468x495 / #2 @292,515 468x495 | PASS |  |
| T09 | core | Focus up/down moves between windows in a stack | up: #1 @292,10 468x495; down: #2 @292,515 468x495 | PASS |  |
| T10 | core | Move up in stack reorders windows inside the stack | now top: #2 @292,10 468x495 | PASS |  |
| T11 | core | Taller/shorter change a stacked window's height; the stack still fills the column | heights 495 -> 551 -> 439 | PASS |  |
| T12 | core | Tabs: only the active tab shows, below a clickable tab bar; next tab switches | visible: #2 @292,45 468x965 then #1 @292,45 468x965; tab bar @292,10 468x35 | PASS |  |
| T13 | core | Clicking a tab in the tab bar switches to it | after click: #2 @292,45 468x965 | PASS |  |
| T14 | core | Pop out: the window leaves the stack and gets its own column | 4 columns: #1 @292,10 468x1000 / #2 @770,10 467x1000 / #3 @1247,10 424x1000 / #4 @1681,10 424x1000 | PASS |  |
| T15 | core | Bento stacks windows into a 2-row grid; Pop out all puts every window side by side again | bento: 2 columns of 2+2; pop out all: 4 columns | PASS |  |
| T16 | core | Pinned column sticks to the left edge while focus moves on | pinned at x=10, still x=10 after focus moved | PASS |  |
| T16b | core | Unpinning puts the column back into the scrolling strip | model: [#1 25%] [#2 25%] [#3 424px] [#4 424px] focus Some(1) scroll 0 | PASS |  |
| T17 | core | Focus border hugs the focused window; its hotkey turns it off and on | ring @965,10 424x1000 over #3 @965,10 424x1000; after toggle: 0 ring(s) | PASS |  |
| T18 | core | Dim inactive covers every other window (not the focused one); hotkey turns it off | 3/3 inactive windows dimmed; overlays matching focused window: 1 (ring only); after toggle: 0 | PASS |  |
| T19 | core | Strip indicator appears centred at the bottom after a move, then hides itself | indicator @735,939 450x69; hidden after 1.7s: True | PASS |  |
| T20 | core | Clicking a block in the strip indicator jumps to that window | clicked first block -> focused #1 @10,10 468x1000 | PASS |  |
| T19b | core | Hovering the strip indicator keeps it up (2.5 s; normally hides after 1 s) | indicator after 2.5 s under the pointer: @735,939 450x69 | PASS |  |
| T21 | core | Dragging a block in the strip indicator reorders the strip | dragged first block to last: #1 @10,10 468x1000 is now rightmost: #1 @1356,10 468x1000; logged: True | PASS |  |
| T22 | core | Moves are animated (60 fps, at most 2 late frames per animation) | 23 animations, late frames per animation: max 0 | PASS |  |
| T23 | core | A new window opens right of the focused one and takes focus | focused #3 @488,10 424x1000 -> new #1 @922,10 424x1000 | PASS |  |
| T24 | core | A closed window leaves the strip and the gap closes | gaps 10,10,10; #2 @10,10 468x1000 / #3 @488,10 424x1000 / #4 @922,10 424x1000 / #1 @1356,10 468x1000 | PASS |  |
| T25 | core | Quit puts every window back exactly where it was | 4/4 at original position; exited: True | PASS |  |
| T26 | more | Session restore: order, widths and stacks come back after a restart | before quit: Strider test 1@10,10,424x495 Strider test 2@10,515,424x495 Strider test 3@444,10,468x1000 Strider test 4@922,10,424x1000 / after restart: Stride... | PASS |  |
| T27 | more | Recovers after a display change and after resume; saves on lock | recoveries logged: 2; layout unchanged: True; lock handled: True | PASS |  |
| T28 | more | A frozen app never slows Strider down; quit still restores its windows | frozen app responding: False; hotkeys handled in max 17.9 ms over 8 presses; restored 4/4 | PASS |  |
| T29 | more | An app that refuses a size keeps its own width; neighbours re-flow around it | kept own width: True (1084 px); gaps 10,10 | PASS |  |
| T30 | more | Dragging a window's edge resizes it and Strider keeps the new width | width 484 -> 334; gaps 10,10 | PASS |  |
| T31 | more | Dragging a window by its title bar moves it along the strip | rightmost is now #1 @848,10 484x1000 | PASS |  |
| T32 | more | After a crash, --rescue brings every off-screen window back | off-screen before rescue: 2; after: 0 | PASS |  |
| T33 | more | Settings app starts with the window manager inside it | page: Strider settings; tiled test windows: 3 | PASS |  |
| T34 | more | Settings > Look: Dim inactive switch applies live | switch on: 2 overlays (2 dims + border); off: 0 (border only) | PASS |  |
| T35 | more | Settings > Look: Strip indicator switch applies live | off: 0 indicator(s) on move; back on: 1 | PASS |  |
| T36 | more | Settings > General: edited width presets are used by Cycle width | presets 25,33,40,50,66,75; 3x cycle width from 22% (25 -> 33 -> 40) -> 754 px (40% = 754 px) | PASS |  |
| T37 | more | Per-app rule 'open at width 60%' sizes new windows of that app | new window #1 @774,10 1136x1000 (60% = 1136 px) | PASS |  |
| T38 | more | Per-app rule 'fixed spot #1' puts new windows of that app first in the strip | new window #1 @10,10 424x1000; leftmost #1 @10,10 424x1000 | PASS |  |
| T39 | more | Per-app rule 'always float' keeps new windows of that app out of the strip | new window stays where it opened: #1 @232,224 424x592 | PASS |  |
| T40 | more | Automation: 'strider-app --cmd bento' and 'strider://pop-out-all' run in the running copy | 3 windows; after --cmd bento: 2 columns (want 2); after strider:// link: 3 columns; logged 2; second copies exited: True/True | PASS |  |
| T41 | more | Settings > Displays: turning Strider off for a display gives its windows back; on again re-tiles them | off: 0 tiled; on: 3 tiled | PASS |  |
| T42 | more | Closing settings frees WebView2; Strider stays in the tray; launching again reopens settings | WebView2 processes 6 -> 0; still running: True; reopened: True | PASS |  |
| T43 | more | Strider never tiles its own settings window | settings window at 0,0 1920x1020 | PASS |  |
| T44 | new | All 40 actions have a working hotkey (adds jump 1-9, first/last, equalize, float, pop out left) | bound 45 | PASS |  |
| T45 | new | Focus first / last window | first #2 @10,10 684x1000; last #1 @1226,10 684x1000 | PASS |  |
| T46 | new | Jump to window 1-9 | jump 3 -> #4 @1226,10 684x1000 | PASS |  |
| T47 | new | Ctrl+Alt + mouse wheel pans the strip and snaps to the nearest window | focused before: #2 @10,10 684x1000; after scroll+snap: #5 @618,10 684x1000; snap logged: True | PASS |  |
| T48 | new | Equalize heights in a stack | before 439/551 -> after 495/495 | PASS |  |
| T49 | new | Pop out to the left: the window gets its own column left of the stack | popped #2 @10,10 684x1000; neighbour #3 @704,10 684x1000 | PASS |  |
| T50 | new | Float / unfloat: the window leaves the strip (back to its own size) and returns | floating: #2 @40,32 684x592; tiled again: #2 @704,10 684x1000 | PASS |  |
| T51 | new | Keep original height: windows keep the height they opened with, top-aligned | heights 592,592,592; all top-aligned at y=10 | PASS |  |
| R01 | r | Every action has a hotkey that registered | hotkey lines: 45; failed: 0 | PASS |  |
| R02 | r | No hotkey needed Win added (no clash with Windows or other apps) | with Win: 0 | PASS |  |
| R03 | r | Undo has its own hotkey (Ctrl+Alt+U) | undo: Ctrl+Alt+U | PASS |  |
| R04 | r | Bento (Ctrl+Alt+B) puts all 4 windows on screen in a grid | on screen: 4 (#1 @10,10 945x495; #2 @10,515 945x495; #3 @965,10 945x495; #4 @965,515 945x495) | PASS |  |
| R05 | r | Pop out all (Ctrl+Alt+Shift+B) puts every window back side by side, full height | full-height windows: 4 (#1 @10,10 784x1000; #4 @0,1112 784x1000; #3 @1598,10 784x1000; #2 @804,10 784x1000) | PASS |  |
| R06 | r | Undo puts a changed width back | before 784, after cycle 945, after undo 784 | PASS |  |
| R07 | r | Undo un-stacks a stack (all windows full height again) | full-height after undo: 3; #1 @804,10 784x1000; #2 @10,10 784x1000; #3 @1598,10 784x1000 | PASS |  |
| R08 | r | Undo puts a moved window back in its place | order before: Strider test 2,Strider test 1,Strider test 3; after undo: Strider test 2,Strider test 1,Strider test 3 | PASS |  |
| R09 | r | Undo with nothing left to undo is harmless | strider running: True; windows: 3 | PASS |  |
| R10 | r | Maximizing a tiled window hides the focus border | border before: 1, while maximized: 0 | PASS |  |
| R11 | r | Strider leaves the maximized window maximized | maximized: True; #1 @0,0 1920x1020 | PASS |  |
| R12 | r | Restoring it puts it back in its column with the border | #1 @10,10 784x1000; border: 1 | PASS |  |
| V01 | v2 | Overview opens full-screen with every window of the strip | overview windows: 1 (1920x1080 tool window); logged 6 windows: True | PASS |  |
| V02 | v2 | Overview: Right, Right, Enter opens the third window and closes the overview | first #1 @10,10 784x1000 -> picked #4 @1126,10 784x1000; overview closed: True | PASS |  |
| V03 | v2 | Overview: typing filters ('4') and Enter opens the match | focused after typing 4 + Enter: #4 @1126,10 784x1000 | PASS |  |
| V04 | v2 | Overview: Esc closes it and changes nothing | before #4 @1126,10 784x1000, after #4 @1126,10 784x1000 | PASS |  |
| V05 | v2 | Overview: clicking a tile opens that window | clicked at 300,560 -> focused #1 @10,10 784x1000 | PASS |  |
| V06 | v2 | Overview: the shortcut again closes it | open overview windows: 0 | PASS |  |
| V07 | v2 | Jump search: Ctrl+Alt+Space opens the palette | palette windows: 1; logged: True | PASS |  |
| V08 | v2 | Jump search: typing '3' and Enter jumps to that window | focused #3 @1126,10 784x1000 | PASS |  |
| V09 | v2 | Jump search: Esc closes it and changes nothing | before #3 @1126,10 784x1000, after #3 @1126,10 784x1000 | PASS |  |
| V10 | v2 | Jump search finds a hidden tab and brings it to front | hidden tab #6 @0,1112 784x1000 -> now #6 @1126,10 784x1000 | PASS |  |
| V11 | v2 | Cheat sheet: holding Ctrl+Alt ~1 s shows every shortcut; letting go hides it | while held: 1; after release: 0 | PASS |  |
| V12 | v2 | Cheat sheet: a quick Ctrl+Alt shortcut does not show it | sheet windows after a shortcut: 0 | PASS |  |
| T63 | zones | Ctrl+Alt+Z turns zones on: Priority layout (25% | 50% / 25%), gaps exact, a notice says so / widths 468,945,467; first x=10; notice: 1 | PASS |  |
| T64 | zones | Zone mode: focus right goes to the next zone; move right puts the window in the next zone | focused #1 @10,10 468x1000 -> #2 @488,10 945x1000; after move: #2 @1443,10 467x1000; visible windows 2 (two now share the last zone) | PASS |  |
| T65 | zones | Zone mode: Ctrl+Alt+Down switches between windows sharing a zone | #2 @1443,10 467x1000 -> #3 @1443,10 467x1000 -> #2 @1443,10 467x1000 | PASS |  |
| T66 | zones | Zone mode: a new window goes into the emptiest zone | new window #1 @488,10 945x1000; visible 3 | PASS |  |
| T67 | zones | Ctrl+Alt+Shift+Z cycles the zone layout (Priority -> Main + side, 60% main zone) | main zone #1 @10,10 1136x1000; logged: True | PASS |  |
| T68 | zones | Shift+drag shows the zone picker and snaps the window into the zone under the pointer | picker shown: 1; snapped logged: True; window now #1 @1156,515 754x495 | PASS |  |
| T69 | zones | Drag without Shift: no picker, and the window snaps back to its zone | picker shown: 0; before #1 @1156,515 754x495, after #1 @1156,515 754x495 | PASS |  |
| T70 | zones | Ctrl+Alt+Z again turns zones off and the scrolling strip comes back | logged: True; visible 3; gaps 10,10 | PASS |  |
| T71 | zones | Bento while zones are on: zones end and the bento grid fills one screen | visible 3, edges 10..1910 | PASS |  |

## Round 3: every suite + licensing + stress

Build: debug, commit ad20839. Suites run in order, test windows only. **130 passed, 3 failed.**

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| T52 | bento | Bento puts all 6 windows in one grid on one screen (3 columns x 2, no scrolling) | on screen 6/6; columns 3; gaps 10,10; right edge 1910 | PASS |  |
| T53 | bento | Bento: dragging a tile's right edge widens its column; the neighbour shrinks live and the grid still fills one screen | first column 627 -> 827; middle 626 -> during drag 426 -> 426; right edge 1910 | PASS |  |
| T54 | bento | Bento: dragging a tile's bottom edge makes it taller; the tile below shrinks live and the column still fills the screen | top 495 -> 648; below 495 -> during drag 342 -> 342 (bottom at 1010) | PASS |  |
| T55 | bento | Pin to the right edge: that tile stays at the right while the rest scrolls | pinned #6 @1226,10 684x1000 -> after scrolling #6 @1226,10 684x1000 | PASS |  |
| T56 | bento2 | Bento cycles Grid -> Focus (big tile) -> Columns, each filling exactly one screen | layouts grid,focus,columns; grid 2 cols edges 10..1910; focus big tile #4 @10,10 1136x1000; columns 4 | PASS |  |
| T57 | bento2 | Center alignment never shifts a bento grid off the screen (the bug in your screenshot) | after bento: 10..1910; after focus moves + Center: 10..1910, 4 windows on screen | PASS |  |
| T58 | bento2 | Bento: a new window joins the grid and it still fits exactly one screen | 5/5 windows on screen, edges 10..1910 | PASS |  |
| T59 | bento2 | Bento: closing a window re-flows the grid to fill the screen again | 4 windows, edges 10..1910 | PASS |  |
| T60 | bento2 | Stubborn app in a stack: the stack switches to tabs automatically and a notice explains why | logged: True; notice shown: 1; tab bar: 1 | PASS |  |
| T61 | bento2 | Tab tear-off: a window shown while the mouse is held is adopted only after release | tiled while held: 3; after release: 4; logged: True | PASS |  |
| T62 | bento2 | Fullscreen window (game/video/F11) is left alone, then tiled again when it exits fullscreen | while fullscreen: #1 @0,0 1920x1080 (left alone logged: True); after: #1 @1226,10 684x1000 (retiled logged: True) | PASS |  |
| C01 | caps | CapsLock+B opens the bento grid | on screen: 4 | PASS |  |
| C02 | caps | CapsLock+B again pops every window back out | full height: 4 | PASS |  |
| C03 | caps | CapsLock+Right focuses the next window | #4 @10,10 784x1000 -> #1 @804,10 784x1000 | PASS |  |
| C04 | caps | CapsLock+D moves the window right | before Strider test 3,Strider test 4,Strider test 1,Strider test 2; after Strider test 4,Strider test 3,Strider test 2,Strider test 1 | PASS |  |
| C05 | caps | CapsLock+R changes the width and CapsLock+U undoes it | width 784 -> 945 -> 784 | PASS |  |
| C06 | caps | Tapping CapsLock alone doesn't switch Caps Lock | caps lock before: False, after: False | PASS |  |
| C07 | caps | Shift+CapsLock still switches Caps Lock | caps lock now: True | PASS |  |
| C08 | caps | Holding CapsLock alone shows the shortcut sheet; letting go hides it | while held: 1; after: 0 | PASS |  |
| C09 | caps | CapsLock+O opens the overview (and closes it again) | overview windows: 1 | PASS |  |
| C10 | caps | CapsLock+Q does nothing (Strider keeps running) | running: True | PASS |  |
| C11 | caps | With the setting off, CapsLock is just Caps Lock again | layer used: False; caps lock switched: True | PASS |  |
| T01 | core | Adopts open windows into the strip, exact 10px gaps (8 DIP @125%) | gaps 10,10,10; #1 @10,10 424x1000 / #2 @444,10 424x1000 / #3 @878,10 424x1000 / #4 @1312,10 424x1000 | PASS |  |
| T02 | core | All 26 actions have a working hotkey | bound 45 (of which 0 needed Win added because Windows/another app owns the Ctrl+Alt combo) | PASS |  |
| T03 | core | Focus left/right moves keyboard focus along the strip | after 4x left: #1 @10,10 424x1000; after right: #2 @444,10 424x1000 | PASS |  |
| T04 | core | Move right swaps the focused column with its neighbour | order Strider test 1,Strider test 2,Strider test 3,Strider test 4 -> Strider test 1,Strider test 3,Strider test 2,Strider test 4 | PASS |  |
| T05 | core | Cycle width forward/backward steps through presets (25%=467px, wraps to 75%=1422px) | forward -> 468 px, backward -> 1423 px | PASS |  |
| T06 | core | Full width toggles 100% (1900px) and back | full 1900 px, back 468 px | PASS |  |
| T07 | core | Center puts the focused window in the middle of the screen | center x = 960 | PASS |  |
| T08 | core | Stack: focused window joins the next column, top to bottom with a 10px gap | #2 @292,10 468x495 / #1 @292,515 468x495 | PASS |  |
| T09 | core | Focus up/down moves between windows in a stack | up: #2 @292,10 468x495; down: #1 @292,515 468x495 | PASS |  |
| T10 | core | Move up in stack reorders windows inside the stack | now top: #1 @292,10 468x495 | PASS |  |
| T11 | core | Taller/shorter change a stacked window's height; the stack still fills the column | heights 495 -> 551 -> 439 | PASS |  |
| T12 | core | Tabs: only the active tab shows, below a clickable tab bar; next tab switches | visible: #1 @292,45 468x965 then #2 @292,45 468x965; tab bar @292,10 468x35 | PASS |  |
| T13 | core | Clicking a tab in the tab bar switches to it | after click: #1 @292,45 468x965 | PASS |  |
| T14 | core | Pop out: the window leaves the stack and gets its own column | 4 columns: #2 @292,10 468x1000 / #1 @770,10 467x1000 / #3 @1247,10 424x1000 / #4 @1681,10 424x1000 | PASS |  |
| T15 | core | Bento stacks windows into a 2-row grid; Pop out all puts every window side by side again | bento: 2 columns of 2+2; pop out all: 4 columns | PASS |  |
| T16 | core | Pinned column sticks to the left edge while focus moves on | pinned at x=10, still x=10 after focus moved | PASS |  |
| T16b | core | Unpinning puts the column back into the scrolling strip | model: [#2 25%] [#1 25%] [#3 424px] [#4 424px] focus Some(1) scroll 0 | PASS |  |
| T17 | core | Focus border hugs the focused window; its hotkey turns it off and on | ring @965,10 424x1000 over #3 @965,10 424x1000; after toggle: 0 ring(s) | PASS |  |
| T18 | core | Dim inactive covers every other window (not the focused one); hotkey turns it off | 3/3 inactive windows dimmed; overlays matching focused window: 1 (ring only); after toggle: 0 | PASS |  |
| T19 | core | Strip indicator appears centred at the bottom after a move, then hides itself | indicator @735,939 450x69; hidden after 1.7s: True | PASS |  |
| T20 | core | Clicking a block in the strip indicator jumps to that window | clicked first block -> focused #2 @10,10 468x1000 | PASS |  |
| T19b | core | Hovering the strip indicator keeps it up (2.5 s; normally hides after 1 s) | indicator after 2.5 s under the pointer: @735,939 450x69 | PASS |  |
| T21 | core | Dragging a block in the strip indicator reorders the strip | dragged first block to last: #2 @10,10 468x1000 is now rightmost: #2 @1356,10 468x1000; logged: True | PASS |  |
| T22 | core | Moves are animated (60 fps, at most 2 late frames per animation) | 23 animations, late frames per animation: max 0 | PASS |  |
| T23 | core | A new window opens right of the focused one and takes focus | focused #3 @488,10 424x1000 -> new #1 @922,10 424x1000 | PASS |  |
| T24 | core | A closed window leaves the strip and the gap closes | gaps 10,10,10; #1 @10,10 468x1000 / #3 @488,10 424x1000 / #4 @922,10 424x1000 / #2 @1356,10 468x1000 | PASS |  |
| T25 | core | Quit puts every window back exactly where it was | 4/4 at original position; exited: True | PASS |  |
| L01 | lic | Fresh install: a 14-day trial starts | {"state":"trial","daysLeft":14} | PASS |  |
| L02 | lic | Mid-trial (day 7): 7 days left | {"state":"trial","daysLeft":7} | PASS |  |
| L03 | lic | Day 15: the trial has ended | {"state":"expired"} | PASS |  |
| L04 | lic | Turning the clock back to day 3 doesn't bring the trial back | {"state":"expired"} | PASS |  |
| L05 | lic | Editing license.json by hand ends the trial (signature check) | {"state":"expired"} | PASS |  |
| L06 | lic | Deleting license.json doesn't restart the trial (the registry remembers) | day 2: {"state":"trial","daysLeft":12}; day 15: {"state":"expired"} | PASS |  |
| L07 | lic | An unknown key is turned down with a clear message; the trial is untouched | error: That licence key wasn't recognised. Check it and try again. / {"state":"trial","daysLeft":14} | PASS |  |
| L08 | lic | A key at its activation limit explains how to free a PC | error: This key is already active on its maximum number of PCs. Deactivate it on another PC (Settings → Licence) or contact support. | PASS |  |
| L09 | lic | A valid key activates: licensed, only the last 4 characters shown | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":14} | PASS |  |
| L10 | lic | Offline for 10 days after the last check: still licensed, 4 days of grace left | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":4} | PASS |  |
| L11 | lic | No check for 30 days: the licence needs a check (tiling pauses) | {"state":"checkOverdue","keyHint":"•••• WXYZ"} | PASS |  |
| L12 | lic | Checking online again makes it licensed again | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":14} | PASS |  |
| L13 | lic | Offline check: no crash, still waiting for a check | {"state":"checkOverdue","keyHint":"•••• WXYZ"} | PASS |  |
| L14 | lic | Activating while offline says so plainly | error: Couldn't reach the licence server. Check your internet connection and try again. | PASS |  |
| L15 | lic | Deactivate frees this PC and goes back to the trial clock | {"state":"expired"} | PASS |  |
| L16 | lic | A refunded/disabled key is noticed at the next check (back to the trial clock) | {"state":"trial","daysLeft":12} | PASS |  |
| L17 | lic | Expired at start: Strider starts paused and moves no window | started paused: True; windows unchanged: True | PASS |  |
| L18 | lic | Mid-trial: Strider tiles as normal | log: | FAIL | Test bug: L17 had recorded day 15 as last seen, so the anti-rollback rule rightly kept it expired. Test now starts from a fresh licence; passed in round 3.1. |
| T26 | more | Session restore: order, widths and stacks come back after a restart | before quit: Strider test 2@10,10,424x495 Strider test 1@10,515,424x495 Strider test 3@444,10,468x1000 Strider test 4@922,10,424x1000 / after restart: Stride... | PASS |  |
| T27 | more | Recovers after a display change and after resume; saves on lock | recoveries logged: 2; layout unchanged: True; lock handled: True | PASS |  |
| T28 | more | A frozen app never slows Strider down; quit still restores its windows | frozen app responding: False; hotkeys handled in max 35 ms over 8 presses; restored 4/4 | PASS |  |
| T29 | more | An app that refuses a size keeps its own width; neighbours re-flow around it | kept own width: True (1084 px); gaps 10,10 | PASS |  |
| T30 | more | Dragging a window's edge resizes it and Strider keeps the new width | width 484 -> 334; gaps 10,10 | PASS |  |
| T31 | more | Dragging a window by its title bar moves it along the strip | rightmost is now #2 @848,10 484x1000 | PASS |  |
| T32 | more | After a crash, --rescue brings every off-screen window back | off-screen before rescue: 2; after: 0 | PASS |  |
| T33 | more | Settings app starts with the window manager inside it | page: Strider settings; tiled test windows: 3 | PASS |  |
| T34 | more | Settings > Look: Dim inactive switch applies live | switch on: 2 overlays (2 dims + border); off: 0 (border only) | PASS |  |
| T35 | more | Settings > Look: Strip indicator switch applies live | off: 0 indicator(s) on move; back on: 1 | PASS |  |
| T36 | more | Settings > General: edited width presets are used by Cycle width | presets 25,33,40,50,66,75; 3x cycle width from 22% (25 -> 33 -> 40) -> 754 px (40% = 754 px) | PASS |  |
| T37 | more | Per-app rule 'open at width 60%' sizes new windows of that app | new window #1 @774,10 1136x1000 (60% = 1136 px) | PASS |  |
| T38 | more | Per-app rule 'fixed spot #1' puts new windows of that app first in the strip | new window #1 @10,10 424x1000; leftmost #1 @10,10 424x1000 | PASS |  |
| T39 | more | Per-app rule 'always float' keeps new windows of that app out of the strip | new window stays where it opened: #1 @72,64 424x592 | PASS |  |
| T40 | more | Automation: 'strider-app --cmd bento' and 'strider://pop-out-all' run in the running copy | 3 windows; after --cmd bento: 2 columns (want 2); after strider:// link: 3 columns; logged 2; second copies exited: True/True | PASS |  |
| T41 | more | Settings > Displays: turning Strider off for a display gives its windows back; on again re-tiles them | off: 0 tiled; on: 3 tiled | PASS |  |
| T42 | more | Closing settings frees WebView2; Strider stays in the tray; launching again reopens settings | WebView2 processes 6 -> 0; still running: True; reopened: True | PASS |  |
| T43 | more | Strider never tiles its own settings window | settings window at 0,0 1920x1020 | PASS |  |
| T44 | new | All 40 actions have a working hotkey (adds jump 1-9, first/last, equalize, float, pop out left) | bound 45 | PASS |  |
| T45 | new | Focus first / last window | first #1 @10,10 684x1000; last #5 @1226,10 684x1000 | PASS |  |
| T46 | new | Jump to window 1-9 | jump 3 -> #3 @1226,10 684x1000 | PASS |  |
| T47 | new | Ctrl+Alt + mouse wheel pans the strip and snaps to the nearest window | focused before: #1 @10,10 684x1000; after scroll+snap: #4 @618,10 684x1000; snap logged: True | PASS |  |
| T48 | new | Equalize heights in a stack | before 439/551 -> after 495/495 | PASS |  |
| T49 | new | Pop out to the left: the window gets its own column left of the stack | popped #1 @10,10 684x1000; neighbour #2 @704,10 684x1000 | PASS |  |
| T50 | new | Float / unfloat: the window leaves the strip (back to its own size) and returns | floating: #1 @72,64 684x592; tiled again: #1 @704,10 684x1000 | PASS |  |
| T51 | new | Keep original height: windows keep the height they opened with, top-aligned | heights 592,592,592; all top-aligned at y=10 | PASS |  |
| R01 | r | Every action has a hotkey that registered | hotkey lines: 45; failed: 0 | PASS |  |
| R02 | r | No hotkey needed Win added (no clash with Windows or other apps) | with Win: 0 | PASS |  |
| R03 | r | Undo has its own hotkey (Ctrl+Alt+U) | undo: Ctrl+Alt+U | PASS |  |
| R04 | r | Bento (Ctrl+Alt+B) puts all 4 windows on screen in a grid | on screen: 4 (#1 @10,10 945x495; #2 @10,515 945x495; #3 @965,10 945x495; #4 @965,515 945x495) | PASS |  |
| R05 | r | Pop out all (Ctrl+Alt+Shift+B) puts every window back side by side, full height | full-height windows: 4 (#1 @10,10 784x1000; #4 @0,1112 784x1000; #3 @1598,10 784x1000; #2 @804,10 784x1000) | PASS |  |
| R06 | r | Undo puts a changed width back | before 784, after cycle 945, after undo 784 | PASS |  |
| R07 | r | Undo un-stacks a stack (all windows full height again) | full-height after undo: 3; #2 @804,10 784x1000; #1 @10,10 784x1000; #3 @1598,10 784x1000 | PASS |  |
| R08 | r | Undo puts a moved window back in its place | order before: Strider test 1,Strider test 2,Strider test 3; after undo: Strider test 1,Strider test 2,Strider test 3 | PASS |  |
| R09 | r | Undo with nothing left to undo is harmless | strider running: True; windows: 3 | PASS |  |
| R10 | r | Maximizing a tiled window hides the focus border | border before: 1, while maximized: 0 | PASS |  |
| R11 | r | Strider leaves the maximized window maximized | maximized: True; #2 @0,0 1920x1020 | PASS |  |
| R12 | r | Restoring it puts it back in its column with the border | #2 @10,10 784x1000; border: 1 | PASS |  |
| S01 | stress | 30 windows: all adopted, Strider responsive | test windows: 12; log: [ 0.05s] 12 windows in 1 strip(s) | FAIL | Test bug: the test-window tool opens at most 12 windows per process. Test now uses 3 processes; passed in round 3.1 (30 windows). |
| S02 | stress | 300 rapid focus presses: no crash, the focused window ends up on screen | focused: #4 @1226,10 684x1000 | PASS |  |
| S05 | stress | Bento with 30 windows fits them on one screen; pop out all restores the strip | on screen in bento: 12 | FAIL | Same test bug as S01; passed in round 3.1 (30 windows in one bento grid). |
| S06 | stress | Bento / pop out all 20 times in a row: ends side by side, full height | full-height windows: 5 | PASS |  |
| S03 | stress | Windows opening and closing mid-animation: no crash, the 6 originals stay tiled | tiled test windows: 6; focused #6 @10,10 945x1000 | PASS |  |
| S04 | stress | 600 actions: no memory, handle, GDI or USER object leak | MB 20->20.3; handles 200->200; GDI 2->2; USER 21->22 | PASS |  |
| S07 | stress | Quit after the stress run leaves no window off-screen | off-screen: 0 | PASS |  |
| V01 | v2 | Overview opens full-screen with every window of the strip | overview windows: 1 (1920x1080 tool window); logged 6 windows: True | PASS |  |
| V02 | v2 | Overview: Right, Right, Enter opens the third window and closes the overview | first #6 @10,10 784x1000 -> picked #2 @1126,10 784x1000; overview closed: True | PASS |  |
| V03 | v2 | Overview: typing filters ('4') and Enter opens the match | focused after typing 4 + Enter: #4 @1126,10 784x1000 | PASS |  |
| V04 | v2 | Overview: Esc closes it and changes nothing | before #4 @1126,10 784x1000, after #4 @1126,10 784x1000 | PASS |  |
| V05 | v2 | Overview: clicking a tile opens that window | clicked at 300,560 -> focused #6 @10,10 784x1000 | PASS |  |
| V06 | v2 | Overview: the shortcut again closes it | open overview windows: 0 | PASS |  |
| V07 | v2 | Jump search: Ctrl+Alt+Space opens the palette | palette windows: 1; logged: True | PASS |  |
| V08 | v2 | Jump search: typing '3' and Enter jumps to that window | focused #3 @1126,10 784x1000 | PASS |  |
| V09 | v2 | Jump search: Esc closes it and changes nothing | before #3 @1126,10 784x1000, after #3 @1126,10 784x1000 | PASS |  |
| V10 | v2 | Jump search finds a hidden tab and brings it to front | hidden tab #3 @0,1112 784x1000 -> now #3 @1126,10 784x1000 | PASS |  |
| V11 | v2 | Cheat sheet: holding Ctrl+Alt ~1 s shows every shortcut; letting go hides it | while held: 1; after release: 0 | PASS |  |
| V12 | v2 | Cheat sheet: a quick Ctrl+Alt shortcut does not show it | sheet windows after a shortcut: 0 | PASS |  |
| T63 | zones | Ctrl+Alt+Z turns zones on: Priority layout (25% | 50% / 25%), gaps exact, a notice says so / widths 468,945,467; first x=10; notice: 1 | PASS |  |
| T64 | zones | Zone mode: focus right goes to the next zone; move right puts the window in the next zone | focused #1 @10,10 468x1000 -> #2 @488,10 945x1000; after move: #2 @1443,10 467x1000; visible windows 2 (two now share the last zone) | PASS |  |
| T65 | zones | Zone mode: Ctrl+Alt+Down switches between windows sharing a zone | #2 @1443,10 467x1000 -> #3 @1443,10 467x1000 -> #2 @1443,10 467x1000 | PASS |  |
| T66 | zones | Zone mode: a new window goes into the emptiest zone | new window #1 @488,10 945x1000; visible 3 | PASS |  |
| T67 | zones | Ctrl+Alt+Shift+Z cycles the zone layout (Priority -> Main + side, 60% main zone) | main zone #1 @10,10 1136x1000; logged: True | PASS |  |
| T68 | zones | Shift+drag shows the zone picker and snaps the window into the zone under the pointer | picker shown: 1; snapped logged: True; window now #1 @1156,515 754x495 | PASS |  |
| T69 | zones | Drag without Shift: no picker, and the window snaps back to its zone | picker shown: 0; before #1 @1156,515 754x495, after #1 @1156,515 754x495 | PASS |  |
| T70 | zones | Ctrl+Alt+Z again turns zones off and the scrolling strip comes back | logged: True; visible 3; gaps 10,10 | PASS |  |
| T71 | zones | Bento while zones are on: zones end and the bento grid fills one screen | visible 3, edges 10..1910 | PASS |  |

## Round 3.1: rerun of licensing and stress after fixing the two test setups

Build: debug, commit ad20839. Suites run in order, test windows only. **25 passed, 0 failed.**

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| L01 | lic | Fresh install: a 14-day trial starts | {"state":"trial","daysLeft":14} | PASS |  |
| L02 | lic | Mid-trial (day 7): 7 days left | {"state":"trial","daysLeft":7} | PASS |  |
| L03 | lic | Day 15: the trial has ended | {"state":"expired"} | PASS |  |
| L04 | lic | Turning the clock back to day 3 doesn't bring the trial back | {"state":"expired"} | PASS |  |
| L05 | lic | Editing license.json by hand ends the trial (signature check) | {"state":"expired"} | PASS |  |
| L06 | lic | Deleting license.json doesn't restart the trial (the registry remembers) | day 2: {"state":"trial","daysLeft":12}; day 15: {"state":"expired"} | PASS |  |
| L07 | lic | An unknown key is turned down with a clear message; the trial is untouched | error: That licence key wasn't recognised. Check it and try again. / {"state":"trial","daysLeft":14} | PASS |  |
| L08 | lic | A key at its activation limit explains how to free a PC | error: This key is already active on its maximum number of PCs. Deactivate it on another PC (Settings → Licence) or contact support. | PASS |  |
| L09 | lic | A valid key activates: licensed, only the last 4 characters shown | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":14} | PASS |  |
| L10 | lic | Offline for 10 days after the last check: still licensed, 4 days of grace left | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":4} | PASS |  |
| L11 | lic | No check for 30 days: the licence needs a check (tiling pauses) | {"state":"checkOverdue","keyHint":"•••• WXYZ"} | PASS |  |
| L12 | lic | Checking online again makes it licensed again | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":14} | PASS |  |
| L13 | lic | Offline check: no crash, still waiting for a check | {"state":"checkOverdue","keyHint":"•••• WXYZ"} | PASS |  |
| L14 | lic | Activating while offline says so plainly | error: Couldn't reach the licence server. Check your internet connection and try again. | PASS |  |
| L15 | lic | Deactivate frees this PC and goes back to the trial clock | {"state":"expired"} | PASS |  |
| L16 | lic | A refunded/disabled key is noticed at the next check (back to the trial clock) | {"state":"trial","daysLeft":12} | PASS |  |
| L17 | lic | Expired at start: Strider starts paused and moves no window | started paused: True; windows unchanged: True | PASS |  |
| L18 | lic | Mid-trial: Strider tiles as normal | log: [ 0.05s] 3 windows in 1 strip(s) | PASS |  |
| S01 | stress | 30 windows: all adopted, Strider responsive | test windows: 30; log: [ 0.08s] 30 windows in 1 strip(s) | PASS |  |
| S02 | stress | 300 rapid focus presses: no crash, the focused window ends up on screen | focused: #2 @1226,10 684x1000 | PASS |  |
| S05 | stress | Bento with 30 windows fits them on one screen; pop out all restores the strip | on screen in bento: 30 | PASS |  |
| S06 | stress | Bento / pop out all 20 times in a row: ends side by side, full height | full-height windows: 5 | PASS |  |
| S03 | stress | Windows opening and closing mid-animation: no crash, the 6 originals stay tiled | tiled test windows: 6; focused #6 @10,10 945x1000 | PASS |  |
| S04 | stress | 600 actions: no memory, handle, GDI or USER object leak | MB 20->20.3; handles 201->200; GDI 2->2; USER 21->22 | PASS |  |
| S07 | stress | Quit after the stress run leaves no window off-screen | off-screen: 0 | PASS |  |

## Settings UI audit (every page and control)

Scripted click-through of the settings app (browser preview with sample data; the real app's settings commands are covered by T33-T43, W01-W05 and I01-I02). No console errors on any page.

| Id | Check | Actual | Result | Fix / note |
|---|---|---|---|---|
| UI01 | Sidebar search "zone" shows only Zones | Zones | PASS | |
| UI02 | Search by keyword ("trial") finds Licence | Licence | PASS | |
| UI03 | Search with no match says so | "No results" | PASS | |
| UI04 | Clearing search shows all 9 pages | 9 | PASS | |
| UI05 | Pause tiling switch: sidebar says Paused | Paused | PASS | |
| UI06 | Resume: sidebar says Tiling | Tiling | PASS | |
| UI07 | Touchpad section with 5 gestures listed | 5 | PASS | |
| UI08 | Gestures off hides the list | hidden | PASS | |
| UI09 | Windows page draws every window | 6 tiles | PASS | |
| UI10 | Selecting a window shows its controls | inspector shown | PASS | |
| UI11 | Width control changes the column | 66% | PASS | |
| UI12 | Rules: app chip fills the app name | chrome.exe | PASS | |
| UI13 | Rules: add rule appears | 1 rule | PASS | |
| UI14 | Rules: remove rule | 0 rules | PASS | |
| UI15 | Zones: picking a layout selects it | selected | PASS | |
| UI16 | Hotkeys: CapsLock list shown | 11 items | PASS | |
| UI17 | Hotkeys: CapsLock off hides its list | hidden | PASS | |
| UI18 | Displays lists every display | 2 | PASS | |
| UI19 | About: no author credit, support email shown | as expected | PASS | |
| UI20 | Narrow window (640 px): no sideways scrolling, sidebar wraps on top | no overflow | PASS | |
| UI21 | Light mode renders cleanly | checked by eye | PASS | |
| UI22 | Page change speed | ~800 ms leaving Hotkeys (exit fade on a 2,000-element page) | FAIL | this commit: no exit fade; now ~160-270 ms everywhere |
| UI22r | Rerun of UI22 | 28 ms to leave Hotkeys, no long tasks; others 160-270 ms (the ease-in itself) | PASS | |
| UI23 | Licence page: bad key message, valid test key activates | as expected (also L07-L09 on the real licence code) | PASS | |

## Round 4: every suite on the final debug build

Build: debug, commit 4405a06. Suites run in order, test windows only. **132 passed, 1 failed.**

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| T52 | bento | Bento puts all 6 windows in one grid on one screen (3 columns x 2, no scrolling) | on screen 6/6; columns 3; gaps 10,10; right edge 1910 | PASS |  |
| T53 | bento | Bento: dragging a tile's right edge widens its column; the neighbour shrinks live and the grid still fills one screen | first column 627 -> 827; middle 626 -> during drag 426 -> 426; right edge 1910 | PASS |  |
| T54 | bento | Bento: dragging a tile's bottom edge makes it taller; the tile below shrinks live and the column still fills the screen | top 495 -> 648; below 495 -> during drag 342 -> 342 (bottom at 1010) | PASS |  |
| T55 | bento | Pin to the right edge: that tile stays at the right while the rest scrolls | pinned #6 @1226,10 684x1000 -> after scrolling #6 @1226,10 684x1000 | PASS |  |
| T56 | bento2 | Bento cycles Grid -> Focus (big tile) -> Columns, each filling exactly one screen | layouts grid,focus,columns; grid 2 cols edges 10..1910; focus big tile #4 @10,10 1136x1000; columns 4 | PASS |  |
| T57 | bento2 | Center alignment never shifts a bento grid off the screen (the bug in your screenshot) | after bento: 10..1910; after focus moves + Center: 10..1910, 4 windows on screen | PASS |  |
| T58 | bento2 | Bento: a new window joins the grid and it still fits exactly one screen | 5/5 windows on screen, edges 10..1910 | PASS |  |
| T59 | bento2 | Bento: closing a window re-flows the grid to fill the screen again | 4 windows, edges 10..1910 | PASS |  |
| T60 | bento2 | Stubborn app in a stack: the stack switches to tabs automatically and a notice explains why | logged: True; notice shown: 1; tab bar: 1 | PASS |  |
| T61 | bento2 | Tab tear-off: a window shown while the mouse is held is adopted only after release | tiled while held: 3; after release: 4; logged: True | PASS |  |
| T62 | bento2 | Fullscreen window (game/video/F11) is left alone, then tiled again when it exits fullscreen | while fullscreen: #1 @0,0 1920x1080 (left alone logged: True); after: #1 @1226,10 684x1000 (retiled logged: True) | PASS |  |
| C01 | caps | CapsLock+B opens the bento grid | on screen: 4 | PASS |  |
| C02 | caps | CapsLock+B again pops every window back out | full height: 4 | PASS |  |
| C03 | caps | CapsLock+Right focuses the next window | #4 @10,10 784x1000 -> #1 @804,10 784x1000 | PASS |  |
| C04 | caps | CapsLock+D moves the window right | before Strider test 3,Strider test 4,Strider test 1,Strider test 2; after Strider test 4,Strider test 3,Strider test 2,Strider test 1 | PASS |  |
| C05 | caps | CapsLock+R changes the width and CapsLock+U undoes it | width 784 -> 945 -> 784 | PASS |  |
| C06 | caps | Tapping CapsLock alone doesn't switch Caps Lock | caps lock before: False, after: False | PASS |  |
| C07 | caps | Shift+CapsLock still switches Caps Lock | caps lock now: True | PASS |  |
| C08 | caps | Holding CapsLock alone shows the shortcut sheet; letting go hides it | while held: 1; after: 0 | PASS |  |
| C09 | caps | CapsLock+O opens the overview (and closes it again) | overview windows: 1 | PASS |  |
| C10 | caps | CapsLock+Q does nothing (Strider keeps running) | running: True | PASS |  |
| C11 | caps | With the setting off, CapsLock is just Caps Lock again | layer used: False; caps lock switched: True | PASS |  |
| T01 | core | Adopts open windows into the strip, exact 10px gaps (8 DIP @125%) | gaps 10,10,10; #1 @10,10 424x1000 / #2 @444,10 424x1000 / #3 @878,10 424x1000 / #4 @1312,10 424x1000 | PASS |  |
| T02 | core | All 26 actions have a working hotkey | bound 45 (of which 0 needed Win added because Windows/another app owns the Ctrl+Alt combo) | PASS |  |
| T03 | core | Focus left/right moves keyboard focus along the strip | after 4x left: #1 @10,10 424x1000; after right: #2 @444,10 424x1000 | PASS |  |
| T04 | core | Move right swaps the focused column with its neighbour | order Strider test 1,Strider test 2,Strider test 3,Strider test 4 -> Strider test 1,Strider test 3,Strider test 2,Strider test 4 | PASS |  |
| T05 | core | Cycle width forward/backward steps through presets (25%=467px, wraps to 75%=1422px) | forward -> 468 px, backward -> 1423 px | PASS |  |
| T06 | core | Full width toggles 100% (1900px) and back | full 1900 px, back 468 px | PASS |  |
| T07 | core | Center puts the focused window in the middle of the screen | center x = 960 | PASS |  |
| T08 | core | Stack: focused window joins the next column, top to bottom with a 10px gap | #2 @292,10 468x495 / #1 @292,515 468x495 | PASS |  |
| T09 | core | Focus up/down moves between windows in a stack | up: #2 @292,10 468x495; down: #1 @292,515 468x495 | PASS |  |
| T10 | core | Move up in stack reorders windows inside the stack | now top: #1 @292,10 468x495 | PASS |  |
| T11 | core | Taller/shorter change a stacked window's height; the stack still fills the column | heights 495 -> 551 -> 439 | PASS |  |
| T12 | core | Tabs: only the active tab shows, below a clickable tab bar; next tab switches | visible: #1 @292,45 468x965 then #2 @292,45 468x965; tab bar @292,10 468x35 | PASS |  |
| T13 | core | Clicking a tab in the tab bar switches to it | after click: #1 @292,45 468x965 | PASS |  |
| T14 | core | Pop out: the window leaves the stack and gets its own column | 4 columns: #2 @292,10 468x1000 / #1 @770,10 467x1000 / #3 @1247,10 424x1000 / #4 @1681,10 424x1000 | PASS |  |
| T15 | core | Bento stacks windows into a 2-row grid; Pop out all puts every window side by side again | bento: 2 columns of 2+2; pop out all: 4 columns | PASS |  |
| T16 | core | Pinned column sticks to the left edge while focus moves on | pinned at x=10, still x=10 after focus moved | PASS |  |
| T16b | core | Unpinning puts the column back into the scrolling strip | model: [#2 25%] [#1 25%] [#3 424px] [#4 424px] focus Some(1) scroll 0 | PASS |  |
| T17 | core | Focus border hugs the focused window; its hotkey turns it off and on | ring @965,10 424x1000 over #3 @965,10 424x1000; after toggle: 0 ring(s) | PASS |  |
| T18 | core | Dim inactive covers every other window (not the focused one); hotkey turns it off | 3/3 inactive windows dimmed; overlays matching focused window: 1 (ring only); after toggle: 0 | PASS |  |
| T19 | core | Strip indicator appears centred at the bottom after a move, then hides itself | indicator -; hidden after 1.7s: True | FAIL | Timing flake: the indicator shows for about 1 s and was sampled late. Passed in rounds 1-3 and in 2 of 2 immediate reruns (rounds 4.1, 4.2: 27/27 each). No core code changed since round 3. |
| T20 | core | Clicking a block in the strip indicator jumps to that window | clicked first block -> focused #2 @10,10 468x1000 | PASS |  |
| T19b | core | Hovering the strip indicator keeps it up (2.5 s; normally hides after 1 s) | indicator after 2.5 s under the pointer: @735,939 450x69 | PASS |  |
| T21 | core | Dragging a block in the strip indicator reorders the strip | dragged first block to last: #2 @10,10 468x1000 is now rightmost: #2 @1356,10 468x1000; logged: True | PASS |  |
| T22 | core | Moves are animated (60 fps, at most 2 late frames per animation) | 23 animations, late frames per animation: max 0 | PASS |  |
| T23 | core | A new window opens right of the focused one and takes focus | focused #3 @488,10 424x1000 -> new #1 @922,10 424x1000 | PASS |  |
| T24 | core | A closed window leaves the strip and the gap closes | gaps 10,10,10; #1 @10,10 468x1000 / #3 @488,10 424x1000 / #4 @922,10 424x1000 / #2 @1356,10 468x1000 | PASS |  |
| T25 | core | Quit puts every window back exactly where it was | 4/4 at original position; exited: True | PASS |  |
| L01 | lic | Fresh install: a 14-day trial starts | {"state":"trial","daysLeft":14} | PASS |  |
| L02 | lic | Mid-trial (day 7): 7 days left | {"state":"trial","daysLeft":7} | PASS |  |
| L03 | lic | Day 15: the trial has ended | {"state":"expired"} | PASS |  |
| L04 | lic | Turning the clock back to day 3 doesn't bring the trial back | {"state":"expired"} | PASS |  |
| L05 | lic | Editing license.json by hand ends the trial (signature check) | {"state":"expired"} | PASS |  |
| L06 | lic | Deleting license.json doesn't restart the trial (the registry remembers) | day 2: {"state":"trial","daysLeft":12}; day 15: {"state":"expired"} | PASS |  |
| L07 | lic | An unknown key is turned down with a clear message; the trial is untouched | error: That licence key wasn't recognised. Check it and try again. / {"state":"trial","daysLeft":14} | PASS |  |
| L08 | lic | A key at its activation limit explains how to free a PC | error: This key is already active on its maximum number of PCs. Deactivate it on another PC (Settings → Licence) or contact support. | PASS |  |
| L09 | lic | A valid key activates: licensed, only the last 4 characters shown | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":14} | PASS |  |
| L10 | lic | Offline for 10 days after the last check: still licensed, 4 days of grace left | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":4} | PASS |  |
| L11 | lic | No check for 30 days: the licence needs a check (tiling pauses) | {"state":"checkOverdue","keyHint":"•••• WXYZ"} | PASS |  |
| L12 | lic | Checking online again makes it licensed again | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":14} | PASS |  |
| L13 | lic | Offline check: no crash, still waiting for a check | {"state":"checkOverdue","keyHint":"•••• WXYZ"} | PASS |  |
| L14 | lic | Activating while offline says so plainly | error: Couldn't reach the licence server. Check your internet connection and try again. | PASS |  |
| L15 | lic | Deactivate frees this PC and goes back to the trial clock | {"state":"expired"} | PASS |  |
| L16 | lic | A refunded/disabled key is noticed at the next check (back to the trial clock) | {"state":"trial","daysLeft":12} | PASS |  |
| L17 | lic | Expired at start: Strider starts paused and moves no window | started paused: True; windows unchanged: True | PASS |  |
| L18 | lic | Mid-trial: Strider tiles as normal | log: [ 0.06s] 3 windows in 1 strip(s) | PASS |  |
| T26 | more | Session restore: order, widths and stacks come back after a restart | before quit: Strider test 2@10,10,424x495 Strider test 1@10,515,424x495 Strider test 3@444,10,468x1000 Strider test 4@922,10,424x1000 / after restart: Stride... | PASS |  |
| T27 | more | Recovers after a display change and after resume; saves on lock | recoveries logged: 2; layout unchanged: True; lock handled: True | PASS |  |
| T28 | more | A frozen app never slows Strider down; quit still restores its windows | frozen app responding: False; hotkeys handled in max 28.8 ms over 8 presses; restored 4/4 | PASS |  |
| T29 | more | An app that refuses a size keeps its own width; neighbours re-flow around it | kept own width: True (1084 px); gaps 10,10 | PASS |  |
| T30 | more | Dragging a window's edge resizes it and Strider keeps the new width | width 484 -> 334; gaps 10,10 | PASS |  |
| T31 | more | Dragging a window by its title bar moves it along the strip | rightmost is now #2 @848,10 484x1000 | PASS |  |
| T32 | more | After a crash, --rescue brings every off-screen window back | off-screen before rescue: 2; after: 0 | PASS |  |
| T33 | more | Settings app starts with the window manager inside it | page: Strider settings; tiled test windows: 3 | PASS |  |
| T34 | more | Settings > Look: Dim inactive switch applies live | switch on: 2 overlays (2 dims + border); off: 0 (border only) | PASS |  |
| T35 | more | Settings > Look: Strip indicator switch applies live | off: 0 indicator(s) on move; back on: 1 | PASS |  |
| T36 | more | Settings > General: edited width presets are used by Cycle width | presets 25,33,40,50,66,75; 3x cycle width from 22% (25 -> 33 -> 40) -> 754 px (40% = 754 px) | PASS |  |
| T37 | more | Per-app rule 'open at width 60%' sizes new windows of that app | new window #1 @774,10 1136x1000 (60% = 1136 px) | PASS |  |
| T38 | more | Per-app rule 'fixed spot #1' puts new windows of that app first in the strip | new window #1 @10,10 424x1000; leftmost #1 @10,10 424x1000 | PASS |  |
| T39 | more | Per-app rule 'always float' keeps new windows of that app out of the strip | new window stays where it opened: #1 @72,64 424x592 | PASS |  |
| T40 | more | Automation: 'strider-app --cmd bento' and 'strider://pop-out-all' run in the running copy | 3 windows; after --cmd bento: 2 columns (want 2); after strider:// link: 3 columns; logged 2; second copies exited: True/True | PASS |  |
| T41 | more | Settings > Displays: turning Strider off for a display gives its windows back; on again re-tiles them | off: 0 tiled; on: 3 tiled | PASS |  |
| T42 | more | Closing settings frees WebView2; Strider stays in the tray; launching again reopens settings | WebView2 processes 6 -> 0; still running: True; reopened: True | PASS |  |
| T43 | more | Strider never tiles its own settings window | settings window at 0,0 1920x1020 | PASS |  |
| T44 | new | All 40 actions have a working hotkey (adds jump 1-9, first/last, equalize, float, pop out left) | bound 45 | PASS |  |
| T45 | new | Focus first / last window | first #1 @10,10 684x1000; last #5 @1226,10 684x1000 | PASS |  |
| T46 | new | Jump to window 1-9 | jump 3 -> #3 @1226,10 684x1000 | PASS |  |
| T47 | new | Ctrl+Alt + mouse wheel pans the strip and snaps to the nearest window | focused before: #1 @10,10 684x1000; after scroll+snap: #4 @618,10 684x1000; snap logged: True | PASS |  |
| T48 | new | Equalize heights in a stack | before 439/551 -> after 495/495 | PASS |  |
| T49 | new | Pop out to the left: the window gets its own column left of the stack | popped #1 @10,10 684x1000; neighbour #2 @704,10 684x1000 | PASS |  |
| T50 | new | Float / unfloat: the window leaves the strip (back to its own size) and returns | floating: #1 @72,64 684x592; tiled again: #1 @704,10 684x1000 | PASS |  |
| T51 | new | Keep original height: windows keep the height they opened with, top-aligned | heights 592,592,592; all top-aligned at y=10 | PASS |  |
| R01 | r | Every action has a hotkey that registered | hotkey lines: 45; failed: 0 | PASS |  |
| R02 | r | No hotkey needed Win added (no clash with Windows or other apps) | with Win: 0 | PASS |  |
| R03 | r | Undo has its own hotkey (Ctrl+Alt+U) | undo: Ctrl+Alt+U | PASS |  |
| R04 | r | Bento (Ctrl+Alt+B) puts all 4 windows on screen in a grid | on screen: 4 (#1 @10,10 945x495; #2 @10,515 945x495; #3 @965,10 945x495; #4 @965,515 945x495) | PASS |  |
| R05 | r | Pop out all (Ctrl+Alt+Shift+B) puts every window back side by side, full height | full-height windows: 4 (#1 @10,10 784x1000; #4 @0,1112 784x1000; #3 @1598,10 784x1000; #2 @804,10 784x1000) | PASS |  |
| R06 | r | Undo puts a changed width back | before 784, after cycle 945, after undo 784 | PASS |  |
| R07 | r | Undo un-stacks a stack (all windows full height again) | full-height after undo: 3; #2 @804,10 784x1000; #1 @10,10 784x1000; #3 @1598,10 784x1000 | PASS |  |
| R08 | r | Undo puts a moved window back in its place | order before: Strider test 1,Strider test 2,Strider test 3; after undo: Strider test 1,Strider test 2,Strider test 3 | PASS |  |
| R09 | r | Undo with nothing left to undo is harmless | strider running: True; windows: 3 | PASS |  |
| R10 | r | Maximizing a tiled window hides the focus border | border before: 1, while maximized: 0 | PASS |  |
| R11 | r | Strider leaves the maximized window maximized | maximized: True; #2 @0,0 1920x1020 | PASS |  |
| R12 | r | Restoring it puts it back in its column with the border | #2 @10,10 784x1000; border: 1 | PASS |  |
| S01 | stress | 30 windows: all adopted, Strider responsive | test windows: 30; log: [ 0.12s] 30 windows in 1 strip(s) | PASS |  |
| S02 | stress | 300 rapid focus presses: no crash, the focused window ends up on screen | focused: #2 @1226,10 684x1000 | PASS |  |
| S05 | stress | Bento with 30 windows fits them on one screen; pop out all restores the strip | on screen in bento: 30 | PASS |  |
| S06 | stress | Bento / pop out all 20 times in a row: ends side by side, full height | full-height windows: 5 | PASS |  |
| S03 | stress | Windows opening and closing mid-animation: no crash, the 6 originals stay tiled | tiled test windows: 6; focused #6 @10,10 945x1000 | PASS |  |
| S04 | stress | 600 actions: no memory, handle, GDI or USER object leak | MB 20->20.3; handles 200->200; GDI 2->2; USER 21->22 | PASS |  |
| S07 | stress | Quit after the stress run leaves no window off-screen | off-screen: 0 | PASS |  |
| V01 | v2 | Overview opens full-screen with every window of the strip | overview windows: 1 (1920x1080 tool window); logged 6 windows: True | PASS |  |
| V02 | v2 | Overview: Right, Right, Enter opens the third window and closes the overview | first #6 @10,10 784x1000 -> picked #2 @1126,10 784x1000; overview closed: True | PASS |  |
| V03 | v2 | Overview: typing filters ('4') and Enter opens the match | focused after typing 4 + Enter: #4 @1126,10 784x1000 | PASS |  |
| V04 | v2 | Overview: Esc closes it and changes nothing | before #4 @1126,10 784x1000, after #4 @1126,10 784x1000 | PASS |  |
| V05 | v2 | Overview: clicking a tile opens that window | clicked at 300,560 -> focused #6 @10,10 784x1000 | PASS |  |
| V06 | v2 | Overview: the shortcut again closes it | open overview windows: 0 | PASS |  |
| V07 | v2 | Jump search: Ctrl+Alt+Space opens the palette | palette windows: 1; logged: True | PASS |  |
| V08 | v2 | Jump search: typing '3' and Enter jumps to that window | focused #3 @1126,10 784x1000 | PASS |  |
| V09 | v2 | Jump search: Esc closes it and changes nothing | before #3 @1126,10 784x1000, after #3 @1126,10 784x1000 | PASS |  |
| V10 | v2 | Jump search finds a hidden tab and brings it to front | hidden tab #3 @0,1112 784x1000 -> now #3 @1126,10 784x1000 | PASS |  |
| V11 | v2 | Cheat sheet: holding Ctrl+Alt ~1 s shows every shortcut; letting go hides it | while held: 1; after release: 0 | PASS |  |
| V12 | v2 | Cheat sheet: a quick Ctrl+Alt shortcut does not show it | sheet windows after a shortcut: 0 | PASS |  |
| T63 | zones | Ctrl+Alt+Z turns zones on: Priority layout (25% | 50% / 25%), gaps exact, a notice says so / widths 468,945,467; first x=10; notice: 1 | PASS |  |
| T64 | zones | Zone mode: focus right goes to the next zone; move right puts the window in the next zone | focused #1 @10,10 468x1000 -> #2 @488,10 945x1000; after move: #2 @1443,10 467x1000; visible windows 2 (two now share the last zone) | PASS |  |
| T65 | zones | Zone mode: Ctrl+Alt+Down switches between windows sharing a zone | #2 @1443,10 467x1000 -> #3 @1443,10 467x1000 -> #2 @1443,10 467x1000 | PASS |  |
| T66 | zones | Zone mode: a new window goes into the emptiest zone | new window #1 @488,10 945x1000; visible 3 | PASS |  |
| T67 | zones | Ctrl+Alt+Shift+Z cycles the zone layout (Priority -> Main + side, 60% main zone) | main zone #1 @10,10 1136x1000; logged: True | PASS |  |
| T68 | zones | Shift+drag shows the zone picker and snaps the window into the zone under the pointer | picker shown: 1; snapped logged: True; window now #1 @1156,515 754x495 | PASS |  |
| T69 | zones | Drag without Shift: no picker, and the window snaps back to its zone | picker shown: 0; before #1 @1156,515 754x495, after #1 @1156,515 754x495 | PASS |  |
| T70 | zones | Ctrl+Alt+Z again turns zones off and the scrolling strip comes back | logged: True; visible 3; gaps 10,10 | PASS |  |
| T71 | zones | Bento while zones are on: zones end and the bento grid fills one screen | visible 3, edges 10..1910 | PASS |  |

## Round 5: clean round on RELEASE binaries (the code the installer ships)

Build: release, commit 4405a06; licensing suite skipped (needs the debug-only fake clock; it passed 18/18 in rounds 3.1 and 4). Suites run in order, test windows only. **115 passed, 0 failed.**

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| T52 | bento | Bento puts all 6 windows in one grid on one screen (3 columns x 2, no scrolling) | on screen 6/6; columns 3; gaps 10,10; right edge 1910 | PASS |  |
| T53 | bento | Bento: dragging a tile's right edge widens its column; the neighbour shrinks live and the grid still fills one screen | first column 627 -> 827; middle 626 -> during drag 426 -> 426; right edge 1910 | PASS |  |
| T54 | bento | Bento: dragging a tile's bottom edge makes it taller; the tile below shrinks live and the column still fills the screen | top 495 -> 648; below 495 -> during drag 342 -> 342 (bottom at 1010) | PASS |  |
| T55 | bento | Pin to the right edge: that tile stays at the right while the rest scrolls | pinned #4 @1226,10 684x1000 -> after scrolling #4 @1226,10 684x1000 | PASS |  |
| T56 | bento2 | Bento cycles Grid -> Focus (big tile) -> Columns, each filling exactly one screen | layouts grid,focus,columns; grid 2 cols edges 10..1910; focus big tile #4 @10,10 1136x1000; columns 4 | PASS |  |
| T57 | bento2 | Center alignment never shifts a bento grid off the screen (the bug in your screenshot) | after bento: 10..1910; after focus moves + Center: 10..1910, 4 windows on screen | PASS |  |
| T58 | bento2 | Bento: a new window joins the grid and it still fits exactly one screen | 5/5 windows on screen, edges 10..1910 | PASS |  |
| T59 | bento2 | Bento: closing a window re-flows the grid to fill the screen again | 4 windows, edges 10..1910 | PASS |  |
| T60 | bento2 | Stubborn app in a stack: the stack switches to tabs automatically and a notice explains why | logged: True; notice shown: 1; tab bar: 1 | PASS |  |
| T61 | bento2 | Tab tear-off: a window shown while the mouse is held is adopted only after release | tiled while held: 3; after release: 4; logged: True | PASS |  |
| T62 | bento2 | Fullscreen window (game/video/F11) is left alone, then tiled again when it exits fullscreen | while fullscreen: #1 @0,0 1920x1080 (left alone logged: True); after: #1 @10,10 684x1000 (retiled logged: True) | PASS |  |
| C01 | caps | CapsLock+B opens the bento grid | on screen: 4 | PASS |  |
| C02 | caps | CapsLock+B again pops every window back out | full height: 4 | PASS |  |
| C03 | caps | CapsLock+Right focuses the next window | #2 @10,10 784x1000 -> #1 @804,10 784x1000 | PASS |  |
| C04 | caps | CapsLock+D moves the window right | before Strider test 4,Strider test 2,Strider test 1,Strider test 3; after Strider test 2,Strider test 4,Strider test 3,Strider test 1 | PASS |  |
| C05 | caps | CapsLock+R changes the width and CapsLock+U undoes it | width 784 -> 945 -> 784 | PASS |  |
| C06 | caps | Tapping CapsLock alone doesn't switch Caps Lock | caps lock before: False, after: False | PASS |  |
| C07 | caps | Shift+CapsLock still switches Caps Lock | caps lock now: True | PASS |  |
| C08 | caps | Holding CapsLock alone shows the shortcut sheet; letting go hides it | while held: 1; after: 0 | PASS |  |
| C09 | caps | CapsLock+O opens the overview (and closes it again) | overview windows: 1 | PASS |  |
| C10 | caps | CapsLock+Q does nothing (Strider keeps running) | running: True | PASS |  |
| C11 | caps | With the setting off, CapsLock is just Caps Lock again | layer used: False; caps lock switched: True | PASS |  |
| T01 | core | Adopts open windows into the strip, exact 10px gaps (8 DIP @125%) | gaps 10,10,10; #4 @10,10 424x1000 / #1 @444,10 424x1000 / #2 @878,10 424x1000 / #3 @1312,10 424x1000 | PASS |  |
| T02 | core | All 26 actions have a working hotkey | bound 45 (of which 0 needed Win added because Windows/another app owns the Ctrl+Alt combo) | PASS |  |
| T03 | core | Focus left/right moves keyboard focus along the strip | after 4x left: #4 @10,10 424x1000; after right: #1 @444,10 424x1000 | PASS |  |
| T04 | core | Move right swaps the focused column with its neighbour | order Strider test 4,Strider test 1,Strider test 2,Strider test 3 -> Strider test 4,Strider test 2,Strider test 1,Strider test 3 | PASS |  |
| T05 | core | Cycle width forward/backward steps through presets (25%=467px, wraps to 75%=1422px) | forward -> 468 px, backward -> 1423 px | PASS |  |
| T06 | core | Full width toggles 100% (1900px) and back | full 1900 px, back 468 px | PASS |  |
| T07 | core | Center puts the focused window in the middle of the screen | center x = 960 | PASS |  |
| T08 | core | Stack: focused window joins the next column, top to bottom with a 10px gap | #1 @292,10 468x495 / #4 @292,515 468x495 | PASS |  |
| T09 | core | Focus up/down moves between windows in a stack | up: #1 @292,10 468x495; down: #4 @292,515 468x495 | PASS |  |
| T10 | core | Move up in stack reorders windows inside the stack | now top: #4 @292,10 468x495 | PASS |  |
| T11 | core | Taller/shorter change a stacked window's height; the stack still fills the column | heights 495 -> 551 -> 439 | PASS |  |
| T12 | core | Tabs: only the active tab shows, below a clickable tab bar; next tab switches | visible: #4 @292,45 468x965 then #1 @292,45 468x965; tab bar @292,10 468x35 | PASS |  |
| T13 | core | Clicking a tab in the tab bar switches to it | after click: #4 @292,45 468x965 | PASS |  |
| T14 | core | Pop out: the window leaves the stack and gets its own column | 4 columns: #1 @292,10 468x1000 / #4 @770,10 467x1000 / #2 @1247,10 424x1000 / #3 @1681,10 424x1000 | PASS |  |
| T15 | core | Bento stacks windows into a 2-row grid; Pop out all puts every window side by side again | bento: 2 columns of 2+2; pop out all: 4 columns | PASS |  |
| T16 | core | Pinned column sticks to the left edge while focus moves on | pinned at x=10, still x=10 after focus moved | PASS |  |
| T16b | core | Unpinning puts the column back into the scrolling strip | model: [#1 25%] [#4 25%] [#2 424px] [#3 424px] focus Some(1) scroll 0 | PASS |  |
| T17 | core | Focus border hugs the focused window; its hotkey turns it off and on | ring @965,10 424x1000 over #2 @965,10 424x1000; after toggle: 0 ring(s) | PASS |  |
| T18 | core | Dim inactive covers every other window (not the focused one); hotkey turns it off | 3/3 inactive windows dimmed; overlays matching focused window: 1 (ring only); after toggle: 0 | PASS |  |
| T19 | core | Strip indicator appears centred at the bottom after a move, then hides itself | indicator @735,939 450x69; hidden after 1.7s: True | PASS |  |
| T20 | core | Clicking a block in the strip indicator jumps to that window | clicked first block -> focused #1 @10,10 468x1000 | PASS |  |
| T19b | core | Hovering the strip indicator keeps it up (2.5 s; normally hides after 1 s) | indicator after 2.5 s under the pointer: @735,939 450x69 | PASS |  |
| T21 | core | Dragging a block in the strip indicator reorders the strip | dragged first block to last: #1 @10,10 468x1000 is now rightmost: #1 @1356,10 468x1000; logged: True | PASS |  |
| T22 | core | Moves are animated (60 fps, at most 2 late frames per animation) | 23 animations, late frames per animation: max 0 | PASS |  |
| T23 | core | A new window opens right of the focused one and takes focus | focused #2 @488,10 424x1000 -> new #1 @922,10 424x1000 | PASS |  |
| T24 | core | A closed window leaves the strip and the gap closes | gaps 10,10,10; #4 @10,10 468x1000 / #2 @488,10 424x1000 / #3 @922,10 424x1000 / #1 @1356,10 468x1000 | PASS |  |
| T25 | core | Quit puts every window back exactly where it was | 4/4 at original position; exited: True | PASS |  |
| T26 | more | Session restore: order, widths and stacks come back after a restart | before quit: Strider test 1@10,10,424x495 Strider test 4@10,515,424x495 Strider test 2@444,10,468x1000 Strider test 3@922,10,424x1000 / after restart: Stride... | PASS |  |
| T27 | more | Recovers after a display change and after resume; saves on lock | recoveries logged: 2; layout unchanged: True; lock handled: True | PASS |  |
| T28 | more | A frozen app never slows Strider down; quit still restores its windows | frozen app responding: False; hotkeys handled in max 12.5 ms over 8 presses; restored 4/4 | PASS |  |
| T29 | more | An app that refuses a size keeps its own width; neighbours re-flow around it | kept own width: True (1084 px); gaps 10,10 | PASS |  |
| T30 | more | Dragging a window's edge resizes it and Strider keeps the new width | width 484 -> 334; gaps 10,10 | PASS |  |
| T31 | more | Dragging a window by its title bar moves it along the strip | rightmost is now #2 @848,10 484x1000 | PASS |  |
| T32 | more | After a crash, --rescue brings every off-screen window back | off-screen before rescue: 2; after: 0 | PASS |  |
| T33 | more | Settings app starts with the window manager inside it | page: Strider settings; tiled test windows: 3 | PASS |  |
| T34 | more | Settings > Look: Dim inactive switch applies live | switch on: 2 overlays (2 dims + border); off: 0 (border only) | PASS |  |
| T35 | more | Settings > Look: Strip indicator switch applies live | off: 0 indicator(s) on move; back on: 1 | PASS |  |
| T36 | more | Settings > General: edited width presets are used by Cycle width | presets 25,33,40,50,66,75; 3x cycle width from 22% (25 -> 33 -> 40) -> 754 px (40% = 754 px) | PASS |  |
| T37 | more | Per-app rule 'open at width 60%' sizes new windows of that app | new window #1 @774,10 1136x1000 (60% = 1136 px) | PASS |  |
| T38 | more | Per-app rule 'fixed spot #1' puts new windows of that app first in the strip | new window #1 @10,10 424x1000; leftmost #1 @10,10 424x1000 | PASS |  |
| T39 | more | Per-app rule 'always float' keeps new windows of that app out of the strip | new window stays where it opened: #1 @72,64 424x592 | PASS |  |
| T40 | more | Automation: 'strider-app --cmd bento' and 'strider://pop-out-all' run in the running copy | 3 windows; after --cmd bento: 2 columns (want 2); after strider:// link: 3 columns; logged 2; second copies exited: True/True | PASS |  |
| T41 | more | Settings > Displays: turning Strider off for a display gives its windows back; on again re-tiles them | off: 0 tiled; on: 3 tiled | PASS |  |
| T42 | more | Closing settings frees WebView2; Strider stays in the tray; launching again reopens settings | WebView2 processes 6 -> 0; still running: True; reopened: True | PASS |  |
| T43 | more | Strider never tiles its own settings window | settings window at 0,0 1920x1020 | PASS |  |
| T44 | new | All 40 actions have a working hotkey (adds jump 1-9, first/last, equalize, float, pop out left) | bound 45 | PASS |  |
| T45 | new | Focus first / last window | first #4 @10,10 684x1000; last #2 @1226,10 684x1000 | PASS |  |
| T46 | new | Jump to window 1-9 | jump 3 -> #5 @1226,10 684x1000 | PASS |  |
| T47 | new | Ctrl+Alt + mouse wheel pans the strip and snaps to the nearest window | focused before: #4 @10,10 684x1000; after scroll+snap: #1 @618,10 684x1000; snap logged: True | PASS |  |
| T48 | new | Equalize heights in a stack | before 439/551 -> after 495/495 | PASS |  |
| T49 | new | Pop out to the left: the window gets its own column left of the stack | popped #4 @10,10 684x1000; neighbour #3 @704,10 684x1000 | PASS |  |
| T50 | new | Float / unfloat: the window leaves the strip (back to its own size) and returns | floating: #4 @40,32 684x592; tiled again: #4 @704,10 684x1000 | PASS |  |
| T51 | new | Keep original height: windows keep the height they opened with, top-aligned | heights 592,592,592; all top-aligned at y=10 | PASS |  |
| R01 | r | Every action has a hotkey that registered | hotkey lines: 45; failed: 0 | PASS |  |
| R02 | r | No hotkey needed Win added (no clash with Windows or other apps) | with Win: 0 | PASS |  |
| R03 | r | Undo has its own hotkey (Ctrl+Alt+U) | undo: Ctrl+Alt+U | PASS |  |
| R04 | r | Bento (Ctrl+Alt+B) puts all 4 windows on screen in a grid | on screen: 4 (#2 @10,10 945x495; #1 @10,515 945x495; #3 @965,10 945x495; #4 @965,515 945x495) | PASS |  |
| R05 | r | Pop out all (Ctrl+Alt+Shift+B) puts every window back side by side, full height | full-height windows: 4 (#2 @10,10 784x1000; #4 @0,1112 784x1000; #3 @1598,10 784x1000; #1 @804,10 784x1000) | PASS |  |
| R06 | r | Undo puts a changed width back | before 784, after cycle 945, after undo 784 | PASS |  |
| R07 | r | Undo un-stacks a stack (all windows full height again) | full-height after undo: 3; #1 @804,10 784x1000; #3 @10,10 784x1000; #2 @1598,10 784x1000 | PASS |  |
| R08 | r | Undo puts a moved window back in its place | order before: Strider test 3,Strider test 1,Strider test 2; after undo: Strider test 3,Strider test 1,Strider test 2 | PASS |  |
| R09 | r | Undo with nothing left to undo is harmless | strider running: True; windows: 3 | PASS |  |
| R10 | r | Maximizing a tiled window hides the focus border | border before: 1, while maximized: 0 | PASS |  |
| R11 | r | Strider leaves the maximized window maximized | maximized: True; #1 @0,0 1920x1020 | PASS |  |
| R12 | r | Restoring it puts it back in its column with the border | #1 @10,10 784x1000; border: 1 | PASS |  |
| S01 | stress | 30 windows: all adopted, Strider responsive | test windows: 30; log: [ 0.05s] 30 windows in 1 strip(s) | PASS |  |
| S02 | stress | 300 rapid focus presses: no crash, the focused window ends up on screen | focused: #2 @1226,10 684x1000 | PASS |  |
| S05 | stress | Bento with 30 windows fits them on one screen; pop out all restores the strip | on screen in bento: 30 | PASS |  |
| S06 | stress | Bento / pop out all 20 times in a row: ends side by side, full height | full-height windows: 5 | PASS |  |
| S03 | stress | Windows opening and closing mid-animation: no crash, the 6 originals stay tiled | tiled test windows: 6; focused #6 @10,10 945x1000 | PASS |  |
| S04 | stress | 600 actions: no memory, handle, GDI or USER object leak | MB 18.9->19.2; handles 200->199; GDI 2->2; USER 21->22 | PASS |  |
| S07 | stress | Quit after the stress run leaves no window off-screen | off-screen: 0 | PASS |  |
| V01 | v2 | Overview opens full-screen with every window of the strip | overview windows: 1 (1920x1080 tool window); logged 6 windows: True | PASS |  |
| V02 | v2 | Overview: Right, Right, Enter opens the third window and closes the overview | first #2 @10,10 784x1000 -> picked #4 @1126,10 784x1000; overview closed: True | PASS |  |
| V03 | v2 | Overview: typing filters ('4') and Enter opens the match | focused after typing 4 + Enter: #4 @1126,10 784x1000 | PASS |  |
| V04 | v2 | Overview: Esc closes it and changes nothing | before #4 @1126,10 784x1000, after #4 @1126,10 784x1000 | PASS |  |
| V05 | v2 | Overview: clicking a tile opens that window | clicked at 300,560 -> focused #2 @10,10 784x1000 | PASS |  |
| V06 | v2 | Overview: the shortcut again closes it | open overview windows: 0 | PASS |  |
| V07 | v2 | Jump search: Ctrl+Alt+Space opens the palette | palette windows: 1; logged: True | PASS |  |
| V08 | v2 | Jump search: typing '3' and Enter jumps to that window | focused #3 @804,10 784x1000 | PASS |  |
| V09 | v2 | Jump search: Esc closes it and changes nothing | before #3 @804,10 784x1000, after #3 @804,10 784x1000 | PASS |  |
| V10 | v2 | Jump search finds a hidden tab and brings it to front | hidden tab #3 @0,1112 784x965 -> now #3 @10,45 784x965 | PASS |  |
| V11 | v2 | Cheat sheet: holding Ctrl+Alt ~1 s shows every shortcut; letting go hides it | while held: 1; after release: 0 | PASS |  |
| V12 | v2 | Cheat sheet: a quick Ctrl+Alt shortcut does not show it | sheet windows after a shortcut: 0 | PASS |  |
| T63 | zones | Ctrl+Alt+Z turns zones on: Priority layout (25% | 50% / 25%), gaps exact, a notice says so / widths 468,945,467; first x=10; notice: 1 | PASS |  |
| T64 | zones | Zone mode: focus right goes to the next zone; move right puts the window in the next zone | focused #2 @10,10 468x1000 -> #3 @488,10 945x1000; after move: #3 @1443,10 467x1000; visible windows 2 (two now share the last zone) | PASS |  |
| T65 | zones | Zone mode: Ctrl+Alt+Down switches between windows sharing a zone | #3 @1443,10 467x1000 -> #1 @1443,10 467x1000 -> #3 @1443,10 467x1000 | PASS |  |
| T66 | zones | Zone mode: a new window goes into the emptiest zone | new window #1 @488,10 945x1000; visible 3 | PASS |  |
| T67 | zones | Ctrl+Alt+Shift+Z cycles the zone layout (Priority -> Main + side, 60% main zone) | main zone #2 @10,10 1136x1000; logged: True | PASS |  |
| T68 | zones | Shift+drag shows the zone picker and snaps the window into the zone under the pointer | picker shown: 1; snapped logged: True; window now #2 @1156,515 754x495 | PASS |  |
| T69 | zones | Drag without Shift: no picker, and the window snaps back to its zone | picker shown: 0; before #2 @1156,515 754x495, after #2 @1156,515 754x495 | PASS |  |
| T70 | zones | Ctrl+Alt+Z again turns zones off and the scrolling strip comes back | logged: True; visible 3; gaps 10,10 | PASS |  |
| T71 | zones | Bento while zones are on: zones end and the bento grid fills one screen | visible 3, edges 10..1910 | PASS |  |

## Rounds 6-8, real-window tests and the cursor fix

**Round 6 / 6.1 (bento suites):** new check R13 reproduces the owner's setup: an app with a minimum height (like the Claude app) in a 3-window bento grid. Passed after the fix (14/14 in audit-r).
**Round 7 (debug, every suite): 135/135 passed. Round 8 (release binaries, every suite but licensing): 117/117 passed.**

### Live test on the owner's real windows (at their request)

Their installed Strider and their own open windows (Chrome, the Claude app, File Explorer). Screenshots were taken at every step and kept private (they show the owner's screen); only results are logged here. Esc is never pressed, and no key is sent unless Strider is running. The layout is put back at the end.

**Before the fixes (installed 1.9.0 at the time):**

| Id | Check | Actual | Result |
|---|---|---|---|
| LIVE01 | Ctrl+Alt+B: bento puts every real window on one screen | 2 of 3 windows on screen | FAIL |
| LIVE02 | Ctrl+Alt+Shift+B: pop out all puts them side by side, full height | 3 of 3 full height | PASS |
| LIVE03 | CapsLock+B: bento grid | 2 of 3 on screen | FAIL |
| LIVE04 | CapsLock+B again: pop out all | 3 of 3 full height | PASS |
| LIVE05 | CapsLock+Right / Left: focus moves to the neighbouring window | used Right; foreground changed: True | PASS |
| LIVE06 | CapsLock+R: cycle width | chrome.exe: 1338 -> 1419 px | PASS |
| LIVE07 | CapsLock+U: undo puts the width back | 1419 -> 1338 px (was 1338) | PASS |
| LIVE08 | Ctrl+Alt+O: overview of every real window, and closes again | open: 1, after closing: 0 | PASS |
| LIVE09 | Maximizing a real window: no stale focus border on top of it | border overlays: 0; chrome.exe maximized: True | PASS |
| LIVE10 | Restoring it puts it back in its column | chrome.exe: 1338x996 | PASS |
| LIVE11 | Switching windows 6 times: the cursor never turns into the busy / spinning cursor | 228 samples; busy cursor seen: 0 | PASS |

Bento showed only 2 of 3 windows: the Claude app can't get shorter than about half the screen, so the stubborn-app safety net turned its grid cell into tabs and hid File Explorer behind it. **Fix (commit 23ec258):** in bento, an app that can't shrink gets its own full-height column; the rest share the other columns, so every window stays visible.

**After the fixes (installed build with commits 23ec258 and 544f88b):**

| Id | Check | Actual | Result |
|---|---|---|---|
| LIVE01 | Ctrl+Alt+B: bento puts every real window on one screen | 3 of 3 windows on screen | PASS |
| LIVE02 | Ctrl+Alt+Shift+B: pop out all puts them side by side, full height | 3 of 3 full height | PASS |
| LIVE03 | CapsLock+B: bento grid | 3 of 3 on screen | PASS |
| LIVE04 | CapsLock+B again: pop out all | 3 of 3 full height | PASS |
| LIVE05 | CapsLock+Right / Left: focus moves to the neighbouring window | used Right; foreground changed: True | PASS |
| LIVE06 | CapsLock+R: cycle width | explorer.exe: 1896 -> 465 px | PASS |
| LIVE07 | CapsLock+U: undo puts the width back | 465 -> 1896 px (was 1896) | PASS |
| LIVE08 | Ctrl+Alt+O: overview of every real window, and closes again | open: 1, after closing: 0 | PASS |
| LIVE09 | Maximizing a real window: no stale focus border on top of it | border overlays: 0; explorer.exe maximized: True | PASS |
| LIVE10 | Restoring it puts it back in its column | explorer.exe: 1896x996 | PASS |
| LIVE11 | Switching windows 6 times: the cursor never turns into the busy / spinning cursor | 229 samples; busy cursor seen: 0 | PASS |

### The busy cursor (owner's report: "the cursor turns into scrolling wheel when shifting between the tabs")

`audit-cursor`: a tabbed stack of test windows; the pointer over the tab bar, clicking a tab, switching windows, and over the dot island, sampling the cursor every 15 ms.

| Id | Check | Installed build (before) | New build (after) |
|---|---|---|---|
| K01 | Pointer over a stack's tab bar | BUSY in all 72 samples (FAIL) | arrow in all 71 (PASS) |
| K02 | Clicking a tab to switch | BUSY in all 69 samples (FAIL) | arrow in all 72 (PASS) |
| K03 | Switching windows 6 times | arrow (PASS) | arrow in all 288 (PASS) |
| K04 | Pointer over the dot island | arrow (PASS) | arrow in all 56 (PASS) |

Cause: none of Strider's window classes (tab bars, island, border, toasts, overview, search, cheat sheet) declared a cursor, so over them Windows kept the last cursor shown, often the busy one. **Fix (commit 544f88b):** every class uses the normal arrow. (The test-window tool had the same gap, which at first hid the result; it now uses the arrow too.) LIVE11 confirms it on the owner's real windows: 229 samples, no busy cursor.

## Round 9: every suite + layouts, attention, presets (checkpoint)

Build: debug, commit 425f025. Suites run in order, test windows only. **151 passed, 2 failed.**

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| A01 | attention | A window that flashes is marked and Strider says so | flash logged: True; island shown: 0 | PASS |  |
| A02 | attention | Ctrl+Alt+G goes straight to the window asking for attention | foreground 0x1b50c6a; flasher 0x1b50c6a | PASS |  |
| A03 | attention | Ctrl+Alt+G with nothing waiting is harmless | still running | PASS |  |
| A04 | attention | Once looked at, the window isn't marked any more | times jumped: 1 | PASS |  |
| T52 | bento | Bento puts all 6 windows in one grid on one screen (3 columns x 2, no scrolling) | on screen 6/6; columns 3; gaps 10,10; right edge 1910 | PASS |  |
| T53 | bento | Bento: dragging a tile's right edge widens its column; the neighbour shrinks live and the grid still fills one screen | first column 627 -> 827; middle 626 -> during drag 426 -> 426; right edge 1910 | PASS |  |
| T54 | bento | Bento: dragging a tile's bottom edge makes it taller; the tile below shrinks live and the column still fills the screen | top 495 -> 648; below 495 -> during drag 342 -> 342 (bottom at 1010) | PASS |  |
| T55 | bento | Pin to the right edge: that tile stays at the right while the rest scrolls | pinned #6 @1226,10 684x1000 -> after scrolling #6 @1226,10 684x1000 | PASS |  |
| T56 | bento2 | Bento cycles Grid -> Focus (big tile) -> Columns, each filling exactly one screen | layouts grid,focus,columns; grid 2 cols edges 10..1910; focus big tile #4 @10,10 1136x1000; columns 4 | PASS |  |
| T57 | bento2 | Center alignment never shifts a bento grid off the screen (the bug in your screenshot) | after bento: 10..1910; after focus moves + Center: 10..1910, 4 windows on screen | PASS |  |
| T58 | bento2 | Bento: a new window joins the grid and it still fits exactly one screen | 5/5 windows on screen, edges 10..1910 | PASS |  |
| T59 | bento2 | Bento: closing a window re-flows the grid to fill the screen again | 4 windows, edges 10..1910 | PASS |  |
| T60 | bento2 | Stubborn app in a stack: the stack switches to tabs automatically and a notice explains why | logged: True; notice shown: 1; tab bar: 1 | PASS |  |
| T61 | bento2 | Tab tear-off: a window shown while the mouse is held is adopted only after release | tiled while held: 3; after release: 4; logged: True | PASS |  |
| T62 | bento2 | Fullscreen window (game/video/F11) is left alone, then tiled again when it exits fullscreen | while fullscreen: #1 @1398,10 684x1000 (left alone logged: False); after: #1 @1398,10 684x1000 (retiled logged: False) | FAIL | Test-tool bug: the new --flash-after timer reused id 8, the fullscreen timer, so the test window flashed instead of going fullscreen. Timer moved to 10 (commit 2823b19); T62 passed in round 9.5. |
| C01 | caps | CapsLock+B opens the bento grid | on screen: 4 | PASS |  |
| C02 | caps | CapsLock+B again pops every window back out | full height: 4 | PASS |  |
| C03 | caps | CapsLock+Right focuses the next window | #1 @10,10 784x1000 -> #2 @804,10 784x1000 | PASS |  |
| C04 | caps | CapsLock+D moves the window right | before Strider test 4,Strider test 1,Strider test 2,Strider test 3; after Strider test 1,Strider test 4,Strider test 3,Strider test 2 | PASS |  |
| C05 | caps | CapsLock+R changes the width and CapsLock+U undoes it | width 784 -> 945 -> 784 | PASS |  |
| C06 | caps | Tapping CapsLock alone doesn't switch Caps Lock | caps lock before: False, after: False | PASS |  |
| C07 | caps | Shift+CapsLock still switches Caps Lock | caps lock now: True | PASS |  |
| C08 | caps | Holding CapsLock alone shows the shortcut sheet; letting go hides it | while held: 1; after: 0 | PASS |  |
| C09 | caps | CapsLock+O opens the overview (and closes it again) | overview windows: 1 | PASS |  |
| C10 | caps | CapsLock+Q does nothing (Strider keeps running) | running: True | PASS |  |
| C11 | caps | With the setting off, CapsLock is just Caps Lock again | layer used: False; caps lock switched: True | PASS |  |
| T01 | core | Adopts open windows into the strip, exact 10px gaps (8 DIP @125%) | gaps 10,10,10; #1 @10,10 424x1000 / #2 @444,10 424x1000 / #3 @878,10 424x1000 / #4 @1312,10 424x1000 | PASS |  |
| T02 | core | All 26 actions have a working hotkey | bound 46 (of which 0 needed Win added because Windows/another app owns the Ctrl+Alt combo) | PASS |  |
| T03 | core | Focus left/right moves keyboard focus along the strip | after 4x left: #1 @10,10 424x1000; after right: #2 @444,10 424x1000 | PASS |  |
| T04 | core | Move right swaps the focused column with its neighbour | order Strider test 1,Strider test 2,Strider test 3,Strider test 4 -> Strider test 1,Strider test 3,Strider test 2,Strider test 4 | PASS |  |
| T05 | core | Cycle width forward/backward steps through presets (25%=467px, wraps to 75%=1422px) | forward -> 468 px, backward -> 1423 px | PASS |  |
| T06 | core | Full width toggles 100% (1900px) and back | full 1900 px, back 468 px | PASS |  |
| T07 | core | Center puts the focused window in the middle of the screen | center x = 960 | PASS |  |
| T08 | core | Stack: focused window joins the next column, top to bottom with a 10px gap | #2 @292,10 468x495 / #1 @292,515 468x495 | PASS |  |
| T09 | core | Focus up/down moves between windows in a stack | up: #2 @292,10 468x495; down: #1 @292,515 468x495 | PASS |  |
| T10 | core | Move up in stack reorders windows inside the stack | now top: #1 @292,10 468x495 | PASS |  |
| T11 | core | Taller/shorter change a stacked window's height; the stack still fills the column | heights 495 -> 551 -> 439 | PASS |  |
| T12 | core | Tabs: only the active tab shows, below a clickable tab bar; next tab switches | visible: #1 @292,45 468x965 then #2 @292,45 468x965; tab bar @292,10 468x35 | PASS |  |
| T13 | core | Clicking a tab in the tab bar switches to it | after click: #1 @292,45 468x965 | PASS |  |
| T14 | core | Pop out: the window leaves the stack and gets its own column | 4 columns: #2 @292,10 468x1000 / #1 @770,10 467x1000 / #3 @1247,10 424x1000 / #4 @1681,10 424x1000 | PASS |  |
| T15 | core | Bento stacks windows into a 2-row grid; Pop out all puts every window side by side again | bento: 2 columns of 2+2; pop out all: 4 columns | PASS |  |
| T16 | core | Pinned column sticks to the left edge while focus moves on | pinned at x=10, still x=10 after focus moved | PASS |  |
| T16b | core | Unpinning puts the column back into the scrolling strip | model: [#2 25%] [#1 25%] [#3 424px] [#4 424px] focus Some(1) scroll 0 | PASS |  |
| T17 | core | Focus border hugs the focused window; its hotkey turns it off and on | ring @965,10 424x1000 over #3 @965,10 424x1000; after toggle: 0 ring(s) | PASS |  |
| T18 | core | Dim inactive covers every other window (not the focused one); hotkey turns it off | 3/3 inactive windows dimmed; overlays matching focused window: 1 (ring only); after toggle: 0 | PASS |  |
| T19 | core | Strip indicator appears centred at the bottom after a move, then hides itself | indicator @735,939 450x69; hidden after 1.7s: True | PASS |  |
| T20 | core | Clicking a block in the strip indicator jumps to that window | clicked first block -> focused #2 @10,10 468x1000 | PASS |  |
| T19b | core | Hovering the strip indicator keeps it up (2.5 s; normally hides after 1 s) | indicator after 2.5 s under the pointer: @735,939 450x69 | PASS |  |
| T21 | core | Dragging a block in the strip indicator reorders the strip | dragged first block to last: #2 @10,10 468x1000 is now rightmost: #2 @1356,10 468x1000; logged: True | PASS |  |
| T22 | core | Moves are animated (60 fps, at most 2 late frames per animation) | 23 animations, late frames per animation: max 0 | PASS |  |
| T23 | core | A new window opens right of the focused one and takes focus | focused #3 @488,10 424x1000 -> new #1 @922,10 424x1000 | PASS |  |
| T24 | core | A closed window leaves the strip and the gap closes | gaps 10,10,10; #1 @10,10 468x1000 / #3 @488,10 424x1000 / #4 @922,10 424x1000 / #2 @1356,10 468x1000 | PASS |  |
| T25 | core | Quit puts every window back exactly where it was | 4/4 at original position; exited: True | PASS |  |
| K01 | cursor | Pointer over a stack's tab bar (new build): normal arrow, never busy | arrow x75 | PASS |  |
| K02 | cursor | Clicking a tab to switch (new build): never busy | arrow x75 | PASS |  |
| K03 | cursor | Switching windows 6 times (new build): never busy | arrow x292 | PASS |  |
| K04 | cursor | Pointer over the dot island (new build): normal arrow, never busy | arrow x58 | PASS |  |
| Y01 | layouts | Saving a layout writes it with every window on screen | file: test-layout.json; windows in it: 4 | PASS |  |
| Y02 | layouts | Applying it puts every window back: order, stack and widths | saved: 88,1,118,125 1,64,86,62 1,1,86,62 207,1,86,125 / changed: 34,1,118,125 -53,1,86,125 153,1,86,125 0,139,86,125 / applied: 88,1,118,125 1,64,86,62 1,1,8... | PASS |  |
| Y03 | layouts | Undo after applying goes back to how it was before | before apply: 34,1,118,125 -53,1,86,125 153,1,86,125 0,139,86,125 / after undo: 34,1,118,125 -53,1,86,125 153,1,86,125 0,139,86,125 | PASS |  |
| Y04 | layouts | Applying with some windows closed places the rest, no crash | placed 2 logged: True | PASS |  |
| Y05 | layouts | Applying a name that doesn't exist is harmless | still running: True | PASS |  |
| Y06 | layouts | Odd names are saved safely inside the layouts folder | files: evil---name.json, test-layout.json | PASS |  |
| L01 | lic | Fresh install: a 14-day trial starts | {"state":"trial","daysLeft":14} | PASS |  |
| L02 | lic | Mid-trial (day 7): 7 days left | {"state":"trial","daysLeft":7} | PASS |  |
| L03 | lic | Day 15: the trial has ended | {"state":"expired"} | PASS |  |
| L04 | lic | Turning the clock back to day 3 doesn't bring the trial back | {"state":"expired"} | PASS |  |
| L05 | lic | Editing license.json by hand ends the trial (signature check) | {"state":"expired"} | PASS |  |
| L06 | lic | Deleting license.json doesn't restart the trial (the registry remembers) | day 2: {"state":"trial","daysLeft":12}; day 15: {"state":"expired"} | PASS |  |
| L07 | lic | An unknown key is turned down with a clear message; the trial is untouched | error: That licence key wasn't recognised. Check it and try again. / {"state":"trial","daysLeft":14} | PASS |  |
| L08 | lic | A key at its activation limit explains how to free a PC | error: This key is already active on its maximum number of PCs. Deactivate it on another PC (Settings → Licence) or contact support. | PASS |  |
| L09 | lic | A valid key activates: licensed, only the last 4 characters shown | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":14} | PASS |  |
| L10 | lic | Offline for 10 days after the last check: still licensed, 4 days of grace left | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":4} | PASS |  |
| L11 | lic | No check for 30 days: the licence needs a check (tiling pauses) | {"state":"checkOverdue","keyHint":"•••• WXYZ"} | PASS |  |
| L12 | lic | Checking online again makes it licensed again | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":14} | PASS |  |
| L13 | lic | Offline check: no crash, still waiting for a check | {"state":"checkOverdue","keyHint":"•••• WXYZ"} | PASS |  |
| L14 | lic | Activating while offline says so plainly | error: Couldn't reach the licence server. Check your internet connection and try again. | PASS |  |
| L15 | lic | Deactivate frees this PC and goes back to the trial clock | {"state":"expired"} | PASS |  |
| L16 | lic | A refunded/disabled key is noticed at the next check (back to the trial clock) | {"state":"trial","daysLeft":12} | PASS |  |
| L17 | lic | Expired at start: Strider starts paused and moves no window | started paused: True; windows unchanged: True | PASS |  |
| L18 | lic | Mid-trial: Strider tiles as normal | log: [ 0.07s] 3 windows in 1 strip(s) | PASS |  |
| T26 | more | Session restore: order, widths and stacks come back after a restart | before quit: Strider test 2@10,10,424x495 Strider test 1@10,515,424x495 Strider test 3@444,10,468x1000 Strider test 4@922,10,424x1000 / after restart: Stride... | PASS |  |
| T27 | more | Recovers after a display change and after resume; saves on lock | recoveries logged: 2; layout unchanged: True; lock handled: True | PASS |  |
| T28 | more | A frozen app never slows Strider down; quit still restores its windows | frozen app responding: False; hotkeys handled in max ms over 0 presses; restored 0/4 | FAIL | Passed in round 10 and twice in round 9.5 (18/18 each); setup timing. |
| T29 | more | An app that refuses a size keeps its own width; neighbours re-flow around it | kept own width: True (1084 px); gaps 10,10 | PASS |  |
| T30 | more | Dragging a window's edge resizes it and Strider keeps the new width | width 484 -> 334; gaps 10,10 | PASS |  |
| T31 | more | Dragging a window by its title bar moves it along the strip | rightmost is now #2 @848,10 484x1000 | PASS |  |
| T32 | more | After a crash, --rescue brings every off-screen window back | off-screen before rescue: 2; after: 0 | PASS |  |
| T33 | more | Settings app starts with the window manager inside it | page: Strider settings; tiled test windows: 3 | PASS |  |
| T34 | more | Settings > Look: Dim inactive switch applies live | switch on: 2 overlays (2 dims + border); off: 0 (border only) | PASS |  |
| T35 | more | Settings > Look: Strip indicator switch applies live | off: 0 indicator(s) on move; back on: 1 | PASS |  |
| T36 | more | Settings > General: edited width presets are used by Cycle width | presets 25,33,40,50,66,75; 3x cycle width from 22% (25 -> 33 -> 40) -> 754 px (40% = 754 px) | PASS |  |
| T37 | more | Per-app rule 'open at width 60%' sizes new windows of that app | new window #1 @774,10 1136x1000 (60% = 1136 px) | PASS |  |
| T38 | more | Per-app rule 'fixed spot #1' puts new windows of that app first in the strip | new window #1 @10,10 424x1000; leftmost #1 @10,10 424x1000 | PASS |  |
| T39 | more | Per-app rule 'always float' keeps new windows of that app out of the strip | new window stays where it opened: #1 @72,64 424x592 | PASS |  |
| T40 | more | Automation: 'strider-app --cmd bento' and 'strider://pop-out-all' run in the running copy | 3 windows; after --cmd bento: 2 columns (want 2); after strider:// link: 3 columns; logged 2; second copies exited: True/True | PASS |  |
| T41 | more | Settings > Displays: turning Strider off for a display gives its windows back; on again re-tiles them | off: 0 tiled; on: 3 tiled | PASS |  |
| T42 | more | Closing settings frees WebView2; Strider stays in the tray; launching again reopens settings | WebView2 processes 6 -> 0; still running: True; reopened: True | PASS |  |
| T43 | more | Strider never tiles its own settings window | settings window at 0,0 1920x1020 | PASS |  |
| T44 | new | All 40 actions have a working hotkey (adds jump 1-9, first/last, equalize, float, pop out left) | bound 46 | PASS |  |
| T45 | new | Focus first / last window | first #1 @10,10 684x1000; last #5 @1226,10 684x1000 | PASS |  |
| T46 | new | Jump to window 1-9 | jump 3 -> #3 @1226,10 684x1000 | PASS |  |
| T47 | new | Ctrl+Alt + mouse wheel pans the strip and snaps to the nearest window | focused before: #1 @10,10 684x1000; after scroll+snap: #4 @618,10 684x1000; snap logged: True | PASS |  |
| T48 | new | Equalize heights in a stack | before 439/551 -> after 495/495 | PASS |  |
| T49 | new | Pop out to the left: the window gets its own column left of the stack | popped #1 @10,10 684x1000; neighbour #2 @704,10 684x1000 | PASS |  |
| T50 | new | Float / unfloat: the window leaves the strip (back to its own size) and returns | floating: #1 @72,64 684x592; tiled again: #1 @704,10 684x1000 | PASS |  |
| T51 | new | Keep original height: windows keep the height they opened with, top-aligned | heights 592,592,592; all top-aligned at y=10 | PASS |  |
| P1a | presets | Vim preset: every shortcut registers | hotkeys: 46; failed: 0 | PASS |  |
| P1b | presets | Vim preset: its focus keys work (Ctrl+Alt+L, Ctrl+Alt+H) | #1 @10,10 684x1000 -> #2 @704,10 684x1000 -> #1 @10,10 684x1000 | PASS |  |
| P2a | presets | PaperWM-style preset: every shortcut registers | hotkeys: 46; failed: 0 | PASS |  |
| P2b | presets | PaperWM-style preset: its focus keys work (Ctrl+Alt+., Ctrl+Alt+,) | #2 @10,10 684x1000 -> #1 @704,10 684x1000 -> #2 @10,10 684x1000 | PASS |  |
| R01 | r | Every action has a hotkey that registered | hotkey lines: 46; failed: 0 | PASS |  |
| R02 | r | No hotkey needed Win added (no clash with Windows or other apps) | with Win: 0 | PASS |  |
| R03 | r | Undo has its own hotkey (Ctrl+Alt+U) | undo: Ctrl+Alt+U | PASS |  |
| R04 | r | Bento (Ctrl+Alt+B) puts all 4 windows on screen in a grid | on screen: 4 (#1 @10,10 945x495; #2 @10,515 945x495; #3 @965,10 945x495; #4 @965,515 945x495) | PASS |  |
| R05 | r | Pop out all (Ctrl+Alt+Shift+B) puts every window back side by side, full height | full-height windows: 4 (#1 @10,10 784x1000; #4 @0,1112 784x1000; #3 @1598,10 784x1000; #2 @804,10 784x1000) | PASS |  |
| R06 | r | Undo puts a changed width back | before 784, after cycle 945, after undo 784 | PASS |  |
| R07 | r | Undo un-stacks a stack (all windows full height again) | full-height after undo: 3; #2 @804,10 784x1000; #1 @10,10 784x1000; #3 @1598,10 784x1000 | PASS |  |
| R08 | r | Undo puts a moved window back in its place | order before: Strider test 1,Strider test 2,Strider test 3; after undo: Strider test 1,Strider test 2,Strider test 3 | PASS |  |
| R09 | r | Undo with nothing left to undo is harmless | strider running: True; windows: 3 | PASS |  |
| R10 | r | Maximizing a tiled window hides the focus border | border before: 1, while maximized: 0 | PASS |  |
| R11 | r | Strider leaves the maximized window maximized | maximized: True; #1 @0,0 1920x1020 | PASS |  |
| R12 | r | Restoring it puts it back in its column with the border | #1 @10,10 784x1000; border: 1 | PASS |  |
| R13 | r | Bento with an app that can't get shorter: every window stays visible (no tabs) | stubborn first before bento: True; visible: 3 of 3; stubborn: #3 (min h 800px) @10,10 945x1000; #3 (min h 800px) @10,10 945x1000; #2 @965,515 945x495; #1 @96... | PASS |  |
| R14 | r | Pop out all after that puts all three side by side, full height | full height: 3 | PASS |  |
| S01 | stress | 30 windows: all adopted, Strider responsive | test windows: 30; log: [ 0.07s] 30 windows in 1 strip(s) | PASS |  |
| S02 | stress | 300 rapid focus presses: no crash, the focused window ends up on screen | focused: #2 @1226,10 684x1000 | PASS |  |
| S05 | stress | Bento with 30 windows fits them on one screen; pop out all restores the strip | on screen in bento: 30 | PASS |  |
| S06 | stress | Bento / pop out all 20 times in a row: ends side by side, full height | full-height windows: 5 | PASS |  |
| S03 | stress | Windows opening and closing mid-animation: no crash, the 6 originals stay tiled | tiled test windows: 6; focused #6 @10,10 945x1000 | PASS |  |
| S04 | stress | 600 actions: no memory, handle, GDI or USER object leak | MB 20.1->20.5; handles 200->199; GDI 2->2; USER 21->22 | PASS |  |
| S07 | stress | Quit after the stress run leaves no window off-screen | off-screen: 0 | PASS |  |
| V01 | v2 | Overview opens full-screen with every window of the strip | overview windows: 1 (1920x1080 tool window); logged 6 windows: True | PASS |  |
| V02 | v2 | Overview: Right, Right, Enter opens the third window and closes the overview | first #6 @10,10 784x1000 -> picked #2 @1126,10 784x1000; overview closed: True | PASS |  |
| V03 | v2 | Overview: typing filters ('4') and Enter opens the match | focused after typing 4 + Enter: #4 @1126,10 784x1000 | PASS |  |
| V04 | v2 | Overview: Esc closes it and changes nothing | before #4 @1126,10 784x1000, after #4 @1126,10 784x1000 | PASS |  |
| V05 | v2 | Overview: clicking a tile opens that window | clicked at 300,560 -> focused #6 @10,10 784x1000 | PASS |  |
| V06 | v2 | Overview: the shortcut again closes it | open overview windows: 0 | PASS |  |
| V07 | v2 | Jump search: Ctrl+Alt+Space opens the palette | palette windows: 1; logged: True | PASS |  |
| V08 | v2 | Jump search: typing '3' and Enter jumps to that window | focused #3 @1126,10 784x1000 | PASS |  |
| V09 | v2 | Jump search: Esc closes it and changes nothing | before #3 @1126,10 784x1000, after #3 @1126,10 784x1000 | PASS |  |
| V10 | v2 | Jump search finds a hidden tab and brings it to front | hidden tab #3 @0,1112 784x1000 -> now #3 @1126,10 784x1000 | PASS |  |
| V11 | v2 | Cheat sheet: holding Ctrl+Alt ~1 s shows every shortcut; letting go hides it | while held: 1; after release: 0 | PASS |  |
| V12 | v2 | Cheat sheet: a quick Ctrl+Alt shortcut does not show it | sheet windows after a shortcut: 0 | PASS |  |
| T63 | zones | Ctrl+Alt+Z turns zones on: Priority layout (25% | 50% / 25%), gaps exact, a notice says so / widths 468,945,467; first x=10; notice: 1 | PASS |  |
| T64 | zones | Zone mode: focus right goes to the next zone; move right puts the window in the next zone | focused #1 @10,10 468x1000 -> #2 @488,10 945x1000; after move: #2 @1443,10 467x1000; visible windows 2 (two now share the last zone) | PASS |  |
| T65 | zones | Zone mode: Ctrl+Alt+Down switches between windows sharing a zone | #2 @1443,10 467x1000 -> #3 @1443,10 467x1000 -> #2 @1443,10 467x1000 | PASS |  |
| T66 | zones | Zone mode: a new window goes into the emptiest zone | new window #1 @488,10 945x1000; visible 3 | PASS |  |
| T67 | zones | Ctrl+Alt+Shift+Z cycles the zone layout (Priority -> Main + side, 60% main zone) | main zone #1 @10,10 1136x1000; logged: True | PASS |  |
| T68 | zones | Shift+drag shows the zone picker and snaps the window into the zone under the pointer | picker shown: 1; snapped logged: True; window now #1 @1156,515 754x495 | PASS |  |
| T69 | zones | Drag without Shift: no picker, and the window snaps back to its zone | picker shown: 0; before #1 @1156,515 754x495, after #1 @1156,515 754x495 | PASS |  |
| T70 | zones | Ctrl+Alt+Z again turns zones off and the scrolling strip comes back | logged: True; visible 3; gaps 10,10 | PASS |  |
| T71 | zones | Bento while zones are on: zones end and the bento grid fills one screen | visible 3, edges 10..1910 | PASS |  |

## Round 10: release binaries, checkpoint

Build: release, commit 425f025 + focus mode. Suites run in order, test windows only. **134 passed, 1 failed.**

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| A01 | attention | A window that flashes is marked and Strider says so | flash logged: True; island shown: 0 | PASS |  |
| A02 | attention | Ctrl+Alt+G goes straight to the window asking for attention | foreground 0x1ad115a; flasher 0x1ad115a | PASS |  |
| A03 | attention | Ctrl+Alt+G with nothing waiting is harmless | still running | PASS |  |
| A04 | attention | Once looked at, the window isn't marked any more | times jumped: 1 | PASS |  |
| T52 | bento | Bento puts all 6 windows in one grid on one screen (3 columns x 2, no scrolling) | on screen 6/6; columns 3; gaps 10,10; right edge 1910 | PASS |  |
| T53 | bento | Bento: dragging a tile's right edge widens its column; the neighbour shrinks live and the grid still fills one screen | first column 627 -> 827; middle 626 -> during drag 426 -> 426; right edge 1910 | PASS |  |
| T54 | bento | Bento: dragging a tile's bottom edge makes it taller; the tile below shrinks live and the column still fills the screen | top 495 -> 648; below 495 -> during drag 342 -> 342 (bottom at 1010) | PASS |  |
| T55 | bento | Pin to the right edge: that tile stays at the right while the rest scrolls | pinned #6 @1226,10 684x1000 -> after scrolling #6 @1226,10 684x1000 | PASS |  |
| T56 | bento2 | Bento cycles Grid -> Focus (big tile) -> Columns, each filling exactly one screen | layouts grid,focus,columns; grid 2 cols edges 10..1910; focus big tile #4 @10,10 1136x1000; columns 4 | PASS |  |
| T57 | bento2 | Center alignment never shifts a bento grid off the screen (the bug in your screenshot) | after bento: 10..1910; after focus moves + Center: 10..1910, 4 windows on screen | PASS |  |
| T58 | bento2 | Bento: a new window joins the grid and it still fits exactly one screen | 5/5 windows on screen, edges 10..1910 | PASS |  |
| T59 | bento2 | Bento: closing a window re-flows the grid to fill the screen again | 4 windows, edges 10..1910 | PASS |  |
| T60 | bento2 | Stubborn app in a stack: the stack switches to tabs automatically and a notice explains why | logged: True; notice shown: 1; tab bar: 1 | PASS |  |
| T61 | bento2 | Tab tear-off: a window shown while the mouse is held is adopted only after release | tiled while held: 3; after release: 4; logged: True | PASS |  |
| T62 | bento2 | Fullscreen window (game/video/F11) is left alone, then tiled again when it exits fullscreen | while fullscreen: #1 @1398,10 684x1000 (left alone logged: False); after: #1 @1398,10 684x1000 (retiled logged: False) | FAIL | Same test-tool timer clash as round 9; fixed. |
| C01 | caps | CapsLock+B opens the bento grid | on screen: 4 | PASS |  |
| C02 | caps | CapsLock+B again pops every window back out | full height: 4 | PASS |  |
| C03 | caps | CapsLock+Right focuses the next window | #1 @10,10 784x1000 -> #2 @804,10 784x1000 | PASS |  |
| C04 | caps | CapsLock+D moves the window right | before Strider test 4,Strider test 1,Strider test 2,Strider test 3; after Strider test 1,Strider test 4,Strider test 3,Strider test 2 | PASS |  |
| C05 | caps | CapsLock+R changes the width and CapsLock+U undoes it | width 784 -> 945 -> 784 | PASS |  |
| C06 | caps | Tapping CapsLock alone doesn't switch Caps Lock | caps lock before: False, after: False | PASS |  |
| C07 | caps | Shift+CapsLock still switches Caps Lock | caps lock now: True | PASS |  |
| C08 | caps | Holding CapsLock alone shows the shortcut sheet; letting go hides it | while held: 1; after: 0 | PASS |  |
| C09 | caps | CapsLock+O opens the overview (and closes it again) | overview windows: 1 | PASS |  |
| C10 | caps | CapsLock+Q does nothing (Strider keeps running) | running: True | PASS |  |
| C11 | caps | With the setting off, CapsLock is just Caps Lock again | layer used: False; caps lock switched: True | PASS |  |
| T01 | core | Adopts open windows into the strip, exact 10px gaps (8 DIP @125%) | gaps 10,10,10; #2 @10,10 424x1000 / #3 @444,10 424x1000 / #4 @878,10 424x1000 / #1 @1312,10 424x1000 | PASS |  |
| T02 | core | All 26 actions have a working hotkey | bound 47 (of which 0 needed Win added because Windows/another app owns the Ctrl+Alt combo) | PASS |  |
| T03 | core | Focus left/right moves keyboard focus along the strip | after 4x left: #2 @10,10 424x1000; after right: #3 @444,10 424x1000 | PASS |  |
| T04 | core | Move right swaps the focused column with its neighbour | order Strider test 2,Strider test 3,Strider test 4,Strider test 1 -> Strider test 2,Strider test 4,Strider test 3,Strider test 1 | PASS |  |
| T05 | core | Cycle width forward/backward steps through presets (25%=467px, wraps to 75%=1422px) | forward -> 468 px, backward -> 1423 px | PASS |  |
| T06 | core | Full width toggles 100% (1900px) and back | full 1900 px, back 468 px | PASS |  |
| T07 | core | Center puts the focused window in the middle of the screen | center x = 960 | PASS |  |
| T08 | core | Stack: focused window joins the next column, top to bottom with a 10px gap | #3 @292,10 468x495 / #2 @292,515 468x495 | PASS |  |
| T09 | core | Focus up/down moves between windows in a stack | up: #3 @292,10 468x495; down: #2 @292,515 468x495 | PASS |  |
| T10 | core | Move up in stack reorders windows inside the stack | now top: #2 @292,10 468x495 | PASS |  |
| T11 | core | Taller/shorter change a stacked window's height; the stack still fills the column | heights 495 -> 551 -> 439 | PASS |  |
| T12 | core | Tabs: only the active tab shows, below a clickable tab bar; next tab switches | visible: #2 @292,45 468x965 then #3 @292,45 468x965; tab bar @292,10 468x35 | PASS |  |
| T13 | core | Clicking a tab in the tab bar switches to it | after click: #2 @292,45 468x965 | PASS |  |
| T14 | core | Pop out: the window leaves the stack and gets its own column | 4 columns: #3 @292,10 468x1000 / #2 @770,10 467x1000 / #4 @1247,10 424x1000 / #1 @1681,10 424x1000 | PASS |  |
| T15 | core | Bento stacks windows into a 2-row grid; Pop out all puts every window side by side again | bento: 2 columns of 2+2; pop out all: 4 columns | PASS |  |
| T16 | core | Pinned column sticks to the left edge while focus moves on | pinned at x=10, still x=10 after focus moved | PASS |  |
| T16b | core | Unpinning puts the column back into the scrolling strip | model: [#3 25%] [#2 25%] [#4 424px] [#1 424px] focus Some(1) scroll 0 | PASS |  |
| T17 | core | Focus border hugs the focused window; its hotkey turns it off and on | ring @965,10 424x1000 over #4 @965,10 424x1000; after toggle: 0 ring(s) | PASS |  |
| T18 | core | Dim inactive covers every other window (not the focused one); hotkey turns it off | 3/3 inactive windows dimmed; overlays matching focused window: 1 (ring only); after toggle: 0 | PASS |  |
| T19 | core | Strip indicator appears centred at the bottom after a move, then hides itself | indicator @735,939 450x69; hidden after 1.7s: True | PASS |  |
| T20 | core | Clicking a block in the strip indicator jumps to that window | clicked first block -> focused #3 @10,10 468x1000 | PASS |  |
| T19b | core | Hovering the strip indicator keeps it up (2.5 s; normally hides after 1 s) | indicator after 2.5 s under the pointer: @735,939 450x69 | PASS |  |
| T21 | core | Dragging a block in the strip indicator reorders the strip | dragged first block to last: #3 @10,10 468x1000 is now rightmost: #3 @1356,10 468x1000; logged: True | PASS |  |
| T22 | core | Moves are animated (60 fps, at most 2 late frames per animation) | 23 animations, late frames per animation: max 0 | PASS |  |
| T23 | core | A new window opens right of the focused one and takes focus | focused #4 @488,10 424x1000 -> new #1 @922,10 424x1000 | PASS |  |
| T24 | core | A closed window leaves the strip and the gap closes | gaps 10,10,10; #2 @10,10 468x1000 / #4 @488,10 424x1000 / #1 @922,10 424x1000 / #3 @1356,10 468x1000 | PASS |  |
| T25 | core | Quit puts every window back exactly where it was | 4/4 at original position; exited: True | PASS |  |
| K01 | cursor | Pointer over a stack's tab bar (new build): normal arrow, never busy | arrow x72 | PASS |  |
| K02 | cursor | Clicking a tab to switch (new build): never busy | arrow x74 | PASS |  |
| K03 | cursor | Switching windows 6 times (new build): never busy | arrow x295 | PASS |  |
| K04 | cursor | Pointer over the dot island (new build): normal arrow, never busy | arrow x54 | PASS |  |
| Y01 | layouts | Saving a layout writes it with every window on screen | file: test-layout.json; windows in it: 4 | PASS |  |
| Y02 | layouts | Applying it puts every window back: order, stack and widths | saved: 207,1,86,125 1,64,86,62 88,1,118,125 1,1,86,62 / changed: 0,139,86,125 -53,1,86,125 34,1,118,125 153,1,86,125 / applied: 207,1,86,125 1,64,86,62 88,1,... | PASS |  |
| Y03 | layouts | Undo after applying goes back to how it was before | before apply: 0,139,86,125 -53,1,86,125 34,1,118,125 153,1,86,125 / after undo: 0,139,86,125 -53,1,86,125 34,1,118,125 153,1,86,125 | PASS |  |
| Y04 | layouts | Applying with some windows closed places the rest, no crash | placed 2 logged: True | PASS |  |
| Y05 | layouts | Applying a name that doesn't exist is harmless | still running: True | PASS |  |
| Y06 | layouts | Odd names are saved safely inside the layouts folder | files: evil---name.json, test-layout.json | PASS |  |
| T26 | more | Session restore: order, widths and stacks come back after a restart | before quit: Strider test 1@10,10,424x495 Strider test 2@10,515,424x495 Strider test 3@444,10,468x1000 Strider test 4@922,10,424x1000 / after restart: Stride... | PASS |  |
| T27 | more | Recovers after a display change and after resume; saves on lock | recoveries logged: 2; layout unchanged: True; lock handled: True | PASS |  |
| T28 | more | A frozen app never slows Strider down; quit still restores its windows | frozen app responding: False; hotkeys handled in max 18.6 ms over 8 presses; restored 4/4 | PASS |  |
| T29 | more | An app that refuses a size keeps its own width; neighbours re-flow around it | kept own width: True (1084 px); gaps 10,10 | PASS |  |
| T30 | more | Dragging a window's edge resizes it and Strider keeps the new width | width 484 -> 334; gaps 10,10 | PASS |  |
| T31 | more | Dragging a window by its title bar moves it along the strip | rightmost is now #1 @848,10 484x1000 | PASS |  |
| T32 | more | After a crash, --rescue brings every off-screen window back | off-screen before rescue: 2; after: 0 | PASS |  |
| T33 | more | Settings app starts with the window manager inside it | page: Strider settings; tiled test windows: 3 | PASS |  |
| T34 | more | Settings > Look: Dim inactive switch applies live | switch on: 2 overlays (2 dims + border); off: 0 (border only) | PASS |  |
| T35 | more | Settings > Look: Strip indicator switch applies live | off: 0 indicator(s) on move; back on: 1 | PASS |  |
| T36 | more | Settings > General: edited width presets are used by Cycle width | presets 25,33,40,50,66,75; 3x cycle width from 22% (25 -> 33 -> 40) -> 754 px (40% = 754 px) | PASS |  |
| T37 | more | Per-app rule 'open at width 60%' sizes new windows of that app | new window #1 @774,10 1136x1000 (60% = 1136 px) | PASS |  |
| T38 | more | Per-app rule 'fixed spot #1' puts new windows of that app first in the strip | new window #1 @10,10 424x1000; leftmost #1 @10,10 424x1000 | PASS |  |
| T39 | more | Per-app rule 'always float' keeps new windows of that app out of the strip | new window stays where it opened: #1 @200,192 424x592 | PASS |  |
| T40 | more | Automation: 'strider-app --cmd bento' and 'strider://pop-out-all' run in the running copy | 3 windows; after --cmd bento: 2 columns (want 2); after strider:// link: 3 columns; logged 2; second copies exited: True/True | PASS |  |
| T41 | more | Settings > Displays: turning Strider off for a display gives its windows back; on again re-tiles them | off: 0 tiled; on: 3 tiled | PASS |  |
| T42 | more | Closing settings frees WebView2; Strider stays in the tray; launching again reopens settings | WebView2 processes 6 -> 0; still running: True; reopened: True | PASS |  |
| T43 | more | Strider never tiles its own settings window | settings window at 0,0 1920x1020 | PASS |  |
| T44 | new | All 40 actions have a working hotkey (adds jump 1-9, first/last, equalize, float, pop out left) | bound 47 | PASS |  |
| T45 | new | Focus first / last window | first #1 @10,10 684x1000; last #5 @1226,10 684x1000 | PASS |  |
| T46 | new | Jump to window 1-9 | jump 3 -> #3 @1226,10 684x1000 | PASS |  |
| T47 | new | Ctrl+Alt + mouse wheel pans the strip and snaps to the nearest window | focused before: #1 @10,10 684x1000; after scroll+snap: #4 @618,10 684x1000; snap logged: True | PASS |  |
| T48 | new | Equalize heights in a stack | before 439/551 -> after 495/495 | PASS |  |
| T49 | new | Pop out to the left: the window gets its own column left of the stack | popped #1 @10,10 684x1000; neighbour #2 @704,10 684x1000 | PASS |  |
| T50 | new | Float / unfloat: the window leaves the strip (back to its own size) and returns | floating: #1 @104,96 684x592; tiled again: #1 @704,10 684x1000 | PASS |  |
| T51 | new | Keep original height: windows keep the height they opened with, top-aligned | heights 592,592,592; all top-aligned at y=10 | PASS |  |
| P1a | presets | Vim preset: every shortcut registers | hotkeys: 47; failed: 0 | PASS |  |
| P1b | presets | Vim preset: its focus keys work (Ctrl+Alt+L, Ctrl+Alt+H) | #2 @10,10 684x1000 -> #3 @704,10 684x1000 -> #2 @10,10 684x1000 | PASS |  |
| P2a | presets | PaperWM-style preset: every shortcut registers | hotkeys: 47; failed: 0 | PASS |  |
| P2b | presets | PaperWM-style preset: its focus keys work (Ctrl+Alt+., Ctrl+Alt+,) | #1 @10,10 684x1000 -> #2 @704,10 684x1000 -> #1 @10,10 684x1000 | PASS |  |
| R01 | r | Every action has a hotkey that registered | hotkey lines: 47; failed: 0 | PASS |  |
| R02 | r | No hotkey needed Win added (no clash with Windows or other apps) | with Win: 0 | PASS |  |
| R03 | r | Undo has its own hotkey (Ctrl+Alt+U) | undo: Ctrl+Alt+U | PASS |  |
| R04 | r | Bento (Ctrl+Alt+B) puts all 4 windows on screen in a grid | on screen: 4 (#1 @10,10 945x495; #2 @10,515 945x495; #3 @965,10 945x495; #4 @965,515 945x495) | PASS |  |
| R05 | r | Pop out all (Ctrl+Alt+Shift+B) puts every window back side by side, full height | full-height windows: 4 (#1 @10,10 784x1000; #4 @0,1112 784x1000; #3 @1598,10 784x1000; #2 @804,10 784x1000) | PASS |  |
| R06 | r | Undo puts a changed width back | before 784, after cycle 945, after undo 784 | PASS |  |
| R07 | r | Undo un-stacks a stack (all windows full height again) | full-height after undo: 3; #2 @804,10 784x1000; #1 @10,10 784x1000; #3 @1598,10 784x1000 | PASS |  |
| R08 | r | Undo puts a moved window back in its place | order before: Strider test 1,Strider test 2,Strider test 3; after undo: Strider test 1,Strider test 2,Strider test 3 | PASS |  |
| R09 | r | Undo with nothing left to undo is harmless | strider running: True; windows: 3 | PASS |  |
| R10 | r | Maximizing a tiled window hides the focus border | border before: 1, while maximized: 0 | PASS |  |
| R11 | r | Strider leaves the maximized window maximized | maximized: True; #2 @0,0 1920x1020 | PASS |  |
| R12 | r | Restoring it puts it back in its column with the border | #2 @10,10 784x1000; border: 1 | PASS |  |
| R13 | r | Bento with an app that can't get shorter: every window stays visible (no tabs) | stubborn first before bento: True; visible: 3 of 3; stubborn: #3 (min h 800px) @10,10 945x1000; #3 (min h 800px) @10,10 945x1000; #2 @965,515 945x495; #1 @96... | PASS |  |
| R14 | r | Pop out all after that puts all three side by side, full height | full height: 3 | PASS |  |
| S01 | stress | 30 windows: all adopted, Strider responsive | test windows: 30; log: [ 0.05s] 30 windows in 1 strip(s) | PASS |  |
| S02 | stress | 300 rapid focus presses: no crash, the focused window ends up on screen | focused: #9 @704,10 684x1000 | PASS |  |
| S05 | stress | Bento with 30 windows fits them on one screen; pop out all restores the strip | on screen in bento: 30 | PASS |  |
| S06 | stress | Bento / pop out all 20 times in a row: ends side by side, full height | full-height windows: 5 | PASS |  |
| S03 | stress | Windows opening and closing mid-animation: no crash, the 6 originals stay tiled | tiled test windows: 6; focused #6 @10,10 945x1000 | PASS |  |
| S04 | stress | 600 actions: no memory, handle, GDI or USER object leak | MB 19->19.3; handles 200->199; GDI 2->2; USER 21->22 | PASS |  |
| S07 | stress | Quit after the stress run leaves no window off-screen | off-screen: 0 | PASS |  |
| V01 | v2 | Overview opens full-screen with every window of the strip | overview windows: 1 (1920x1080 tool window); logged 6 windows: True | PASS |  |
| V02 | v2 | Overview: Right, Right, Enter opens the third window and closes the overview | first #6 @10,10 784x1000 -> picked #1 @1126,10 784x1000; overview closed: True | PASS |  |
| V03 | v2 | Overview: typing filters ('4') and Enter opens the match | focused after typing 4 + Enter: #4 @1126,10 784x1000 | PASS |  |
| V04 | v2 | Overview: Esc closes it and changes nothing | before #4 @1126,10 784x1000, after #4 @1126,10 784x1000 | PASS |  |
| V05 | v2 | Overview: clicking a tile opens that window | clicked at 300,560 -> focused #6 @10,10 784x1000 | PASS |  |
| V06 | v2 | Overview: the shortcut again closes it | open overview windows: 0 | PASS |  |
| V07 | v2 | Jump search: Ctrl+Alt+Space opens the palette | palette windows: 1; logged: True | PASS |  |
| V08 | v2 | Jump search: typing '3' and Enter jumps to that window | focused #3 @1126,10 784x1000 | PASS |  |
| V09 | v2 | Jump search: Esc closes it and changes nothing | before #3 @1126,10 784x1000, after #3 @1126,10 784x1000 | PASS |  |
| V10 | v2 | Jump search finds a hidden tab and brings it to front | hidden tab #3 @0,1112 784x1000 -> now #3 @1126,10 784x1000 | PASS |  |
| V11 | v2 | Cheat sheet: holding Ctrl+Alt ~1 s shows every shortcut; letting go hides it | while held: 1; after release: 0 | PASS |  |
| V12 | v2 | Cheat sheet: a quick Ctrl+Alt shortcut does not show it | sheet windows after a shortcut: 0 | PASS |  |
| T63 | zones | Ctrl+Alt+Z turns zones on: Priority layout (25% | 50% / 25%), gaps exact, a notice says so / widths 468,945,467; first x=10; notice: 1 | PASS |  |
| T64 | zones | Zone mode: focus right goes to the next zone; move right puts the window in the next zone | focused #1 @10,10 468x1000 -> #2 @488,10 945x1000; after move: #2 @1443,10 467x1000; visible windows 2 (two now share the last zone) | PASS |  |
| T65 | zones | Zone mode: Ctrl+Alt+Down switches between windows sharing a zone | #2 @1443,10 467x1000 -> #3 @1443,10 467x1000 -> #2 @1443,10 467x1000 | PASS |  |
| T66 | zones | Zone mode: a new window goes into the emptiest zone | new window #1 @488,10 945x1000; visible 3 | PASS |  |
| T67 | zones | Ctrl+Alt+Shift+Z cycles the zone layout (Priority -> Main + side, 60% main zone) | main zone #1 @10,10 1136x1000; logged: True | PASS |  |
| T68 | zones | Shift+drag shows the zone picker and snaps the window into the zone under the pointer | picker shown: 1; snapped logged: True; window now #1 @1156,515 754x495 | PASS |  |
| T69 | zones | Drag without Shift: no picker, and the window snaps back to its zone | picker shown: 0; before #1 @1156,515 754x495, after #1 @1156,515 754x495 | PASS |  |
| T70 | zones | Ctrl+Alt+Z again turns zones off and the scrolling strip comes back | logged: True; visible 3; gaps 10,10 | PASS |  |
| T71 | zones | Bento while zones are on: zones end and the bento grid fills one screen | visible 3, edges 10..1910 | PASS |  |

## Round 9.5: reruns after the test-tool timer fix, plus focus mode

Build: debug, + focus mode. Suites run in order, test windows only. **32 passed, 1 failed.**

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| A01 | attention | A window that flashes is marked and Strider says so | flash logged: True; island shown: 1 | PASS |  |
| A02 | attention | Ctrl+Alt+G goes straight to the window asking for attention | foreground 0x751152; flasher 0x751152 | PASS |  |
| A03 | attention | Ctrl+Alt+G with nothing waiting is harmless | still running | PASS |  |
| A04 | attention | Once looked at, the window isn't marked any more | times jumped: 1 | PASS |  |
| T56 | bento2 | Bento cycles Grid -> Focus (big tile) -> Columns, each filling exactly one screen | layouts grid,focus,columns; grid 2 cols edges 10..1910; focus big tile #4 @10,10 1136x1000; columns 4 | PASS |  |
| T57 | bento2 | Center alignment never shifts a bento grid off the screen (the bug in your screenshot) | after bento: 10..1910; after focus moves + Center: 10..1910, 4 windows on screen | PASS |  |
| T58 | bento2 | Bento: a new window joins the grid and it still fits exactly one screen | 5/5 windows on screen, edges 10..1910 | PASS |  |
| T59 | bento2 | Bento: closing a window re-flows the grid to fill the screen again | 4 windows, edges 10..1910 | PASS |  |
| T60 | bento2 | Stubborn app in a stack: the stack switches to tabs automatically and a notice explains why | logged: True; notice shown: 1; tab bar: 1 | PASS |  |
| T61 | bento2 | Tab tear-off: a window shown while the mouse is held is adopted only after release | tiled while held: 3; after release: 4; logged: True | PASS |  |
| T62 | bento2 | Fullscreen window (game/video/F11) is left alone, then tiled again when it exits fullscreen | while fullscreen: #1 @0,0 1920x1080 (left alone logged: True); after: #1 @1226,10 684x1000 (retiled logged: True) | PASS |  |
| F01 | focus | Focus mode centres the window at about 60% width | key Ctrl+Alt+Shift+F; #2 @704,10 684x1000 -> #2 @392,10 1136x1000; centre at 960 | PASS |  |
| F02 | focus | Pressing it again gives the window its own width back | #2 @392,10 1136x1000 -> #2 @392,10 684x1000 (was 684) | PASS |  |
| F03 | focus | CapsLock+/ turns focus mode on and off too | on: 2, off: 2 | PASS |  |
| F04 | focus | Strider keeps running; dim setting untouched after focus mode | running: True | FAIL | Test bug: it matched the startup hotkey list (dim inactive on/off). Now matches only a real dim-on event; passed in round 9.6. |
| T26 | more | Session restore: order, widths and stacks come back after a restart | before quit: Strider test 2@10,10,424x495 Strider test 1@10,515,424x495 Strider test 3@444,10,468x1000 Strider test 4@922,10,424x1000 / after restart: Stride... | PASS |  |
| T27 | more | Recovers after a display change and after resume; saves on lock | recoveries logged: 2; layout unchanged: True; lock handled: True | PASS |  |
| T28 | more | A frozen app never slows Strider down; quit still restores its windows | frozen app responding: False; hotkeys handled in max 18.8 ms over 8 presses; restored 4/4 | PASS |  |
| T29 | more | An app that refuses a size keeps its own width; neighbours re-flow around it | kept own width: True (1084 px); gaps 10,10 | PASS |  |
| T30 | more | Dragging a window's edge resizes it and Strider keeps the new width | width 484 -> 334; gaps 10,10 | PASS |  |
| T31 | more | Dragging a window by its title bar moves it along the strip | rightmost is now #2 @848,10 484x1000 | PASS |  |
| T32 | more | After a crash, --rescue brings every off-screen window back | off-screen before rescue: 2; after: 0 | PASS |  |
| T33 | more | Settings app starts with the window manager inside it | page: Strider settings; tiled test windows: 3 | PASS |  |
| T34 | more | Settings > Look: Dim inactive switch applies live | switch on: 2 overlays (2 dims + border); off: 0 (border only) | PASS |  |
| T35 | more | Settings > Look: Strip indicator switch applies live | off: 0 indicator(s) on move; back on: 1 | PASS |  |
| T36 | more | Settings > General: edited width presets are used by Cycle width | presets 25,33,40,50,66,75; 3x cycle width from 22% (25 -> 33 -> 40) -> 754 px (40% = 754 px) | PASS |  |
| T37 | more | Per-app rule 'open at width 60%' sizes new windows of that app | new window #1 @774,10 1136x1000 (60% = 1136 px) | PASS |  |
| T38 | more | Per-app rule 'fixed spot #1' puts new windows of that app first in the strip | new window #1 @10,10 424x1000; leftmost #1 @10,10 424x1000 | PASS |  |
| T39 | more | Per-app rule 'always float' keeps new windows of that app out of the strip | new window stays where it opened: #1 @72,64 424x592 | PASS |  |
| T40 | more | Automation: 'strider-app --cmd bento' and 'strider://pop-out-all' run in the running copy | 3 windows; after --cmd bento: 2 columns (want 2); after strider:// link: 3 columns; logged 2; second copies exited: True/True | PASS |  |
| T41 | more | Settings > Displays: turning Strider off for a display gives its windows back; on again re-tiles them | off: 0 tiled; on: 3 tiled | PASS |  |
| T42 | more | Closing settings frees WebView2; Strider stays in the tray; launching again reopens settings | WebView2 processes 6 -> 0; still running: True; reopened: True | PASS |  |
| T43 | more | Strider never tiles its own settings window | settings window at 0,0 1920x1020 | PASS |  |

## Round 9.6: focus mode rerun

Build: debug, + focus mode. Suites run in order, test windows only. **4 passed, 0 failed.**

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| F01 | focus | Focus mode centres the window at about 60% width | key Ctrl+Alt+Shift+F; #2 @704,10 684x1000 -> #2 @392,10 1136x1000; centre at 960 | PASS |  |
| F02 | focus | Pressing it again gives the window its own width back | #2 @392,10 1136x1000 -> #2 @392,10 684x1000 (was 684) | PASS |  |
| F03 | focus | CapsLock+/ turns focus mode on and off too | on: 2, off: 2 | PASS |  |
| F04 | focus | Strider keeps running; dim setting untouched after focus mode | running: True; dim turned on: 0 | PASS |  |

## Round 11: every suite + focus mode and the test-tool timer fix

Build: debug. Suites run in order, test windows only. **138 passed, 7 failed.**

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| A01 | attention | A window that flashes is marked and Strider says so | flash logged: True; island shown: 0 | PASS |  |
| A02 | attention | Ctrl+Alt+G goes straight to the window asking for attention | foreground 0xdd10ae; flasher 0xdd10ae | PASS |  |
| A03 | attention | Ctrl+Alt+G with nothing waiting is harmless | still running | PASS |  |
| A04 | attention | Once looked at, the window isn't marked any more | times jumped: 1 | PASS |  |
| T52 | bento | Bento puts all 6 windows in one grid on one screen (3 columns x 2, no scrolling) | on screen 6/6; columns 5; gaps -652,-588,-652,-652; right edge 916 | FAIL | Interference, not a Strider bug: another window took the screen mid-suite (negative gaps show the strip was scrolled by an outside window). Passed in the round 11.1 rerun and in round 12. |
| T53 | bento | Bento: dragging a tile's right edge widens its column; the neighbour shrinks live and the grid still fills one screen | first column 684 -> 684; middle 684 -> during drag 684 -> 684; right edge 916 | FAIL | Interference, not a Strider bug: another window took the screen mid-suite (negative gaps show the strip was scrolled by an outside window). Passed in the round 11.1 rerun and in round 12. |
| T54 | bento | Bento: dragging a tile's bottom edge makes it taller; the tile below shrinks live and the column still fills the screen | top 592 -> 592; below -> during drag -> (bottom at ) | FAIL | Interference, not a Strider bug: another window took the screen mid-suite (negative gaps show the strip was scrolled by an outside window). Passed in the round 11.1 rerun and in round 12. |
| T55 | bento | Pin to the right edge: that tile stays at the right while the rest scrolls | pinned #6 @72,64 684x592 -> after scrolling #6 @72,64 684x592 | FAIL | Interference, not a Strider bug: another window took the screen mid-suite (negative gaps show the strip was scrolled by an outside window). Passed in the round 11.1 rerun and in round 12. |
| T56 | bento2 | Bento cycles Grid -> Focus (big tile) -> Columns, each filling exactly one screen | layouts grid,focus,columns; grid 2 cols edges 10..1910; focus big tile #4 @10,10 1136x1000; columns 4 | PASS |  |
| T57 | bento2 | Center alignment never shifts a bento grid off the screen (the bug in your screenshot) | after bento: 10..1910; after focus moves + Center: 10..1910, 4 windows on screen | PASS |  |
| T58 | bento2 | Bento: a new window joins the grid and it still fits exactly one screen | 5/5 windows on screen, edges 10..1910 | PASS |  |
| T59 | bento2 | Bento: closing a window re-flows the grid to fill the screen again | 4 windows, edges 10..1910 | PASS |  |
| T60 | bento2 | Stubborn app in a stack: the stack switches to tabs automatically and a notice explains why | logged: True; notice shown: 1; tab bar: 1 | PASS |  |
| T61 | bento2 | Tab tear-off: a window shown while the mouse is held is adopted only after release | tiled while held: 3; after release: 4; logged: True | PASS |  |
| T62 | bento2 | Fullscreen window (game/video/F11) is left alone, then tiled again when it exits fullscreen | while fullscreen: #1 @0,0 1920x1080 (left alone logged: True); after: #1 @1226,10 684x1000 (retiled logged: True) | PASS |  |
| C01 | caps | CapsLock+B opens the bento grid | on screen: 4 | PASS |  |
| C02 | caps | CapsLock+B again pops every window back out | full height: 4 | PASS |  |
| C03 | caps | CapsLock+Right focuses the next window | #1 @10,10 784x1000 -> #2 @804,10 784x1000 | PASS |  |
| C04 | caps | CapsLock+D moves the window right | before Strider test 4,Strider test 1,Strider test 2,Strider test 3; after Strider test 1,Strider test 4,Strider test 3,Strider test 2 | PASS |  |
| C05 | caps | CapsLock+R changes the width and CapsLock+U undoes it | width 784 -> 945 -> 784 | PASS |  |
| C06 | caps | Tapping CapsLock alone doesn't switch Caps Lock | caps lock before: False, after: False | PASS |  |
| C07 | caps | Shift+CapsLock still switches Caps Lock | caps lock now: True | PASS |  |
| C08 | caps | Holding CapsLock alone shows the shortcut sheet; letting go hides it | while held: 1; after: 0 | PASS |  |
| C09 | caps | CapsLock+O opens the overview (and closes it again) | overview windows: 1 | PASS |  |
| C10 | caps | CapsLock+Q does nothing (Strider keeps running) | running: True | PASS |  |
| C11 | caps | With the setting off, CapsLock is just Caps Lock again | layer used: False; caps lock switched: True | PASS |  |
| T01 | core | Adopts open windows into the strip, exact 10px gaps (8 DIP @125%) | gaps 10,10,10; #1 @10,10 424x1000 / #2 @444,10 424x1000 / #3 @878,10 424x1000 / #4 @1312,10 424x1000 | PASS |  |
| T02 | core | All 26 actions have a working hotkey | bound 47 (of which 0 needed Win added because Windows/another app owns the Ctrl+Alt combo) | PASS |  |
| T03 | core | Focus left/right moves keyboard focus along the strip | after 4x left: #1 @10,10 424x1000; after right: #2 @444,10 424x1000 | PASS |  |
| T04 | core | Move right swaps the focused column with its neighbour | order Strider test 1,Strider test 2,Strider test 3,Strider test 4 -> Strider test 1,Strider test 3,Strider test 2,Strider test 4 | PASS |  |
| T05 | core | Cycle width forward/backward steps through presets (25%=467px, wraps to 75%=1422px) | forward -> 468 px, backward -> 1423 px | PASS |  |
| T06 | core | Full width toggles 100% (1900px) and back | full 1900 px, back 468 px | PASS |  |
| T07 | core | Center puts the focused window in the middle of the screen | center x = 960 | PASS |  |
| T08 | core | Stack: focused window joins the next column, top to bottom with a 10px gap | #2 @292,10 468x495 / #1 @292,515 468x495 | PASS |  |
| T09 | core | Focus up/down moves between windows in a stack | up: #2 @292,10 468x495; down: #1 @292,515 468x495 | PASS |  |
| T10 | core | Move up in stack reorders windows inside the stack | now top: #1 @292,10 468x495 | PASS |  |
| T11 | core | Taller/shorter change a stacked window's height; the stack still fills the column | heights 495 -> 551 -> 439 | PASS |  |
| T12 | core | Tabs: only the active tab shows, below a clickable tab bar; next tab switches | visible: #1 @292,45 468x965 then #2 @292,45 468x965; tab bar @292,10 468x35 | PASS |  |
| T13 | core | Clicking a tab in the tab bar switches to it | after click: #1 @292,45 468x965 | PASS |  |
| T14 | core | Pop out: the window leaves the stack and gets its own column | 4 columns: #2 @292,10 468x1000 / #1 @770,10 467x1000 / #3 @1247,10 424x1000 / #4 @1681,10 424x1000 | PASS |  |
| T15 | core | Bento stacks windows into a 2-row grid; Pop out all puts every window side by side again | bento: 2 columns of 2+2; pop out all: 4 columns | PASS |  |
| T16 | core | Pinned column sticks to the left edge while focus moves on | pinned at x=10, still x=10 after focus moved | PASS |  |
| T16b | core | Unpinning puts the column back into the scrolling strip | model: [#2 25%] [#1 25%] [#3 424px] [#4 424px] focus Some(1) scroll 0 | PASS |  |
| T17 | core | Focus border hugs the focused window; its hotkey turns it off and on | ring @965,10 424x1000 over #3 @965,10 424x1000; after toggle: 0 ring(s) | PASS |  |
| T18 | core | Dim inactive covers every other window (not the focused one); hotkey turns it off | 3/3 inactive windows dimmed; overlays matching focused window: 1 (ring only); after toggle: 0 | PASS |  |
| T19 | core | Strip indicator appears centred at the bottom after a move, then hides itself | indicator @735,939 450x69; hidden after 1.7s: True | PASS |  |
| T20 | core | Clicking a block in the strip indicator jumps to that window | clicked first block -> focused #2 @10,10 468x1000 | PASS |  |
| T19b | core | Hovering the strip indicator keeps it up (2.5 s; normally hides after 1 s) | indicator after 2.5 s under the pointer: @735,939 450x69 | PASS |  |
| T21 | core | Dragging a block in the strip indicator reorders the strip | dragged first block to last: #2 @10,10 468x1000 is now rightmost: #2 @1356,10 468x1000; logged: True | PASS |  |
| T22 | core | Moves are animated (60 fps, at most 2 late frames per animation) | 23 animations, late frames per animation: max 0 | PASS |  |
| T23 | core | A new window opens right of the focused one and takes focus | focused #3 @488,10 424x1000 -> new #1 @922,10 424x1000 | PASS |  |
| T24 | core | A closed window leaves the strip and the gap closes | gaps 10,10,10; #1 @10,10 468x1000 / #3 @488,10 424x1000 / #4 @922,10 424x1000 / #2 @1356,10 468x1000 | PASS |  |
| T25 | core | Quit puts every window back exactly where it was | 4/4 at original position; exited: True | PASS |  |
| K01 | cursor | Pointer over a stack's tab bar (new build): normal arrow, never busy | arrow x74 | PASS |  |
| K02 | cursor | Clicking a tab to switch (new build): never busy | arrow x74 | PASS |  |
| K03 | cursor | Switching windows 6 times (new build): never busy | arrow x298 | PASS |  |
| K04 | cursor | Pointer over the dot island (new build): normal arrow, never busy | arrow x57 | PASS |  |
| F01 | focus | Focus mode centres the window at about 60% width | key Ctrl+Alt+Shift+F; #3 @704,10 684x1000 -> #3 @392,10 1136x1000; centre at 960 | PASS |  |
| F02 | focus | Pressing it again gives the window its own width back | #3 @392,10 1136x1000 -> #3 @392,10 684x1000 (was 684) | PASS |  |
| F03 | focus | CapsLock+/ turns focus mode on and off too | on: 2, off: 2 | PASS |  |
| F04 | focus | Strider keeps running; dim setting untouched after focus mode | running: True; dim turned on: 0 | PASS |  |
| Y01 | layouts | Saving a layout writes it with every window on screen | file: test-layout.json; windows in it: 4 | PASS |  |
| Y02 | layouts | Applying it puts every window back: order, stack and widths | saved: 1,64,86,62 88,1,118,125 1,1,86,62 207,1,86,125 / changed: -53,1,86,125 34,1,118,125 153,1,86,125 0,139,86,125 / applied: 1,64,86,62 88,1,118,125 1,1,8... | PASS |  |
| Y03 | layouts | Undo after applying goes back to how it was before | before apply: -53,1,86,125 34,1,118,125 153,1,86,125 0,139,86,125 / after undo: -53,1,86,125 34,1,118,125 153,1,86,125 0,139,86,125 | PASS |  |
| Y04 | layouts | Applying with some windows closed places the rest, no crash | placed 2 logged: True | PASS |  |
| Y05 | layouts | Applying a name that doesn't exist is harmless | still running: True | PASS |  |
| Y06 | layouts | Odd names are saved safely inside the layouts folder | files: evil---name.json, test-layout.json | PASS |  |
| L01 | lic | Fresh install: a 14-day trial starts | {"state":"trial","daysLeft":14} | PASS |  |
| L02 | lic | Mid-trial (day 7): 7 days left | {"state":"trial","daysLeft":7} | PASS |  |
| L03 | lic | Day 15: the trial has ended | {"state":"expired"} | PASS |  |
| L04 | lic | Turning the clock back to day 3 doesn't bring the trial back | {"state":"expired"} | PASS |  |
| L05 | lic | Editing license.json by hand ends the trial (signature check) | {"state":"expired"} | PASS |  |
| L06 | lic | Deleting license.json doesn't restart the trial (the registry remembers) | day 2: {"state":"trial","daysLeft":12}; day 15: {"state":"expired"} | PASS |  |
| L07 | lic | An unknown key is turned down with a clear message; the trial is untouched | error: That licence key wasn't recognised. Check it and try again. / {"state":"trial","daysLeft":14} | PASS |  |
| L08 | lic | A key at its activation limit explains how to free a PC | error: This key is already active on its maximum number of PCs. Deactivate it on another PC (Settings → Licence) or contact support. | PASS |  |
| L09 | lic | A valid key activates: licensed, only the last 4 characters shown | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":14} | PASS |  |
| L10 | lic | Offline for 10 days after the last check: still licensed, 4 days of grace left | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":4} | PASS |  |
| L11 | lic | No check for 30 days: the licence needs a check (tiling pauses) | {"state":"checkOverdue","keyHint":"•••• WXYZ"} | PASS |  |
| L12 | lic | Checking online again makes it licensed again | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":14} | PASS |  |
| L13 | lic | Offline check: no crash, still waiting for a check | {"state":"checkOverdue","keyHint":"•••• WXYZ"} | PASS |  |
| L14 | lic | Activating while offline says so plainly | error: Couldn't reach the licence server. Check your internet connection and try again. | PASS |  |
| L15 | lic | Deactivate frees this PC and goes back to the trial clock | {"state":"expired"} | PASS |  |
| L16 | lic | A refunded/disabled key is noticed at the next check (back to the trial clock) | {"state":"trial","daysLeft":12} | PASS |  |
| L17 | lic | Expired at start: Strider starts paused and moves no window | started paused: True; windows unchanged: True | PASS |  |
| L18 | lic | Mid-trial: Strider tiles as normal | log: [ 0.05s] 3 windows in 1 strip(s) | PASS |  |
| T26 | more | Session restore: order, widths and stacks come back after a restart | before quit: Strider test 2@10,10,424x495 Strider test 1@10,515,424x495 Strider test 3@444,10,468x1000 Strider test 4@922,10,424x1000 / after restart: Stride... | PASS |  |
| T27 | more | Recovers after a display change and after resume; saves on lock | recoveries logged: 2; layout unchanged: True; lock handled: True | PASS |  |
| T28 | more | A frozen app never slows Strider down; quit still restores its windows | frozen app responding: False; hotkeys handled in max 26.2 ms over 8 presses; restored 4/4 | PASS |  |
| T29 | more | An app that refuses a size keeps its own width; neighbours re-flow around it | kept own width: False (584 px); gaps -552,-552 | FAIL | Interference, not a Strider bug: another window took the screen mid-suite (negative gaps show the strip was scrolled by an outside window). Passed in the round 11.1 rerun and in round 12. |
| T30 | more | Dragging a window's edge resizes it and Strider keeps the new width | width 484 -> 334; gaps -452 | FAIL | Interference, not a Strider bug: another window took the screen mid-suite (negative gaps show the strip was scrolled by an outside window). Passed in the round 11.1 rerun and in round 12. |
| T31 | more | Dragging a window by its title bar moves it along the strip | rightmost is now #2 @1550,32 484x592 Stop-Process: C:\Users\manik\AppData\Local\Temp\claude\9bf8988c10210c69\e3bcec7c-98ac-4aa7-92fc-2051aba01572\scratchpad\... | PASS |  |
| T44 | new | All 40 actions have a working hotkey (adds jump 1-9, first/last, equalize, float, pop out left) | bound 47 | PASS |  |
| T45 | new | Focus first / last window | first #5 @10,10 684x1000; last #4 @1226,10 684x1000 | PASS |  |
| T46 | new | Jump to window 1-9 | jump 3 -> #2 @1226,10 684x1000 | PASS |  |
| T47 | new | Ctrl+Alt + mouse wheel pans the strip and snaps to the nearest window | focused before: #5 @10,10 684x1000; after scroll+snap: #3 @618,10 684x1000; snap logged: True | PASS |  |
| T48 | new | Equalize heights in a stack | before 439/551 -> after 495/495 | PASS |  |
| T49 | new | Pop out to the left: the window gets its own column left of the stack | popped #5 @10,10 684x1000; neighbour #1 @704,10 684x1000 | PASS |  |
| T50 | new | Float / unfloat: the window leaves the strip (back to its own size) and returns | floating: #5 @40,32 684x592; tiled again: #5 @704,10 684x1000 | PASS |  |
| T51 | new | Keep original height: windows keep the height they opened with, top-aligned | heights 592,592,592; all top-aligned at y=10 | PASS |  |
| P1a | presets | Vim preset: every shortcut registers | hotkeys: 47; failed: 0 | PASS |  |
| P1b | presets | Vim preset: its focus keys work (Ctrl+Alt+L, Ctrl+Alt+H) | #1 @10,10 684x1000 -> #2 @704,10 684x1000 -> #1 @10,10 684x1000 | PASS |  |
| P2a | presets | PaperWM-style preset: every shortcut registers | hotkeys: 47; failed: 0 | PASS |  |
| P2b | presets | PaperWM-style preset: its focus keys work (Ctrl+Alt+., Ctrl+Alt+,) | #2 @10,10 684x1000 -> #1 @704,10 684x1000 -> #2 @10,10 684x1000 | PASS |  |
| R01 | r | Every action has a hotkey that registered | hotkey lines: 47; failed: 0 | PASS |  |
| R02 | r | No hotkey needed Win added (no clash with Windows or other apps) | with Win: 0 | PASS |  |
| R03 | r | Undo has its own hotkey (Ctrl+Alt+U) | undo: Ctrl+Alt+U | PASS |  |
| R04 | r | Bento (Ctrl+Alt+B) puts all 4 windows on screen in a grid | on screen: 4 (#1 @10,10 945x495; #2 @10,515 945x495; #3 @965,10 945x495; #4 @965,515 945x495) | PASS |  |
| R05 | r | Pop out all (Ctrl+Alt+Shift+B) puts every window back side by side, full height | full-height windows: 4 (#1 @10,10 784x1000; #4 @0,1112 784x1000; #3 @1598,10 784x1000; #2 @804,10 784x1000) | PASS |  |
| R06 | r | Undo puts a changed width back | before 784, after cycle 945, after undo 784 | PASS |  |
| R07 | r | Undo un-stacks a stack (all windows full height again) | full-height after undo: 3; #2 @804,10 784x1000; #1 @10,10 784x1000; #3 @1598,10 784x1000 | PASS |  |
| R08 | r | Undo puts a moved window back in its place | order before: Strider test 1,Strider test 2,Strider test 3; after undo: Strider test 1,Strider test 2,Strider test 3 | PASS |  |
| R09 | r | Undo with nothing left to undo is harmless | strider running: True; windows: 3 | PASS |  |
| R10 | r | Maximizing a tiled window hides the focus border | border before: 1, while maximized: 0 | PASS |  |
| R11 | r | Strider leaves the maximized window maximized | maximized: True; #2 @0,0 1920x1020 | PASS |  |
| R12 | r | Restoring it puts it back in its column with the border | #2 @10,10 784x1000; border: 1 | PASS |  |
| R13 | r | Bento with an app that can't get shorter: every window stays visible (no tabs) | stubborn first before bento: True; visible: 3 of 3; stubborn: #3 (min h 800px) @10,10 945x1000; #3 (min h 800px) @10,10 945x1000; #2 @965,515 945x495; #1 @96... | PASS |  |
| R14 | r | Pop out all after that puts all three side by side, full height | full height: 3 | PASS |  |
| S01 | stress | 30 windows: all adopted, Strider responsive | test windows: 30; log: [ 0.06s] 30 windows in 1 strip(s) | PASS |  |
| S02 | stress | 300 rapid focus presses: no crash, the focused window ends up on screen | focused: #2 @1226,10 684x1000 | PASS |  |
| S05 | stress | Bento with 30 windows fits them on one screen; pop out all restores the strip | on screen in bento: 30 | PASS |  |
| S06 | stress | Bento / pop out all 20 times in a row: ends side by side, full height | full-height windows: 5 | PASS |  |
| S03 | stress | Windows opening and closing mid-animation: no crash, the 6 originals stay tiled | tiled test windows: 6; focused #6 @10,10 945x1000 | PASS |  |
| S04 | stress | 600 actions: no memory, handle, GDI or USER object leak | MB 20.2->20.6; handles 200->199; GDI 2->2; USER 21->22 | PASS |  |
| S07 | stress | Quit after the stress run leaves no window off-screen | off-screen: 0 | PASS |  |
| V01 | v2 | Overview opens full-screen with every window of the strip | overview windows: 1 (1920x1080 tool window); logged 6 windows: True | PASS |  |
| V02 | v2 | Overview: Right, Right, Enter opens the third window and closes the overview | first #6 @10,10 784x1000 -> picked #4 @1126,10 784x1000; overview closed: True | PASS |  |
| V03 | v2 | Overview: typing filters ('4') and Enter opens the match | focused after typing 4 + Enter: #4 @1126,10 784x1000 | PASS |  |
| V04 | v2 | Overview: Esc closes it and changes nothing | before #4 @1126,10 784x1000, after #4 @1126,10 784x1000 | PASS |  |
| V05 | v2 | Overview: clicking a tile opens that window | clicked at 300,560 -> focused #6 @10,10 784x1000 | PASS |  |
| V06 | v2 | Overview: the shortcut again closes it | open overview windows: 0 | PASS |  |
| V07 | v2 | Jump search: Ctrl+Alt+Space opens the palette | palette windows: 1; logged: True | PASS |  |
| V08 | v2 | Jump search: typing '3' and Enter jumps to that window | focused #3 @1126,10 784x1000 | PASS |  |
| V09 | v2 | Jump search: Esc closes it and changes nothing | before #3 @1126,10 784x1000, after #3 @1126,10 784x1000 | PASS |  |
| V10 | v2 | Jump search finds a hidden tab and brings it to front | hidden tab #3 @0,1112 784x1000 -> now #3 @1126,10 784x1000 | PASS |  |
| V11 | v2 | Cheat sheet: holding Ctrl+Alt ~1 s shows every shortcut; letting go hides it | while held: 1; after release: 0 | PASS |  |
| V12 | v2 | Cheat sheet: a quick Ctrl+Alt shortcut does not show it | sheet windows after a shortcut: 0 | PASS |  |
| T63 | zones | Ctrl+Alt+Z turns zones on: Priority layout (25% | 50% / 25%), gaps exact, a notice says so / widths 468,945,467; first x=10; notice: 0 | FAIL | Same interference (the notice was hidden behind the outside window). Passed in round 11.1 and round 12. |
| T64 | zones | Zone mode: focus right goes to the next zone; move right puts the window in the next zone | focused #1 @10,10 468x1000 -> #2 @488,10 945x1000; after move: #2 @1443,10 467x1000; visible windows 2 (two now share the last zone) | PASS |  |
| T65 | zones | Zone mode: Ctrl+Alt+Down switches between windows sharing a zone | #2 @1443,10 467x1000 -> #3 @1443,10 467x1000 -> #2 @1443,10 467x1000 | PASS |  |
| T66 | zones | Zone mode: a new window goes into the emptiest zone | new window #1 @488,10 945x1000; visible 3 | PASS |  |
| T67 | zones | Ctrl+Alt+Shift+Z cycles the zone layout (Priority -> Main + side, 60% main zone) | main zone #1 @10,10 1136x1000; logged: True | PASS |  |
| T68 | zones | Shift+drag shows the zone picker and snaps the window into the zone under the pointer | picker shown: 1; snapped logged: True; window now #1 @1156,515 754x495 | PASS |  |
| T69 | zones | Drag without Shift: no picker, and the window snaps back to its zone | picker shown: 0; before #1 @1156,515 754x495, after #1 @1156,515 754x495 | PASS |  |
| T70 | zones | Ctrl+Alt+Z again turns zones off and the scrolling strip comes back | logged: True; visible 3; gaps 10,10 | PASS |  |
| T71 | zones | Bento while zones are on: zones end and the bento grid fills one screen | visible 3, edges 10..1910 | PASS |  |

## Round 11.1: rerun of the three suites round 11 failed, with nothing else on screen

Build: debug. Suites run in order, test windows only. **31 passed, 0 failed.**

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| T52 | bento | Bento puts all 6 windows in one grid on one screen (3 columns x 2, no scrolling) | on screen 6/6; columns 3; gaps 10,10; right edge 1910 | PASS |  |
| T53 | bento | Bento: dragging a tile's right edge widens its column; the neighbour shrinks live and the grid still fills one screen | first column 627 -> 827; middle 626 -> during drag 426 -> 426; right edge 1910 | PASS |  |
| T54 | bento | Bento: dragging a tile's bottom edge makes it taller; the tile below shrinks live and the column still fills the screen | top 495 -> 648; below 495 -> during drag 342 -> 342 (bottom at 1010) | PASS |  |
| T55 | bento | Pin to the right edge: that tile stays at the right while the rest scrolls | pinned #1 @1226,10 684x1000 -> after scrolling #1 @1226,10 684x1000 | PASS |  |
| T26 | more | Session restore: order, widths and stacks come back after a restart | before quit: Strider test 2@10,10,424x495 Strider test 1@10,515,424x495 Strider test 3@444,10,468x1000 Strider test 4@922,10,424x1000 / after restart: Stride... | PASS |  |
| T27 | more | Recovers after a display change and after resume; saves on lock | recoveries logged: 2; layout unchanged: True; lock handled: True | PASS |  |
| T28 | more | A frozen app never slows Strider down; quit still restores its windows | frozen app responding: False; hotkeys handled in max 15.7 ms over 8 presses; restored 4/4 | PASS |  |
| T29 | more | An app that refuses a size keeps its own width; neighbours re-flow around it | kept own width: True (1084 px); gaps 10,10 | PASS |  |
| T30 | more | Dragging a window's edge resizes it and Strider keeps the new width | width 484 -> 334; gaps 10,10 | PASS |  |
| T31 | more | Dragging a window by its title bar moves it along the strip | rightmost is now #2 @848,10 484x1000 | PASS |  |
| T32 | more | After a crash, --rescue brings every off-screen window back | off-screen before rescue: 2; after: 0 | PASS |  |
| T33 | more | Settings app starts with the window manager inside it | page: Strider settings; tiled test windows: 3 | PASS |  |
| T34 | more | Settings > Look: Dim inactive switch applies live | switch on: 2 overlays (2 dims + border); off: 0 (border only) | PASS |  |
| T35 | more | Settings > Look: Strip indicator switch applies live | off: 0 indicator(s) on move; back on: 1 | PASS |  |
| T36 | more | Settings > General: edited width presets are used by Cycle width | presets 25,33,40,50,66,75; 3x cycle width from 22% (25 -> 33 -> 40) -> 754 px (40% = 754 px) | PASS |  |
| T37 | more | Per-app rule 'open at width 60%' sizes new windows of that app | new window #1 @774,10 1136x1000 (60% = 1136 px) | PASS |  |
| T38 | more | Per-app rule 'fixed spot #1' puts new windows of that app first in the strip | new window #1 @10,10 424x1000; leftmost #1 @10,10 424x1000 | PASS |  |
| T39 | more | Per-app rule 'always float' keeps new windows of that app out of the strip | new window stays where it opened: #1 @72,64 424x592 | PASS |  |
| T40 | more | Automation: 'strider-app --cmd bento' and 'strider://pop-out-all' run in the running copy | 3 windows; after --cmd bento: 2 columns (want 2); after strider:// link: 3 columns; logged 2; second copies exited: True/True | PASS |  |
| T41 | more | Settings > Displays: turning Strider off for a display gives its windows back; on again re-tiles them | off: 0 tiled; on: 3 tiled | PASS |  |
| T42 | more | Closing settings frees WebView2; Strider stays in the tray; launching again reopens settings | WebView2 processes 6 -> 0; still running: True; reopened: True | PASS |  |
| T43 | more | Strider never tiles its own settings window | settings window at 0,0 1920x1020 | PASS |  |
| T63 | zones | Ctrl+Alt+Z turns zones on: Priority layout (25% | 50% / 25%), gaps exact, a notice says so / widths 468,945,467; first x=10; notice: 1 | PASS |  |
| T64 | zones | Zone mode: focus right goes to the next zone; move right puts the window in the next zone | focused #1 @10,10 468x1000 -> #2 @488,10 945x1000; after move: #2 @1443,10 467x1000; visible windows 2 (two now share the last zone) | PASS |  |
| T65 | zones | Zone mode: Ctrl+Alt+Down switches between windows sharing a zone | #2 @1443,10 467x1000 -> #3 @1443,10 467x1000 -> #2 @1443,10 467x1000 | PASS |  |
| T66 | zones | Zone mode: a new window goes into the emptiest zone | new window #1 @488,10 945x1000; visible 3 | PASS |  |
| T67 | zones | Ctrl+Alt+Shift+Z cycles the zone layout (Priority -> Main + side, 60% main zone) | main zone #1 @10,10 1136x1000; logged: True | PASS |  |
| T68 | zones | Shift+drag shows the zone picker and snaps the window into the zone under the pointer | picker shown: 1; snapped logged: True; window now #1 @1156,515 754x495 | PASS |  |
| T69 | zones | Drag without Shift: no picker, and the window snaps back to its zone | picker shown: 0; before #1 @1156,515 754x495, after #1 @1156,515 754x495 | PASS |  |
| T70 | zones | Ctrl+Alt+Z again turns zones off and the scrolling strip comes back | logged: True; visible 3; gaps 10,10 | PASS |  |
| T71 | zones | Bento while zones are on: zones end and the bento grid fills one screen | visible 3, edges 10..1910 | PASS |  |

## Round 12: every suite on the RELEASE binaries the installer ships (final)

Build: release. Suites run in order, test windows only. **139 passed, 0 failed.** The licence suite isn't in this round: its clock and key tests need the debug-only test hooks, so it ran on debug (round 11: all passed).

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| A01 | attention | A window that flashes is marked and Strider says so | flash logged: True; island shown: 0 | PASS |  |
| A02 | attention | Ctrl+Alt+G goes straight to the window asking for attention | foreground 0xf010ae; flasher 0xf010ae | PASS |  |
| A03 | attention | Ctrl+Alt+G with nothing waiting is harmless | still running | PASS |  |
| A04 | attention | Once looked at, the window isn't marked any more | times jumped: 1 | PASS |  |
| T52 | bento | Bento puts all 6 windows in one grid on one screen (3 columns x 2, no scrolling) | on screen 6/6; columns 3; gaps 10,10; right edge 1910 | PASS |  |
| T53 | bento | Bento: dragging a tile's right edge widens its column; the neighbour shrinks live and the grid still fills one screen | first column 627 -> 827; middle 626 -> during drag 426 -> 426; right edge 1910 | PASS |  |
| T54 | bento | Bento: dragging a tile's bottom edge makes it taller; the tile below shrinks live and the column still fills the screen | top 495 -> 648; below 495 -> during drag 342 -> 342 (bottom at 1010) | PASS |  |
| T55 | bento | Pin to the right edge: that tile stays at the right while the rest scrolls | pinned #4 @1226,10 684x1000 -> after scrolling #4 @1226,10 684x1000 | PASS |  |
| T56 | bento2 | Bento cycles Grid -> Focus (big tile) -> Columns, each filling exactly one screen | layouts grid,focus,columns; grid 2 cols edges 10..1910; focus big tile #4 @10,10 1136x1000; columns 4 | PASS |  |
| T57 | bento2 | Center alignment never shifts a bento grid off the screen (the bug in your screenshot) | after bento: 10..1910; after focus moves + Center: 10..1910, 4 windows on screen | PASS |  |
| T58 | bento2 | Bento: a new window joins the grid and it still fits exactly one screen | 5/5 windows on screen, edges 10..1910 | PASS |  |
| T59 | bento2 | Bento: closing a window re-flows the grid to fill the screen again | 4 windows, edges 10..1910 | PASS |  |
| T60 | bento2 | Stubborn app in a stack: the stack switches to tabs automatically and a notice explains why | logged: True; notice shown: 1; tab bar: 1 | PASS |  |
| T61 | bento2 | Tab tear-off: a window shown while the mouse is held is adopted only after release | tiled while held: 3; after release: 4; logged: True | PASS |  |
| T62 | bento2 | Fullscreen window (game/video/F11) is left alone, then tiled again when it exits fullscreen | while fullscreen: #1 @0,0 1920x1080 (left alone logged: True); after: #1 @10,10 684x1000 (retiled logged: True) | PASS |  |
| C01 | caps | CapsLock+B opens the bento grid | on screen: 4 | PASS |  |
| C02 | caps | CapsLock+B again pops every window back out | full height: 4 | PASS |  |
| C03 | caps | CapsLock+Right focuses the next window | #4 @10,10 784x1000 -> #1 @804,10 784x1000 | PASS |  |
| C04 | caps | CapsLock+D moves the window right | before Strider test 3,Strider test 4,Strider test 1,Strider test 2; after Strider test 4,Strider test 3,Strider test 2,Strider test 1 | PASS |  |
| C05 | caps | CapsLock+R changes the width and CapsLock+U undoes it | width 784 -> 945 -> 784 | PASS |  |
| C06 | caps | Tapping CapsLock alone doesn't switch Caps Lock | caps lock before: False, after: False | PASS |  |
| C07 | caps | Shift+CapsLock still switches Caps Lock | caps lock now: True | PASS |  |
| C08 | caps | Holding CapsLock alone shows the shortcut sheet; letting go hides it | while held: 1; after: 0 | PASS |  |
| C09 | caps | CapsLock+O opens the overview (and closes it again) | overview windows: 1 | PASS |  |
| C10 | caps | CapsLock+Q does nothing (Strider keeps running) | running: True | PASS |  |
| C11 | caps | With the setting off, CapsLock is just Caps Lock again | layer used: False; caps lock switched: True | PASS |  |
| T01 | core | Adopts open windows into the strip, exact 10px gaps (8 DIP @125%) | gaps 10,10,10; #4 @10,10 424x1000 / #1 @444,10 424x1000 / #2 @878,10 424x1000 / #3 @1312,10 424x1000 | PASS |  |
| T02 | core | All 26 actions have a working hotkey | bound 47 (of which 0 needed Win added because Windows/another app owns the Ctrl+Alt combo) | PASS |  |
| T03 | core | Focus left/right moves keyboard focus along the strip | after 4x left: #4 @10,10 424x1000; after right: #1 @444,10 424x1000 | PASS |  |
| T04 | core | Move right swaps the focused column with its neighbour | order Strider test 4,Strider test 1,Strider test 2,Strider test 3 -> Strider test 4,Strider test 2,Strider test 1,Strider test 3 | PASS |  |
| T05 | core | Cycle width forward/backward steps through presets (25%=467px, wraps to 75%=1422px) | forward -> 468 px, backward -> 1423 px | PASS |  |
| T06 | core | Full width toggles 100% (1900px) and back | full 1900 px, back 468 px | PASS |  |
| T07 | core | Center puts the focused window in the middle of the screen | center x = 960 | PASS |  |
| T08 | core | Stack: focused window joins the next column, top to bottom with a 10px gap | #1 @292,10 468x495 / #4 @292,515 468x495 | PASS |  |
| T09 | core | Focus up/down moves between windows in a stack | up: #1 @292,10 468x495; down: #4 @292,515 468x495 | PASS |  |
| T10 | core | Move up in stack reorders windows inside the stack | now top: #4 @292,10 468x495 | PASS |  |
| T11 | core | Taller/shorter change a stacked window's height; the stack still fills the column | heights 495 -> 551 -> 439 | PASS |  |
| T12 | core | Tabs: only the active tab shows, below a clickable tab bar; next tab switches | visible: #4 @292,45 468x965 then #1 @292,45 468x965; tab bar @292,10 468x35 | PASS |  |
| T13 | core | Clicking a tab in the tab bar switches to it | after click: #4 @292,45 468x965 | PASS |  |
| T14 | core | Pop out: the window leaves the stack and gets its own column | 4 columns: #1 @292,10 468x1000 / #4 @770,10 467x1000 / #2 @1247,10 424x1000 / #3 @1681,10 424x1000 | PASS |  |
| T15 | core | Bento stacks windows into a 2-row grid; Pop out all puts every window side by side again | bento: 2 columns of 2+2; pop out all: 4 columns | PASS |  |
| T16 | core | Pinned column sticks to the left edge while focus moves on | pinned at x=10, still x=10 after focus moved | PASS |  |
| T16b | core | Unpinning puts the column back into the scrolling strip | model: [#1 25%] [#4 25%] [#2 424px] [#3 424px] focus Some(1) scroll 0 | PASS |  |
| T17 | core | Focus border hugs the focused window; its hotkey turns it off and on | ring @965,10 424x1000 over #2 @965,10 424x1000; after toggle: 0 ring(s) | PASS |  |
| T18 | core | Dim inactive covers every other window (not the focused one); hotkey turns it off | 3/3 inactive windows dimmed; overlays matching focused window: 1 (ring only); after toggle: 0 | PASS |  |
| T19 | core | Strip indicator appears centred at the bottom after a move, then hides itself | indicator @735,939 450x69; hidden after 1.7s: True | PASS |  |
| T20 | core | Clicking a block in the strip indicator jumps to that window | clicked first block -> focused #1 @10,10 468x1000 | PASS |  |
| T19b | core | Hovering the strip indicator keeps it up (2.5 s; normally hides after 1 s) | indicator after 2.5 s under the pointer: @735,939 450x69 | PASS |  |
| T21 | core | Dragging a block in the strip indicator reorders the strip | dragged first block to last: #1 @10,10 468x1000 is now rightmost: #1 @1356,10 468x1000; logged: True | PASS |  |
| T22 | core | Moves are animated (60 fps, at most 2 late frames per animation) | 23 animations, late frames per animation: max 1 | PASS |  |
| T23 | core | A new window opens right of the focused one and takes focus | focused #2 @488,10 424x1000 -> new #1 @922,10 424x1000 | PASS |  |
| T24 | core | A closed window leaves the strip and the gap closes | gaps 10,10,10; #4 @10,10 468x1000 / #2 @488,10 424x1000 / #3 @922,10 424x1000 / #1 @1356,10 468x1000 | PASS |  |
| T25 | core | Quit puts every window back exactly where it was | 4/4 at original position; exited: True | PASS |  |
| K01 | cursor | Pointer over a stack's tab bar (new build): normal arrow, never busy | arrow x74 | PASS |  |
| K02 | cursor | Clicking a tab to switch (new build): never busy | arrow x75 | PASS |  |
| K03 | cursor | Switching windows 6 times (new build): never busy | arrow x295 | PASS |  |
| K04 | cursor | Pointer over the dot island (new build): normal arrow, never busy | arrow x54 | PASS |  |
| F01 | focus | Focus mode centres the window at about 60% width | key Ctrl+Alt+Shift+F; #1 @704,10 684x1000 -> #1 @392,10 1136x1000; centre at 960 | PASS |  |
| F02 | focus | Pressing it again gives the window its own width back | #1 @392,10 1136x1000 -> #1 @392,10 684x1000 (was 684) | PASS |  |
| F03 | focus | CapsLock+/ turns focus mode on and off too | on: 2, off: 2 | PASS |  |
| F04 | focus | Strider keeps running; dim setting untouched after focus mode | running: True; dim turned on: 0 | PASS |  |
| Y01 | layouts | Saving a layout writes it with every window on screen | file: test-layout.json; windows in it: 4 | PASS |  |
| Y02 | layouts | Applying it puts every window back: order, stack and widths | saved: 88,1,118,125 1,64,86,62 207,1,86,125 1,1,86,62 / changed: 34,1,118,125 -53,1,86,125 0,139,86,125 153,1,86,125 / applied: 88,1,118,125 1,64,86,62 207,1... | PASS |  |
| Y03 | layouts | Undo after applying goes back to how it was before | before apply: 34,1,118,125 -53,1,86,125 0,139,86,125 153,1,86,125 / after undo: 34,1,118,125 -53,1,86,125 0,139,86,125 153,1,86,125 | PASS |  |
| Y04 | layouts | Applying with some windows closed places the rest, no crash | placed 2 logged: True | PASS |  |
| Y05 | layouts | Applying a name that doesn't exist is harmless | still running: True | PASS |  |
| Y06 | layouts | Odd names are saved safely inside the layouts folder | files: evil---name.json, test-layout.json | PASS |  |
| T26 | more | Session restore: order, widths and stacks come back after a restart | before quit: Strider test 1@10,10,424x495 Strider test 4@10,515,424x495 Strider test 2@444,10,468x1000 Strider test 3@922,10,424x1000 / after restart: Stride... | PASS |  |
| T27 | more | Recovers after a display change and after resume; saves on lock | recoveries logged: 2; layout unchanged: True; lock handled: True | PASS |  |
| T28 | more | A frozen app never slows Strider down; quit still restores its windows | frozen app responding: False; hotkeys handled in max 15.5 ms over 8 presses; restored 4/4 | PASS |  |
| T29 | more | An app that refuses a size keeps its own width; neighbours re-flow around it | kept own width: True (1084 px); gaps 10,10 | PASS |  |
| T30 | more | Dragging a window's edge resizes it and Strider keeps the new width | width 484 -> 334; gaps 10,10 | PASS |  |
| T31 | more | Dragging a window by its title bar moves it along the strip | rightmost is now #2 @848,10 484x1000 | PASS |  |
| T32 | more | After a crash, --rescue brings every off-screen window back | off-screen before rescue: 2; after: 0 | PASS |  |
| T33 | more | Settings app starts with the window manager inside it | page: Strider settings; tiled test windows: 3 | PASS |  |
| T34 | more | Settings > Look: Dim inactive switch applies live | switch on: 2 overlays (2 dims + border); off: 0 (border only) | PASS |  |
| T35 | more | Settings > Look: Strip indicator switch applies live | off: 0 indicator(s) on move; back on: 1 | PASS |  |
| T36 | more | Settings > General: edited width presets are used by Cycle width | presets 25,33,40,50,66,75; 3x cycle width from 22% (25 -> 33 -> 40) -> 754 px (40% = 754 px) | PASS |  |
| T37 | more | Per-app rule 'open at width 60%' sizes new windows of that app | new window #1 @774,10 1136x1000 (60% = 1136 px) | PASS |  |
| T38 | more | Per-app rule 'fixed spot #1' puts new windows of that app first in the strip | new window #1 @10,10 424x1000; leftmost #1 @10,10 424x1000 | PASS |  |
| T39 | more | Per-app rule 'always float' keeps new windows of that app out of the strip | new window stays where it opened: #1 @72,64 424x592 | PASS |  |
| T40 | more | Automation: 'strider-app --cmd bento' and 'strider://pop-out-all' run in the running copy | 3 windows; after --cmd bento: 2 columns (want 2); after strider:// link: 3 columns; logged 2; second copies exited: True/True | PASS |  |
| T41 | more | Settings > Displays: turning Strider off for a display gives its windows back; on again re-tiles them | off: 0 tiled; on: 3 tiled | PASS |  |
| T42 | more | Closing settings frees WebView2; Strider stays in the tray; launching again reopens settings | WebView2 processes 6 -> 0; still running: True; reopened: True | PASS |  |
| T43 | more | Strider never tiles its own settings window | settings window at 0,0 1920x1020 | PASS |  |
| T44 | new | All 40 actions have a working hotkey (adds jump 1-9, first/last, equalize, float, pop out left) | bound 47 | PASS |  |
| T45 | new | Focus first / last window | first #4 @10,10 684x1000; last #2 @1226,10 684x1000 | PASS |  |
| T46 | new | Jump to window 1-9 | jump 3 -> #5 @1226,10 684x1000 | PASS |  |
| T47 | new | Ctrl+Alt + mouse wheel pans the strip and snaps to the nearest window | focused before: #4 @10,10 684x1000; after scroll+snap: #1 @618,10 684x1000; snap logged: True | PASS |  |
| T48 | new | Equalize heights in a stack | before 439/551 -> after 495/495 | PASS |  |
| T49 | new | Pop out to the left: the window gets its own column left of the stack | popped #4 @10,10 684x1000; neighbour #3 @704,10 684x1000 | PASS |  |
| T50 | new | Float / unfloat: the window leaves the strip (back to its own size) and returns | floating: #4 @40,32 684x592; tiled again: #4 @704,10 684x1000 | PASS |  |
| T51 | new | Keep original height: windows keep the height they opened with, top-aligned | heights 592,592,592; all top-aligned at y=10 | PASS |  |
| P1a | presets | Vim preset: every shortcut registers | hotkeys: 47; failed: 0 | PASS |  |
| P1b | presets | Vim preset: its focus keys work (Ctrl+Alt+L, Ctrl+Alt+H) | #1 @10,10 684x1000 -> #2 @704,10 684x1000 -> #1 @10,10 684x1000 | PASS |  |
| P2a | presets | PaperWM-style preset: every shortcut registers | hotkeys: 47; failed: 0 | PASS |  |
| P2b | presets | PaperWM-style preset: its focus keys work (Ctrl+Alt+., Ctrl+Alt+,) | #2 @10,10 684x1000 -> #1 @704,10 684x1000 -> #2 @10,10 684x1000 | PASS |  |
| R01 | r | Every action has a hotkey that registered | hotkey lines: 47; failed: 0 | PASS |  |
| R02 | r | No hotkey needed Win added (no clash with Windows or other apps) | with Win: 0 | PASS |  |
| R03 | r | Undo has its own hotkey (Ctrl+Alt+U) | undo: Ctrl+Alt+U | PASS |  |
| R04 | r | Bento (Ctrl+Alt+B) puts all 4 windows on screen in a grid | on screen: 4 (#2 @10,10 945x495; #1 @10,515 945x495; #3 @965,10 945x495; #4 @965,515 945x495) | PASS |  |
| R05 | r | Pop out all (Ctrl+Alt+Shift+B) puts every window back side by side, full height | full-height windows: 4 (#2 @10,10 784x1000; #4 @0,1112 784x1000; #3 @1598,10 784x1000; #1 @804,10 784x1000) | PASS |  |
| R06 | r | Undo puts a changed width back | before 784, after cycle 945, after undo 784 | PASS |  |
| R07 | r | Undo un-stacks a stack (all windows full height again) | full-height after undo: 3; #1 @804,10 784x1000; #3 @10,10 784x1000; #2 @1598,10 784x1000 | PASS |  |
| R08 | r | Undo puts a moved window back in its place | order before: Strider test 3,Strider test 1,Strider test 2; after undo: Strider test 3,Strider test 1,Strider test 2 | PASS |  |
| R09 | r | Undo with nothing left to undo is harmless | strider running: True; windows: 3 | PASS |  |
| R10 | r | Maximizing a tiled window hides the focus border | border before: 1, while maximized: 0 | PASS |  |
| R11 | r | Strider leaves the maximized window maximized | maximized: True; #1 @0,0 1920x1020 | PASS |  |
| R12 | r | Restoring it puts it back in its column with the border | #1 @10,10 784x1000; border: 1 | PASS |  |
| R13 | r | Bento with an app that can't get shorter: every window stays visible (no tabs) | stubborn first before bento: True; visible: 3 of 3; stubborn: #3 (min h 800px) @10,10 945x1000; #3 (min h 800px) @10,10 945x1000; #2 @965,10 945x495; #1 @965... | PASS |  |
| R14 | r | Pop out all after that puts all three side by side, full height | full height: 3 | PASS |  |
| S01 | stress | 30 windows: all adopted, Strider responsive | test windows: 30; log: [ 0.05s] 30 windows in 1 strip(s) | PASS |  |
| S02 | stress | 300 rapid focus presses: no crash, the focused window ends up on screen | focused: #2 @1226,10 684x1000 | PASS |  |
| S05 | stress | Bento with 30 windows fits them on one screen; pop out all restores the strip | on screen in bento: 30 | PASS |  |
| S06 | stress | Bento / pop out all 20 times in a row: ends side by side, full height | full-height windows: 5 | PASS |  |
| S03 | stress | Windows opening and closing mid-animation: no crash, the 6 originals stay tiled | tiled test windows: 6; focused #6 @10,10 945x1000 | PASS |  |
| S04 | stress | 600 actions: no memory, handle, GDI or USER object leak | MB 19->19.2; handles 200->200; GDI 2->2; USER 21->22 | PASS |  |
| S07 | stress | Quit after the stress run leaves no window off-screen | off-screen: 0 | PASS |  |
| V01 | v2 | Overview opens full-screen with every window of the strip | overview windows: 1 (1920x1080 tool window); logged 6 windows: True | PASS |  |
| V02 | v2 | Overview: Right, Right, Enter opens the third window and closes the overview | first #2 @10,10 784x1000 -> picked #4 @1126,10 784x1000; overview closed: True | PASS |  |
| V03 | v2 | Overview: typing filters ('4') and Enter opens the match | focused after typing 4 + Enter: #4 @1126,10 784x1000 | PASS |  |
| V04 | v2 | Overview: Esc closes it and changes nothing | before #4 @1126,10 784x1000, after #4 @1126,10 784x1000 | PASS |  |
| V05 | v2 | Overview: clicking a tile opens that window | clicked at 300,560 -> focused #2 @10,10 784x1000 | PASS |  |
| V06 | v2 | Overview: the shortcut again closes it | open overview windows: 0 | PASS |  |
| V07 | v2 | Jump search: Ctrl+Alt+Space opens the palette | palette windows: 1; logged: True | PASS |  |
| V08 | v2 | Jump search: typing '3' and Enter jumps to that window | focused #3 @804,10 784x1000 | PASS |  |
| V09 | v2 | Jump search: Esc closes it and changes nothing | before #3 @804,10 784x1000, after #3 @804,10 784x1000 | PASS |  |
| V10 | v2 | Jump search finds a hidden tab and brings it to front | hidden tab #3 @0,1112 784x965 -> now #3 @10,45 784x965 | PASS |  |
| V11 | v2 | Cheat sheet: holding Ctrl+Alt ~1 s shows every shortcut; letting go hides it | while held: 1; after release: 0 | PASS |  |
| V12 | v2 | Cheat sheet: a quick Ctrl+Alt shortcut does not show it | sheet windows after a shortcut: 0 | PASS |  |
| T63 | zones | Ctrl+Alt+Z turns zones on: Priority layout (25% | 50% / 25%), gaps exact, a notice says so / widths 468,945,467; first x=10; notice: 1 | PASS |  |
| T64 | zones | Zone mode: focus right goes to the next zone; move right puts the window in the next zone | focused #2 @10,10 468x1000 -> #3 @488,10 945x1000; after move: #3 @1443,10 467x1000; visible windows 2 (two now share the last zone) | PASS |  |
| T65 | zones | Zone mode: Ctrl+Alt+Down switches between windows sharing a zone | #3 @1443,10 467x1000 -> #1 @1443,10 467x1000 -> #3 @1443,10 467x1000 | PASS |  |
| T66 | zones | Zone mode: a new window goes into the emptiest zone | new window #1 @488,10 945x1000; visible 3 | PASS |  |
| T67 | zones | Ctrl+Alt+Shift+Z cycles the zone layout (Priority -> Main + side, 60% main zone) | main zone #2 @10,10 1136x1000; logged: True | PASS |  |
| T68 | zones | Shift+drag shows the zone picker and snaps the window into the zone under the pointer | picker shown: 1; snapped logged: True; window now #2 @1156,515 754x495 | PASS |  |
| T69 | zones | Drag without Shift: no picker, and the window snaps back to its zone | picker shown: 0; before #2 @1156,515 754x495, after #2 @1156,515 754x495 | PASS |  |
| T70 | zones | Ctrl+Alt+Z again turns zones off and the scrolling strip comes back | logged: True; visible 3; gaps 10,10 | PASS |  |
| T71 | zones | Bento while zones are on: zones end and the bento grid fills one screen | visible 3, edges 10..1910 | PASS |  |

## Final live test: installed 2.0.0 on the owner's own windows

The installer (Strider_2.0.0_x64-setup.exe) was run over the owner's copy, then the same keys a person presses were sent with the owner's real windows open (2 windows: Chrome and the Claude app). Screenshots were kept private; only the results are here. **11 passed, 0 failed.**

| Id | Check | Actual | Result |
|---|---|---|---|
| LIVE01 | Ctrl+Alt+B: bento puts every real window on one screen | 2 of 2 windows on screen | PASS |
| LIVE02 | Ctrl+Alt+Shift+B: pop out all puts them side by side, full height | 2 of 2 full height | PASS |
| LIVE03 | CapsLock+B: bento grid | 2 of 2 on screen | PASS |
| LIVE04 | CapsLock+B again: pop out all | 2 of 2 full height | PASS |
| LIVE05 | CapsLock+Right / Left: focus moves to the neighbouring window | used Right; foreground changed: True | PASS |
| LIVE06 | CapsLock+R: cycle width | chrome.exe: 942 -> 1260 px | PASS |
| LIVE07 | CapsLock+U: undo puts the width back | 1260 -> 942 px (was 942) | PASS |
| LIVE08 | Ctrl+Alt+O: overview of every real window, and closes again | open: 1, after closing: 0 | PASS |
| LIVE09 | Maximizing a real window: no stale focus border on top of it | border overlays: 0; chrome.exe maximized: True | PASS |
| LIVE10 | Restoring it puts it back in its column | chrome.exe: 942x996 | PASS |
| LIVE11 | Switching windows 6 times: the cursor never turns into the busy / spinning cursor | 220 samples; busy cursor seen: 0 | PASS |

## Performance (release build)

Six test windows tiled, 1920x1080 at 60 Hz, 8 cores: idle CPU 0 % over 60 s; 0.8 % of the PC during 60 animated moves; 19 MB working set (2.3 MB private); 456 frames over 40 animations, 0 late. 144 Hz not measured.

## Round 13: 2.0.1 clean-up, every suite on RELEASE binaries

Build: release. Suites run in order, test windows only. **137 passed, 2 failed.**

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| A01 | attention | A window that flashes is marked and Strider says so | flash logged: True; island shown: 0 | PASS |  |
| A02 | attention | Ctrl+Alt+G goes straight to the window asking for attention | foreground 0x1c501b0; flasher 0x1c501b0 | PASS |  |
| A03 | attention | Ctrl+Alt+G with nothing waiting is harmless | still running | PASS |  |
| A04 | attention | Once looked at, the window isn't marked any more | times jumped: 1 | PASS |  |
| T52 | bento | Bento puts all 6 windows in one grid on one screen (3 columns x 2, no scrolling) | on screen 6/6; columns 3; gaps 10,10; right edge 1910 | PASS |  |
| T53 | bento | Bento: dragging a tile's right edge widens its column; the neighbour shrinks live and the grid still fills one screen | first column 627 -> 827; middle 626 -> during drag 426 -> 426; right edge 1910 | PASS |  |
| T54 | bento | Bento: dragging a tile's bottom edge makes it taller; the tile below shrinks live and the column still fills the screen | top 495 -> 648; below 495 -> during drag 342 -> 342 (bottom at 1010) | PASS |  |
| T55 | bento | Pin to the right edge: that tile stays at the right while the rest scrolls | pinned #4 @1226,10 684x1000 -> after scrolling #4 @1226,10 684x1000 | PASS |  |
| T56 | bento2 | Bento cycles Grid -> Focus (big tile) -> Columns, each filling exactly one screen | layouts grid,focus,columns; grid 2 cols edges 10..1910; focus big tile #4 @10,10 1136x1000; columns 4 | PASS |  |
| T57 | bento2 | Center alignment never shifts a bento grid off the screen (the bug in your screenshot) | after bento: 10..1910; after focus moves + Center: 10..1910, 4 windows on screen | PASS |  |
| T58 | bento2 | Bento: a new window joins the grid and it still fits exactly one screen | 5/5 windows on screen, edges 10..1910 | PASS |  |
| T59 | bento2 | Bento: closing a window re-flows the grid to fill the screen again | 4 windows, edges 10..1910 | PASS |  |
| T60 | bento2 | Stubborn app in a stack: the stack switches to tabs automatically and a notice explains why | logged: True; notice shown: 1; tab bar: 1 | PASS |  |
| T61 | bento2 | Tab tear-off: a window shown while the mouse is held is adopted only after release | tiled while held: 3; after release: 4; logged: True | PASS |  |
| T62 | bento2 | Fullscreen window (game/video/F11) is left alone, then tiled again when it exits fullscreen | while fullscreen: #1 @0,0 1920x1080 (left alone logged: True); after: #1 @10,10 684x1000 (retiled logged: True) | PASS |  |
| C01 | caps | CapsLock+B opens the bento grid | on screen: 4 | PASS |  |
| C02 | caps | CapsLock+B again pops every window back out | full height: 4 | PASS |  |
| C03 | caps | CapsLock+Right focuses the next window | #4 @10,10 784x1000 -> #1 @804,10 784x1000 | PASS |  |
| C04 | caps | CapsLock+D moves the window right | before Strider test 3,Strider test 4,Strider test 1,Strider test 2; after Strider test 4,Strider test 3,Strider test 2,Strider test 1 | PASS |  |
| C05 | caps | CapsLock+R changes the width and CapsLock+U undoes it | width 784 -> 945 -> 784 | PASS |  |
| C06 | caps | Tapping CapsLock alone doesn't switch Caps Lock | caps lock before: False, after: False | PASS |  |
| C07 | caps | Shift+CapsLock still switches Caps Lock | caps lock now: True | PASS |  |
| C08 | caps | Holding CapsLock alone shows the shortcut sheet; letting go hides it | while held: 1; after: 0 | PASS |  |
| C09 | caps | CapsLock+O opens the overview (and closes it again) | overview windows: 1 | PASS |  |
| C10 | caps | CapsLock+Q does nothing (Strider keeps running) | running: True | PASS |  |
| C11 | caps | With the setting off, CapsLock is just Caps Lock again | layer used: False; caps lock switched: True | PASS |  |
| T01 | core | Adopts open windows into the strip, exact 10px gaps (8 DIP @125%) | gaps 10,10,10; #1 @10,10 424x1000 / #2 @444,10 424x1000 / #3 @878,10 424x1000 / #4 @1312,10 424x1000 | PASS |  |
| T02 | core | All 26 actions have a working hotkey | bound 47 (of which 0 needed Win added because Windows/another app owns the Ctrl+Alt combo) | PASS |  |
| T03 | core | Focus left/right moves keyboard focus along the strip | after 4x left: #1 @10,10 424x1000; after right: #2 @444,10 424x1000 | PASS |  |
| T04 | core | Move right swaps the focused column with its neighbour | order Strider test 1,Strider test 2,Strider test 3,Strider test 4 -> Strider test 1,Strider test 3,Strider test 2,Strider test 4 | PASS |  |
| T05 | core | Cycle width forward/backward steps through presets (25%=467px, wraps to 75%=1422px) | forward -> 468 px, backward -> 1423 px | PASS |  |
| T06 | core | Full width toggles 100% (1900px) and back | full 1900 px, back 468 px | PASS |  |
| T07 | core | Center puts the focused window in the middle of the screen | center x = 960 | PASS |  |
| T08 | core | Stack: focused window joins the next column, top to bottom with a 10px gap | #2 @292,10 468x495 / #1 @292,515 468x495 | PASS |  |
| T09 | core | Focus up/down moves between windows in a stack | up: #2 @292,10 468x495; down: #1 @292,515 468x495 | PASS |  |
| T10 | core | Move up in stack reorders windows inside the stack | now top: #1 @292,10 468x495 | PASS |  |
| T11 | core | Taller/shorter change a stacked window's height; the stack still fills the column | heights 495 -> 551 -> 439 | PASS |  |
| T12 | core | Tabs: only the active tab shows, below a clickable tab bar; next tab switches | visible: #1 @292,45 468x965 then #2 @292,45 468x965; tab bar @292,10 468x35 | PASS |  |
| T13 | core | Clicking a tab in the tab bar switches to it | after click: #1 @292,45 468x965 | PASS |  |
| T14 | core | Pop out: the window leaves the stack and gets its own column | 4 columns: #2 @292,10 468x1000 / #1 @770,10 467x1000 / #3 @1247,10 424x1000 / #4 @1681,10 424x1000 | PASS |  |
| T15 | core | Bento stacks windows into a 2-row grid; Pop out all puts every window side by side again | bento: 2 columns of 2+2; pop out all: 4 columns | PASS |  |
| T16 | core | Pinned column sticks to the left edge while focus moves on | pinned at x=10, still x=10 after focus moved | PASS |  |
| T16b | core | Unpinning puts the column back into the scrolling strip | model: [#2 25%] [#1 25%] [#3 424px] [#4 424px] focus Some(1) scroll 0 | PASS |  |
| T17 | core | Focus border hugs the focused window; its hotkey turns it off and on | ring @965,10 424x1000 over #3 @965,10 424x1000; after toggle: 0 ring(s) | PASS |  |
| T18 | core | Dim inactive covers every other window (not the focused one); hotkey turns it off | 3/3 inactive windows dimmed; overlays matching focused window: 1 (ring only); after toggle: 0 | PASS |  |
| T19 | core | Strip indicator appears centred at the bottom after a move, then hides itself | indicator @735,939 450x69; hidden after 1.7s: True | PASS |  |
| T20 | core | Clicking a block in the strip indicator jumps to that window | clicked first block -> focused #2 @10,10 468x1000 | PASS |  |
| T19b | core | Hovering the strip indicator keeps it up (2.5 s; normally hides after 1 s) | indicator after 2.5 s under the pointer: @735,939 450x69 | PASS |  |
| T21 | core | Dragging a block in the strip indicator reorders the strip | dragged first block to last: #2 @10,10 468x1000 is now rightmost: #2 @1356,10 468x1000; logged: True | PASS |  |
| T22 | core | Moves are animated (60 fps, at most 2 late frames per animation) | 23 animations, late frames per animation: max 0 | PASS |  |
| T23 | core | A new window opens right of the focused one and takes focus | focused #3 @488,10 424x1000 -> new #1 @922,10 424x1000 | PASS |  |
| T24 | core | A closed window leaves the strip and the gap closes | gaps 10,10,10; #1 @10,10 468x1000 / #3 @488,10 424x1000 / #4 @922,10 424x1000 / #2 @1356,10 468x1000 | PASS |  |
| T25 | core | Quit puts every window back exactly where it was | 4/4 at original position; exited: True | PASS |  |
| K01 | cursor | Pointer over a stack's tab bar (new build): normal arrow, never busy | other x75 | FAIL | Not a Strider bug: Windows had the pointer suppressed after touch input (CURSOR_SUPPRESSED, no cursor handle), so the test saw no arrow. The test now checks the cursor Strider's surface asks for in that case; passed in round 13.2. |
| K02 | cursor | Clicking a tab to switch (new build): never busy | other x75 | PASS |  |
| K03 | cursor | Switching windows 6 times (new build): never busy | other x297 | PASS |  |
| K04 | cursor | Pointer over the dot island (new build): normal arrow, never busy | other x56 | FAIL | Not a Strider bug: Windows had the pointer suppressed after touch input (CURSOR_SUPPRESSED, no cursor handle), so the test saw no arrow. The test now checks the cursor Strider's surface asks for in that case; passed in round 13.2. |
| F01 | focus | Focus mode centres the window at about 60% width | key Ctrl+Alt+Shift+F; #1 @704,10 684x1000 -> #1 @392,10 1136x1000; centre at 960 | PASS |  |
| F02 | focus | Pressing it again gives the window its own width back | #1 @392,10 1136x1000 -> #1 @392,10 684x1000 (was 684) | PASS |  |
| F03 | focus | CapsLock+/ turns focus mode on and off too | on: 2, off: 2 | PASS |  |
| F04 | focus | Strider keeps running; dim setting untouched after focus mode | running: True; dim turned on: 0 | PASS |  |
| Y01 | layouts | Saving a layout writes it with every window on screen | file: test-layout.json; windows in it: 4 | PASS |  |
| Y02 | layouts | Applying it puts every window back: order, stack and widths | saved: 1,64,86,62 88,1,118,125 1,1,86,62 207,1,86,125 / changed: -53,1,86,125 34,1,118,125 153,1,86,125 0,139,86,125 / applied: 1,64,86,62 88,1,118,125 1,1,8... | PASS |  |
| Y03 | layouts | Undo after applying goes back to how it was before | before apply: -53,1,86,125 34,1,118,125 153,1,86,125 0,139,86,125 / after undo: -53,1,86,125 34,1,118,125 153,1,86,125 0,139,86,125 | PASS |  |
| Y04 | layouts | Applying with some windows closed places the rest, no crash | placed 2 logged: True | PASS |  |
| Y05 | layouts | Applying a name that doesn't exist is harmless | still running: True | PASS |  |
| Y06 | layouts | Odd names are saved safely inside the layouts folder | files: evil---name.json, test-layout.json | PASS |  |
| T26 | more | Session restore: order, widths and stacks come back after a restart | before quit: Strider test 2@10,10,424x495 Strider test 1@10,515,424x495 Strider test 3@444,10,468x1000 Strider test 4@922,10,424x1000 / after restart: Stride... | PASS |  |
| T27 | more | Recovers after a display change and after resume; saves on lock | recoveries logged: 2; layout unchanged: True; lock handled: True | PASS |  |
| T28 | more | A frozen app never slows Strider down; quit still restores its windows | frozen app responding: False; hotkeys handled in max 14.6 ms over 8 presses; restored 4/4 | PASS |  |
| T29 | more | An app that refuses a size keeps its own width; neighbours re-flow around it | kept own width: True (1084 px); gaps 10,10 | PASS |  |
| T30 | more | Dragging a window's edge resizes it and Strider keeps the new width | width 484 -> 334; gaps 10,10 | PASS |  |
| T31 | more | Dragging a window by its title bar moves it along the strip | rightmost is now #2 @848,10 484x1000 | PASS |  |
| T32 | more | After a crash, --rescue brings every off-screen window back | off-screen before rescue: 2; after: 0 | PASS |  |
| T33 | more | Settings app starts with the window manager inside it | page: Strider settings; tiled test windows: 3 | PASS |  |
| T34 | more | Settings > Look: Dim inactive switch applies live | switch on: 2 overlays (2 dims + border); off: 0 (border only) | PASS |  |
| T35 | more | Settings > Look: Strip indicator switch applies live | off: 0 indicator(s) on move; back on: 1 | PASS |  |
| T36 | more | Settings > General: edited width presets are used by Cycle width | presets 25,33,40,50,66,75; 3x cycle width from 22% (25 -> 33 -> 40) -> 754 px (40% = 754 px) | PASS |  |
| T37 | more | Per-app rule 'open at width 60%' sizes new windows of that app | new window #1 @774,10 1136x1000 (60% = 1136 px) | PASS |  |
| T38 | more | Per-app rule 'fixed spot #1' puts new windows of that app first in the strip | new window #1 @10,10 424x1000; leftmost #1 @10,10 424x1000 | PASS |  |
| T39 | more | Per-app rule 'always float' keeps new windows of that app out of the strip | new window stays where it opened: #1 @72,64 424x592 | PASS |  |
| T40 | more | Automation: 'strider-app --cmd bento' and 'strider://pop-out-all' run in the running copy | 3 windows; after --cmd bento: 2 columns (want 2); after strider:// link: 3 columns; logged 2; second copies exited: True/True | PASS |  |
| T41 | more | Settings > Displays: turning Strider off for a display gives its windows back; on again re-tiles them | off: 0 tiled; on: 3 tiled | PASS |  |
| T42 | more | Closing settings frees WebView2; Strider stays in the tray; launching again reopens settings | WebView2 processes 6 -> 0; still running: True; reopened: True | PASS |  |
| T43 | more | Strider never tiles its own settings window | settings window at 0,0 1920x1020 | PASS |  |
| T44 | new | All 40 actions have a working hotkey (adds jump 1-9, first/last, equalize, float, pop out left) | bound 47 | PASS |  |
| T45 | new | Focus first / last window | first #4 @10,10 684x1000; last #2 @1226,10 684x1000 | PASS |  |
| T46 | new | Jump to window 1-9 | jump 3 -> #5 @1226,10 684x1000 | PASS |  |
| T47 | new | Ctrl+Alt + mouse wheel pans the strip and snaps to the nearest window | focused before: #4 @10,10 684x1000; after scroll+snap: #1 @618,10 684x1000; snap logged: True | PASS |  |
| T48 | new | Equalize heights in a stack | before 439/551 -> after 495/495 | PASS |  |
| T49 | new | Pop out to the left: the window gets its own column left of the stack | popped #4 @10,10 684x1000; neighbour #3 @704,10 684x1000 | PASS |  |
| T50 | new | Float / unfloat: the window leaves the strip (back to its own size) and returns | floating: #4 @40,32 684x592; tiled again: #4 @704,10 684x1000 | PASS |  |
| T51 | new | Keep original height: windows keep the height they opened with, top-aligned | heights 592,592,592; all top-aligned at y=10 | PASS |  |
| P1a | presets | Vim preset: every shortcut registers | hotkeys: 47; failed: 0 | PASS |  |
| P1b | presets | Vim preset: its focus keys work (Ctrl+Alt+L, Ctrl+Alt+H) | #1 @10,10 684x1000 -> #2 @704,10 684x1000 -> #1 @10,10 684x1000 | PASS |  |
| P2a | presets | PaperWM-style preset: every shortcut registers | hotkeys: 47; failed: 0 | PASS |  |
| P2b | presets | PaperWM-style preset: its focus keys work (Ctrl+Alt+., Ctrl+Alt+,) | #2 @10,10 684x1000 -> #1 @704,10 684x1000 -> #2 @10,10 684x1000 | PASS |  |
| R01 | r | Every action has a hotkey that registered | hotkey lines: 47; failed: 0 | PASS |  |
| R02 | r | No hotkey needed Win added (no clash with Windows or other apps) | with Win: 0 | PASS |  |
| R03 | r | Undo has its own hotkey (Ctrl+Alt+U) | undo: Ctrl+Alt+U | PASS |  |
| R04 | r | Bento (Ctrl+Alt+B) puts all 4 windows on screen in a grid | on screen: 4 (#2 @10,10 945x495; #1 @10,515 945x495; #3 @965,10 945x495; #4 @965,515 945x495) | PASS |  |
| R05 | r | Pop out all (Ctrl+Alt+Shift+B) puts every window back side by side, full height | full-height windows: 4 (#2 @10,10 784x1000; #4 @0,1112 784x1000; #3 @1598,10 784x1000; #1 @804,10 784x1000) | PASS |  |
| R06 | r | Undo puts a changed width back | before 784, after cycle 945, after undo 784 | PASS |  |
| R07 | r | Undo un-stacks a stack (all windows full height again) | full-height after undo: 3; #1 @804,10 784x1000; #3 @10,10 784x1000; #2 @1598,10 784x1000 | PASS |  |
| R08 | r | Undo puts a moved window back in its place | order before: Strider test 3,Strider test 1,Strider test 2; after undo: Strider test 3,Strider test 1,Strider test 2 | PASS |  |
| R09 | r | Undo with nothing left to undo is harmless | strider running: True; windows: 3 | PASS |  |
| R10 | r | Maximizing a tiled window hides the focus border | border before: 1, while maximized: 0 | PASS |  |
| R11 | r | Strider leaves the maximized window maximized | maximized: True; #1 @0,0 1920x1020 | PASS |  |
| R12 | r | Restoring it puts it back in its column with the border | #1 @10,10 784x1000; border: 1 | PASS |  |
| R13 | r | Bento with an app that can't get shorter: every window stays visible (no tabs) | stubborn first before bento: True; visible: 3 of 3; stubborn: #3 (min h 800px) @10,10 945x1000; #3 (min h 800px) @10,10 945x1000; #2 @965,10 945x495; #1 @965... | PASS |  |
| R14 | r | Pop out all after that puts all three side by side, full height | full height: 3 | PASS |  |
| S01 | stress | 30 windows: all adopted, Strider responsive | test windows: 30; log: [ 0.05s] 30 windows in 1 strip(s) | PASS |  |
| S02 | stress | 300 rapid focus presses: no crash, the focused window ends up on screen | focused: #2 @1226,10 684x1000 | PASS |  |
| S05 | stress | Bento with 30 windows fits them on one screen; pop out all restores the strip | on screen in bento: 30 | PASS |  |
| S06 | stress | Bento / pop out all 20 times in a row: ends side by side, full height | full-height windows: 5 | PASS |  |
| S03 | stress | Windows opening and closing mid-animation: no crash, the 6 originals stay tiled | tiled test windows: 6; focused #6 @10,10 945x1000 | PASS |  |
| S04 | stress | 600 actions: no memory, handle, GDI or USER object leak | MB 18.9->19.2; handles 199->198; GDI 2->2; USER 21->22 | PASS |  |
| S07 | stress | Quit after the stress run leaves no window off-screen | off-screen: 0 | PASS |  |
| V01 | v2 | Overview opens full-screen with every window of the strip | overview windows: 1 (1920x1080 tool window); logged 6 windows: True | PASS |  |
| V02 | v2 | Overview: Right, Right, Enter opens the third window and closes the overview | first #2 @10,10 784x1000 -> picked #4 @1126,10 784x1000; overview closed: True | PASS |  |
| V03 | v2 | Overview: typing filters ('4') and Enter opens the match | focused after typing 4 + Enter: #4 @1126,10 784x1000 | PASS |  |
| V04 | v2 | Overview: Esc closes it and changes nothing | before #4 @1126,10 784x1000, after #4 @1126,10 784x1000 | PASS |  |
| V05 | v2 | Overview: clicking a tile opens that window | clicked at 300,560 -> focused #2 @10,10 784x1000 | PASS |  |
| V06 | v2 | Overview: the shortcut again closes it | open overview windows: 0 | PASS |  |
| V07 | v2 | Jump search: Ctrl+Alt+Space opens the palette | palette windows: 1; logged: True | PASS |  |
| V08 | v2 | Jump search: typing '3' and Enter jumps to that window | focused #3 @804,10 784x1000 | PASS |  |
| V09 | v2 | Jump search: Esc closes it and changes nothing | before #3 @804,10 784x1000, after #3 @804,10 784x1000 | PASS |  |
| V10 | v2 | Jump search finds a hidden tab and brings it to front | hidden tab #3 @0,1112 784x965 -> now #3 @10,45 784x965 | PASS |  |
| V11 | v2 | Cheat sheet: holding Ctrl+Alt ~1 s shows every shortcut; letting go hides it | while held: 1; after release: 0 | PASS |  |
| V12 | v2 | Cheat sheet: a quick Ctrl+Alt shortcut does not show it | sheet windows after a shortcut: 0 | PASS |  |
| T63 | zones | Ctrl+Alt+Z turns zones on: Priority layout (25% | 50% / 25%), gaps exact, a notice says so / widths 468,945,467; first x=10; notice: 1 | PASS |  |
| T64 | zones | Zone mode: focus right goes to the next zone; move right puts the window in the next zone | focused #2 @10,10 468x1000 -> #3 @488,10 945x1000; after move: #3 @1443,10 467x1000; visible windows 2 (two now share the last zone) | PASS |  |
| T65 | zones | Zone mode: Ctrl+Alt+Down switches between windows sharing a zone | #3 @1443,10 467x1000 -> #1 @1443,10 467x1000 -> #3 @1443,10 467x1000 | PASS |  |
| T66 | zones | Zone mode: a new window goes into the emptiest zone | new window #1 @488,10 945x1000; visible 3 | PASS |  |
| T67 | zones | Ctrl+Alt+Shift+Z cycles the zone layout (Priority -> Main + side, 60% main zone) | main zone #2 @10,10 1136x1000; logged: True | PASS |  |
| T68 | zones | Shift+drag shows the zone picker and snaps the window into the zone under the pointer | picker shown: 1; snapped logged: True; window now #2 @1156,515 754x495 | PASS |  |
| T69 | zones | Drag without Shift: no picker, and the window snaps back to its zone | picker shown: 0; before #2 @1156,515 754x495, after #2 @1156,515 754x495 | PASS |  |
| T70 | zones | Ctrl+Alt+Z again turns zones off and the scrolling strip comes back | logged: True; visible 3; gaps 10,10 | PASS |  |
| T71 | zones | Bento while zones are on: zones end and the bento grid fills one screen | visible 3, edges 10..1910 | PASS |  |

## Round 13.2: cursor suite rerun with the touch-input check

Build: release. Suites run in order, test windows only. **4 passed, 0 failed.**

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| K01 | cursor | Pointer over a stack's tab bar (new build): normal arrow, never busy | hidden (touch input) x73; surface cursor is arrow: True | PASS |  |
| K02 | cursor | Clicking a tab to switch (new build): never busy | hidden (touch input) x74 | PASS |  |
| K03 | cursor | Switching windows 6 times (new build): never busy | hidden (touch input) x290 | PASS |  |
| K04 | cursor | Pointer over the dot island (new build): normal arrow, never busy | hidden (touch input) x54; surface cursor is arrow: True | PASS |  |

## Round 13.3: licence suite for 2.0.1

Build: debug. Suites run in order, test windows only. **18 passed, 0 failed.**

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| L01 | lic | Fresh install: a 14-day trial starts | {"state":"trial","daysLeft":14} | PASS |  |
| L02 | lic | Mid-trial (day 7): 7 days left | {"state":"trial","daysLeft":7} | PASS |  |
| L03 | lic | Day 15: the trial has ended | {"state":"expired"} | PASS |  |
| L04 | lic | Turning the clock back to day 3 doesn't bring the trial back | {"state":"expired"} | PASS |  |
| L05 | lic | Editing license.json by hand ends the trial (signature check) | {"state":"expired"} | PASS |  |
| L06 | lic | Deleting license.json doesn't restart the trial (the registry remembers) | day 2: {"state":"trial","daysLeft":12}; day 15: {"state":"expired"} | PASS |  |
| L07 | lic | An unknown key is turned down with a clear message; the trial is untouched | error: That licence key wasn't recognised. Check it and try again. / {"state":"trial","daysLeft":14} | PASS |  |
| L08 | lic | A key at its activation limit explains how to free a PC | error: This key is already active on its maximum number of PCs. Deactivate it on another PC (Settings → Licence) or contact support. | PASS |  |
| L09 | lic | A valid key activates: licensed, only the last 4 characters shown | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":14} | PASS |  |
| L10 | lic | Offline for 10 days after the last check: still licensed, 4 days of grace left | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":4} | PASS |  |
| L11 | lic | No check for 30 days: the licence needs a check (tiling pauses) | {"state":"checkOverdue","keyHint":"•••• WXYZ"} | PASS |  |
| L12 | lic | Checking online again makes it licensed again | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":14} | PASS |  |
| L13 | lic | Offline check: no crash, still waiting for a check | {"state":"checkOverdue","keyHint":"•••• WXYZ"} | PASS |  |
| L14 | lic | Activating while offline says so plainly | error: Couldn't reach the licence server. Check your internet connection and try again. | PASS |  |
| L15 | lic | Deactivate frees this PC and goes back to the trial clock | {"state":"expired"} | PASS |  |
| L16 | lic | A refunded/disabled key is noticed at the next check (back to the trial clock) | {"state":"trial","daysLeft":12} | PASS |  |
| L17 | lic | Expired at start: Strider starts paused and moves no window | started paused: True; windows unchanged: True | PASS |  |
| L18 | lic | Mid-trial: Strider tiles as normal | log: [ 0.04s] 3 windows in 1 strip(s) | PASS |  |

## Start-up crash check (2.0.1)

After the first 2.0.1 install, Strider ended at its first start with code 0xc0000409 (the abort a Rust panic causes inside a Windows callback). The second start worked. The Windows event log showed the same rare crash five times before, with 1.9.0, each time when the test runner restarted the installed copy straight after a test round. So it predates the clean-up. What was done:

- The panic hook now writes the message, the thread and a backtrace to `crash.log` next to the settings, and it is installed first thing at start-up, so a crash can't go unrecorded again.
- 24 attempts to reproduce it on test windows (Strider force-killed with windows parked and then restarted at once; Strider started while its windows were closing): 0 crashes.
- The rebuilt 2.0.1 was installed on the owner's PC and quit and restarted 8 times in a row, with pauses of 0 to 4 s: 8 good starts, no crash, no `crash.log`.

It stays open until it is caught in `crash.log`.

## Final live test: installed 2.0.1 on the owner's own windows

3 windows (Chrome, the Claude app, File Explorer). **11 passed, 0 failed.**

| Id | Check | Actual | Result |
|---|---|---|---|
| LIVE01 | Ctrl+Alt+B: bento puts every real window on one screen | 3 of 3 windows on screen | PASS |
| LIVE02 | Ctrl+Alt+Shift+B: pop out all puts them side by side, full height | 3 of 3 full height | PASS |
| LIVE03 | CapsLock+B: bento grid | 3 of 3 on screen | PASS |
| LIVE04 | CapsLock+B again: pop out all | 3 of 3 full height | PASS |
| LIVE05 | CapsLock+Right / Left: focus moves to the neighbouring window | used Right; foreground changed: True | PASS |
| LIVE06 | CapsLock+R: cycle width | chrome.exe: 1359 -> 1419 px | PASS |
| LIVE07 | CapsLock+U: undo puts the width back | 1419 -> 1359 px (was 1359) | PASS |
| LIVE08 | Ctrl+Alt+O: overview of every real window, and closes again | open: 1, after closing: 0 | PASS |
| LIVE09 | Maximizing a real window: no stale focus border on top of it | border overlays: 0; chrome.exe maximized: True | PASS |
| LIVE10 | Restoring it puts it back in its column | chrome.exe: 1359x996 | PASS |
| LIVE11 | Switching windows 6 times: the cursor never turns into the busy / spinning cursor | 227 samples; busy cursor seen: 0 | PASS |

## Round 14: licence suite after switching the shipped store to Dodo (suite pinned to the mock store)

Build: debug. Suites run in order, test windows only. **18 passed, 0 failed.**

| Id | Suite | Check | Actual | Result | Fix / note |
|---|---|---|---|---|---|
| L01 | lic | Fresh install: a 14-day trial starts | {"state":"trial","daysLeft":14} | PASS |  |
| L02 | lic | Mid-trial (day 7): 7 days left | {"state":"trial","daysLeft":7} | PASS |  |
| L03 | lic | Day 15: the trial has ended | {"state":"expired"} | PASS |  |
| L04 | lic | Turning the clock back to day 3 doesn't bring the trial back | {"state":"expired"} | PASS |  |
| L05 | lic | Editing license.json by hand ends the trial (signature check) | {"state":"expired"} | PASS |  |
| L06 | lic | Deleting license.json doesn't restart the trial (the registry remembers) | day 2: {"state":"trial","daysLeft":12}; day 15: {"state":"expired"} | PASS |  |
| L07 | lic | An unknown key is turned down with a clear message; the trial is untouched | error: That licence key wasn't recognised. Check it and try again. / {"state":"trial","daysLeft":14} | PASS |  |
| L08 | lic | A key at its activation limit explains how to free a PC | error: This key is already active on its maximum number of PCs. Deactivate it on another PC (Settings → Licence) or contact support. | PASS |  |
| L09 | lic | A valid key activates: licensed, only the last 4 characters shown | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":14} | PASS |  |
| L10 | lic | Offline for 10 days after the last check: still licensed, 4 days of grace left | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":4} | PASS |  |
| L11 | lic | No check for 30 days: the licence needs a check (tiling pauses) | {"state":"checkOverdue","keyHint":"•••• WXYZ"} | PASS |  |
| L12 | lic | Checking online again makes it licensed again | {"state":"licensed","keyHint":"•••• WXYZ","offlineDaysLeft":14} | PASS |  |
| L13 | lic | Offline check: no crash, still waiting for a check | {"state":"checkOverdue","keyHint":"•••• WXYZ"} | PASS |  |
| L14 | lic | Activating while offline says so plainly | error: Couldn't reach the licence server. Check your internet connection and try again. | PASS |  |
| L15 | lic | Deactivate frees this PC and goes back to the trial clock | {"state":"expired"} | PASS |  |
| L16 | lic | A refunded/disabled key is noticed at the next check (back to the trial clock) | {"state":"trial","daysLeft":12} | PASS |  |
| L17 | lic | Expired at start: Strider starts paused and moves no window | started paused: True; windows unchanged: True | PASS |  |
| L18 | lic | Mid-trial: Strider tiles as normal | log: [ 0.05s] 3 windows in 1 strip(s) | PASS |  |

## Dodo Payments connection (2.0.2)

| Check | Actual | Result |
|---|---|---|
| The shipped config names Dodo, product `pdt_0NtXqQHHMpW1e3OpoZt4v`, and a checkout on Dodo's test host that returns to `/thanks/` | unit test `the_shipped_store_is_dodo_with_its_own_checkout` | PASS |
| The product opens in Dodo's test checkout with a licence key attached | "Strider: Scrolling Window Manager for Windows", USD 12.00 tax included, entitlement: License Key, Test Mode | PASS |
| A real call to `test.dodopayments.com/licenses/activate` with an unknown key | "That licence key wasn't recognised. Check it and try again." | PASS |
| A fresh install starts in the trial | `{"state":"trial","daysLeft":14}` | PASS |
| Debug-only `STRIDER_LICENSE_PROVIDER=mock` still reaches the mock store (used by the licence suite) | `STRIDER-TEST-VALID-1` activates | PASS |
| The installed app no longer contains `strider.app/buy` and does contain Dodo's test host | searched the installed exe | PASS |
| The website builds with the new `/thanks/` page, and privacy names Dodo Payments | `out/thanks/index.html` present; privacy page names Dodo | PASS |

## Full test purchase through Dodo (test mode), 7 December 2026

Run with the owner's go-ahead, in Dodo's test mode with Dodo's published test cards; no real money moved. Activation steps used two throwaway Strider homes standing in for two PCs.

| Check | Actual | Result |
|---|---|---|
| Declined card: India test Visa charged in USD | Dodo returned `status=failed` to `/thanks/`; the page said the payment didn't go through and nothing was charged | PASS (failure path) |
| Checkout with the US test Visa (4242…), USD 12.00 | Dodo returned to `/thanks/` with `status=succeeded` and the licence key | PASS |
| The thank-you page shows the key and clears it from the address | key shown with a Copy button; address afterwards `/thanks/` | PASS |
| PC A activates the key (real call to `test.dodopayments.com`) | `licensed`, key hint ending 71f7 | PASS |
| PC A's daily check | still `licensed` | PASS |
| PC B activates the same key (licence limit is 1 PC) | refused: activation limit reached | PASS |
| PC A deactivates | back to the trial | PASS |
| PC B activates after that | `licensed` | PASS |
| PC B deactivates (key left free) | back to the trial | PASS |

The debug build used for the activation steps predates the reworded limit message; the installed release shows "already active on another PC".
