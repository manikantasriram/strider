# Strider — design doc

> A scrolling, horizontal-strip window manager for Windows 10/11.
> Inspired by PaperWM, niri, ChainYourMac and especially
> [Paneru](https://github.com/karinushka/paneru), a Rust sliding tiler for macOS
> (MIT). "Strider" is a working name.

| | |
|---|---|
| Status | Draft 1, design only. No code yet. |
| Date | 2026-11-29 |
| Stack | Rust core (`windows` crate), Tauri 2 + React settings app |
| Targets | Windows 10 22H2 and Windows 11 (x64 first, ARM64 later) |

---

## 1. What we are building

Every window lives on an **endless horizontal strip**. Windows keep their own
width and sit side by side. The screen is a **viewport** that slides along the
strip. You never shrink windows into a grid. You scroll to the one you want.

```
                 ┌──────────── monitor (viewport) ────────────┐
 … ┌──────┐ ┌────┼──────────┐ ┌──────────────┐ ┌──────────┐ │ ┌──────────┐ …
   │ Mail │ │ Te │rminal    │ │ VS Code (★)  │ │ Browser  │ │ │ Slack    │
   └──────┘ └────┼──────────┘ └──────────────┘ └──────────┘ │ └──────────┘
   off-screen    │ partly visible   focused     visible     │ off-screen
                 └────────────────────────────────────────────┘
                         ◀─── scroll / swipe / hotkeys ───▶
```

### Feature phases (from the brief)

| Phase | Features | Milestone |
|---|---|---|
| 1 Strip layout | New window opens right of focused; widths kept; work area; inner/outer gaps down to 0 px | M1 |
| 2 Sizing | Width presets 25/33/50/66/75 %, 100 % toggle, center or edge-align the active window, pinned columns | M2, M3 |
| 3 Stacking | Several windows in one column, resizable heights, tabbed mode | M7 |
| 4 Input | Global hotkeys, Modifier+Scroll, touchpad 3/4-finger swipes with 1:1 tracking and snap, HUD overlay with click and drag-reorder | M1, M4, M8 |
| 5 Multi-display | One strip per monitor and per virtual desktop, send-to-next-display, per-monitor disable | M9 |
| 6 Rules and state | Auto-float dialogs/popups/fixed-size windows, per-app rules, save/restore across restarts and sleep/wake | M6, M10 |

---

## 2. Big decisions (and why)

### 2.1 Rust core with the `windows` crate

- **`windows`, not `windows-sys`.** `windows` wraps results in `Result<T>`,
  takes `Option` for nullable arguments and has COM support, which we need for
  `IVirtualDesktopManager`. `windows-sys` is raw C signatures. It compiles faster
  but is more error-prone for a learner.
- **Version and Cargo features.** We pin the latest **published** release,
  `windows = "0.62"` (0.62.2 on crates.io, checked 2026-11-29). Its features use
  namespace names like `Win32_UI_WindowsAndMessaging` and `Win32_Graphics_Dwm`.
  The windows-rs repo master (0.100, unreleased) renames features to **header
  groups** (`winuser`, `handleapi`, …). Expect to rename features when we upgrade
  past 0.62. Look up each API's feature in the
  [reference docs](https://microsoft.github.io/windows-docs-rs/). Compiling with
  a feature does not mean the API exists on the running OS. We still check the OS
  version at runtime for Win11-only calls.

### 2.2 Settings UI: **Tauri 2 + React** (recommended)

| Option | Good | Bad | Verdict |
|---|---|---|---|
| **Tauri 2 + React** | You already know React. Rust backend, so the WM core is called directly with no IPC between languages. Tray, autostart and installer (NSIS/MSI) come built in. WebView2 ships with Win10/11. | WebView2 costs tens of MB of RAM while the settings window is open. | **Pick this.** Destroy the settings window on close so it costs nothing while hidden. |
| egui | Pure Rust, tiny, starts instantly | New UI style to learn; looks less native; more work for drag-reorder lists | Fallback if WebView2 becomes a problem |
| WinUI 3 | Most native look; you used it in Sortwise | No supported Rust projection for WinUI 3/XAML. It would need a separate C# app plus IPC, so two languages, two builds and two installers. | No |

How Tauri fits, based on current Tauri 2 docs:

- `#[tauri::command]` functions are called from React with
  `invoke('set_gap', { inner: 8 })`. Rust argument names are snake_case; JS keys are camelCase.
- The core pushes state to the UI with `app_handle.emit("strip-changed", payload)`.
- `RunEvent::ExitRequested { api, .. } => api.prevent_exit()` keeps the
  process alive after the last window closes, so the tray and WM keep running.
- `TrayIconBuilder` with `on_menu_event` / `on_tray_icon_event` builds the tray menu.

### 2.3 The HUD overlay is native, not a webview

The HUD must appear within one frame, never take focus, stay on top and redraw
during animations. A webview window is too slow to show and fights focus. The HUD
is a native **layered tool window** (`WS_EX_LAYERED | WS_EX_TOOLWINDOW |
WS_EX_TOPMOST | WS_EX_NOACTIVATE`) owned by the core thread. It starts with GDI +
`UpdateLayeredWindow` and can move to Direct2D later.

### 2.4 One process, several threads

A single `strider.exe` is simpler to build, install and debug. The WM core runs on
its own thread, so a busy settings UI can never delay window moves. The design
keeps the core behind a channel, so it could become a separate process later if
crash isolation turns out to matter.

### 2.5 What we take from Paneru (and what we don't)

Paneru (v0.5.x, Rust, MIT) is the macOS reference. We borrow **ideas, not
code**. Its platform layer is all macOS (objc2, Accessibility API, SkyLight), so
none of it would compile on Windows anyway.

| Paneru does | Strider |
|---|---|
| Layout is pure math (`src/ecs/layout.rs`). Separate "commit" systems apply positions and sizes through a `Window` trait. | **Same split**: pure `layout()` → `reconcile()` → `Positioner` (3.2). A `Window`-style trait in `platform` also lets us fake windows in tests. |
| Bevy ECS drives the app (events → `PreUpdate` pump → observers → `PostUpdate` commits). | **Not adopted.** ECS is a big dependency and a second paradigm to learn. A plain struct model plus a message loop is enough at our size. We can revisit if the model gets tangled. |
| OS events go into an mpsc channel and are drained once per frame. | Same idea: hooks and input threads push into the core's queue (3.1). |
| Width ratios include **1.5 and 2.0**: oversized windows you scroll *within*. | Add as optional presets in M2. On Windows they are capped by each app's max track size (4.3). |
| Stack height presets, tabbed stacks. | M7. |
| Swipe settings: finger count, sensitivity (0.35), deceleration/inertia (4.0), natural/reversed, continuous vs paging. Scroll-wheel panning needs a modifier (default Alt). | Copy these knobs and their defaults into our gesture settings (M8). Modifier+scroll is the same design as 6.2. |
| Fully off-screen windows get relocated by macOS, so Paneru leaves a **5 px sliver** at the edge. | Windows allows true off-screen, so we **park** windows instead (4.3). A sliver mode stays a fallback if some app keeps pulling itself back. |
| Known issue: with **side-by-side monitors**, macOS moves off-screen windows to the neighbour display; their fix is to stack displays vertically. | Same physics on Windows (bleed and DPI flips). This is why parking avoids neighbour monitors and why thumbnails exist as plan B (5.4). |
| Window rules by title regex, bundle id, role/subrole; floating, desktop, width. | Same shape: `exe`, `aumid` (≈ bundle id), `class` (≈ role), title regex (7.3). |
| TOML config with hot reload; CLI `send-cmd` / query / subscribe over Mach IPC; Lua scripting. | The brief says no hand-edited config, so the **GUI owns `settings.json`**. We still watch the file and hot-reload it, which costs almost nothing. A CLI over a named pipe is post-MVP. No scripting. |
| Session restore, overview mode (4-finger swipe), focus-follows-mouse, title-bar drag reorder. | Restore in M10. Overview, focus-follows-mouse and title-bar reorder are post-MVP ideas (section 14). |

---

## 3. High-level architecture

```
┌───────────────────────────── strider.exe ─────────────────────────────┐
│                                                                        │
│  [T1] Main thread: Tauri event loop                                    │
│       tray icon · settings window (React) · autostart                  │
│          │ Command (channel + PostMessage wake-up)  ▲ StateEvent (emit) │
│          ▼                                          │                  │
│  [T2] Core thread: "the WM"  (own Win32 message loop)                  │
│       ├─ hidden top-level window  ← WM_DISPLAYCHANGE, WM_SETTINGCHANGE,│
│       │                             WM_POWERBROADCAST, TaskbarCreated, │
│       │                             WM_HOTKEY                          │
│       ├─ SetWinEventHook callbacks (out-of-context)                    │
│       ├─ World state (monitors → desktops → strips → columns)          │
│       ├─ layout() → reconcile() → Positioner                           │
│       └─ HUD overlay window                                            │
│          ▲ InputEvent                      ▲ FrameTick                 │
│  [T3] Input thread                    [T4] Animator thread             │
│       WH_MOUSE_LL (Mod+wheel)              waits for compositor frame   │
│       Raw Input (touchpad HID)             (DwmFlush / compositor clock)│
│       optional WH_KEYBOARD_LL              posts ticks while animating  │
└────────────────────────────────────────────────────────────────────────┘
```

### 3.1 Why these threads

- **T2 core.** `SetWinEventHook` with `WINEVENT_OUTOFCONTEXT` delivers callbacks
  **on the thread that installed the hook**, and only while that thread pumps
  messages (`GetMessageW` / `DispatchMessageW`). `RegisterHotKey` posts
  `WM_HOTKEY` to a window on that same thread. All WM state lives here and only
  here, so it needs no locks. That is "single-threaded state, message passing
  in", much like a React reducer.
- **T3 input.** Low-level hooks (`WH_MOUSE_LL`, `WH_KEYBOARD_LL`) run inside
  *every* mouse or key event in the system. If the hook thread is slow
  (about 300 ms is the `LowLevelHooksTimeout` default), Windows skips the hook
  and the whole system's mouse feels laggy. So this thread does nothing except
  read input and forward compact events to T2.
- **T4 animator.** Frame pacing blocks (`DwmFlush()` waits for the next
  composition). Blocking T2 would delay event handling, so T4 waits on the
  compositor and posts `FrameTick { t }` to T2 only while an animation runs.
- **Why a hidden top-level window and not only a message-only window.**
  Message-only windows (`HWND_MESSAGE`) **do not receive broadcast messages**
  such as `WM_DISPLAYCHANGE`, `WM_SETTINGCHANGE` (work area changes),
  `WM_POWERBROADCAST` (sleep/wake) or the `TaskbarCreated` broadcast (Explorer
  restart). We need all of these, so T2 owns an invisible, never-shown top-level
  window with `WS_EX_TOOLWINDOW` so it stays off Alt-Tab.

> **Rust note: `HWND` and threads.** An `HWND` is a pointer-sized handle. Rust
> marks raw pointers as not `Send`, so you can't pass them between threads
> directly. We wrap it as `struct WinId(isize)`, which is `Copy + Send`. We
> convert back to `HWND` only inside the platform crate. Window handles stay
> valid across threads; Rust just needs to be told so.

### 3.2 Event flow (the "React" mental model)

```
 Win32 event / hotkey / UI command / frame tick
          │
          ▼
   1. update(state, event)      ← pure-ish: change the model only
          │
          ▼
   2. layout(state, config)     ← pure function, no Win32: returns desired
          │                        Placement { win, rect, visibility } list
          ▼
   3. reconcile(desired, actual)← diff against last-applied rects
          │                        (like React's commit phase)
          ▼
   4. Positioner.apply(diff)    ← the ONLY code that calls SetWindowPos
```

`layout()` lives in a crate with **no Windows dependency**, so we can unit-test
every sizing, gap, centering and stacking rule with plain `cargo test`. This is
where most of the tricky logic and most of the bugs will be. Paneru uses the same
pure-layout / commit split (2.5).

### 3.3 Win32 events we listen to

Register **several narrow hooks** instead of one huge range. A huge range also
catches caret and menu noise.

| Event | Why |
|---|---|
| `EVENT_OBJECT_SHOW`, `EVENT_OBJECT_UNCLOAKED` | New window appeared. UWP and many modern apps start cloaked and uncloak later, so `SHOW` alone misses them. |
| `EVENT_OBJECT_DESTROY`, `EVENT_OBJECT_HIDE`, `EVENT_OBJECT_CLOAKED` | Window gone, hidden, or moved to another virtual desktop |
| `EVENT_SYSTEM_FOREGROUND` | Focus changed; scroll it into view |
| `EVENT_SYSTEM_MINIMIZESTART` / `MINIMIZEEND` | Take the window out of the strip or put it back |
| `EVENT_SYSTEM_MOVESIZESTART` / `MOVESIZEEND` | The user is dragging or resizing. Stop managing until done, then adopt the new width or reorder by drop position. |
| `EVENT_OBJECT_LOCATIONCHANGE` (only `idObject == OBJID_WINDOW`, only managed windows) | Detect apps that move themselves or snap back |
| `EVENT_OBJECT_NAMECHANGE` | Title updates for tabs, HUD and title-based rules |

Flags: `WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS`. Skipping our own process
means the HUD and settings window never get managed.

**Ignoring our own echoes.** Every move we make fires `LOCATIONCHANGE` back at us.
The positioner records `expected_rect` and a timestamp per window. A location
event that matches the expected rect within about 2 px is ignored. Any other
change means the app or the user moved the window.

---

## 4. The window model

```rust
struct World {
    monitors: Vec<Monitor>,          // keyed by stable device id, not index
    config: Config,
    windows: HashMap<WinId, ManagedWindow>,
}

struct Monitor {
    id: MonitorId,                   // from QueryDisplayConfig device path
    rect: Rect, work_area: Rect,     // physical pixels
    dpi: u32, refresh_hz: u32,
    enabled: bool,                   // per-monitor disable
    strips: HashMap<DesktopId, Strip>,   // one strip per virtual desktop
}

struct Strip {
    columns: Vec<Column>,
    scroll_x: f64,                   // viewport left edge in strip space
    focused: Option<ColumnId>,
    floating: Vec<WinId>,
}

struct Column {
    id: ColumnId,
    width: WidthSpec,                // Fraction(0.5) | Pixels(1200) | Full
    tiles: Vec<Tile>,                // >1 = stacked
    mode: ColumnMode,                // Stacked | Tabbed
    active: usize,                   // focused tile (or visible tab)
    pinned: Option<PinSide>,         // stays at Left/Right edge of viewport
}

struct Tile { win: WinId, height_weight: f32 }

struct ManagedWindow {
    id: WinId, pid: u32, exe: String, class: String, title: String,
    aumid: Option<String>,           // AppUserModelID, for UWP/packaged apps
    kind: Kind,                      // Tiled | Floating | Ignored
    frame_insets: Insets,            // window rect minus visible frame
    min_size: Size, elevated: bool,
    last_applied: Option<Rect>,
}
```

### 4.1 Coordinates

- **Strip space.** x grows to the right from 0 at the first column. A column's x
  is the sum of the widths and inner gaps before it.
- **Screen space.** `screen_x = work_area.left + outer_gap + (col.x - scroll_x)`.
- **Everything is in physical pixels.** The process is **Per-Monitor-V2 DPI
  aware**, set in the app manifest. Config values such as gaps are stored in DIPs
  and converted per monitor: `px = dip * dpi / 96`.
- **Widths.** A width of `Fraction(f)` resolves to
  `f * (work_area.width - 2*outer_gap) - inner_gap * correction`, so two 50 %
  columns plus one inner gap exactly fill the screen. Fractions above 1.0 (Paneru's
  1.5 / 2.0) are allowed: the column is wider than the screen and you scroll
  across it.

### 4.2 Visible frame vs window rect: getting 0 px gaps right

On Windows 10/11, `GetWindowRect` includes the **invisible resize borders**, about
7 px on left, right and bottom at 100 % scale and more at higher DPI. If you lay
out using `GetWindowRect`, the gaps look uneven and "0 px" leaves a visible seam.

- Read the true visible rect with
  `DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, &mut rect, size_of::<RECT>())`.
  The signature in the `windows` crate is
  `DwmGetWindowAttribute(hwnd, DWMWINDOWATTRIBUTE, *mut c_void, u32) -> Result<()>`.
- `frame_insets = window_rect - frame_bounds`, cached per window. Recompute it on
  `WM_DPICHANGED` (we see it as a size change) and on style changes. Insets
  differ per app; Chrome and Electron draw their own frames.
- **Layout works in visible rects.** The positioner converts back by adding the
  insets before calling `SetWindowPos`.
- `DWMWA_EXTENDED_FRAME_BOUNDS` is always in physical pixels. That is one more
  reason to be PMv2 aware, so every number lives in the same space.
- Optional on Windows 11 with 0 px gaps: there is a setting to request square
  corners via `DWMWA_WINDOW_CORNER_PREFERENCE`. This only works if the app allows
  it; we can't force it on other processes' windows in every case.

### 4.3 Off-screen positioning and clamping

Windows lets a window sit at almost any coordinate. macOS doesn't, which is why
Paneru needs its 5 px sliver. On one monitor, "off-screen" is easy: just position
the window there. Three problems make it hard:

1. **Bleeding onto the next monitor.** A window to the right of monitor A *is*
   on monitor B if B sits to the right. Windows has no way to clip another app's
   window to one monitor. (`SetWindowRgn` on foreign windows breaks DWM frames.
   Don't.) Paneru hits the same wall on macOS.
2. **DPI flips.** When most of a window crosses onto a monitor with a different
   DPI, Windows sends it `WM_DPICHANGED` and the app **resizes itself**. That
   wrecks our widths mid-scroll.
3. **Windows' own rescue.** On display changes and resume, Windows (and some apps)
   pull "lost" windows back on-screen.

**Solution: visible band + parking.**

```
 parking (left)   │◀──────── monitor A work area ────────▶│  monitor B
  ░░░░░░░░░░      │ peek │   visible columns       │ peek │
                  └──────┴─────────────────────────┴──────┘
```

- Each strip computes a **visible band**: the work area plus an optional peek
  margin (default 0) on sides that have **no neighbouring monitor**.
- Columns that intersect the band get real positions. Where a neighbour monitor
  exists, the band edge is the hard monitor edge.
- Columns fully outside the band are **parked**: moved to a spot that touches
  only their own monitor. That means just past an edge with no neighbour
  (usually the bottom edge or an outer side), so the nearest monitor, and
  therefore the DPI, stays the same. The parking spot is computed from the whole
  virtual-screen layout whenever monitors change.
- A column that would cross onto a neighbour monitor gets parked when its
  *visible* edge reaches the boundary. You see it vanish at the bezel instead of
  sliding onto the other screen. Section 5.4 describes the smoother
  thumbnail-overlay alternative.
- Parked windows stay **restored**: not minimized and not hidden. They keep their
  taskbar button and Alt-Tab entry, keep rendering, and come back instantly.
- **Sliver fallback (Paneru-style).** If an app keeps fighting parking, park it
  as a few-pixel sliver at its own monitor's edge instead.

**Never lose a window.** If Strider crashes, parked windows are stranded.
Mitigations, all in M1:

1. Panic hook plus a console/tray quit handler that **unparks everything** to
   on-screen positions before exit.
2. Layout state is written to disk after every change (debounced 500 ms).
3. **On startup**, any window found inside a known parking zone is treated as
   stranded and brought back. Minimized windows are excluded: Windows keeps
   them at (-32000, -32000), off every monitor (confirmed by the M0 probe).
4. A tray item "Bring all windows on-screen" and a CLI flag `strider --rescue`.

**Clamping against what apps allow.** Apps enforce min/max sizes
(`WM_GETMINMAXINFO`). Some refuse to be wider than the screen, and some snap to
character grids (consoles, some editors). After every resize, the positioner
**reads back the real rect**. If it differs, the column stores the real width and
the layout re-flows. We never loop trying to force a size.

---

## 5. Moving windows smoothly without fighting DWM

### 5.1 The rules

1. **During an animation, move only; never resize.** Use `SWP_NOSIZE`. Resizing
   makes the app re-layout on every frame. Chrome, Electron and Office then lag
   and draw torn frames. Width changes happen once: at the start (growing) or at
   the end (shrinking), so the transition hides the jump.
2. **Never block on another app.** `SetWindowPos` on another process's window
   sends it messages. If that app is hung, *we* hang. Use
   `SWP_ASYNCWINDOWPOS` (when the window belongs to another thread, the request is
   posted instead of waited on), always with
   `SWP_NOACTIVATE | SWP_NOZORDER | SWP_NOOWNERZORDER`. Skip windows where
   `IsHungAppWindow` is true.
3. **Batch when sizes change.** For the settle frame, or any layout change that
   resizes several windows at once, use
   `BeginDeferWindowPos` → `DeferWindowPos`×n → `EndDeferWindowPos` so they
   commit together and don't flicker one by one. Leave hung windows out of the
   batch, because one hung window can stall the whole batch.
4. **Time-based, not frame-based.** Each tick computes
   `pos = curve(start, target, (now - t0) / duration)`. If a frame is late, we
   jump to where we should be instead of slowing down.
5. **Coalesce.** If the previous frame's async moves haven't landed yet (the
   window is still not at `expected_rect`), skip that window for this tick
   instead of queueing more moves.
6. **Move only what changes.** Only columns inside or entering the visible band
   move every frame. Parked windows stay still.

> ⚠️ To prove in the M4 spike: is per-window async `SetWindowPos` (rule 2)
> smoother than one `DeferWindowPos` batch per frame? Batches commit together, so
> there is less tearing between neighbours, but they can block. Windows docs don't
> say whether `DeferWindowPos` honours `SWP_ASYNCWINDOWPOS`, so we measure.

### 5.2 Frame pacing

- T4 waits for the compositor: `DwmFlush()` on Windows 10. On Windows 11
  (build 22000+), use `DCompositionWaitForCompositorClock`, which can wait on
  several monitors' clocks at once. Check the OS version at runtime.
- On each wake-up, while an animation is active, T4 posts `FrameTick` to T2.
  When no animation is active, T4 sleeps on an event and uses 0 % CPU.
- Pace to the refresh rate of the monitor being animated. On a 144 Hz screen, use
  144 Hz ticks. Mixed refresh rates are fine because each strip animates on its own.

### 5.3 Curves and snapping

- Hotkey moves: an ease-out cubic over about 180 ms (configurable, 0 means
  instant). Paneru calls this `animation_speed`, where unset means off.
- Gestures: track 1:1 while fingers are down. On release, project the landing
  point from velocity with a **deceleration** factor (Paneru defaults:
  sensitivity 0.35, deceleration 4.0). Snap to the nearest column boundary that
  satisfies the alignment mode, then animate with a critically damped spring so
  it never overshoots or bounces. A "paging" option snaps exactly one column per swipe.

### 5.4 Plan B for perfectly smooth swipes: thumbnail overlay

If moving real windows at 60–144 Hz turns out janky with heavy apps, use the
trick used by some compositor-style tools:

1. When a swipe starts, show a borderless topmost overlay covering the work area.
2. Draw each column as a **live DWM thumbnail** (`DwmRegisterThumbnail` +
   `DwmUpdateThumbnailProperties`). The OS composites these, and moving them costs
   almost nothing.
3. Slide the thumbnails 1:1 with the fingers.
4. On release, move the real windows once to their final spots and remove the overlay.

This also fixes the "vanish at the bezel" pop from 4.3, because thumbnails can be
clipped to the monitor. Cost: more code and a brief moment where the windows are
"pictures". Keep it behind a setting. **To verify in the spike:** do thumbnails of
parked (off-screen, not minimized) windows stay live? We expect yes, since Alt-Tab
shows them. The same overlay could later power a Paneru-style **overview** mode.

---

## 6. Input

### 6.1 Hotkeys

- `RegisterHotKey(hidden_hwnd, id, MOD_WIN | MOD_ALT | MOD_NOREPEAT, vk)`.
  Messages arrive as `WM_HOTKEY` on T2.
- **Conflicts are normal.** Windows owns many Win-key combos: Win+1..9 (taskbar),
  Ctrl+Win+←/→ (virtual desktops), Win+Alt+R/G (Game Bar), Win+arrows (Snap).
  `RegisterHotKey` fails if a combo is taken. The settings UI shows a red "in use
  by Windows or another app" badge and suggests another combo.
- Proposed default family: **Win+Alt+…** (focus ←/→ or H/L like Paneru's
  examples, move with Shift, width cycle, 100 % toggle, center, stack/pop, jump
  1–9). We check each against a real Win11 machine in M1 and drop any that collide.
- **Seen on the dev PC (2026-11-29):** Win+Alt+Left, Win+Alt+Right and Win+Alt+W
  were already taken (pressing them made Windows snap the window to half the
  screen). M1 therefore tries each default and falls back to the same combo with
  Ctrl added (Ctrl+Win+Alt+…), printing what it bound. The M5 settings app
  replaces this with real rebinding.
- Fallback for combos Windows won't release: an optional `WH_KEYBOARD_LL` hook on
  T3 that swallows the combo. It is off by default because it adds latency risk to
  every keystroke.

Actions: focus left/right, move column left/right, cycle width preset, toggle
100 %, center active, stack into the left neighbour / pop out, toggle tabbed,
jump to column 1–9, send to next display, toggle float, toggle HUD.

### 6.2 Modifier + scroll (works on mice *and* touchpads)

- `WH_MOUSE_LL` on T3 catches `WM_MOUSEWHEEL` / `WM_MOUSEHWHEEL`.
  If the modifier (default Win+Alt, configurable) is held, it swallows the event
  (returns 1) and forwards `Pan { dx }` to T2.
- Precision-touchpad two-finger scrolling arrives as **high-resolution wheel
  deltas** (smaller than 120 per notch). So Modifier + two-finger swipe gives near
  1:1 tracking for free. Accumulate fractional deltas.
- End of gesture: no wheel event for about 120 ms → snap.

### 6.3 3/4-finger touchpad swipes

- Windows consumes 3- and 4-finger swipes for Task View and desktop switching.
  Apps don't get a "gesture" API for them.
- Our approach: **Raw Input** from the precision touchpad (HID usage page `0x0D`
  Digitizer, usage `0x05` Touch Pad) with `RIDEV_INPUTSINK`, so we receive contact
  reports while in the background. Count fingers and track their centroid ourselves.
- The OS gesture still fires at the same time. The user must set that gesture to
  **"Nothing"** in *Settings → Bluetooth & devices → Touchpad → Three/Four-finger
  gestures*. The settings UI explains this with a button that opens that page
  (`ms-settings:devices-touchpad`). Paneru has the same requirement on macOS.
- Settings mirror Paneru's: finger count (≥ 3), sensitivity, deceleration,
  natural/reversed, continuous vs paging.
- Parsing HID reports needs the device's report descriptor
  (`HidP_GetCaps` / `HidP_GetUsageValue`). That is the fiddliest code in the
  project, so it gets its own spike in M8.

### 6.4 HUD overlay

- A small bar near the top or bottom of the active monitor. It shows one box per
  column (app icon, title, width), with the visible range highlighted.
- It appears while scrolling and on a hotkey, then fades after about 800 ms.
- Click a box to focus it. Drag a box to reorder columns, which triggers a re-layout
  and animation.
- It is a native layered window on T2, never activated (`WS_EX_NOACTIVATE`), and
  excluded from management by the own-process skip.

### 6.5 Focus stealing

Windows restricts `SetForegroundWindow` for background processes. While handling
a hotkey we have just received input, so it normally works. Where it fails (for
example after a mouse-hook pan), use the known workaround: `AllowSetForegroundWindow`
plus a synthetic Alt key tap with `SendInput` before calling it. Log every failure
so we can see how often it happens.

---

## 7. Which windows to manage

### 7.1 Eligibility (managed at all?)

Based on the Alt-Tab rules. A window is **tileable** only if all of these hold:

- top-level, `IsWindowVisible`, not minimized at the moment we adopt it
- not cloaked (`DWMWA_CLOAKED == 0`)
- has `WS_CAPTION` or (`WS_THICKFRAME` and a non-empty title)
- no `WS_EX_TOOLWINDOW`, no `WS_EX_NOACTIVATE`
- not owned (`GetWindow(hwnd, GW_OWNER)` is null), or the owner is invisible
- not a shell window: `Progman`, `WorkerW`, `Shell_TrayWnd`,
  `Shell_SecondaryTrayWnd`, `Windows.UI.Core.CoreWindow` top-levels such as
  Start, Search and the notification center
- not ours
- nonzero size

### 7.2 Auto-float (managed, but not in the strip)

Float the window if any of these hold:

- `WS_POPUP` and no `WS_CAPTION`
- no `WS_THICKFRAME` (the user can't resize it), or min size equals max size
- dialog class `#32770`, or `WS_EX_DLGMODALFRAME`
- has a visible owner (file pickers, properties sheets)
- `WS_EX_TOPMOST`
- a per-app rule says so

Floating windows keep their own position and stay on top of the strip for that monitor.

### 7.3 Per-app rules

```jsonc
{ "match": { "exe": "Spotify.exe" },                "action": { "float": true } }
{ "match": { "aumid": "Microsoft.WindowsCalculator*" }, "action": { "float": true } }
{ "match": { "exe": "Code.exe" },                   "action": { "width": "66%" } }
{ "match": { "class": "SunAwtFrame", "title": "^Settings" }, "action": { "float": true } }
```

Matchers: `exe`, `class`, `title` (regex), `aumid`. These map to Paneru's
bundle_id / role / title rules. Actions: `float`, `ignore`, `width`, `monitor`,
`tabbed`. The settings UI edits these. There is a "pick a window" button that
captures the next clicked window's exe/class/title. The rules are stored in
`%APPDATA%\Strider\settings.json`, but the UI owns that file; users never need to
open it. The core watches the file and hot-reloads it (like Paneru), so an edit
from any source applies live.

---

## 8. Windows-specific edge cases

### 8.1 UWP / ApplicationFrameHost

- UWP apps (Calculator, Settings, older Store apps) have a top-level
  `ApplicationFrameWindow` owned by **`ApplicationFrameHost.exe`**. The real app
  is a child `Windows.UI.Core.CoreWindow` from a different process.
- **Identity.** Every UWP window reports exe = ApplicationFrameHost.exe. To get the
  real app, read the AppUserModelID via `SHGetPropertyStoreForWindow` →
  `PKEY_AppUserModel_ID`, or find the child CoreWindow and use its PID.
- **Lifecycle.** UWP windows are created **cloaked** and uncloak when shown, so we
  adopt on `EVENT_OBJECT_UNCLOAKED`. When suspended or minimized, the CoreWindow
  detaches. Don't treat that as the window closing.
- WinUI 3 / Windows App SDK desktop apps (like Sortwise) are normal Win32 windows.
  No special case.

### 8.2 Elevated windows and UIPI

- User Interface Privilege Isolation: a normal (medium-integrity) process
  **cannot move or resize windows of elevated (high-integrity) processes**, such
  as Task Manager, admin terminals and installers. `SetWindowPos` fails with
  access denied.
- Low-level hooks may also stop receiving input while an elevated window is
  focused. *To verify in M6*; `RegisterHotKey` is expected to keep working.
- **Plan.**
  1. Detect elevation (`OpenProcessToken` + `TokenElevation`). Treat elevated
     windows as **floating** and show a 🔒 in the HUD.
  2. Optional setting: "Run Strider as administrator at sign-in", using a Task
     Scheduler task with "run with highest privileges" (the same approach other
     tiling WMs use). This needs one UAC prompt at setup, not at every boot.
  3. Not planned: `uiAccess="true"` in the manifest. It needs a signed binary
     installed in Program Files, and code signing costs money. Revisit at release.

### 8.3 Windows that won't move, won't go off-screen, or move themselves

- **Maximized or snapped windows.** `SetWindowPos` on a maximized window gives odd
  results. Call `ShowWindow(SW_RESTORE)` first and remember it was maximized, so
  "100 %" can stand in for it. Windows Snap (Win+arrows, Snap Layouts) fights us.
  Detect snap changes via `LOCATIONCHANGE` and offer "Disable Windows Snap while
  Strider runs" in settings. This uses `SystemParametersInfo` and is reversible.
- **Apps that pull themselves back on-screen** (some Java/Swing apps, launchers,
  games). If a managed window moves away from `expected_rect` three times in 2 s,
  switch it to sliver parking. If it still fights, auto-float it and log it, which
  hints that the user should add a rule.
- **Minimize.** Remove the window from the strip and remember its column index.
  On `MINIMIZEEND`, put it back in the same slot if possible.
- **Hung apps.** Skip them (`IsHungAppWindow`) and retry on the next layout.
- **Size limits.** See 4.3: read back the real rect and accept it.

### 8.4 Per-monitor DPI

- Strider is Per-Monitor-V2 aware (manifest). All coordinates are physical.
- Moving a window to a monitor with a different DPI: first move it **fully onto**
  the target monitor at its current size. Wait for the app's `WM_DPICHANGED`
  resize to settle (a `LOCATIONCHANGE` within about 150 ms, or a timeout). Then
  apply the final size. Otherwise the app's own DPI resize overwrites ours.
- Recompute `frame_insets` and gaps-in-pixels whenever a window's DPI changes
  (`GetDpiForWindow`).
- Parking (4.3) keeps parked windows nearest to their own monitor so they don't
  flip DPI while parked.

### 8.5 Cloaked windows

- "Cloaked" means DWM hides the window even though `IsWindowVisible` is true.
  It happens for windows on **other virtual desktops**, suspended UWP apps, and
  some shell surfaces.
- Check with `DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, …)`. A nonzero value
  means skip it in layout. Never adopt a cloaked window as new.

### 8.6 Virtual desktops

- The **documented** `IVirtualDesktopManager` only offers
  `IsWindowOnCurrentVirtualDesktop`, `GetWindowDesktopId` and
  `MoveWindowToDesktop`, and the last one only works for your *own* windows. There
  is no switch notification and no list of desktops.
- We **won't use the undocumented internal interfaces**. Their GUIDs change across
  Windows builds and break tools on every feature update; the dev machine already
  runs build 26300. Paneru relies on private SkyLight APIs on macOS for the same
  job; we deliberately don't copy that risk.
- **Plan.** Key strips by `GetWindowDesktopId(hwnd)`. Detect a desktop switch
  from a burst of `CLOAKED`/`UNCLOAKED` events plus a `FOREGROUND` change, then
  re-query the foreground window's desktop id. Windows with
  `IsWindowOnCurrentVirtualDesktop == false` are left alone. Windows already hides
  them, so no parking is needed.
- Moving windows *between* desktops stays Windows' job (Task View). We notice and
  re-home the window to the right strip.

### 8.7 Fullscreen apps and games

- Detect fullscreen when a window covers the whole monitor rect (not just the work
  area) and has no caption, or when `SHQueryUserNotificationState` returns
  `QUNS_RUNNING_D3D_FULL_SCREEN` or `QUNS_BUSY`.
- On that monitor, **pause**: don't move anything, hide the HUD, ignore pan
  gestures. Resume when the fullscreen window leaves or loses focus.
- Never touch exclusive-fullscreen D3D windows. Moving them can crash the game or
  switch display modes.
- Browser F11 or video fullscreen in a managed window: treat it as temporarily
  floating, then restore its column on exit.

### 8.8 Explorer restarts, display changes, sleep/wake

| Event | Signal (to hidden top-level window) | Response |
|---|---|---|
| Explorer restarts | `RegisterWindowMessageW("TaskbarCreated")` broadcast | Re-add tray icon (check if Tauri's tray does this itself), re-read work areas, re-layout. WinEvent hooks survive because they belong to our process. |
| Taskbar moved or resized, auto-hide toggled | `WM_SETTINGCHANGE` with `SPI_SETWORKAREA` | Re-read `SPI_GETWORKAREA` / `GetMonitorInfo`, re-layout |
| Monitor plugged in or out, resolution or scale change | `WM_DISPLAYCHANGE`, `WM_DPICHANGED` | **Debounce 1.5 s** (Windows moves windows around itself during this). Rebuild monitors by stable device id, re-home strips, re-layout from saved state. |
| Sleep / resume | `WM_POWERBROADCAST` (`PBT_APMSUSPEND`, `PBT_APMRESUMEAUTOMATIC`) | Save state on suspend. On resume, debounce, rescan windows, restore layout. |
| Session lock / RDP | `WTSRegisterSessionNotification` → `WM_WTSSESSION_CHANGE` | Pause while locked. RDP changes monitors, so treat it like a display change. |

---

## 9. Persistence

- `%APPDATA%\Strider\settings.json`: config and rules. Written by the UI, read
  (and hot-reloaded) by the core.
- `%LOCALAPPDATA%\Strider\layout.json`: per monitor id, per desktop id, an ordered
  list of columns. Each window stores
  `{ hwnd, exe, class, title, aumid, width, column, tile }`.
- **Same session (sleep/wake, Explorer restart):** HWNDs are still valid, so
  restore by HWND.
- **Strider restarted:** HWNDs are still valid, so restore by HWND.
- **After reboot:** HWNDs are new. Match by `(exe, class)` first, then by
  title similarity, then by creation order. Unmatched windows go to the right end.
  Order and widths come back; perfect matching is not promised.
- Writes are atomic: write to a temp file, then rename.

---

## 10. Project layout (planned, not created yet)

```
strider/
├─ Cargo.toml               # workspace
├─ crates/
│  ├─ layout/               # pure Rust: model, layout(), reconcile(); NO windows dep; heavy unit tests
│  ├─ platform/             # thin safe wrappers over Win32: enum windows, styles, DWM, DPI,
│  │                        #   monitors, hooks, SetWindowPos, virtual desktops, raw input
│  ├─ core/                 # T2 loop: events → update → layout → positioner; animator; HUD
│  ├─ probe/                # CLI dev tool: list windows + eligibility, log WinEvents live
│  └─ testwin/              # test app: spawns tricky windows (hung, fixed-size, min-size,
│                           #   popup, owned dialog, self-repositioning) for repeatable tests
├─ app/                     # Tauri 2 app: src-tauri (starts core thread, tray) + React UI
└─ docs/DESIGN.md
```

Planned crates: `windows`, `tauri` 2, `serde`/`serde_json`, `crossbeam-channel`,
`tracing` + `tracing-appender` (rolling log file, which matters for debugging a
WM), `regex`, `notify` (settings hot-reload, same crate Paneru uses),
`thiserror`/`anyhow`. Keep dependencies few. No Bevy (2.5).

> **Rust note: `unsafe`.** Every Win32 call is `unsafe` in Rust, because the
> compiler can't check what the OS does with pointers. The rule here:
> **`unsafe` appears only in `crates/platform`.** Each wrapper is small, documents
> why it is sound, and returns a normal `Result`. Everything above it is safe Rust.

---

## 11. MVP milestone plan

**MVP = M0–M6**: one monitor, one desktop, a usable strip with hotkeys, sizing,
animation, a settings app, and dialogs that don't get tiled. After M6 you can use
it every day. M7–M11 add the rest of the brief.

Each milestone ends with something you can run and demo. The exit criteria are
the definition of done.

### M0: Toolchain and probe (the "can we see everything?" milestone)
- Workspace, local build, `tracing` logs to a file.
- `probe list`: prints each top-level window with exe, class, title, styles,
  window rect vs extended frame bounds, cloaked, DPI, elevated, and the
  eligibility verdict with the reason.
- `probe watch`: logs WinEvents live from the hooks in 3.3.

**Exit:**
- [ ] `probe list` marks as tileable exactly the windows Alt-Tab shows, checked
      with at least 10 apps: Notepad, Explorer, Chrome, Edge, VS Code, Windows
      Terminal, Settings (UWP), Calculator (UWP), Sortwise (WinUI 3), Task Manager
      (elevated). Disagreements are listed with reasons.
- [ ] `probe watch` logs open, close, focus, minimize, move and cloak for each of those apps.
- [ ] Frame insets are printed and match the visible border at 100 % and 150 % scale.

### M1: Static strip on one monitor
- Adopt existing windows at startup, left to right in current x order.
- New windows open right of the focused column; closed windows are removed.
- Work area, inner and outer gaps (including 0 px), parking (4.3), all hotkeys
  for focus/move left-right (instant, no animation yet).
- Rescue on exit, startup rescue, `--rescue` flag.

**Status (2026-11-29):** built (`crates/core`, `crates/strider`, `crates/testwin`)
and tested with 5 `strider-testwin` windows at 125 %. Window-manager quit is via
Win+Alt+Q or Ctrl+C; the tray arrives in M5.

**Exit:**
- [x] Measured gaps between visible frames equal the config (8 DIP = 10 px at 125 %):
      x = 10, 802, 1594 for 782 px windows. *Still to check: real apps, 100 %/150 %, `--gap 0`.*
- [x] Focus right brings the focused window fully into view (last column flush at the
      right edge, earlier ones peek or park).
- [x] Quitting with Win+Alt+Q restores every window to its exact original rect.
      *Ctrl+C path built but not yet exercised in a test.*
- [x] After a hard kill (`Stop-Process -Force`), `strider --rescue` (also run
      automatically at startup) brought both stranded parked windows back on-screen.
- [x] `crates/layout` has unit tests for gaps, order, insert-right-of-focused and removal (34 pass).
- [ ] Known M1 limits: rescued windows all land centered (they overlap); virtual-desktop
      switches remove and re-add windows (order lost until M9); maximize via title
      double-click isn't noticed until the next layout change.

### M2: Sizing
- Width presets 25/33/50/66/75 % (cycle), optional 150/200 %, 100 % toggle,
  center vs edge-align focused column (setting), respect min/max sizes with
  read-back (4.3).
- User drag-resize adopts the new width. User drag-move reorders by drop position.

**Status (2026-11-29):** built and tested with `strider-testwin` at 125 %. New
hotkeys: width down (Win+Alt+Shift+W), 100 % toggle (Win+Alt+F, Ctrl added on
the dev PC), center (Win+Alt+C). `--wide` adds 150/200 % to the cycle.

**Exit:**
- [x] Every preset gives columns that tile the work area exactly (unit-tested for
      6 widths incl. 100/125/150 % work areas × 4 gap sizes).
- [x] An app with a min width larger than the preset (`strider-testwin --min-width 1100`)
      keeps its real width, and neighbours re-flow with no move loop: 1 move,
      then accepted once the same width is seen on two checks 250 ms apart.
- [x] Center and edge-align both pass unit tests for first, middle and last columns.
- [x] Drag-resize keeps the new width; drag-move by title bar reorders (simulated
      mouse drag on test windows).

### M3: Pinned columns
- Pin a column to the left or right edge of the viewport. The rest of the strip
  scrolls in the remaining space.

**Status (2026-11-29):** built and tested. Win+Alt+P pins the focused window to
the left edge (Win+Alt+Shift+P: right edge); same key again unpins.

How it works (`layout::geometry`): pinned columns get fixed rectangles at the
edges, stacking in strip order. Their fraction widths are a share of the whole
screen; scrolling columns' fractions are a share of the **scroll area** left
beside the pins, so a 1/3 pin plus two 50 % columns fill the screen exactly.
The pin edges act like neighbour-monitor edges: nothing slides underneath a pin,
columns that would cross it are parked. Pinned columns keep their slot in the
strip, which is why unpinning puts them straight back. Pins may not leave less
than a fifth of the screen for scrolling.

**Exit:**
- [x] A pinned column stays still while focus moves through 5 other columns
      (end-to-end: 8 focus moves across 6 test windows, pinned frame unchanged).
- [x] Unpinning returns it to its old strip position (strip order identical
      before and after). Layout unit tests cover it (8 pin tests, 51 total).

### M4: Animation (spike first)
- Spike: compare per-window async `SetWindowPos` with one `DeferWindowPos` batch
  per frame using Chrome, VS Code, Teams/Slack and Terminal. Record frame times.
- Then build the animator thread (T4), time-based easing, move-only frames, a
  settle frame for resizes, and coalescing.

**Status (2026-11-29):** built and tested with test windows. Animator thread on
`DwmFlush`, time-based ease-out, move-only frames, grow-first/shrink-last, settle
paused while animating. Default **async** (see the spike). Options: `--anim-ms`,
`--anim-mode async|defer`.

**Exit:**
- [x] A spike write-up in [`docs/spike-animation.md`](spike-animation.md) with numbers
      and the chosen approach (async). *Heavy real apps still to measure.*
- [x] Scrolling across 6 windows at 60 Hz: **0 late frames** in all 24 measured
      animations (11–12 frames per 180 ms).
- [x] A deliberately hung `testwin` (`--hang-after 3`) never freezes Strider:
      hotkeys handled in ≤ 1.7 ms while it was "not responding".
- [x] Animation duration 0 gives instant moves (`--anim-ms 0` skips the animator).

### M5: Settings app and tray (Tauri + React)
- Tray menu (open settings, pause/resume, rescue, quit), run at sign-in.
- Pages: General (gaps, alignment, animation), Hotkeys (record a combo, conflict
  badge), Rules (placeholder until M6), About.
- Live apply: UI → `invoke` → core command → re-layout. The core emits state back.
  The settings file is also hot-reloaded.

**Status (2026-11-30):** built (`app/`, Tauri 2.13 + React 19) and tested on the
real app, driven through WebView2's DevTools port.

**Exit:**
- [x] Changing a gap re-lays out on screen in under 100 ms with no restart
      (core applied it in 0.6 ms; test windows' gaps 10,10 → 0,0).
- [x] Choosing a combo already used by Windows shows the conflict badge and doesn't
      save it (badge "taken…; kept Ctrl+Win+Alt+Left", settings.json unchanged).
      *Hotkeys are picked with modifier chips + a key list, not recorded: Windows
      swallows many Win-key combos before a webview sees them.*
- [x] Closing settings destroys the webview: 6 WebView2 processes / 328 MB → 0;
      Strider keeps running in the tray. A second launch reopens settings.
- [x] Settings survive a restart (gap 0 came back after quit + relaunch).

### M6: Floating, rules, elevation (MVP complete)
- Eligibility and auto-float heuristics (7.1, 7.2), per-app rules with the
  window picker, elevated-window detection and the 🔒 float, optional "run as admin" task.

**Exit:**
- [ ] File-open dialog, Properties dialog, a UAC-launched installer, Task
      Manager, a splash screen and a fixed-size `testwin` window all float. None
      are tiled. Checked on a written list of 15 apps.
- [ ] A rule created with the picker applies to the next window of that app with no restart.
- [ ] You use Strider for 2 full working days without needing `--rescue`. Issues get logged in `docs/dogfood.md`.

### M7: Stacking and tabs
- Stack into left neighbour / pop out, resizable heights (drag, hotkey, height
  presets 25–75 % like Paneru), tabbed mode with only the active tile visible
  (others parked behind it) and a small tab strip in the HUD.

**Exit:**
- [ ] Stack 3 windows and resize the middle one. Heights persist through focus changes.
- [ ] Tabbed mode: switching tabs shows the right window with no flicker of the others.

### M8: Gestures and HUD
- Modifier+scroll pan with snap (6.2), HUD with click and drag-reorder (6.4).
- Spike: raw-input touchpad parsing (6.3), then 3/4-finger swipes with inertia
  and paging. Thumbnail overlay (5.4) only if M4 numbers say it's needed.

**Exit:**
- [ ] Modifier + two-finger swipe tracks the fingers 1:1 (no visible lag at 60 Hz) and snaps on release.
- [ ] A 3-finger swipe (with the Windows gesture set to Nothing) pans and snaps.
- [ ] Dragging a HUD box reorders the strip, and the HUD never steals focus.

### M9: Multi-monitor and virtual desktops
- One strip per monitor and per desktop, per-monitor disable, send to next display
  (DPI-safe move, 8.4), parking with neighbours (4.3), desktop-switch detection (8.6).

**Exit:**
- [ ] With 2 **side-by-side** monitors at different scales (e.g. 100 % + 150 %),
      no window bleeds onto the wrong monitor at rest. This is the setup that
      breaks Paneru on macOS, so we test it on purpose. Send-to-display lands with
      the right width.
- [ ] Switching virtual desktops shows each desktop's own strip. Switching back restores it.
- [ ] A disabled monitor's windows are never touched.

### M10: Resilience and persistence
- Save/restore (section 9), Explorer restart, display change debounce,
  sleep/wake, session lock, fullscreen/game pause (8.7, 8.8).

**Exit:**
- [ ] `taskkill /f /im explorer.exe` followed by restarting Explorer: tray is back, layout intact.
- [ ] Sleep and wake with a monitor unplugged meanwhile: layout restored after resume.
- [ ] Reboot: column order and widths restored for at least 80 % of windows of a fixed 8-app set.
- [ ] A fullscreen game or F11 browser is never moved, and the HUD stays hidden.

### M11: Packaging
- Tauri bundler (NSIS installer), autostart, uninstall cleanup, crash log location.
- Code signing and SmartScreen: same issue as Sortwise. Decide on signing before
  public release; until then, document the "More info → Run anyway" step.
- If any code is ever copied or adapted from Paneru, keep its MIT notice in a
  `THIRD_PARTY_NOTICES` file. Borrowing ideas alone needs no notice.

**Exit:**
- [ ] Clean install and uninstall on a fresh Windows 10 22H2 VM and a Windows 11 VM.
- [ ] README with known limitations (elevated windows, gestures setting, Snap).

---

### Status after M6–M11 (2026-11-30)

M6–M10 are built, along with the ChainYourMac feature set:
- floating (per-app rule plus a hotkey) and per-app width/slot rules;
- stacks, tabs with a clickable tab bar, bento / pop out all, equalize heights, pop out left;
- focus border, dim inactive, and a strip indicator with click to jump and drag to reorder (fully styleable);
- focus first/last and jump 1–9;
- Ctrl+Alt + wheel pan with snap (a low-level mouse hook on its own thread);
- keep original height;
- one strip per display and virtual desktop, plus send to next display;
- session restore;
- recovery after display changes, work-area changes, power resume, session unlock and TaskbarCreated;
- CLI and `strider://` automation.

M11 packaging produces an NSIS installer from `npx tauri build`.

**Verification:** 51 end-to-end checks (T01–T51: real hotkeys, mouse and settings-window input on test windows) and 83 unit tests all pass.

**Not built:**
- raw 3/4-finger gestures;
- Quick Layouts/undo, jump search, a shortcut sheet, saved setups, focus-follows-mouse, auto-update.

**Not testable on this one-monitor PC:** multi-monitor behaviour and real sleep/resume. Both are code-reviewed, and the system messages are simulated in T27.

## 12. Testing strategy

- **Unit (most bugs live here):** `crates/layout`, covering gaps, presets, DPI
  conversion, alignment, pinning, stacking, parking decisions, reconcile diffs.
  Run with `cargo test`. A fake `Window` trait implementation (Paneru-style) lets
  the core loop run in tests without real windows.
- **Harness:** `crates/testwin` creates reproducible tricky windows. Manual test
  scripts list the steps and the expected result for each milestone's exit criteria.
- **Real-app matrix:** a checklist of about 15 apps (see M0/M6), retested at each milestone.
- **Logs:** every positioner call, rejected move, focus failure and read-back
  mismatch goes to a rolling log file. A WM is impossible to debug without them.

## 13. Risks and open questions

| Risk | Impact | Plan |
|---|---|---|
| Real-window animation is janky with heavy apps | Feels cheap | M4 spike with numbers; thumbnail overlay fallback (5.4) |
| Off-screen windows bleed onto neighbour monitors (Paneru's known issue) | Visual glitches | Visible band + parking (4.3); thumbnails during swipes; tested in M9 |
| Hotkey collisions with Windows | Bad defaults | Conflict detection in UI; Win+Alt family; optional LL hook |
| Touchpad raw-input parsing varies by vendor | Gestures unreliable | Spike in M8; Modifier+scroll always works as a fallback |
| No documented virtual-desktop events | Wrong strip shown | Cloak-burst detection plus re-query; never use undocumented COM |
| Elevated windows can't be managed | Gaps in the strip | Float plus 🔒; optional run-as-admin task |
| Crash strands windows off-screen | Users lose windows | Rescue on exit, startup and CLI (M1, not later) |
| Name similarity to "ChainYourMac" | Trademark trouble | Keep an original name (Strider or another) |

Open questions to settle during the build:

1. Does `DeferWindowPos` respect `SWP_ASYNCWINDOWPOS`? (M4 spike)
2. Do DWM thumbnails of parked windows stay live? (M4/M8)
3. Do low-level hooks still fire while an elevated window is focused? (M6)
4. Does Tauri's tray re-create itself after `TaskbarCreated`, or do we handle it? (M10)
5. Which monitor's DPI does Windows assign to a window that sits on *no* monitor? (M1. It decides where the parking spots go.)

## 14. Post-MVP ideas (from Paneru)

- **Overview mode**: zoomed-out view of the whole strip, built on the thumbnail
  overlay (5.4). Paneru triggers it with a 4-finger vertical swipe.
- **Focus follows mouse**, with optional mouse warp between displays.
- **Title-bar drag to reorder** columns, as well as the HUD.
- **CLI control** (`strider send <command>`, query, subscribe) over a named pipe,
  for scripting and status bars.
- **Virtual "rows"** (several strips stacked vertically on one desktop). Paneru
  marks this experimental, so it stays last.
