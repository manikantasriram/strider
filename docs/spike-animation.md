# Spike: how to animate other apps' windows (M4)

Date: 2026-11-29 · Machine: dev laptop, 1 monitor 1920×1080 @ 125 %, 60 Hz ·
Build: debug · Windows 11 build 26300

## Question

DESIGN.md 5.1 left open: per frame, is it better to move each window with its own
`SetWindowPos(SWP_ASYNCWINDOWPOS | SWP_NOSIZE)` (**async**), or all of them together
in one `BeginDeferWindowPos`/`DeferWindowPos`/`EndDeferWindowPos` batch (**defer**)?
Windows' docs don't say whether a batch honours `SWP_ASYNCWINDOWPOS`, so a batch
is assumed to be able to block.

## Method

- Animator thread waits on `DwmFlush()` and posts one frame per refresh to the core
  thread (frames are coalesced, never queued up).
- Animations are time-based ease-out-cubic, move-only (`SWP_NOSIZE`); a growing
  window resizes first, a shrinking one last.
- `strider --verbose` logs per animation: frame count, frame-interval median/max,
  late frames (> 1.5× median), and time spent issuing the moves on the core thread.
- Script: 12 focus moves across 6 `strider-testwin` windows, per mode, at 180 ms and
  400 ms animation length. Then a hung-app run (`strider-testwin --hang-after 3`).

## Results (test windows)

| Mode | Length | Animations | Frame interval median | Late frames | Time moving per frame (avg / max) |
|---|---|---|---|---|---|
| async | 180 ms | 6 | 16.4–16.8 ms | 0 | 0.41–1.00 / 1.73 ms |
| defer | 180 ms | 6 | 16.5–16.7 ms | 0 | 2.24–3.23 / 5.20 ms |
| async | 400 ms | 6 | 16.4–16.7 ms | 0 | 0.33–0.84 / 1.73 ms |
| defer | 400 ms | 6 | 16.4–16.8 ms | 0 | 2.02–3.25 / 9.14 ms |

- Both modes hit a steady 60 fps with no late frames: 11 to 12 frames per 180 ms
  animation, 24 to 25 per 400 ms.
- **defer costs about 4× more time on the core thread** (up to 9 ms per frame, over
  half a 16.7 ms frame), because `EndDeferWindowPos` runs synchronously.
- Hotkeys were handled in 0.7 to 1.7 ms in every run.

**Hung app:** one test process froze (Windows reported it "not responding").
Hotkeys were still handled in 0.7 to 1.6 ms, and animations kept running for the
other windows (async skips hung windows). On quit, all 5 windows were restored:
the frozen app's moves are queued with `SWP_ASYNCWINDOWPOS` and applied once it
recovers (fixed during the spike; before, those 2 were skipped).

**Landing:** after each animation the final frame puts every window on its exact
target: gaps measured 10 px, all at y = 10.

## Decision

**Default: async.** It's as smooth as defer on this machine, costs about a quarter
of the core thread's time, and cannot block on a frozen app. `--anim-mode defer`
stays available for comparison.

## Not yet measured (caveats)

- **Heavy real apps** (Chrome, VS Code, Teams/Slack, Terminal). The test windows
  draw almost nothing, and DWM moves their surfaces cheaply. Heavy apps may show
  tearing between neighbours in async mode, where defer's "move together" could
  matter. Rerun with
  `m4-spike.ps1 -NoTestwin -Only chrome.exe,Code.exe,WindowsTerminal.exe`
  once those apps are open (it moves those apps' windows for about 30 s and
  restores them).
- 120/144 Hz monitors, multi-monitor, release build.
- Windows 11's `DCompositionWaitForCompositorClock` (multi-monitor pacing) isn't
  used yet. `DwmFlush` is enough for one monitor.
- The thumbnail-overlay plan B (DESIGN.md 5.4) wasn't needed for test windows.
