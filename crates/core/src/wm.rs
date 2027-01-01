//! The window manager.
//!
//! One [`Screen`] (a strip) per display per virtual desktop. Flow for every
//! input (DESIGN.md 3.2):
//! 1. update the strip model (`strider_layout::model`),
//! 2. `layout::plan()` turns it into rectangles (pure, unit-tested),
//! 3. [`Wm::apply`] moves (or animates) only windows whose target changed,
//! 4. a "settle" pass checks where windows actually ended up (DESIGN.md 4.3),
//! 5. overlays follow: focus border, dimming, tab bars, strip indicator.

use std::collections::{BTreeMap, HashMap, VecDeque};
use std::sync::mpsc::{Receiver, Sender};
use std::time::{Duration, Instant};

use serde::Serialize;
use strider_layout::classify::Verdict;
use strider_layout::geom::{Insets, Rect};
use strider_layout::gesture::{Axis, Gesture};
use strider_layout::layout::{
    Align, Area, HardEdges, LayoutConfig, Placement, Span, fraction_of, geometry, plan, reserve_edges,
    scroll_for_focus, scroll_to_center, tab_bars, usable,
};
use strider_layout::model::{
    Column, ColumnMode, MAX_WEIGHT, MIN_WEIGHT, PinSide, Strip, Tile, WidthSpec, WinId,
    restore_like,
};
use strider_layout::overview::fit_overview;
use strider_layout::parking::{is_off_all_monitors, parking_spot, sliver};
use strider_layout::zones::{ZoneTemplate, zone_at, zone_plan, zone_rects};
use strider_platform::animator::Animator;
use strider_platform::cheatsheet::CheatSheet;
use strider_platform::console;
use strider_platform::events::{Hooks, WinEvent, WinEventKind};
use strider_platform::host::{self, Host, HostMsg, Mods, SystemChange};
use strider_platform::island::{Island, IslandDot, IslandModel};
use strider_platform::monitor::{self, MonitorInfo};
use strider_platform::overlay::{self, Border, Dims, Outlines, OverlayEvent, TabBars, TabModel};
use strider_platform::overview::{Overview, OverviewItem};
use strider_platform::position::{self, Placed};
use strider_platform::search::{Search, SearchItem};
use strider_platform::toast::Toast;
use strider_platform::vdesk::VirtualDesktops;
use strider_platform::window::{self, WindowInfo};
use strider_platform::zone_overlay::ZoneOverlay;

use crate::anim::{AnimMode, Stats, WinAnim, ease_out_expo, lerp};
use crate::rescue;
use crate::session::{LiveWin, SavedColumn, SavedScreen, SavedTile, Session, match_windows};
use crate::settings::{Combo, IndicatorStyle, Rule, Settings, parse_color_or, percent_to_fraction};

/// Runtime settings (from the settings file, or the terminal's flags).
#[derive(Clone, Debug)]
pub struct Options {
    /// Gap between columns, in DIPs (scaled by the monitor's DPI).
    pub inner_gap: i32,
    /// Gap at the work-area edges, in DIPs.
    pub outer_gap: i32,
    pub align: Align,
    /// If not empty, only manage windows of these executables (e.g.
    /// `strider-testwin.exe`). Handy for safe testing.
    pub only_exe: Vec<String>,
    /// Add 150 % and 200 % to the width cycle (columns wider than the screen).
    pub wide_presets: bool,
    /// Log every window move and animation timings.
    pub verbose: bool,
    /// Animation length in ms; 0 = instant moves (DESIGN.md 5.3).
    pub anim_ms: u32,
    /// How frames move windows (the M4 spike compares the two).
    pub anim_mode: AnimMode,
    /// Exact hotkeys to use (from saved settings). `None` = the defaults,
    /// adding Win to any that are taken (first run, terminal mode).
    pub hotkeys: Option<Vec<(Action, Combo)>>,
    /// A second shortcut for an action, on top of its main one.
    pub extra_hotkeys: Vec<(Action, Combo)>,
    /// Width presets as fractions, cycled by "cycle width".
    pub presets: Vec<f32>,
    pub focus_border: bool,
    /// 0xRRGGBB.
    pub border_color: u32,
    /// DIPs.
    pub border_width: i32,
    pub border_glow: bool,
    pub outline_others: bool,
    /// 0xRRGGBB.
    pub outline_color: u32,
    pub dim_inactive: bool,
    /// 0–255.
    pub dim_alpha: u8,
    pub indicator: bool,
    pub rules: Vec<Rule>,
    pub app_workspaces: BTreeMap<String, String>,
    pub preview_reconnect: bool,
    pub display_workspaces: BTreeMap<String, String>,
    pub disabled_displays: Vec<String>,
    pub restore_session: bool,
    /// Restoring a layout minimizes the windows that aren't in it.
    pub layout_hides_others: bool,
    /// Names for numbered workspaces ("1" to "9").
    pub workspace_names: std::collections::BTreeMap<String, String>,
    pub indicator_style: IndicatorStyle,
    /// Windows keep the height they opened with (aligned to the top).
    pub keep_height: bool,
    /// Ctrl+Alt + mouse wheel / two-finger swipe pans the strip.
    pub scroll_pan: bool,
    /// Zone layout for Ctrl+Alt+Z.
    pub zone_template: ZoneTemplate,
    /// Shift+drag shows the zone picker (otherwise every drag does).
    pub zone_snap_shift: bool,
    /// Three- and four-finger touchpad swipes.
    pub gestures: bool,
    /// CapsLock + one key runs actions (the two-key layer).
    pub caps_layer: bool,
    /// Space kept free at the edges of every display, in DIPs.
    pub reserve: Insets,
    /// Resting the mouse on a tiled window focuses it.
    pub focus_follows_mouse: bool,
    /// Keyboard focus changes bring the mouse pointer along.
    pub mouse_follows_focus: bool,
    /// Start paused: touch no windows until resumed.
    pub start_paused: bool,
}

impl Default for Options {
    fn default() -> Self {
        let mut o = Self {
            inner_gap: 8,
            outer_gap: 8,
            align: Align::Edge,
            only_exe: Vec::new(),
            wide_presets: false,
            verbose: false,
            anim_ms: 180,
            anim_mode: AnimMode::Async,
            hotkeys: None,
            extra_hotkeys: Vec::new(),
            presets: Vec::new(),
            focus_border: true,
            border_color: 0x2B8CFF,
            border_width: 3,
            border_glow: false,
            outline_others: false,
            outline_color: 0x5C5C60,
            dim_inactive: false,
            dim_alpha: 76,
            indicator: true,
            rules: Vec::new(),
            app_workspaces: BTreeMap::new(),
            preview_reconnect: false,
            display_workspaces: BTreeMap::new(),
            disabled_displays: Vec::new(),
            restore_session: true,
            layout_hides_others: false,
            workspace_names: Default::default(),
            indicator_style: IndicatorStyle::default(),
            keep_height: false,
            scroll_pan: true,
            zone_template: ZoneTemplate::Priority,
            zone_snap_shift: true,
            gestures: true,
            caps_layer: true,
            reserve: Insets::default(),
            focus_follows_mouse: false,
            mouse_follows_focus: false,
            start_paused: false,
        };
        Settings::default().apply_to(&mut o);
        o.hotkeys = None;
        o
    }
}

/// Requests from the settings app or the CLI (DESIGN.md 3.1: T1 → T2).
/// `Apply` carries a whole `Settings`, so it is the big variant; commands are
/// rare (one per settings change), so boxing would only add noise.
#[allow(clippy::large_enum_variant)]
pub enum Command {
    /// Apply new settings live; reply with the resulting state.
    Apply(Settings, Sender<Report>),
    /// Just report the current state.
    Report(Sender<Report>),
    /// Sign of life (see the app's watchdog).
    Ping(Sender<()>),
    /// Put every window back and stop tiling until `Resume`.
    Pause,
    Resume,
    /// Bring back windows stranded off-screen; reply with how many.
    Rescue(Sender<usize>),
    /// Run a hotkey action (CLI / `strider://` URLs).
    Run(Action),
    /// List app windows (for the per-app rule picker).
    Windows(Sender<Vec<AppWindow>>),
    RecoverSelected(Vec<String>, Sender<usize>),
    /// A live picture of every strip (the Windows page in settings).
    Strips(Sender<Vec<StripView>>),
    DesktopActions(Sender<Action>),
    Rewind(String, u64, Sender<bool>),
    /// Do something to one window from settings: focus it, then run an
    /// action on it or set its width. Replies false if it isn't tiled.
    WindowOp(isize, WinOp, Sender<bool>),
    /// Remember the arrangement on screen for this display setup (beta);
    /// replies with the profile's name.
    SaveDisplayProfile(Sender<Result<String, String>>),
    /// Save the windows on screen now as a named layout; replies with how
    /// many windows it holds.
    SaveLayout(String, Sender<Result<usize, String>>),
    /// Arrange the open windows like a saved layout; replies with how many
    /// windows were placed.
    ApplyLayout(String, Sender<Result<usize, String>>),
    /// Icons for these windows' apps (one per app), for settings.
    Icons(Vec<isize>, Sender<Vec<AppIcon>>),
    /// Go to an app's most recently used window, by executable name, on
    /// whatever workspace it is. Replies false if it isn't tiled.
    FocusApp(String, Sender<bool>),
    /// Show or hide the scratchpad window, whichever window has focus.
    ShowScratchpad(bool),
    /// Show workspace 1-9 on this display. Replies false if it can't.
    ShowWorkspace(String, u8, Sender<bool>),
    /// Show a short notice at the bottom of the screen.
    Notify(String),
    /// Put windows back and stop the core thread.
    Quit,
}

/// One hotkey's outcome after (re-)registering.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HotkeyStatus {
    pub action: &'static str,
    pub label: &'static str,
    /// The combo that is actually active now.
    pub combo: String,
    /// The combo that was asked for.
    pub requested: String,
    /// False if `requested` couldn't be registered (taken by Windows or
    /// another app). The previous combo then stays active.
    pub ok: bool,
    pub note: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplayInfo {
    pub name: String,
    pub size: String,
    pub primary: bool,
    pub enabled: bool,
    pub windows: usize,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppWindow {
    /// The window handle as text (see [`WinView::id`]).
    pub id: String,
    pub exe: String,
    pub title: String,
    pub tiled: bool,
    pub reason: String,
    pub mini: bool,
}

/// One app's icon, as a PNG data URL.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppIcon {
    pub exe: String,
    pub data: String,
}

/// What settings can do to one window.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum WinOp {
    Mini,
    /// Bring it into view and focus it.
    Focus,
    /// Focus it, then run this action on it (pin, full width, move, ...).
    Run(Action),
    /// Focus it and set its column width (fraction of the screen).
    Width(f32),
    Pair { right: isize, percent: u8 },
}

/// One window in a [`ColumnView`].
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WinView {
    /// The window handle as text (a JS number can't hold every handle).
    pub id: String,
    pub title: String,
    pub exe: String,
    /// The visible tab / focused tile of its column.
    pub active: bool,
    /// It flashed for attention and hasn't been looked at yet.
    pub attention: bool,
}

/// One column of a strip.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ColumnView {
    /// Share of the screen width, in percent.
    pub width: u32,
    /// "left", "right" or null.
    pub pinned: Option<&'static str>,
    pub tabbed: bool,
    pub windows: Vec<WinView>,
}

/// One display's strip.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StripView {
    pub history: Vec<(u64, &'static str)>,
    pub focusing: bool,
    pub display: String,
    pub primary: bool,
    /// "strip", "bento" or "zones".
    pub mode: &'static str,
    pub focused: Option<usize>,
    pub columns: Vec<ColumnView>,
    /// The workspace showing (1-9).
    pub workspace: u8,
    /// Every workspace with windows, and how many.
    pub workspaces: Vec<(u8, usize)>,
}

/// State the settings app shows.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    pub recovery_apps: Vec<String>,
    pub mini_ids: Vec<(String, String)>,
    /// The scratchpad window: id, app, and whether it is on screen.
    pub scratchpad: Option<(String, String, bool)>,
    pub hotkeys: Vec<HotkeyStatus>,
    /// Second shortcuts, for the actions that have one.
    pub extra_hotkeys: Vec<HotkeyStatus>,
    pub paused: bool,
    pub windows: usize,
    pub monitor: String,
    pub displays: Vec<DisplayInfo>,
    pub display_key: String,
    pub focus_border: bool,
    pub dim_inactive: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Action {
    FocusLeft,
    FocusRight,
    FocusUp,
    FocusDown,
    MoveLeft,
    MoveRight,
    MoveUp,
    MoveDown,
    CycleWidth,
    CycleWidthBack,
    ToggleFull,
    Center,
    StackLeft,
    StackRight,
    PopOut,
    ToggleTabs,
    Taller,
    Shorter,
    Bento,
    PopOutAll,
    PinLeft,
    PinRight,
    NextDisplay,
    ToggleBorder,
    ToggleDim,
    Quit,
    FocusFirst,
    FocusLast,
    /// Jump to window 1–9 on the strip.
    Jump(u8),
    EqualizeHeights,
    /// Take the window out of the strip (floating) or put it back.
    ToggleFloat,
    /// Zones on/off for the current display.
    ToggleZones,
    /// Next zone layout (turns zones on if they are off).
    NextZoneLayout,
    /// Overview: the whole strip zoomed out, live.
    Overview,
    /// Jump search: type to find any window.
    JumpSearch,
    PopOutLeft,
    /// Undo the last layout change.
    Undo,
    /// Go to the window asking for attention (it flashed its taskbar button).
    FocusAttention,
    /// Focus mode: centre this window at a comfortable width, dim the rest.
    ToggleFocusMode,
    CommandBar,
    StartWorkspace,
    /// Focus the window in use on the next display, moving nothing.
    FocusDisplay,
    /// Fill the screen with 2, 3, 4 or 1 windows (again: the next count).
    Fill,
    Wider,
    Narrower,
    /// Show numbered workspace 1-9 on this display.
    Workspace(u8),
    /// Send the focused window to workspace 1-9 and stay here.
    SendToWorkspace(u8),
    /// Show or hide the scratchpad window.
    Scratchpad,
    /// Make the focused window the scratchpad, or tile it again.
    SetScratchpad,
}

const JUMP_IDS: [&str; 9] = [
    "jump-1", "jump-2", "jump-3", "jump-4", "jump-5", "jump-6", "jump-7", "jump-8", "jump-9",
];
const WORKSPACE_IDS: [&str; 9] = [
    "workspace-1", "workspace-2", "workspace-3", "workspace-4", "workspace-5", "workspace-6",
    "workspace-7", "workspace-8", "workspace-9",
];
const SEND_IDS: [&str; 9] = [
    "send-to-workspace-1", "send-to-workspace-2", "send-to-workspace-3", "send-to-workspace-4",
    "send-to-workspace-5", "send-to-workspace-6", "send-to-workspace-7", "send-to-workspace-8",
    "send-to-workspace-9",
];
const JUMP_LABELS: [&str; 9] = [
    "jump to window 1",
    "jump to window 2",
    "jump to window 3",
    "jump to window 4",
    "jump to window 5",
    "jump to window 6",
    "jump to window 7",
    "jump to window 8",
    "jump to window 9",
];

const CA: Mods = Mods {
    win: false,
    alt: true,
    ctrl: true,
    shift: false,
};
const CAS: Mods = Mods {
    win: false,
    alt: true,
    ctrl: true,
    shift: true,
};
/// Ctrl+Win+Alt.
const CWA: Mods = Mods {
    win: true,
    alt: true,
    ctrl: true,
    shift: false,
};
const LEFT: u32 = 0x25;
const UP: u32 = 0x26;
const RIGHT: u32 = 0x27;
const DOWN: u32 = 0x28;
const LBRACKET: u32 = 0xDB;
const RBRACKET: u32 = 0xDD;
const EQUALS: u32 = 0xBB;
const MINUS: u32 = 0xBD;

/// Default hotkeys, ChainYourMac-style on Ctrl+Alt (⌃⌥ on a Mac):
/// (action, modifiers, virtual key, key name, description).
pub const BINDINGS: &[(Action, Mods, u32, &str, &str)] = &[
    (Action::CommandBar, CAS, b'K' as u32, "K", "open the command bar"),
    (Action::StartWorkspace, CAS, b'W' as u32, "W", "start your pinned workspace"),
    (Action::FocusLeft, CA, LEFT, "Left", "focus left"),
    (Action::FocusRight, CA, RIGHT, "Right", "focus right"),
    (
        Action::FocusUp,
        CA,
        UP,
        "Up",
        "focus up in stack / previous tab",
    ),
    (
        Action::FocusDown,
        CA,
        DOWN,
        "Down",
        "focus down in stack / next tab",
    ),
    (Action::MoveLeft, CAS, LEFT, "Left", "move left"),
    (Action::MoveRight, CAS, RIGHT, "Right", "move right"),
    (Action::MoveUp, CAS, UP, "Up", "move up in stack"),
    (Action::MoveDown, CAS, DOWN, "Down", "move down in stack"),
    (Action::CycleWidth, CA, b'R' as u32, "R", "cycle width"),
    (
        Action::CycleWidthBack,
        CAS,
        b'R' as u32,
        "R",
        "cycle width backwards",
    ),
    (Action::ToggleFull, CA, b'F' as u32, "F", "full width"),
    (Action::Center, CA, b'C' as u32, "C", "center"),
    (
        Action::StackLeft,
        CA,
        LBRACKET,
        "[",
        "stack into left column",
    ),
    (
        Action::StackRight,
        CA,
        RBRACKET,
        "]",
        "stack into right column",
    ),
    (Action::PopOut, CAS, RBRACKET, "]", "pop out of stack"),
    (
        Action::ToggleTabs,
        CAS,
        b'T' as u32,
        "T",
        "tabs on/off for this stack",
    ),
    (Action::Taller, CA, EQUALS, "=", "taller in stack"),
    (Action::Shorter, CA, MINUS, "-", "shorter in stack"),
    (
        Action::Bento,
        CA,
        b'B' as u32,
        "B",
        "bento: stack windows into a grid",
    ),
    (
        Action::PopOutAll,
        CAS,
        b'B' as u32,
        "B",
        "pop out all: every window side by side",
    ),
    (
        Action::PinLeft,
        CA,
        b'P' as u32,
        "P",
        "pin to left edge / unpin",
    ),
    (
        Action::PinRight,
        CAS,
        b'P' as u32,
        "P",
        "pin to right edge / unpin",
    ),
    (
        Action::NextDisplay,
        CA,
        b'N' as u32,
        "N",
        "send to next display",
    ),
    (
        Action::ToggleBorder,
        CAS,
        b'O' as u32,
        "O",
        "focus border on/off",
    ),
    (
        Action::ToggleDim,
        CAS,
        b'D' as u32,
        "D",
        "dim inactive on/off",
    ),
    (
        Action::Quit,
        CAS,
        b'Q' as u32,
        "Q",
        "quit (puts windows back)",
    ),
    (Action::FocusFirst, CA, 0x24, "Home", "focus first window"),
    (Action::FocusLast, CA, 0x23, "End", "focus last window"),
    (Action::Jump(1), CA, b'1' as u32, "1", "jump to window 1"),
    (Action::Jump(2), CA, b'2' as u32, "2", "jump to window 2"),
    (Action::Jump(3), CA, b'3' as u32, "3", "jump to window 3"),
    (Action::Jump(4), CA, b'4' as u32, "4", "jump to window 4"),
    (Action::Jump(5), CA, b'5' as u32, "5", "jump to window 5"),
    (Action::Jump(6), CA, b'6' as u32, "6", "jump to window 6"),
    (Action::Jump(7), CA, b'7' as u32, "7", "jump to window 7"),
    (Action::Jump(8), CA, b'8' as u32, "8", "jump to window 8"),
    (Action::Jump(9), CA, b'9' as u32, "9", "jump to window 9"),
    (
        Action::EqualizeHeights,
        CA,
        b'0' as u32,
        "0",
        "equalize heights in stack",
    ),
    (
        Action::ToggleFloat,
        CA,
        b'T' as u32,
        "T",
        "float / unfloat window",
    ),
    (Action::ToggleZones, CA, b'Z' as u32, "Z", "zones on/off"),
    (
        Action::Overview,
        CA,
        b'O' as u32,
        "O",
        "overview: see every window",
    ),
    // Ctrl+Alt+Space is often taken (the Claude app's quick entry, launchers),
    // so jump search defaults to J; CapsLock+Space works too.
    (
        Action::JumpSearch,
        CA,
        b'J' as u32,
        "J",
        "jump search: find any window",
    ),
    (
        Action::NextZoneLayout,
        CAS,
        b'Z' as u32,
        "Z",
        "next zone layout",
    ),
    (
        Action::PopOutLeft,
        CAS,
        LBRACKET,
        "[",
        "pop out of stack to the left",
    ),
    (
        Action::Undo,
        CA,
        b'U' as u32,
        "U",
        "undo the last layout change",
    ),
    (
        Action::FocusAttention,
        CA,
        b'G' as u32,
        "G",
        "go to the window asking for attention",
    ),
    (
        Action::ToggleFocusMode,
        CAS,
        b'F' as u32,
        "F",
        "focus mode: center this window, dim the rest",
    ),
    (
        Action::FocusDisplay,
        CAS,
        b'N' as u32,
        "N",
        "focus the next display",
    ),
    (
        Action::Fill,
        CA,
        b'V' as u32,
        "V",
        "fill the screen with 2, 3, 4 or 1 windows",
    ),
    (Action::Workspace(1), CAS, b'1' as u32, "1", "show workspace 1"),
    (Action::Workspace(2), CAS, b'2' as u32, "2", "show workspace 2"),
    (Action::Workspace(3), CAS, b'3' as u32, "3", "show workspace 3"),
    (Action::Workspace(4), CAS, b'4' as u32, "4", "show workspace 4"),
    (Action::Workspace(5), CAS, b'5' as u32, "5", "show workspace 5"),
    (Action::Workspace(6), CAS, b'6' as u32, "6", "show workspace 6"),
    (Action::Workspace(7), CAS, b'7' as u32, "7", "show workspace 7"),
    (Action::Workspace(8), CAS, b'8' as u32, "8", "show workspace 8"),
    (Action::Workspace(9), CAS, b'9' as u32, "9", "show workspace 9"),
    (Action::SendToWorkspace(1), CWA, b'1' as u32, "1", "send window to workspace 1"),
    (Action::SendToWorkspace(2), CWA, b'2' as u32, "2", "send window to workspace 2"),
    (Action::SendToWorkspace(3), CWA, b'3' as u32, "3", "send window to workspace 3"),
    (Action::SendToWorkspace(4), CWA, b'4' as u32, "4", "send window to workspace 4"),
    (Action::SendToWorkspace(5), CWA, b'5' as u32, "5", "send window to workspace 5"),
    (Action::SendToWorkspace(6), CWA, b'6' as u32, "6", "send window to workspace 6"),
    (Action::SendToWorkspace(7), CWA, b'7' as u32, "7", "send window to workspace 7"),
    (Action::SendToWorkspace(8), CWA, b'8' as u32, "8", "send window to workspace 8"),
    (Action::SendToWorkspace(9), CWA, b'9' as u32, "9", "send window to workspace 9"),
    (Action::Scratchpad, CA, b'S' as u32, "S", "show or hide the scratchpad"),
    (Action::SetScratchpad, CAS, b'S' as u32, "S", "make this window the scratchpad / tile it again"),
    (Action::Wider, CAS, EQUALS, "=", "a little wider"),
    (Action::Narrower, CAS, MINUS, "-", "a little narrower"),
];

impl Action {
    /// Every action, in the order the settings app lists them.
    pub const ALL: [Action; 73] = [
        Action::CommandBar,
        Action::StartWorkspace,
        Action::FocusFirst,
        Action::FocusLast,
        Action::Jump(1),
        Action::Jump(2),
        Action::Jump(3),
        Action::Jump(4),
        Action::Jump(5),
        Action::Jump(6),
        Action::Jump(7),
        Action::Jump(8),
        Action::Jump(9),
        Action::EqualizeHeights,
        Action::ToggleFloat,
        Action::ToggleZones,
        Action::NextZoneLayout,
        Action::Overview,
        Action::JumpSearch,
        Action::Undo,
        Action::FocusAttention,
        Action::ToggleFocusMode,
        Action::PopOutLeft,
        Action::FocusLeft,
        Action::FocusRight,
        Action::FocusUp,
        Action::FocusDown,
        Action::MoveLeft,
        Action::MoveRight,
        Action::MoveUp,
        Action::MoveDown,
        Action::CycleWidth,
        Action::CycleWidthBack,
        Action::ToggleFull,
        Action::Center,
        Action::StackLeft,
        Action::StackRight,
        Action::PopOut,
        Action::ToggleTabs,
        Action::Taller,
        Action::Shorter,
        Action::Bento,
        Action::PopOutAll,
        Action::PinLeft,
        Action::PinRight,
        Action::NextDisplay,
        Action::ToggleBorder,
        Action::ToggleDim,
        Action::Quit,
        // Newer actions go last: shortcuts register in this order, so a new
        // default never takes a combo someone already uses for an older one.
        Action::FocusDisplay,
        Action::Fill,
        Action::Wider,
        Action::Narrower,
        Action::Workspace(1),
        Action::Workspace(2),
        Action::Workspace(3),
        Action::Workspace(4),
        Action::Workspace(5),
        Action::Workspace(6),
        Action::Workspace(7),
        Action::Workspace(8),
        Action::Workspace(9),
        Action::SendToWorkspace(1),
        Action::SendToWorkspace(2),
        Action::SendToWorkspace(3),
        Action::SendToWorkspace(4),
        Action::SendToWorkspace(5),
        Action::SendToWorkspace(6),
        Action::SendToWorkspace(7),
        Action::SendToWorkspace(8),
        Action::SendToWorkspace(9),
        Action::Scratchpad,
        Action::SetScratchpad,
    ];

    fn binding(&self) -> &'static (Action, Mods, u32, &'static str, &'static str) {
        BINDINGS
            .iter()
            .find(|b| b.0 == *self)
            .expect("every action has a default binding")
    }

    /// Stable id used in settings.json, the CLI and `strider://` URLs.
    pub fn id(&self) -> &'static str {
        match self {
            Action::FocusLeft => "focus-left",
            Action::FocusRight => "focus-right",
            Action::FocusUp => "focus-up",
            Action::FocusDown => "focus-down",
            Action::MoveLeft => "move-left",
            Action::MoveRight => "move-right",
            Action::MoveUp => "move-up",
            Action::MoveDown => "move-down",
            Action::CycleWidth => "width-up",
            Action::CycleWidthBack => "width-down",
            Action::ToggleFull => "toggle-full",
            Action::Center => "center",
            Action::StackLeft => "stack-left",
            Action::StackRight => "stack-right",
            Action::PopOut => "pop-out",
            Action::ToggleTabs => "toggle-tabs",
            Action::Taller => "taller",
            Action::Shorter => "shorter",
            Action::Bento => "bento",
            Action::PopOutAll => "pop-out-all",
            Action::PinLeft => "pin-left",
            Action::PinRight => "pin-right",
            Action::NextDisplay => "next-display",
            Action::ToggleBorder => "toggle-border",
            Action::ToggleDim => "toggle-dim",
            Action::Quit => "quit",
            Action::FocusFirst => "focus-first",
            Action::FocusLast => "focus-last",
            Action::Jump(n) => JUMP_IDS[(*n).clamp(1, 9) as usize - 1],
            Action::EqualizeHeights => "equalize-heights",
            Action::ToggleFloat => "toggle-float",
            Action::ToggleZones => "toggle-zones",
            Action::NextZoneLayout => "next-zone-layout",
            Action::Overview => "overview",
            Action::JumpSearch => "jump-search",
            Action::PopOutLeft => "pop-out-left",
            Action::Undo => "undo",
            Action::FocusAttention => "focus-attention",
            Action::ToggleFocusMode => "focus-mode",
            Action::CommandBar => "command-bar",
            Action::StartWorkspace => "start-workspace",
            Action::FocusDisplay => "focus-display",
            Action::Fill => "fill",
            Action::Wider => "wider",
            Action::Narrower => "narrower",
            Action::Scratchpad => "scratchpad",
            Action::SetScratchpad => "set-scratchpad",
            Action::Workspace(n) => WORKSPACE_IDS[(*n).clamp(1, 9) as usize - 1],
            Action::SendToWorkspace(n) => SEND_IDS[(*n).clamp(1, 9) as usize - 1],
        }
    }

    pub fn from_id(id: &str) -> Option<Action> {
        Action::ALL.iter().copied().find(|a| a.id() == id)
    }

    pub fn label(&self) -> &'static str {
        match self {
            Action::Jump(n) => JUMP_LABELS[(*n).clamp(1, 9) as usize - 1],
            _ => self.binding().4,
        }
    }

    pub fn default_combo(&self) -> Combo {
        let b = self.binding();
        Combo { mods: b.1, vk: b.2 }
    }
}

/// Human-readable combo, e.g. `Ctrl+Alt+Left`.
pub fn combo_name(m: Mods, key: &str) -> String {
    let mut parts = Vec::new();
    if m.ctrl {
        parts.push("Ctrl");
    }
    if m.win {
        parts.push("Win");
    }
    if m.alt {
        parts.push("Alt");
    }
    if m.shift {
        parts.push("Shift");
    }
    parts.push(key);
    parts.join("+")
}

pub(crate) const SETTLE_TIMER: usize = 1;
const INDICATOR_TIMER: usize = 2;
const RECOVER_TIMER: usize = 3;
const SESSION_TIMER: usize = 4;
const PAN_TIMER: usize = 5;
/// While a tile is being dragged in a grid that fits the screen: follow it live.
const DRAG_TIMER: usize = 6;
/// Windows that appeared while the mouse button was held (a tab being torn
/// off, say) are adopted once it is released.
const ADOPT_TIMER: usize = 7;
/// While a window is fullscreen: notice when it leaves fullscreen.
const FULLSCREEN_TIMER: usize = 8;
/// While a window is dragged in zone mode: update the zone picker.
const ZONE_DRAG_TIMER: usize = 9;
/// Ctrl+Alt held this long on their own shows the cheat sheet.
const CHEAT_TIMER: usize = 10;
const WORKSPACE_TIMER: usize = 11;
const STARTUP_TIMER: usize = 12;
/// While "focus follows mouse" is on: where is the pointer resting?
const HOVER_TIMER: usize = 13;
const HOVER_MS: u32 = 70;
/// Hotkey ids of second shortcuts start here, clear of the main ones.
const EXTRA_HOTKEY_ID: i32 = 1000;
/// One press of "a little wider": this share of the screen.
const WIDTH_STEP: f32 = 0.05;
const CHEAT_MS: u32 = 900;
const SETTLE_MS: u32 = 250;

pub(crate) enum Input {
    Win(WinEvent),
    Host(HostMsg),
}

/// One strip: a numbered workspace of a display, on one virtual desktop.
pub(crate) struct Screen {
    pub monitor: MonitorInfo,
    pub desktop: u128,
    /// 1-9.
    pub workspace: u8,
    pub area: Area,
    pub cfg: LayoutConfig,
    pub strip: Strip,
}

pub(crate) struct Wm {
    opts: Options,
    monitors: Vec<MonitorInfo>,
    monitor_rects: Vec<Rect>,
    screens: Vec<Screen>,
    /// The screen the user is working on.
    cur: Option<usize>,
    current_desktop: u128,
    shown: Shown,
    /// The tiled window that last had focus, to tell "its window closed"
    /// from "the user went to another one".
    last_focused: Option<WinId>,
    vdm: Option<VirtualDesktops>,
    /// The foreground window is one of ours (tiled). Border/dims follow it.
    fg_managed: bool,
    /// The user is dragging this window; don't fight them.
    dragging: Option<WinId>,
    /// Sizes when the drag began, for live grid resizing.
    drag_start: Option<DragStart>,
    /// Last target per window: (visible frame, is it on screen?).
    targets: HashMap<WinId, (Rect, bool)>,
    retries: HashMap<WinId, u8>,
    pending_width: HashMap<WinId, i32>,
    /// exe and class per managed window, for session saving.
    meta: HashMap<WinId, (String, String)>,
    host: Host,
    hooks: Option<Hooks>,
    quitting: bool,
    started: Instant,
    // ---- animation (M4) ----
    animator: Animator,
    anims: Vec<WinAnim>,
    anim_start: Option<Instant>,
    last_virtual: HashMap<WinId, Rect>,
    stats: Stats,
    // ---- settings app (M5) ----
    bound: Vec<(i32, Action)>,
    hotkeys: Vec<HotkeyStatus>,
    extra_hotkeys: Vec<HotkeyStatus>,
    commands: Option<Receiver<Command>>,
    paused: bool,
    // ---- overlays ----
    border: Border,
    outlines: Outlines,
    dims: Dims,
    indicator: Island,
    /// Short notices ("this stack is now tabs").
    toast: Toast,
    /// The zone picker shown while dragging in zone mode.
    zone_overlay: ZoneOverlay,
    /// The overview (zoomed-out strip).
    overview: Overview,
    /// Jump search palette.
    search: Search,
    /// Shortcut cheat sheet (hold Ctrl+Alt).
    cheatsheet: CheatSheet,
    /// Windows in the order they were last focused (most recent first).
    recent: Vec<WinId>,
    /// Focus mode is on: what to put back when it ends.
    focus_mode: Option<FocusModeSaved>,
    /// The display setup last seen (for display profiles).
    display_setup: String,
    recovery: Option<(String, Session)>,
    /// Workspaces of displays that were unplugged, oldest first, so their
    /// windows can go back when the display does.
    away: Vec<Screen>,
    minis: HashMap<WinId, u32>,
    /// The scratchpad window and whether it is showing. It is in `minis`
    /// too, which keeps it on top and out of the strip.
    scratch: Option<(WinId, bool)>,
    pending_workspace: Option<(WinId, String, String)>,
    /// Windows that flashed for attention, newest last (cleared on focus).
    attention: Vec<WinId>,
    /// When each window joined a strip (to tell a user's maximize from an
    /// app that opens maximized).
    managed_since: HashMap<WinId, Instant>,
    /// Layout before recent changes, newest last (Ctrl+Alt+U).
    undo: Vec<UndoStep>,
    history_id: u64,
    desktop_actions: Option<Sender<Action>>,
    /// The touchpad swipe in progress: fingers and direction.
    gesture: Option<(u8, Axis)>,
    /// App icons for settings, as PNG data URLs, by lower-case exe name.
    icons: HashMap<String, Option<String>>,
    /// Windows waiting for the mouse button to be released before adoption.
    pending_adopt: Vec<WinId>,
    initializing: HashMap<WinId,(u32,u8)>,
    /// Managed windows that are fullscreen right now: left completely alone.
    fullscreen: std::collections::HashSet<WinId>,
    /// A stacked window's refused height, seen once; seen twice = stubborn.
    pending_height: HashMap<WinId, i32>,
    tabbars: TabBars,
    indicator_until: Option<Instant>,
    indicator_screen: usize,
    /// Windows the user floated with Ctrl+Alt+T (not re-adopted).
    floated: std::collections::HashSet<WinId>,
    /// Height each window had when adopted ("keep original height").
    orig_h: HashMap<WinId, i32>,
    /// Ctrl+Alt + scroll in progress: move without animation.
    panning: bool,
    /// Recent pan steps (when, pixels) for momentum when the wheel stops.
    pan_samples: VecDeque<(Instant, i32)>,
    /// A live grid resize is being laid out: move neighbours instantly.
    live_resizing: bool,
    /// Repeated "fill" presses: the screen, the count shown, and the strip
    /// before the first press (each count starts from that).
    fill: Option<(usize, u8, Strip)>,
    /// Focus follows mouse: the last pointer position and the window it
    /// stopped on.
    mouse_at: Option<(i32, i32)>,
    hover: Option<WinId>,
}

/// Which numbered workspace each display shows, per virtual desktop.
/// Workspace 1 until told otherwise.
#[derive(Default)]
struct Shown(HashMap<(String, u128), u8>);

impl Shown {
    fn get(&self, monitor: &str, desktop: u128) -> u8 {
        self.0
            .iter()
            .find(|((m, d), _)| m == monitor && *d == desktop)
            .map_or(1, |(_, ws)| *ws)
    }

    fn set(&mut self, monitor: &str, desktop: u128, ws: u8) {
        self.0.insert((monitor.to_string(), desktop), ws.clamp(1, 9));
    }
}

#[cfg(test)]
mod workspace_number_tests {
    use super::*;

    #[test]
    fn every_display_and_desktop_has_its_own_workspace() {
        let mut s = Shown::default();
        assert_eq!(s.get("A", 1), 1);
        s.set("A", 1, 4);
        s.set("B", 1, 200);
        assert_eq!((s.get("A", 1), s.get("A", 2), s.get("B", 1)), (4, 1, 9));
    }

    #[test]
    fn action_ids_and_default_keys_are_unique() {
        let (mut ids, mut keys) = (std::collections::HashSet::new(), std::collections::HashSet::new());
        for a in Action::ALL {
            assert!(ids.insert(a.id()), "{} twice", a.id());
            assert!(keys.insert(a.default_combo().name()), "{} twice", a.default_combo().name());
            assert_eq!(Action::from_id(a.id()), Some(a));
            assert!(!a.label().is_empty());
        }
        assert_eq!(ids.len(), BINDINGS.len());
    }

    #[test]
    fn new_shortcuts_register_after_every_older_one() {
        let quit = Action::ALL.iter().position(|a| *a == Action::Quit);
        for new in [Action::Fill, Action::FocusDisplay, Action::Workspace(1)] {
            assert!(Action::ALL.iter().position(|a| *a == new) > quit);
        }
    }
}

/// The same windows, in any order?
fn same_windows(a: &Strip, b: &Strip) -> bool {
    let (mut a, mut b) = (a.all_wins(), b.all_wins());
    a.sort_unstable();
    b.sort_unstable();
    a == b
}

/// The next arrangement after showing `shown` windows: 2, 3, 4, then 1,
/// skipping counts there aren't enough windows for.
fn next_fill(base: &Strip, shown: u8) -> Option<(u8, usize, Strip)> {
    (0..4).map(|k| (shown + k) % 4 + 1).find_map(|n| {
        let mut s = base.clone();
        let first = s.fill(n)?;
        Some((n, first, s))
    })
}

#[cfg(test)]
mod fill_cycle_tests {
    use super::*;

    fn strip(n: isize) -> Strip {
        let mut s = Strip::new();
        for i in 1..=n {
            s.push(WinId(i), WidthSpec::Fraction(0.5));
        }
        s.focused = Some(0);
        s
    }

    #[test]
    fn presses_go_two_three_four_one_and_start_over() {
        let base = strip(5);
        let mut shown = 1;
        let mut seen = Vec::new();
        for _ in 0..5 {
            let (n, _, s) = next_fill(&base, shown).expect("five windows are enough");
            assert!(same_windows(&base, &s));
            seen.push(n);
            shown = n;
        }
        assert_eq!(seen, [2, 3, 4, 1, 2]);
    }

    #[test]
    fn counts_without_enough_windows_are_skipped() {
        assert_eq!(next_fill(&strip(1), 1).map(|f| f.0), Some(1));
        assert_eq!(next_fill(&strip(2), 2).map(|f| f.0), Some(1));
        assert_eq!(next_fill(&strip(3), 3).map(|f| f.0), Some(1));
        assert!(next_fill(&Strip::new(), 1).is_none());
    }

    #[test]
    fn a_closed_window_starts_a_new_cycle() {
        assert!(!same_windows(&strip(3), &strip(2)));
    }
}

fn hard_edges(m: &Rect, all: &[Rect]) -> HardEdges {
    let overlaps_vertically = |o: &Rect| o.y < m.bottom() && m.y < o.bottom();
    let others = || all.iter().filter(|o| *o != m && overlaps_vertically(o));
    HardEdges {
        left: others().any(|o| (o.right() - m.x).abs() <= 1),
        right: others().any(|o| (o.x - m.right()).abs() <= 1),
    }
}

fn center_in(r: &Rect, area: &Rect) -> bool {
    let (cx, cy) = (r.x + r.w / 2, r.y + r.h / 2);
    cx >= area.x && cx < area.right() && cy >= area.y && cy < area.bottom()
}

/// Prefer the monitor containing the window centre, then the one with the
/// greatest visible overlap. An off-screen restored window is assigned to the
/// nearest monitor so it can be recovered instead of being silently skipped.
fn monitor_for_rect(r: &Rect, monitors: &[Rect]) -> Option<usize> {
    if monitors.is_empty() || r.w <= 0 || r.h <= 0 {
        return None;
    }
    if let Some(i) = monitors.iter().position(|m| center_in(r, m)) {
        return Some(i);
    }
    let overlap = |m: &Rect| -> i64 {
        let w = (r.right().min(m.right()) - r.x.max(m.x)).max(0) as i64;
        let h = (r.bottom().min(m.bottom()) - r.y.max(m.y)).max(0) as i64;
        w * h
    };
    if let Some((i, area)) = monitors.iter().enumerate().map(|(i, m)| (i, overlap(m)))
        .max_by_key(|(_, area)| *area)
        && area > 0
    {
        return Some(i);
    }
    let distance = |m: &Rect| -> i64 {
        let cx = r.x as i64 + r.w as i64 / 2;
        let cy = r.y as i64 + r.h as i64 / 2;
        let x = cx.clamp(m.x as i64, m.right() as i64);
        let y = cy.clamp(m.y as i64, m.bottom() as i64);
        (cx - x).pow(2) + (cy - y).pow(2)
    };
    monitors.iter().enumerate().min_by_key(|(_, m)| distance(m)).map(|(i, _)| i)
}

#[cfg(test)]
mod monitor_assignment_tests {
    use super::*;
    #[test]
    fn assigns_windows_across_mixed_dpi_display_geometry() {
        let monitors = [Rect::new(0, 0, 1920, 1080), Rect::new(1920, 0, 1920, 1080)];
        assert_eq!(monitor_for_rect(&Rect::new(0, 0, 1920, 1020), &monitors), Some(0));
        assert_eq!(monitor_for_rect(&Rect::new(1924, 4, 1912, 1024), &monitors), Some(1));
        assert_eq!(monitor_for_rect(&Rect::new(1920, 1112, 1912, 1024), &monitors), Some(1));
    }
    #[test]
    fn assigns_negative_origin_partial_overlap_and_gaps() {
        let monitors = [Rect::new(-1920, 0, 1920, 1080), Rect::new(384, 0, 1536, 864)];
        assert_eq!(monitor_for_rect(&Rect::new(-1800, 0, 800, 800), &monitors), Some(0));
        assert_eq!(monitor_for_rect(&Rect::new(200, 0, 700, 700), &monitors), Some(1));
        assert_eq!(monitor_for_rect(&Rect::new(100, 1200, 600, 300), &monitors), Some(0));
        assert_eq!(monitor_for_rect(&Rect::new(1200, 1200, 600, 300), &monitors), Some(1));
        assert_eq!(monitor_for_rect(&Rect::new(0, 0, 0, 100), &monitors), None);
        assert_eq!(monitor_for_rect(&Rect::new(0, 0, 100, 100), &[]), None);
    }
}

fn close(a: &Rect, b: &Rect) -> bool {
    (a.x - b.x).abs() <= 1
        && (a.y - b.y).abs() <= 1
        && (a.w - b.w).abs() <= 1
        && (a.h - b.h).abs() <= 1
}

impl Wm {
    pub(crate) fn new(opts: Options, host: Host) -> Result<Wm, String> {
        let monitors = monitor::monitors();
        if monitors.is_empty() {
            return Err("no monitors found".into());
        }
        let monitor_rects = monitors.iter().map(|m| m.rect).collect();
        let animator = Animator::start(host.frame_target());
        Ok(Wm {
            opts,
            monitors,
            monitor_rects,
            screens: Vec::new(),
            cur: None,
            current_desktop: 0,
            shown: Shown::default(),
            last_focused: None,
            vdm: VirtualDesktops::new(),
            fg_managed: true,
            dragging: None,
            drag_start: None,
            targets: HashMap::new(),
            retries: HashMap::new(),
            pending_width: HashMap::new(),
            meta: HashMap::new(),
            host,
            hooks: None,
            quitting: false,
            started: Instant::now(),
            animator,
            anims: Vec::new(),
            anim_start: None,
            last_virtual: HashMap::new(),
            stats: Stats::default(),
            bound: Vec::new(),
            hotkeys: Vec::new(),
            extra_hotkeys: Vec::new(),
            commands: None,
            paused: false,
            border: Border::default(),
            outlines: Outlines::default(),
            dims: Dims::default(),
            indicator: Island::default(),
            toast: Toast::default(),
            zone_overlay: ZoneOverlay::default(),
            overview: Overview::default(),
            search: Search::default(),
            cheatsheet: CheatSheet::default(),
            recent: Vec::new(),
            focus_mode: None,
            display_setup: String::new(),
            recovery: None,
            away: Vec::new(),
            minis: HashMap::new(),
            scratch: None,
            pending_workspace: None,
            attention: Vec::new(),
            managed_since: HashMap::new(),
            undo: Vec::new(),
            history_id: 0,
            desktop_actions: None,
            gesture: None,
            icons: HashMap::new(),
            pending_adopt: Vec::new(),
            initializing: HashMap::new(),
            fullscreen: Default::default(),
            pending_height: HashMap::new(),
            tabbars: TabBars::default(),
            indicator_until: None,
            indicator_screen: 0,
            floated: Default::default(),
            orig_h: HashMap::new(),
            panning: false,
            pan_samples: VecDeque::new(),
            live_resizing: false,
            fill: None,
            mouse_at: None,
            hover: None,
        })
    }

    /// Log a line. Never panics: if the terminal or log pipe has gone away,
    /// `println!` would crash the WM, so write errors are ignored.
    fn log(&self, msg: impl AsRef<str>) {
        use std::io::Write;
        let _ = writeln!(
            std::io::stdout(),
            "[{:>7.2}s] {}",
            self.started.elapsed().as_secs_f32(),
            msg.as_ref()
        );
    }

    pub(crate) fn set_hooks(&mut self, hooks: Hooks) {
        self.hooks = Some(hooks);
    }

    pub(crate) fn set_commands(&mut self, rx: Receiver<Command>) {
        self.commands = Some(rx);
    }

    pub(crate) fn hotkey_statuses(&self) -> &[HotkeyStatus] {
        &self.hotkeys
    }

    // ---------------------------------------------------------------- screens

    fn make_cfg(&self, m: &MonitorInfo) -> LayoutConfig {
        let dpi = m.dpi as i32;
        LayoutConfig {
            inner_gap: self.opts.inner_gap * dpi / 96,
            outer_gap: self.opts.outer_gap * dpi / 96,
            align: self.opts.align,
            tab_bar: 28 * dpi / 96,
        }
    }

    /// The part of a display Strider lays windows out in.
    fn area_for(&self, m: &MonitorInfo) -> Area {
        let px = |dip: i32| dip * m.dpi as i32 / 96;
        let r = self.opts.reserve;
        Area {
            work: reserve_edges(
                m.work_area,
                Insets {
                    left: px(r.left),
                    top: px(r.top),
                    right: px(r.right),
                    bottom: px(r.bottom),
                },
            ),
            hard: hard_edges(&m.rect, &self.monitor_rects),
        }
    }

    fn monitor_index_for(&self, r: &Rect) -> Option<usize> {
        monitor_for_rect(r, &self.monitor_rects)
    }

    fn enabled(&self, mi: usize) -> bool {
        !self
            .opts
            .disabled_displays
            .iter()
            .any(|d| d == &self.monitors[mi].name)
    }

    fn desktop_of(&self, win: WinId) -> u128 {
        self.vdm.as_ref().map(|v| v.desktop_of(win)).unwrap_or(0)
    }

    /// Find or create the strip for monitor `mi` on desktop `desk`.
    /// (its workspace showing now).
    fn screen_index(&mut self, mi: usize, desk: u128) -> usize {
        let ws = self.shown.get(&self.monitors[mi].name, desk);
        self.workspace_index(mi, desk, ws)
    }

    /// Find or create one numbered workspace of monitor `mi`.
    fn workspace_index(&mut self, mi: usize, desk: u128, ws: u8) -> usize {
        let name = self.monitors[mi].name.clone();
        if let Some(i) = self
            .screens
            .iter()
            .position(|s| s.monitor.name == name && s.desktop == desk && s.workspace == ws)
        {
            return i;
        }
        let m = self.monitors[mi].clone();
        let cfg = self.make_cfg(&m);
        let area = self.area_for(&m);
        self.screens.push(Screen {
            monitor: m,
            desktop: desk,
            workspace: ws,
            area,
            cfg,
            strip: Strip::new(),
        });
        self.screens.len() - 1
    }

    fn screen_of(&self, win: WinId) -> Option<usize> {
        self.screens
            .iter()
            .position(|s| s.strip.index_of(win).is_some())
    }

    /// Is this screen's workspace the one its display shows?
    fn is_shown(&self, si: usize) -> bool {
        let s = &self.screens[si];
        s.workspace == self.shown.get(&s.monitor.name, s.desktop)
    }

    fn on_this_desktop(&self, si: usize) -> bool {
        let d = self.screens[si].desktop;
        d == 0 || self.current_desktop == 0 || d == self.current_desktop
    }

    /// Screens the user is looking at: on this virtual desktop, each
    /// display's current workspace.
    fn visible_screens(&self) -> Vec<usize> {
        (0..self.screens.len())
            .filter(|i| self.on_this_desktop(*i) && self.is_shown(*i))
            .collect()
    }

    /// The display the user is working on, even if it has no windows.
    fn current_display(&self) -> Option<(usize, u128)> {
        let index = |name: &str| self.monitors.iter().position(|m| m.name == name);
        if let Some(s) = self.cur.and_then(|c| self.screens.get(c)) {
            return Some((index(&s.monitor.name)?, s.desktop));
        }
        let (x, y) = overlay::cursor_pos()?;
        let mi = self.monitor_index_for(&Rect::new(x, y, 1, 1))?;
        Some((mi, self.current_desktop))
    }

    /// Show workspace `ws` on the display in use. The other workspace's
    /// windows are parked off-screen, like columns scrolled out of view.
    fn workspace_title(&self, ws: u8) -> String {
        match self.opts.workspace_names.get(&ws.to_string()) {
            Some(name) => format!("{ws}  {name}"),
            None => format!("Workspace {ws}"),
        }
    }

    fn switch_workspace(&mut self, ws: u8) {
        let _ = self.active_screen();
        if let Some((mi, desk)) = self.current_display().filter(|(mi, _)| self.enabled(*mi)) {
            self.show_workspace(mi, desk, ws);
        }
    }

    fn show_workspace(&mut self, mi: usize, desk: u128, ws: u8) {
        let name = self.monitors[mi].name.clone();
        if self.shown.get(&name, desk) != ws {
            if self.focus_mode.is_some() {
                self.toggle_focus_mode();
            }
            self.overview.close();
            self.shown.set(&name, desk, ws);
        }
        let si = self.workspace_index(mi, desk, ws);
        self.cur = Some(si);
        self.scroll_and_apply(si);
        self.focus_screen(si);
        self.log(format!("workspace {ws} on {name}"));
        self.notify(self.workspace_title(ws));
        self.show_indicator(si);
        if let Some(w) = self.screens[si].strip.focused_win() {
            self.bring_mouse(w);
        }
    }

    /// Give keyboard focus to this screen's window, or to the desktop if it
    /// has none, so typing never goes to a window that is out of sight.
    fn focus_screen(&mut self, si: usize) {
        let win = self.screens[si].strip.focused_win();
        self.last_focused = win;
        let target = win.filter(|w| !position::is_hung(*w)).or_else(window::desktop_window);
        if let Some(w) = target {
            let _ = position::focus(w);
        }
        self.fg_managed = win.is_some();
        self.refresh_overlays(None);
    }

    /// Move the focused window to workspace `ws` of its display; stay here.
    fn send_to_workspace(&mut self, si: usize, ws: u8) {
        let s = &self.screens[si];
        let Some(win) = s.strip.focused_win().filter(|_| s.workspace != ws) else {
            self.show_indicator(si);
            return;
        };
        let desk = s.desktop;
        let width = s.strip.columns[s.strip.focused.unwrap_or(0)].width;
        let Some(mi) = self.monitors.iter().position(|m| m.name == s.monitor.name) else {
            return;
        };
        if self.focus_mode.is_some() {
            self.toggle_focus_mode();
        }
        self.screens[si].strip.remove(win);
        self.screens[si].strip.reflow_bento();
        let to = self.workspace_index(mi, desk, ws);
        let strip = &mut self.screens[to].strip;
        strip.insert_right_of_focused(win, width);
        strip.reflow_bento();
        if strip.zones.is_some() {
            strip.zone_adopt(win);
        }
        self.cur = Some(si);
        self.log(format!("sent window to workspace {ws}"));
        self.notify(format!("Sent to workspace {ws}"));
        self.scroll_and_apply(si);
        self.focus_screen(si);
    }

    /// Did the window that had focus just close, hide or minimize? Windows
    /// then activates some other window, which isn't the user's choice.
    fn focus_was_lost(&self) -> bool {
        self.last_focused.is_some_and(|w| {
            let info = WindowInfo::read(w);
            !info.visible
                || info.minimized
                || info.cloaked != 0
                || self.screen_of(w).is_none()
                    && !self.floated.contains(&w)
                    && !self.minis.contains_key(&w)
        })
    }

    /// The screen actions apply to: the one with the focused window.
    fn active_screen(&mut self) -> Option<usize> {
        if let Some(fg) = window::foreground()
            && let Some(si) = self.screen_of(fg)
            && self.is_shown(si)
        {
            self.cur = Some(si);
        }
        self.cur
            .filter(|i| *i < self.screens.len() && !self.screens[*i].strip.is_empty())
    }

    fn total_windows(&self) -> usize {
        self.screens.iter().map(|s| s.strip.window_count()).sum()
    }

    fn rule_for(&self, info: &WindowInfo) -> Option<&Rule> {
        matching_rule(&self.opts.rules, info.exe_name(), &info.title)
    }

    fn window_reason(&self, w: &WindowInfo) -> String {
        if self.minis.contains_key(&w.id) { return "Mini window · Return it from Home".into(); }
        if self.screen_of(w.id).is_some() { return "Tiled".into(); }
        if w.minimized { return "Minimized · Restore this window first".into(); }
        if self.paused { return "Tiling is paused · Resume in General".into(); }
        if self.rule_for(w).is_some_and(|r| r.action == "float") { return "Excluded by a Float rule · Remove it and reopen the window".into(); }
        if w.frame.is_some_and(|f| self.covers_a_monitor(&f)) { return "Full screen · Leave full screen to tile".into(); }
        if w.frame.and_then(|f| self.monitor_index_for(&f)).is_some_and(|i| !self.enabled(i)) {
            return "Display disabled · Enable it in Displays".into();
        }
        let reason = w.verdict().reason();
        if reason.contains("elevated") { return "Windows blocks access · Open the app without administrator privileges".into(); }
        if reason.contains("always on top") { return "Always on top · Turn it off in the app".into(); }
        if reason.is_empty() { return "Waiting for a usable window · Try reopening it".into(); }
        format!("{} · Try the main resizable window", reason)
    }

    fn eligible(&self, info: &WindowInfo) -> bool {
        if self.minis.contains_key(&info.id) { return false; }
        if !self.opts.only_exe.is_empty()
            && !self
                .opts
                .only_exe
                .iter()
                .any(|e| e.eq_ignore_ascii_case(info.exe_name()))
        {
            return false;
        }
        let v = info.verdict();
        match self.rule_for(info).map(|r| r.action.as_str()) {
            Some("float") => false,
            // "Tile" overrides Strider's own float guess, but Windows still
            // won't let us move elevated windows.
            Some("tile") => {
                matches!(v, Verdict::Tile | Verdict::Float(_)) && info.elevated == Some(false)
            }
            _ => v == Verdict::Tile,
        }
    }

    // ------------------------------------------------------------- hotkeys

    fn capture_input(&mut self, active: bool) {
        strider_platform::touchpad::set_enabled(active && self.opts.gestures);
        strider_platform::input::set_caps_layer(active && self.opts.caps_layer);
        strider_platform::input::set_scroll_enabled(active && self.opts.scroll_pan);
        if active {
            self.register_hotkeys();
        } else {
            for (id, _) in self.bound.drain(..) { self.host.unregister_hotkey(id); }
            self.host.kill_timer(HOVER_TIMER);
        }
    }

    /// Start or stop following the mouse, as the setting says.
    fn watch_mouse(&mut self) {
        self.hover = None;
        if self.opts.focus_follows_mouse {
            self.mouse_at = overlay::cursor_pos();
            self.host.set_timer(HOVER_TIMER, HOVER_MS);
        } else {
            self.host.kill_timer(HOVER_TIMER);
        }
    }

    /// Focus follows mouse. Only a pointer that moved and then came to rest
    /// counts, so windows sliding under a still pointer never take focus.
    fn hover_tick(&mut self) {
        let Some(at) = overlay::cursor_pos() else { return };
        let moved = self.mouse_at.replace(at) != Some(at);
        if overlay::any_button_down()
            || self.dragging.is_some()
            || self.anim_start.is_some()
            || self.panning
            || self.overview.is_open()
            || self.search.is_open()
        {
            self.hover = None;
            return;
        }
        let under = overlay::window_at(at.0, at.1);
        if moved {
            self.hover = under;
            return;
        }
        if let Some(win) = self.hover.take()
            && under == Some(win)
            && window::foreground() != Some(win)
            && self.screen_of(win).is_some()
            && !position::is_hung(win)
        {
            let _ = position::focus(win);
        }
    }

    /// Mouse follows focus: put the pointer in the middle of `win`, unless
    /// it is already on it.
    fn bring_mouse(&mut self, win: WinId) {
        if !self.opts.mouse_follows_focus {
            return;
        }
        let Some((r, true)) = self.targets.get(&win).copied() else {
            return;
        };
        let inside = overlay::cursor_pos()
            .is_some_and(|(x, y)| x >= r.x && x < r.right() && y >= r.y && y < r.bottom());
        if !inside {
            let to = (r.x + r.w / 2, r.y + r.h / 2);
            if overlay::set_cursor_pos(to.0, to.1) {
                self.mouse_at = Some(to);
                self.hover = None;
            }
        }
    }

    /// Focus the window in use on the next display that has one.
    fn focus_next_display(&mut self) {
        let here = self.active_screen().map(|i| self.screens[i].monitor.name.clone());
        let n = self.monitors.len();
        let at = here
            .and_then(|name| self.monitors.iter().position(|m| m.name == name))
            .unwrap_or(0);
        let visible = self.visible_screens();
        let next = (1..n).map(|k| (at + k) % n).find_map(|mi| {
            visible.iter().copied().find(|si| {
                let s = &self.screens[*si];
                s.monitor.name == self.monitors[mi].name && !s.strip.is_empty()
            })
        });
        let Some(si) = next else {
            self.notify("No other display has a window".to_string());
            return;
        };
        let strip = &mut self.screens[si].strip;
        if strip.focused.is_none() {
            strip.focused = Some(0);
        }
        self.cur = Some(si);
        let Some(win) = self.screens[si].strip.focused_win() else { return };
        if !position::is_hung(win) {
            let _ = position::focus(win);
        }
        self.scroll_and_apply(si);
        self.show_indicator(si);
        self.bring_mouse(win);
    }

    /// Fill the screen with the focused window and its neighbours.
    fn fill_screen(&mut self, si: usize) {
        let (base, shown, first_press) = match self.fill.take() {
            Some((i, n, base)) if i == si && same_windows(&base, &self.screens[si].strip) => {
                (base, n, false)
            }
            _ => (self.screens[si].strip.clone(), 1, true),
        };
        let Some((n, first, strip)) = next_fill(&base, shown) else {
            self.show_indicator(si);
            return;
        };
        self.screens[si].strip = strip;
        if first_press {
            self.push_undo(si, base.clone(), Action::Fill.label());
        }
        self.fill = Some((si, n, base));
        let s = &mut self.screens[si];
        if let Span::Scroll { x, .. } = geometry(&s.strip, &s.cfg, &s.area.work).spans[first] {
            s.strip.scroll_x = x;
        }
        self.log(format!("fill: {n} window(s)"));
        self.retries.clear();
        self.pending_width.clear();
        self.apply();
        self.show_indicator(si);
    }

    /// (Re-)register every hotkey (DESIGN.md 6.1).
    ///
    /// - With no saved hotkeys, use the defaults and add Win to any that are
    ///   taken.
    /// - With saved hotkeys, use them exactly. If one is taken, keep that
    ///   action's previous combo and report the conflict, so the settings
    ///   app can show it and not save it.
    pub(crate) fn register_hotkeys(&mut self) {
        let previous: HashMap<&'static str, String> = self
            .hotkeys
            .iter()
            .map(|h| (h.action, h.combo.clone()))
            .collect();
        for (id, _) in self.bound.drain(..) {
            self.host.unregister_hotkey(id);
        }
        let fallback = self.opts.hotkeys.is_none();
        let wanted: Vec<(Action, Combo)> = self.opts.hotkeys.clone().unwrap_or_else(|| {
            Action::ALL
                .iter()
                .map(|a| (*a, a.default_combo()))
                .collect()
        });
        let mut statuses = Vec::new();
        for (i, (action, combo)) in wanted.into_iter().enumerate() {
            let id = i as i32 + 1;
            let register = |c: Combo| self.host.register_hotkey(id, c.mods, c.vk);
            let mut status = HotkeyStatus {
                action: action.id(),
                label: action.label(),
                combo: combo.name(),
                requested: combo.name(),
                ok: true,
                note: None,
            };
            // A saved combo that is just the default plus Win was Strider's
            // own fallback (the default was taken once, e.g. by another
            // copy of Strider). Take the plain default back when it's free.
            let default = action.default_combo();
            let our_fallback = !fallback
                && combo.mods.win
                && !default.mods.win
                && combo
                    == (Combo {
                        mods: Mods {
                            win: true,
                            ..default.mods
                        },
                        ..default
                    });
            if our_fallback && register(default) {
                status.combo = default.name();
                status.requested = default.name();
                status.note = Some("back to the default (it's free again)".into());
                self.bound.push((id, action));
                statuses.push(status);
                continue;
            }
            if !register(combo) {
                status.ok = false;
                let retry = if fallback {
                    Some(Combo {
                        mods: Mods {
                            win: true,
                            ..combo.mods
                        },
                        ..combo
                    })
                } else {
                    previous
                        .get(action.id())
                        .and_then(|p| Combo::parse(p).ok())
                        .filter(|p| *p != combo)
                };
                match retry {
                    Some(r) if register(r) => {
                        status.combo = r.name();
                        if fallback {
                            status.ok = true;
                            status.note = Some("default was taken, so Win was added".into());
                        } else {
                            status.note = Some(format!(
                                "taken by Windows or another app; kept {}",
                                r.name()
                            ));
                        }
                    }
                    _ => {
                        status.combo = String::new();
                        status.note = Some("taken by Windows or another app".into());
                    }
                }
            }
            if !status.combo.is_empty() {
                self.bound.push((id, action));
            }
            statuses.push(status);
        }
        self.hotkeys = statuses;
        self.register_extra_hotkeys();
    }

    /// Second shortcuts. One that is taken is reported and left out; the
    /// action's main shortcut still works.
    fn register_extra_hotkeys(&mut self) {
        self.extra_hotkeys.clear();
        for (i, (action, combo)) in self.opts.extra_hotkeys.clone().into_iter().enumerate() {
            let id = EXTRA_HOTKEY_ID + i as i32;
            let ok = self.host.register_hotkey(id, combo.mods, combo.vk);
            if ok {
                self.bound.push((id, action));
            }
            self.extra_hotkeys.push(HotkeyStatus {
                action: action.id(),
                label: action.label(),
                combo: if ok { combo.name() } else { String::new() },
                requested: combo.name(),
                ok,
                note: (!ok).then(|| "taken by Strider, Windows or another app".into()),
            });
        }
    }

    fn report(&self) -> Report {
        let primary = &self.monitors[0];
        Report {
            recovery_apps: self.recovery_session().map(recovery_apps).unwrap_or_default(),
            mini_ids: self.minis.keys().map(|id| (id.0.to_string(),
                self.meta.get(id).map(|x| x.0.clone()).unwrap_or_default())).collect(),
            scratchpad: self.scratch.map(|(w, shown)| (w.0.to_string(),
                self.meta.get(&w).map(|x| x.0.clone()).unwrap_or_default(), shown)),
            hotkeys: self.hotkeys.clone(),
            extra_hotkeys: self.extra_hotkeys.clone(),
            paused: self.paused,
            windows: self.total_windows(),
            monitor: format!(
                "{}×{} at {}%",
                primary.rect.w,
                primary.rect.h,
                primary.scale_percent()
            ),
            display_key: display_key(&self.monitors),
            displays: self
                .monitors
                .iter()
                .enumerate()
                .map(|(i, m)| DisplayInfo {
                    name: m.name.clone(),
                    size: format!("{}×{} at {}%", m.rect.w, m.rect.h, m.scale_percent()),
                    primary: m.primary,
                    enabled: self.enabled(i),
                    windows: self
                        .screens
                        .iter()
                        .filter(|s| s.monitor.name == m.name)
                        .map(|s| s.strip.window_count())
                        .sum(),
                })
                .collect(),
            focus_border: self.opts.focus_border,
            // Focus mode dims for a while; report the user's own setting.
            dim_inactive: self
                .focus_mode
                .as_ref()
                .map_or(self.opts.dim_inactive, |f| f.dim),
        }
    }

    // ------------------------------------------------------------- startup

    /// Adopt the windows already open: restore the saved session if there is
    /// one, then add the rest left to right.
    /// The first start: tile now, or wait paused if asked to.
    pub(crate) fn begin(&mut self) {
        // The setup at start isn't a change: profiles apply only when it changes.
        self.display_setup = display_key(&self.monitors);
        if self.opts.start_paused {
            self.capture_input(false);
            self.paused = true;
            self.log("started paused");
        } else {
            self.start();
        }
    }

    pub(crate) fn start(&mut self) {
        self.watch_mouse();
        for m in &self.monitors {
            self.log(format!(
                "display {}{}: {}x{} at {}% · work area {}x{}{}",
                m.name,
                if m.primary { " (primary)" } else { "" },
                m.rect.w,
                m.rect.h,
                m.scale_percent(),
                m.work_area.w,
                m.work_area.h,
                if self.opts.disabled_displays.contains(&m.name) {
                    " · Strider off"
                } else {
                    ""
                }
            ));
        }
        if let Some(fg) = window::foreground() {
            self.current_desktop = self.desktop_of(fg);
        }
        let mut live: Vec<(WinId, Rect, Rect, WindowInfo)> = window::top_level_windows()
            .into_iter()
            .filter_map(|id| {
                let info = WindowInfo::read(id);
                if !self.eligible(&info) {
                    return None;
                }
                let (frame, wr) = (info.frame?, info.window_rect?);
                Some((id, frame, wr, info))
            })
            .collect();
        if self.opts.restore_session {
            self.restore_session(&mut live);
        }
        live.sort_by_key(|(_, frame, _, _)| frame.x);
        for (id, frame, wr, info) in live {
            self.adopt(id, &info, frame, wr, false);
        }
        if let Some(fg) = window::foreground()
            && let Some(si) = self.screen_of(fg)
        {
            self.screens[si].strip.focus_win(fg);
            self.cur = Some(si);
            self.last_focused = Some(fg);
            // Whatever the user is looking at stays in view.
            let s = &self.screens[si];
            self.shown.set(&s.monitor.name, s.desktop, s.workspace);
        }
        if self.cur.is_none() {
            self.cur = self
                .visible_screens()
                .into_iter()
                .find(|i| !self.screens[*i].strip.is_empty());
        }
        self.log(format!(
            "{} windows in {} strip(s)",
            self.total_windows(),
            self.screens.len()
        ));
        self.scroll_and_apply_all();
    }

    /// Rebuild saved columns (order, widths, stacks, tabs, pins).
    fn restore_session(&mut self, live: &mut Vec<(WinId, Rect, Rect, WindowInfo)>) {
        let session = Session::load();
        let mut restored = 0;
        for ss in session.screens {
            let Some(mi) = self.monitors.iter().position(|m| m.name == ss.monitor) else {
                continue;
            };
            if !self.enabled(mi) {
                continue;
            }
            let desk = u128::from_str_radix(&ss.desktop, 16).unwrap_or(0);
            let lives: Vec<LiveWin> = live
                .iter()
                .map(|(id, _, _, info)| LiveWin {
                    hwnd: id.0,
                    exe: info.exe_name().into(),
                    class: info.class.clone(),
                    title: info.title.clone(),
                })
                .collect();
            let all: Vec<SavedTile> = ss.columns.iter().flat_map(|c| c.tiles.clone()).collect();
            let matched = match_windows(&all, &lives);
            let mut taken: Vec<usize> = Vec::new();
            let mut k = 0;
            let mut columns = Vec::new();
            for sc in &ss.columns {
                let mut tiles = Vec::new();
                for st in &sc.tiles {
                    if let Some(j) = matched[k]
                        && !self.rule_for(&live[j].3).is_some_and(|r| !r.display.is_empty()
                            && r.display != ss.monitor && self.monitors.iter().enumerate()
                                .any(|(i,m)| m.name == r.display && self.enabled(i))) {
                        tiles.push(Tile {
                            win: live[j].0,
                            weight: st.weight.clamp(MIN_WEIGHT, MAX_WEIGHT),
                        });
                        taken.push(j);
                    }
                    k += 1;
                }
                if tiles.is_empty() {
                    continue;
                }
                let width = if sc.width > 0.0 {
                    WidthSpec::Fraction(sc.width)
                } else {
                    WidthSpec::Pixels(-sc.width as i32)
                };
                let mut col = Column::new(tiles[0].win, width);
                col.active = sc.active.min(tiles.len() - 1);
                col.tiles = tiles;
                col.mode = if sc.tabbed {
                    ColumnMode::Tabbed
                } else {
                    ColumnMode::Stacked
                };
                col.pinned = match sc.pinned.as_deref() {
                    Some("left") => Some(PinSide::Left),
                    Some("right") => Some(PinSide::Right),
                    _ => None,
                };
                columns.push(col);
            }
            if columns.is_empty() {
                continue;
            }
            let ws = ss.workspace.clamp(1, 9);
            if ss.showing {
                self.shown.set(&ss.monitor, desk, ws);
            }
            let si = self.workspace_index(mi, desk, ws);
            for j in &taken {
                let (id, frame, wr, info) = &live[*j];
                rescue::remember(*id, *wr, position::is_maximized(*id));
                self.orig_h.entry(*id).or_insert(frame.h);
                self.meta
                    .insert(*id, (info.exe_name().to_string(), info.class.clone()));
                self.managed_since.insert(*id, Instant::now());
                restored += 1;
            }
            let strip = &mut self.screens[si].strip;
            strip.columns.extend(columns);
            strip.focused = ss.focused.filter(|f| *f < strip.columns.len()).or(Some(0));
            taken.sort_unstable();
            for j in taken.into_iter().rev() {
                live.remove(j);
            }
        }
        if restored > 0 {
            self.log(format!(
                "restored session: {restored} window(s) back in their columns"
            ));
        }
    }

    fn save_session(&self) {
        if self.paused || !self.opts.restore_session {
            return;
        }
        if let Err(e) = self.session_snapshot(false).save() {
            self.log(format!("couldn't save session: {e}"));
        }
    }

    /// The arrangement now, in the session format. `visible_only`: just the
    /// screens on the desktop being looked at (for saved layouts).
    fn session_snapshot(&self, visible_only: bool) -> Session {
        let visible = self.visible_screens();
        let screens = self
            .screens
            .iter()
            .enumerate()
            .filter(|(i, s)| !s.strip.is_empty() && (!visible_only || visible.contains(i)))
            .map(|(i, s)| SavedScreen {
                workspace: s.workspace,
                showing: self.is_shown(i),
                monitor: s.monitor.name.clone(),
                desktop: format!("{:x}", s.desktop),
                focused: s.strip.focused,
                columns: s
                    .strip
                    .columns
                    .iter()
                    .map(|c| SavedColumn {
                        tiles: c
                            .tiles
                            .iter()
                            .map(|t| {
                                let (exe, class) =
                                    self.meta.get(&t.win).cloned().unwrap_or_default();
                                SavedTile {
                                    hwnd: t.win.0,
                                    exe,
                                    class,
                                    title: window::title(t.win),
                                    weight: t.weight,
                                }
                            })
                            .collect(),
                        active: c.active,
                        tabbed: c.mode == ColumnMode::Tabbed,
                        width: match c.width {
                            WidthSpec::Fraction(f) => f,
                            WidthSpec::Pixels(p) => -(p as f32),
                        },
                        pinned: c.pinned.map(|p| {
                            if p == PinSide::Left {
                                "left".into()
                            } else {
                                "right".into()
                            }
                        }),
                    })
                    .collect(),
            })
            .collect();
        Session { screens }
    }

    /// Add a window to the strip of the display it's on.
    /// `interactive`: a window that just opened (goes right of focus and
    /// takes focus) rather than one found at startup (goes at the end).
    fn adopt(
        &mut self,
        win: WinId,
        info: &WindowInfo,
        frame: Rect,
        wr: Rect,
        interactive: bool,
    ) -> Option<usize> {
        // Fullscreen games, videos and F11 browsers are left alone.
        if self.covers_a_monitor(&frame) {
            self.log(format!("left alone (fullscreen): \"{}\"", info.title));
            return None;
        }
        let requested = self.rule_for(info).and_then(|r| self.monitors.iter()
            .position(|m| m.name == r.display)).filter(|i| self.enabled(*i));
        let mi = requested.or_else(|| self.monitor_index_for(&frame))
            .or_else(|| {
                self.cur
                    .map(|c| self.screens[c].monitor.name.clone())
                    .and_then(|n| self.monitors.iter().position(|m| m.name == n))
            })
            .unwrap_or(0);
        if !self.enabled(mi) {
            return None;
        }
        // A window that has only just opened isn't registered with the
        // virtual-desktop service yet (its desktop reads as 0). It opened on
        // the desktop the user is looking at.
        let mut desk = self.desktop_of(win);
        if desk == 0 {
            desk = self.current_desktop;
        }
        if desk != 0 && self.current_desktop == 0 {
            self.current_desktop = desk;
        }
        let si = self.screen_index(mi, desk);
        rescue::remember(win, wr, position::is_maximized(win));
        self.managed_since.insert(win, Instant::now());
        self.meta
            .insert(win, (info.exe_name().to_string(), info.class.clone()));
        self.orig_h.entry(win).or_insert(frame.h);
        let max_w = usable(&self.screens[si].area.work, &self.screens[si].cfg).w;
        let rule = self.rule_for(info).cloned();
        let width = match &rule {
            Some(r) if r.action == "width" => WidthSpec::Fraction(percent_to_fraction(
                r.value.unwrap_or(50).clamp(5, 300) as u32,
            )),
            Some(r) if r.action == "adaptive" => WidthSpec::Fraction(percent_to_fraction(
                adaptive_width(max_w, self.screens[si].monitor.scale_percent())
            )),
            _ => WidthSpec::Pixels(frame.w.min(max_w)),
        };
        let strip = &mut self.screens[si].strip;
        let col = match &rule {
            Some(r) if r.action == "slot" => {
                let at = strip.insert_at((r.value.unwrap_or(1).max(1) - 1) as usize, win, width);
                if interactive {
                    strip.focused = Some(at);
                }
                at
            }
            _ if interactive => strip.insert_right_of_focused(win, width),
            _ => {
                strip.push(win, width);
                strip.len() - 1
            }
        };
        match rule.as_ref().map(|r| r.action.as_str()) {
            Some("pin-left") => strip.columns[col].pinned = Some(PinSide::Left),
            Some("pin-right") => strip.columns[col].pinned = Some(PinSide::Right),
            _ => {}
        }
        // In bento mode the grid re-flows so it still fits one screen; in
        // zone mode the window joins the emptiest zone.
        if strip.bento.is_some() {
            strip.reflow_bento();
        }
        if strip.zones.is_some() {
            strip.zone_adopt(win);
        }
        if interactive {
            self.cur = Some(si);
        }
        if self.opts.verbose || interactive {
            self.log(format!(
                "{} \"{}\"",
                if interactive { "opened" } else { "adopted" },
                info.title
            ));
        }
        Some(si)
    }

    /// Adopt eligible windows on enabled displays that aren't managed yet
    /// (after resume, or after turning a display back on).
    fn adopt_missing(&mut self) {
        for id in window::top_level_windows() {
            if self.screen_of(id).is_some() {
                continue;
            }
            let info = WindowInfo::read(id);
            if !self.eligible(&info) {
                continue;
            }
            if let (Some(frame), Some(wr)) = (info.frame, info.window_rect) {
                self.adopt(id, &info, frame, wr, false);
            }
        }
    }

    // -------------------------------------------------------------- inputs

    pub(crate) fn handle(&mut self, input: Input) {
        if self.quitting {
            return;
        }
        // While paused, only the settings app's commands matter.
        if self.paused && !matches!(input, Input::Host(HostMsg::Wake)) {
            return;
        }
        match input {
            Input::Win(ev) => self.on_event(ev),
            Input::Host(HostMsg::Wake) => self.on_commands(),
            Input::Host(HostMsg::Hotkey(id)) => {
                let action = self.bound.iter().find(|(i, _)| *i == id).map(|(_, a)| *a);
                if let Some(action) = action {
                    let t0 = Instant::now();
                    self.on_action(action);
                    let ms = t0.elapsed().as_secs_f32() * 1000.0;
                    if self.opts.verbose || ms > 50.0 {
                        self.log(format!("{action:?} handled in {ms:.1} ms"));
                    }
                }
            }
            Input::Host(HostMsg::Frame) => self.on_frame(),
            Input::Host(HostMsg::Timer(SETTLE_TIMER)) => self.settle(),
            Input::Host(HostMsg::Timer(INDICATOR_TIMER)) => self.indicator_tick(),
            Input::Host(HostMsg::Timer(RECOVER_TIMER)) => self.recover(),
            Input::Host(HostMsg::Timer(SESSION_TIMER)) => {
                self.host.kill_timer(SESSION_TIMER);
                self.save_session();
            }
            Input::Host(HostMsg::Timer(PAN_TIMER)) => self.pan_settle(),
            Input::Host(HostMsg::Timer(DRAG_TIMER)) => self.drag_tick(),
            Input::Host(HostMsg::Timer(ADOPT_TIMER)) => self.adopt_tick(),
            Input::Host(HostMsg::Timer(STARTUP_TIMER)) => self.startup_tick(),
            Input::Host(HostMsg::Timer(WORKSPACE_TIMER)) => self.auto_workspace(),
            Input::Host(HostMsg::Timer(HOVER_TIMER)) => self.hover_tick(),
            Input::Host(HostMsg::Timer(FULLSCREEN_TIMER)) => self.fullscreen_tick(),
            Input::Host(HostMsg::Timer(ZONE_DRAG_TIMER)) => self.zone_drag_tick(),
            Input::Host(HostMsg::Timer(CHEAT_TIMER)) => {
                self.host.kill_timer(CHEAT_TIMER);
                if overlay::modifiers_held() || strider_platform::input::layer_held() {
                    self.show_cheatsheet();
                }
            }
            Input::Host(HostMsg::Mods(true)) => self.host.set_timer(CHEAT_TIMER, CHEAT_MS),
            Input::Host(HostMsg::Mods(false)) => {
                self.host.kill_timer(CHEAT_TIMER);
                self.cheatsheet.hide();
            }
            Input::Host(HostMsg::Timer(_)) => {}
            Input::Host(HostMsg::Overlay(e)) => self.on_overlay(e),
            Input::Host(HostMsg::Scroll(u)) => self.on_scroll(u),
            Input::Host(HostMsg::Gesture(g)) => self.on_gesture(g),
            Input::Host(HostMsg::Layer(vk)) => self.on_layer(vk),
            Input::Host(HostMsg::Attention(w)) => self.on_attention(w),
            Input::Host(HostMsg::System(c)) => self.on_system(c),
            Input::Host(HostMsg::QuitRequested) => self.shutdown(),
        }
    }

    fn on_event(&mut self, ev: WinEvent) {
        use WinEventKind::*;
        let managed = self.screen_of(ev.win);
        match ev.kind {
            Show | Uncloaked | MinimizeEnd | Foreground => {
                if ev.kind == Foreground {
                    // Looking at it answers the attention request.
                    if self.attention.contains(&ev.win) {
                        self.attention.retain(|w| *w != ev.win);
                    }
                    self.fg_managed = managed.is_some();
                    if let Some(si) = managed {
                        let d = self.screens[si].desktop;
                        if d != 0 && d != self.current_desktop {
                            self.current_desktop = d; // switched virtual desktop
                        }
                        if !self.is_shown(si) {
                            // Late news about a window that no longer has
                            // focus must not switch anything.
                            if window::foreground() != Some(ev.win) {
                                return;
                            }
                            if self.focus_was_lost()
                                && let Some(here) = self.cur.filter(|c| {
                                    *c < self.screens.len() && self.is_shown(*c)
                                })
                            {
                                self.focus_screen(here);
                                return;
                            }
                            // Alt+Tab, the taskbar or search: go there.
                            let s = &self.screens[si];
                            let (name, desk, ws) =
                                (s.monitor.name.clone(), s.desktop, s.workspace);
                            self.shown.set(&name, desk, ws);
                            self.cur = Some(si);
                            self.screens[si].strip.focus_win(ev.win);
                            self.scroll_and_apply(si);
                            self.notify(self.workspace_title(ws));
                        }
                        self.last_focused = Some(ev.win);
                    } else if self.floated.contains(&ev.win) || self.minis.contains_key(&ev.win) {
                        self.last_focused = Some(ev.win);
                    }
                }
                if let Some(si) = managed {
                    if ev.kind == Foreground {
                        self.recent.retain(|w| *w != ev.win);
                        self.recent.insert(0, ev.win);
                        self.recent.truncate(64);
                        self.cur = Some(si);
                        if let Some(z) = self.screens[si].strip.zones.as_mut()
                            && z.top_of(z.zone_of(ev.win).unwrap_or(usize::MAX)) != Some(ev.win)
                        {
                            z.raise(ev.win);
                            self.screens[si].strip.focus_win(ev.win);
                            self.scroll_and_apply(si);
                        } else if self.screens[si].strip.focused_win() != Some(ev.win) {
                            // Clicked or Alt-Tabbed to: scroll it into view.
                            self.screens[si].strip.focus_win(ev.win);
                            self.scroll_and_apply(si);
                        } else {
                            self.refresh_overlays(None);
                        }
                    }
                } else if let Some(si) = self.try_adopt(ev.win, ev.kind) {
                    self.scroll_and_apply(si);
                } else {
                    if ev.kind == Foreground { self.refresh_overlays(None); }
                    // A few applications publish a zero-sized or non-resizable frame on
                    // Show. Retry only this handle after the first real frame appears.
                    let pid = window::process_id(ev.win);
                    if pid != 0 && pid != std::process::id() && !self.meta.contains_key(&ev.win)
                        && !self.minis.contains_key(&ev.win) && self.initializing.len() < 48 {
                        if self.initializing.is_empty() { self.host.set_timer(STARTUP_TIMER, 650); }
                        self.initializing.entry(ev.win).or_insert((pid, 3));
                    }
                }
            }
            Hide | Destroy | MinimizeStart | Cloaked => {
                self.initializing.remove(&ev.win);
                self.pending_adopt.retain(|w| *w != ev.win);
                if ev.kind == Destroy {
                    self.minis.remove(&ev.win);
                    if self.scratch.is_some_and(|(w, _)| w == ev.win) {
                        self.scratch = None;
                    }
                    self.fullscreen.remove(&ev.win);
                    self.pending_height.remove(&ev.win);
                    rescue::forget(ev.win);
                    self.last_virtual.remove(&ev.win);
                    self.meta.remove(&ev.win);
                    self.managed_since.remove(&ev.win);
                    self.attention.retain(|w| *w != ev.win);
                }
                // A window cloaked because the user switched virtual desktops
                // keeps its place in that desktop's strip.
                if ev.kind == Cloaked && self.vdm.as_ref().is_some_and(|v| !v.is_on_current(ev.win))
                {
                    return;
                }
                // A frozen app's window is hidden while Windows shows its
                // "Not Responding" ghost; keep its place for when it recovers.
                if ev.kind == Hide && position::is_hung(ev.win) {
                    self.log("window stopped responding; keeping its place");
                    return;
                }
                if let Some(si) = managed {
                    self.screens[si].strip.remove(ev.win);
                    self.screens[si].strip.reflow_bento();
                    self.targets.remove(&ev.win);
                    self.log(format!("removed window ({})", ev.kind.name()));
                    self.scroll_and_apply(si);
                }
            }
            MoveSizeStart if managed.is_some_and(|si| self.screens[si].strip.zones.is_some()) => {
                self.dragging = Some(ev.win);
                self.drag_start = None;
                self.host.set_timer(ZONE_DRAG_TIMER, 16);
            }
            MoveSizeEnd
                if self.dragging == Some(ev.win)
                    && managed.is_some_and(|si| self.screens[si].strip.zones.is_some()) =>
            {
                self.host.kill_timer(ZONE_DRAG_TIMER);
                self.dragging = None;
                self.zone_drop(ev.win);
            }
            MoveSizeStart if managed.is_some() => {
                self.dragging = Some(ev.win);
                self.drag_start = self.grid_snapshot(ev.win);
                if self.drag_start.is_some() {
                    self.host.set_timer(DRAG_TIMER, 15);
                }
            }
            MoveSizeEnd if self.dragging == Some(ev.win) => {
                self.host.kill_timer(DRAG_TIMER);
                if self.drag_start.is_some() {
                    // Final sizes, then the dragged tile snaps into its cell.
                    self.drag_tick();
                    let start = self.drag_start.take();
                    self.dragging = None;
                    if let Some(st) = start
                        && let Some(si) = self.screen_of(ev.win)
                    {
                        let same_size = window::frame_bounds(ev.win).is_some_and(|f| {
                            (f.w - st.target.w).abs() <= 2 && (f.h - st.target.h).abs() <= 2
                        });
                        if same_size {
                            // A move, not a resize: reorder as usual.
                            self.drag_end(ev.win);
                        } else {
                            self.log("grid resized");
                            self.scroll_and_apply(si);
                        }
                    }
                } else {
                    self.dragging = None;
                    self.drag_end(ev.win);
                }
            }
            // The user maximized a tiled window (button, double-click or
            // Win+Up): leave it alone like a fullscreen one, so the border
            // goes and Strider doesn't push it back, until it's restored.
            // Windows that open maximized are still tiled as before.
            LocationChange
                if managed.is_some()
                    && !self.fullscreen.contains(&ev.win)
                    && self
                        .managed_since
                        .get(&ev.win)
                        .is_some_and(|t| t.elapsed() > Duration::from_millis(1500))
                    && position::is_maximized(ev.win) =>
            {
                self.fullscreen.insert(ev.win);
                self.log(format!(
                    "\"{}\" was maximized; leaving it alone until it's restored",
                    window::title(ev.win)
                ));
                self.host.set_timer(FULLSCREEN_TIMER, 700);
                self.refresh_overlays(None);
            }
            _ => {}
        }
    }

    /// New (or restored) window: open it right of the focused column.
    fn try_adopt(&mut self, win: WinId, kind: WinEventKind) -> Option<usize> {
        if self.floated.contains(&win) && kind != WinEventKind::Foreground {
            return None;
        }
        let info = WindowInfo::read(win);
        if !self.eligible(&info) {
            return None;
        }
        // A window that appears while the mouse button is held is usually a
        // browser tab being dragged out; it may be dropped straight back
        // into another window. Adopt it once the button is released.
        if overlay::left_button_down() && kind != WinEventKind::MinimizeEnd {
            if !self.pending_adopt.contains(&win) {
                self.pending_adopt.push(win);
            }
            self.host.set_timer(ADOPT_TIMER, 100);
            return None;
        }
        let (frame, wr) = (info.frame?, info.window_rect?);
        let ours = rescue::is_known(win)
            || kind == WinEventKind::MinimizeEnd
            || self.monitor_index_for(&frame).is_some()
            || is_off_all_monitors(&frame, &self.monitor_rects);
        if !ours {
            return None;
        }
        // Only a newly seen app can switch workspaces. Restoring, switching
        // desktops or refocusing a window must never overwrite a manual layout.
        let exe = info.exe_name().to_ascii_lowercase();
        let fresh = !self.opts.app_workspaces.is_empty()
            && matches!(kind, WinEventKind::Show | WinEventKind::Foreground)
            && !self.meta.contains_key(&win)
            && !self.meta.values().any(|(app,_)| app.eq_ignore_ascii_case(&exe));
        let si = self.adopt(win, &info, frame, wr, true)?;
        if fresh && let Some(name) = self.opts.app_workspaces.get(&exe) {
            self.pending_workspace = Some((win, exe, name.clone()));
            self.host.set_timer(WORKSPACE_TIMER, 650);
        }
        Some(si)
    }

    fn auto_workspace(&mut self) {
        self.host.kill_timer(WORKSPACE_TIMER);
        let Some((win, exe, name)) = self.pending_workspace.take() else { return };
        if self.paused || self.focus_mode.is_some() || overlay::left_button_down()
            || self.opts.app_workspaces.get(&exe) != Some(&name)
            || !self.meta.get(&win).is_some_and(|(e,_)| e.eq_ignore_ascii_case(&exe))
            || !self.screen_of(win).is_some_and(|i| self.visible_screens().contains(&i)) {
            return;
        }
        if let Some(layout) = crate::layouts::load(&name).filter(|l| l.name == name) {
            let n = self.apply_layout(&layout.session, &layout.name);
            if n > 0 { self.notify(format!("{name} · {n} arranged")); }
        }
    }

    /// Does `r` cover a whole monitor (taskbar included)? That's a
    /// fullscreen window: a game, a video, a browser after F11.
    fn covers_a_monitor(&self, r: &Rect) -> bool {
        self.monitor_rects.iter().any(|m| {
            (r.x - m.x).abs() <= 1
                && (r.y - m.y).abs() <= 1
                && (r.w - m.w).abs() <= 2
                && (r.h - m.h).abs() <= 2
        })
    }

    fn startup_tick(&mut self) {
        for (win,(pid,remaining)) in std::mem::take(&mut self.initializing) {
            if self.screen_of(win).is_some() || window::process_id(win) != pid
                || self.floated.contains(&win) || self.minis.contains_key(&win) { continue; }
            if let Some(si) = self.try_adopt(win, WinEventKind::Show) {
                self.scroll_and_apply(si);
            } else if remaining > 1 {
                self.initializing.insert(win,(pid,remaining-1));
            }
        }
        if self.initializing.is_empty() { self.host.kill_timer(STARTUP_TIMER); }
    }

    /// The mouse button was released (or still isn't): adopt the windows
    /// that appeared meanwhile and are still around.
    fn adopt_tick(&mut self) {
        if overlay::left_button_down() {
            self.host.set_timer(ADOPT_TIMER, 100);
            return;
        }
        self.host.kill_timer(ADOPT_TIMER);
        let wins = std::mem::take(&mut self.pending_adopt);
        let mut touched: Vec<usize> = Vec::new();
        for w in wins {
            if self.screen_of(w).is_some() {
                continue;
            }
            if let Some(si) = self.try_adopt(w, WinEventKind::Show) {
                if !touched.contains(&si) {
                    touched.push(si);
                }
                self.log("adopted a window once the mouse button was released");
            }
        }
        for si in touched {
            self.scroll_and_apply(si);
        }
    }

    /// Re-tile windows that have left fullscreen.
    fn fullscreen_tick(&mut self) {
        let back: Vec<WinId> = self
            .fullscreen
            .iter()
            .copied()
            .filter(|w| {
                !position::is_maximized(*w)
                    && !window::frame_bounds(*w).is_some_and(|f| self.covers_a_monitor(&f))
            })
            .collect();
        for w in &back {
            self.fullscreen.remove(w);
            self.log(format!(
                "\"{}\" left fullscreen; tiling it again",
                window::title(*w)
            ));
        }
        if self.fullscreen.is_empty() {
            self.host.kill_timer(FULLSCREEN_TIMER);
        } else {
            self.host.set_timer(FULLSCREEN_TIMER, 700);
        }
        if !back.is_empty() {
            self.scroll_and_apply_all();
        }
    }

    /// Zones of screen `si` in screen coordinates.
    fn zone_rects_of(&self, si: usize) -> Vec<Rect> {
        let s = &self.screens[si];
        match s.strip.zones.as_ref() {
            Some(z) => zone_rects(
                &z.template.zones(),
                usable(&s.area.work, &s.cfg),
                s.cfg.inner_gap,
            ),
            None => Vec::new(),
        }
    }

    /// While a window is dragged in zone mode: show the picker (with Shift,
    /// or always if the setting says so) and light the zone under the pointer.
    fn zone_drag_tick(&mut self) {
        let Some(win) = self.dragging else {
            self.host.kill_timer(ZONE_DRAG_TIMER);
            self.zone_overlay.hide();
            return;
        };
        let Some(si) = self.screen_of(win) else {
            return;
        };
        let picking = overlay::shift_held() || !self.opts.zone_snap_shift;
        if !picking {
            self.zone_overlay.hide();
            return;
        }
        let rects = self.zone_rects_of(si);
        let lit = overlay::cursor_pos().and_then(|(x, y)| smart_target(&rects, x, y));
        let s = &self.screens[si];
        let k = s.monitor.dpi as i32;
        let bg = parse_color_or(&self.opts.indicator_style.background_color, 0x1C1C1E);
        let work = s.area.work;
        self.zone_overlay
            .show(work, &rects, lit, self.opts.border_color, bg, 10 * k / 96);
    }

    /// A drag in zone mode ended: drop into the zone under the pointer if
    /// the picker was up; otherwise the window goes back to its zone.
    fn zone_drop(&mut self, win: WinId) {
        let picked = self.zone_overlay.is_shown();
        self.zone_overlay.hide();
        let Some(si) = self.screen_of(win) else {
            return;
        };
        if picked {
            let rects = self.zone_rects_of(si);
            if let Some(z) = overlay::cursor_pos().and_then(|(x, y)| smart_target(&rects, x, y))
                && self.screens[si].strip.zone_assign(win, z)
            {
                self.log(format!(
                    "snapped \"{}\" to zone {}",
                    window::title(win),
                    z + 1
                ));
            }
        }
        self.scroll_and_apply(si);
    }

    /// Open the overview for the current display: every window of its
    /// strip, live, zoomed out so the whole strip fits.
    fn open_overview(&mut self) {
        let Some(si) = self.active_screen() else {
            return;
        };
        let s = &self.screens[si];
        let placed = if s.strip.zones.is_some() {
            zone_plan(&s.strip, &s.cfg, &s.area)
        } else {
            plan(&s.strip, &s.cfg, &s.area)
        };
        let mon = s.monitor.rect;
        let k = s.monitor.dpi as i32;
        let wins: Vec<(WinId, Rect)> = placed
            .iter()
            .filter_map(|p| p.virt.map(|v| (p.win, v)))
            .collect();
        if wins.is_empty() {
            self.notify("Nothing to show: no windows on this display".into());
            return;
        }
        let virts: Vec<Rect> = wins.iter().map(|(_, r)| *r).collect();
        let tiles = fit_overview(&virts, mon, 36 * k / 96);
        let focused = s.strip.focused_win();
        let items: Vec<OverviewItem> = wins
            .iter()
            .zip(tiles)
            .map(|((w, v), to)| {
                let real = window::frame_bounds(*w)
                    .filter(|f| f.intersects(&mon))
                    .unwrap_or(*v);
                // A window parked off-screen starts from its tile.
                let from = if real.intersects(&mon) { real } else { to };
                OverviewItem {
                    win: *w,
                    title: window::title(*w),
                    app: self
                        .meta
                        .get(w)
                        .map(|m| m.0.trim_end_matches(".exe").to_string())
                        .unwrap_or_default(),
                    from,
                    to,
                }
            })
            .collect();
        let selected = items
            .iter()
            .position(|it| Some(it.win) == focused)
            .unwrap_or(0);
        let n = items.len();
        if self
            .overview
            .open(mon, items, selected, self.opts.border_color, 13 * k / 96)
        {
            self.indicator.hide();
            self.log(format!("overview: {n} window(s)"));
        }
    }

    /// Open jump search on the current display: every managed window,
    /// most recently used first.
    fn open_search(&mut self) {
        let si = self.active_screen().unwrap_or(0);
        let Some(s) = self.screens.get(si) else {
            return;
        };
        let mon = s.monitor.rect;
        let k = s.monitor.dpi as i32;
        let mut wins: Vec<(WinId, usize)> = Vec::new();
        for (i, sc) in self.screens.iter().enumerate() {
            for w in sc.strip.all_wins() {
                wins.push((w, i));
            }
        }
        // Most recent first; the rest in strip order.
        wins.sort_by_key(|(w, _)| {
            self.recent
                .iter()
                .position(|r| r == w)
                .unwrap_or(usize::MAX)
        });
        let multi = self.monitors.len() > 1;
        let items: Vec<SearchItem> = wins
            .iter()
            .map(|(w, i)| {
                let sc = &self.screens[*i];
                let hidden = sc.strip.tile_of(*w).is_some_and(|(c, t)| {
                    sc.strip.columns[c].mode == ColumnMode::Tabbed
                        && sc.strip.columns[c].active != t
                });
                let note = if hidden {
                    "tab".to_string()
                } else if !self.is_shown(*i) {
                    format!("workspace {}", sc.workspace)
                } else if multi {
                    sc.monitor.name.trim_start_matches(r"\\.\").to_string()
                } else {
                    String::new()
                };
                SearchItem {
                    win: *w,
                    title: window::title(*w),
                    app: self
                        .meta
                        .get(w)
                        .map(|m| m.0.trim_end_matches(".exe").to_string())
                        .unwrap_or_default(),
                    note,
                }
            })
            .collect();
        let n = items.len();
        if self
            .search
            .open(mon, items, self.opts.border_color, 13 * k / 96)
        {
            self.indicator.hide();
            self.log(format!("jump search: {n} window(s)"));
        }
    }

    /// Every shortcut, as the cheat sheet shows it.
    fn cheatsheet_entries(&self) -> Vec<(String, String)> {
        let mut out: Vec<(String, String)> = self
            .hotkey_statuses()
            .iter()
            .filter(|h| h.ok && !h.combo.is_empty())
            .filter(|h| {
                !(h.action.starts_with("jump-")
                    || h.action.starts_with("workspace-")
                    || h.action.starts_with("send-to-workspace-"))
                    || h.action.ends_with("-1")
                    || h.action == "jump-search"
            })
            .map(|h| {
                let family = h.action.ends_with("-1");
                let label = if family {
                    format!("{}-9", h.label)
                } else {
                    h.label.to_string()
                };
                let combo = if family {
                    h.combo.replace('1', "1-9")
                } else {
                    h.combo.clone()
                };
                (
                    combo
                        .replace("Ctrl+Alt+", "")
                        .replace("Ctrl+Win+Alt+", "Win+"),
                    label,
                )
            })
            .collect();
        // Natural reading order: get around, move things, size them, group
        // them, find them, then the switches.
        const ORDER: &[&str] = &[
            "focus left",
            "focus right",
            "focus up",
            "focus down",
            "focus first",
            "focus last",
            "jump to",
            "move left",
            "move right",
            "move up",
            "move down",
            "cycle width",
            "a little",
            "fill the",
            "full width",
            "center",
            "stack into",
            "pop out",
            "tabs",
            "taller",
            "shorter",
            "equalize",
            "bento",
            "pop out all",
            "zones",
            "next zone",
            "overview",
            "jump search",
            "pin to",
            "float",
            "send to next",
            "show workspace",
            "send window to",
            "focus the next",
            "focus border",
            "dim inactive",
            "quit",
        ];
        let rank = |label: &str| {
            ORDER
                .iter()
                .position(|o| label.starts_with(o))
                .unwrap_or(ORDER.len())
        };
        out.sort_by_key(|(_, label)| rank(label));
        out.push(("wheel".into(), "pan the strip (with Ctrl+Alt)".into()));
        out
    }

    fn show_cheatsheet(&mut self) {
        if self.overview.is_open() || self.search.is_open() {
            return;
        }
        let si = self.active_screen().unwrap_or(0);
        let Some(s) = self.screens.get(si) else {
            return;
        };
        let (work, k) = (s.area.work, s.monitor.dpi as i32);
        let caps = strider_platform::input::layer_held();
        let entries = if caps {
            CAPS_LAYER
                .iter()
                .filter(|(_, _, a)| !matches!(a, Action::Jump(n) | Action::Workspace(n) if *n > 1))
                .map(|(_, k, a)| {
                    let what = match a {
                        Action::Bento => "bento grid / pop out all".to_string(),
                        Action::Jump(1) => "jump to window 1-9".to_string(),
                        Action::Workspace(1) => "show workspace 1-9".to_string(),
                        _ => a.label().to_string(),
                    };
                    (
                        if *k == "1" {
                            "1-9".to_string()
                        } else if *k == "F1" {
                            "F1-F9".to_string()
                        } else {
                            k.to_string()
                        },
                        what,
                    )
                })
                .collect()
        } else {
            self.cheatsheet_entries()
        };
        let bg = parse_color_or(&self.opts.indicator_style.background_color, 0x1C1C1E);
        self.cheatsheet.show(
            work,
            if caps {
                "Strider shortcuts  ·  hold CapsLock and press:"
            } else {
                "Strider shortcuts  ·  hold Ctrl+Alt and press:"
            },
            &entries,
            self.opts.border_color,
            bg,
            13 * k / 96,
        );
        self.log(format!("cheat sheet: {} shortcuts", entries.len()));
    }

    /// Show a short notice at the bottom of the current display.
    fn notify(&mut self, text: String) {
        let si = self.cur.filter(|c| *c < self.screens.len()).unwrap_or(0);
        let Some(s) = self.screens.get(si) else {
            return;
        };
        let k = s.monitor.dpi as i32;
        let work = s.area.work;
        let bg = parse_color_or(&self.opts.indicator_style.background_color, 0x1C1C1E);
        self.toast.show(
            work.x + work.w / 2,
            work.bottom() - 64 * k / 96,
            &text,
            13 * k / 96,
            bg,
            self.opts.border_color,
            3500,
        );
    }

    /// If the strip fits the screen side by side (a bento grid, or any
    /// layout with no scrolling), remember every column width and the
    /// heights in the dragged tile's column, so the drag can resize it live
    /// and the neighbours give up exactly the space it takes.
    fn grid_snapshot(&self, win: WinId) -> Option<DragStart> {
        let si = self.screen_of(win)?;
        let s = &self.screens[si];
        let (c, _) = s.strip.tile_of(win)?;
        let &(target, _) = self.targets.get(&win)?;
        let geo = geometry(&s.strip, &s.cfg, &s.area.work);
        let widths: Vec<i32> = geo
            .spans
            .iter()
            .map(|sp| match sp {
                Span::Scroll { w, .. } => *w,
                Span::Pinned(r) => r.w,
            })
            .collect();
        let scrolling: i32 = geo
            .spans
            .iter()
            .filter_map(|sp| match sp {
                Span::Scroll { w, .. } => Some(*w),
                Span::Pinned(_) => None,
            })
            .sum();
        let n_scroll = geo
            .spans
            .iter()
            .filter(|sp| matches!(sp, Span::Scroll { .. }))
            .count() as i32;
        let used = scrolling + s.cfg.inner_gap * (n_scroll - 1).max(0);
        let fits = used <= geo.scroll_area.w + 2;
        let full = used >= geo.scroll_area.w - 2;
        if !fits || s.strip.len() < 2 {
            return None;
        }
        let col = &s.strip.columns[c];
        let heights = col
            .tiles
            .iter()
            .map(|t| self.targets.get(&t.win).map_or(0, |(r, _)| r.h))
            .collect();
        Some(DragStart {
            win,
            column: c,
            widths,
            heights,
            target,
            full,
        })
    }

    /// One live step of a grid resize: the dragged tile takes the size the
    /// user is giving it; the neighbour on the dragged side gives it up.
    fn drag_tick(&mut self) {
        let Some(st) = self.drag_start.clone() else {
            self.host.kill_timer(DRAG_TIMER);
            return;
        };
        let (Some(si), Some(f)) = (self.screen_of(st.win), window::frame_bounds(st.win)) else {
            return;
        };
        let Some((c, t)) = self.screens[si].strip.tile_of(st.win) else {
            return;
        };
        if c != st.column {
            return;
        }
        let u = usable(&self.screens[si].area.work, &self.screens[si].cfg);
        let plan = grid_resize(&st, f, t, u.w / 10, u.h / 8);
        let s = &mut self.screens[si];
        let mut changed = false;
        for (j, w) in plan.widths.iter().enumerate() {
            let moved = st.widths.get(j) != Some(w);
            if let Some(col) = s.strip.columns.get_mut(j)
                && col.pinned.is_none()
                && (moved || matches!(col.width, WidthSpec::Pixels(_)))
                && col.width != WidthSpec::Pixels(*w)
            {
                col.width = WidthSpec::Pixels(*w);
                changed = true;
            }
        }
        if let Some(weights) = plan.weights {
            let col = &mut s.strip.columns[c];
            for (tile, w) in col.tiles.iter_mut().zip(weights) {
                if (tile.weight - w).abs() > 0.001 {
                    tile.weight = w;
                    changed = true;
                }
            }
        }
        if changed {
            self.live_resizing = true;
            self.scroll_and_apply(si);
            self.live_resizing = false;
        }
    }

    /// The user finished dragging a window: a resize keeps the new width (and
    /// height, in a stack); a move reorders the strip, or sends the window to
    /// another display if it was dropped there.
    fn drag_end(&mut self, win: WinId) {
        let (Some(si), Some(f), Some(&(target, _))) = (
            self.screen_of(win),
            window::frame_bounds(win),
            self.targets.get(&win),
        ) else {
            return;
        };
        let Some((c, t)) = self.screens[si].strip.tile_of(win) else {
            return;
        };
        // Dropped on another display?
        if let Some(mi) = self.monitor_index_for(&f)
            && self.monitors[mi].name != self.screens[si].monitor.name
            && self.enabled(mi)
        {
            let desk = self.screens[si].desktop;
            self.screens[si].strip.remove(win);
            self.screens[si].strip.reflow_bento();
            let to = self.screen_index(mi, desk);
            let w = WidthSpec::Pixels(
                f.w.min(usable(&self.screens[to].area.work, &self.screens[to].cfg).w),
            );
            self.screens[to].strip.insert_right_of_focused(win, w);
            self.screens[to].strip.reflow_bento();
            self.cur = Some(to);
            self.log("moved window to another display");
            self.scroll_and_apply_all();
            return;
        }
        let u = usable(&self.screens[si].area.work, &self.screens[si].cfg);
        let s = &mut self.screens[si];
        let stacked =
            s.strip.columns[c].tiles.len() > 1 && s.strip.columns[c].mode == ColumnMode::Stacked;
        if (f.w - target.w).abs() > 2 || (stacked && (f.h - target.h).abs() > 2) {
            if (f.w - target.w).abs() > 2 {
                s.strip.columns[c].width = WidthSpec::Pixels(f.w.min(u.w));
            }
            if stacked && (f.h - target.h).abs() > 2 && target.h > 0 {
                let tile = &mut s.strip.columns[c].tiles[t];
                tile.weight =
                    (tile.weight * f.h as f32 / target.h as f32).clamp(MIN_WEIGHT, MAX_WEIGHT);
            }
            self.log(format!("resized to {}x{}", f.w, f.h));
        } else if (f.x - target.x).abs() > 20 || (f.y - target.y).abs() > 20 {
            let geo = geometry(&s.strip, &s.cfg, &s.area.work);
            if !matches!(geo.spans[c], Span::Pinned(_)) && s.strip.columns[c].tiles.len() == 1 {
                let drop_x = f.x + f.w / 2 - geo.scroll_area.x + s.strip.scroll_x;
                let last_before = geo
                    .spans
                    .iter()
                    .enumerate()
                    .filter_map(|(j, sp)| match sp {
                        Span::Scroll { x, w } if j != c && x + w / 2 < drop_x => {
                            Some(s.strip.columns[j].win())
                        }
                        _ => None,
                    })
                    .next_back();
                let col = s.strip.columns.remove(c);
                let at = match last_before {
                    Some(w) => s.strip.index_of(w).map_or(0, |k| k + 1),
                    None => s
                        .strip
                        .columns
                        .iter()
                        .position(|cc| cc.pinned.is_none())
                        .unwrap_or(0),
                };
                s.strip.columns.insert(at, col);
                s.strip.focused = Some(at);
                self.log(format!("moved column {} -> {}", c + 1, at + 1));
            }
        }
        self.scroll_and_apply(si);
    }

    fn on_action(&mut self, action: Action) {
        if action != Action::Fill {
            self.fill = None;
        }
        if matches!(action, Action::CommandBar | Action::StartWorkspace) {
            if let Some(tx) = &self.desktop_actions {
                let _ = tx.send(action);
            }
            return;
        }
        if action == Action::Quit {
            self.shutdown();
            return;
        }
        if action == Action::ToggleBorder {
            self.opts.focus_border = !self.opts.focus_border;
            self.log(format!(
                "focus border {}",
                if self.opts.focus_border { "on" } else { "off" }
            ));
            self.refresh_overlays(None);
            return;
        }
        if action == Action::ToggleDim {
            self.opts.dim_inactive = !self.opts.dim_inactive;
            self.log(format!(
                "dim inactive {}",
                if self.opts.dim_inactive { "on" } else { "off" }
            ));
            self.refresh_overlays(None);
            return;
        }
        if action == Action::ToggleFloat {
            self.toggle_float();
            return;
        }
        self.cheatsheet.hide();
        if action == Action::Overview {
            if self.overview.is_open() {
                self.overview.close();
            } else {
                self.open_overview();
            }
            return;
        }
        if action == Action::JumpSearch {
            if self.search.is_open() {
                self.search.close();
            } else {
                self.open_search();
            }
            return;
        }
        if action == Action::Undo {
            self.undo();
            return;
        }
        if action == Action::FocusAttention {
            self.focus_attention();
            return;
        }
        if action == Action::ToggleFocusMode {
            self.toggle_focus_mode();
            return;
        }
        if action == Action::FocusDisplay {
            self.focus_next_display();
            return;
        }
        if action == Action::Scratchpad {
            self.show_scratchpad(None);
            return;
        }
        if action == Action::SetScratchpad {
            self.set_scratchpad();
            return;
        }
        if let Action::Workspace(ws) = action {
            self.switch_workspace(ws);
            return;
        }
        let Some(si) = self.active_screen() else {
            return;
        };
        if action == Action::Fill {
            self.fill_screen(si);
            return;
        }
        if let Action::SendToWorkspace(ws) = action {
            self.send_to_workspace(si, ws);
            return;
        }
        if matches!(action, Action::ToggleZones | Action::NextZoneLayout) {
            let default = self.opts.zone_template;
            let strip = &mut self.screens[si].strip;
            let current = strip.zones.as_ref().map(|z| z.template);
            let msg = match (action, current) {
                (Action::ToggleZones, Some(_)) => {
                    strip.zones_off();
                    "Zones off".to_string()
                }
                (_, None) => {
                    strip.zones_on(default);
                    format!("Zones on: {}", zone_name(default))
                }
                (_, Some(cur)) => {
                    let next = next_zone_template(cur);
                    strip.zones_on(next);
                    format!("Zone layout: {}", zone_name(next))
                }
            };
            self.log(msg.to_lowercase());
            self.notify(msg);
            self.scroll_and_apply(si);
            return;
        }
        if self.screens[si].strip.zones.is_some() {
            let strip = &mut self.screens[si].strip;
            let zoned = match action {
                Action::FocusLeft => Some((strip.zone_focus(-1), true)),
                Action::FocusRight => Some((strip.zone_focus(1), true)),
                Action::FocusUp => Some((strip.zone_cycle(-1), true)),
                Action::FocusDown => Some((strip.zone_cycle(1), true)),
                Action::MoveLeft | Action::MoveUp => Some((strip.zone_move(-1), false)),
                Action::MoveRight | Action::MoveDown => Some((strip.zone_move(1), false)),
                _ => None,
            };
            if let Some((changed, focus)) = zoned {
                if changed {
                    self.log(action.label());
                    if focus
                        && let Some(w) = self.screens[si].strip.focused_win()
                        && !position::is_hung(w)
                    {
                        let _ = position::focus(w);
                    }
                    self.scroll_and_apply(si);
                } else {
                    self.show_indicator(si);
                }
                return;
            }
        }
        let before = self.screens[si].strip.clone();
        let presets = self.opts.presets.clone();
        let mut focus_after = false;
        let changed = {
            let s = &mut self.screens[si];
            let strip = &mut s.strip;
            match action {
                Action::FocusLeft => {
                    focus_after = true;
                    strip.focus_step(-1).is_some()
                }
                Action::FocusRight => {
                    focus_after = true;
                    strip.focus_step(1).is_some()
                }
                Action::FocusUp => {
                    focus_after = true;
                    strip.focus_vertical(-1).is_some()
                }
                Action::FocusDown => {
                    focus_after = true;
                    strip.focus_vertical(1).is_some()
                }
                Action::MoveLeft => strip.move_focused(-1),
                Action::MoveRight => strip.move_focused(1),
                Action::MoveUp => strip.move_in_stack(-1),
                Action::MoveDown => strip.move_in_stack(1),
                Action::CycleWidth | Action::CycleWidthBack => {
                    let Some(f) = strip.focused else { return };
                    let base = if strip.columns[f].pinned.is_some() {
                        usable(&s.area.work, &s.cfg).w
                    } else {
                        geometry(strip, &s.cfg, &s.area.work).scroll_area.w
                    };
                    let current = match strip.columns[f].width {
                        WidthSpec::Fraction(x) => x,
                        WidthSpec::Pixels(p) => fraction_of(p, base, s.cfg.inner_gap),
                    };
                    strip
                        .cycle_focused_width(&presets, action == Action::CycleWidth, current)
                        .is_some()
                }
                Action::Wider | Action::Narrower => {
                    let Some(f) = strip.focused else { return };
                    let base = if strip.columns[f].pinned.is_some() {
                        usable(&s.area.work, &s.cfg).w
                    } else {
                        geometry(strip, &s.cfg, &s.area.work).scroll_area.w
                    };
                    let current = match strip.columns[f].width {
                        WidthSpec::Fraction(x) => x,
                        WidthSpec::Pixels(p) => fraction_of(p, base, s.cfg.inner_gap),
                    };
                    let max = if self.opts.wide_presets { 2.0 } else { 1.0 };
                    let next = nudge_width(current, action == Action::Wider, max);
                    strip.columns[f].width = WidthSpec::Fraction(next);
                    strip.columns[f].restore_width = None;
                    (next - current).abs() > 0.001
                }
                Action::ToggleFull => strip.toggle_focused_full().is_some(),
                Action::Center => {
                    if strip.bento.is_some() {
                        strip.scroll_x = 0;
                    } else if let Some(f) = strip.focused {
                        strip.scroll_x = scroll_to_center(strip, &s.cfg, &s.area.work, f);
                    }
                    true
                }
                Action::StackLeft => strip.stack_into(-1),
                Action::StackRight => strip.stack_into(1),
                Action::PopOut => strip.pop_out(),
                Action::ToggleTabs => strip.toggle_tabs().is_some(),
                Action::Taller => strip.resize_tile(1.25).is_some(),
                Action::Shorter => strip.resize_tile(0.8).is_some(),
                Action::Bento => strip.bento(),
                Action::PopOutAll => strip.pop_out_all(),
                Action::PinLeft | Action::PinRight => {
                    let side = if action == Action::PinLeft {
                        PinSide::Left
                    } else {
                        PinSide::Right
                    };
                    let Some(f) = strip.focused else { return };
                    let before = strip.columns[f].pinned;
                    let now = strip.toggle_focused_pin(side);
                    let room = geometry(strip, &s.cfg, &s.area.work).scroll_area.w;
                    if now.flatten().is_some() && room < usable(&s.area.work, &s.cfg).w / 5 {
                        strip.columns[f].pinned = before;
                        false
                    } else {
                        true
                    }
                }
                Action::FocusFirst => {
                    focus_after = true;
                    strip.focused = (!strip.is_empty()).then_some(0);
                    true
                }
                Action::FocusLast => {
                    focus_after = true;
                    strip.focused = strip.len().checked_sub(1);
                    true
                }
                Action::Jump(n) => {
                    let i = n as usize - 1;
                    if i < strip.len() {
                        focus_after = true;
                        strip.focused = Some(i);
                        true
                    } else {
                        false
                    }
                }
                Action::EqualizeHeights => match strip.focused {
                    Some(f) if strip.columns[f].tiles.len() > 1 => {
                        for t in &mut strip.columns[f].tiles {
                            t.weight = 1.0;
                        }
                        true
                    }
                    _ => false,
                },
                Action::PopOutLeft => strip.pop_out() && strip.move_focused(-1),
                Action::NextDisplay
                | Action::ToggleBorder
                | Action::ToggleDim
                | Action::Quit
                | Action::ToggleFloat
                | Action::ToggleZones
                | Action::NextZoneLayout
                | Action::Overview
                | Action::JumpSearch
                | Action::Undo
                | Action::FocusAttention
                | Action::CommandBar
                | Action::StartWorkspace
                | Action::FocusDisplay
                | Action::Fill
                | Action::Workspace(_)
                | Action::SendToWorkspace(_)
                | Action::Scratchpad
                | Action::SetScratchpad
                | Action::ToggleFocusMode => false,
            }
        };
        if changed
            && matches!(
                action,
                Action::CycleWidth
                    | Action::CycleWidthBack
                    | Action::Wider
                    | Action::Narrower
                    | Action::ToggleFull
                    | Action::StackLeft
                    | Action::StackRight
                    | Action::PopOut
                    | Action::PopOutLeft
                    | Action::PinLeft
                    | Action::PinRight
            )
        {
            self.screens[si].strip.bento = None;
        }
        // Focus moves and scrolling aren't undo steps; arrangement changes are.
        if changed
            && !matches!(
                action,
                Action::FocusLeft
                    | Action::FocusRight
                    | Action::FocusUp
                    | Action::FocusDown
                    | Action::FocusFirst
                    | Action::FocusLast
                    | Action::Jump(_)
                    | Action::Center
            )
        {
            self.push_undo(si, before, action.label());
        }
        if action == Action::NextDisplay {
            self.send_to_next_display(si);
            return;
        }
        if !changed {
            self.show_indicator(si);
            return;
        }
        self.log(action.label());
        if action == Action::Bento
            && let Some(layout) = self.screens[si].strip.bento
        {
            self.log(format!("bento layout: {}", layout.name()));
        }
        if focus_after && let Some(w) = self.screens[si].strip.focused_win() {
            // Giving keyboard focus to a frozen app would swallow the next
            // hotkeys until it recovers; scroll to it but keep focus here.
            if position::is_hung(w) {
                self.log("not focusing a window that isn't responding");
            } else if !position::focus(w) {
                self.log("Windows refused to change focus");
            }
        }
        if action == Action::Center {
            self.retries.clear();
            self.pending_width.clear();
            self.apply();
        } else {
            self.scroll_and_apply(si);
        }
        if focus_after && let Some(w) = self.screens[si].strip.focused_win() {
            self.bring_mouse(w);
        }
        self.show_indicator(si);
    }

    /// Float the focused window (out of the strip, back where it was before
    /// Strider) or, if the foreground window is floating, tile it again.
    fn toggle_float(&mut self) {
        let Some(fg) = window::foreground() else {
            return;
        };
        if let Some(si) = self.screen_of(fg) {
            self.screens[si].strip.remove(fg);
            self.screens[si].strip.reflow_bento();
            self.targets.remove(&fg);
            self.floated.insert(fg);
            rescue::restore_one(fg);
            self.log("floating window (out of the strip)");
            self.fg_managed = false;
            self.scroll_and_apply(si);
        } else if self.floated.remove(&fg)
            && let Some(si) = self.try_adopt(fg, WinEventKind::Foreground)
        {
            self.log("tiled window again");
            self.scroll_and_apply(si);
        }
    }

    /// Ctrl+Alt + wheel / two-finger swipe: move the view 1:1, then snap to
    /// the nearest window when the scrolling stops.
    fn on_scroll(&mut self, units: i32) {
        let Some(si) = self.active_screen() else {
            return;
        };
        // A bento grid or zones fit one screen: there is nothing to pan.
        if self.screens[si].strip.bento.is_some() || self.screens[si].strip.zones.is_some() {
            return;
        }
        let k = self.screens[si].monitor.dpi as i32;
        let s = &mut self.screens[si];
        let step = units * 2 * k / 96; // one notch (120) = 240 px at 100 %
        s.strip.scroll_x += step;
        self.panning = true;
        let now = Instant::now();
        self.pan_samples.push_back((now, step));
        while self
            .pan_samples
            .front()
            .is_some_and(|(t, _)| now - *t > Duration::from_millis(150))
        {
            self.pan_samples.pop_front();
        }
        self.apply();
        self.show_indicator(si);
        self.host.set_timer(PAN_TIMER, 160);
    }

    /// A window flashed its taskbar button: mark its dot, show the island and
    /// say who it is. Ignored for the window you're already looking at.
    fn on_attention(&mut self, win: WinId) {
        let Some(si) = self.screen_of(win) else {
            return;
        };
        if window::foreground() == Some(win) || self.attention.contains(&win) {
            return;
        }
        self.attention.push(win);
        let app = self
            .meta
            .get(&win)
            .map(|m| m.0.trim_end_matches(".exe").to_string())
            .unwrap_or_else(|| window::title(win));
        self.log(format!("attention: \"{}\" flashed", window::title(win)));
        let key = if self.opts.caps_layer {
            "CapsLock+G"
        } else {
            "Ctrl+Alt+G"
        };
        self.notify(format!("{app} wants your attention · {key} to go there"));
        self.show_indicator(si);
    }

    /// Go to the window that asked for attention most recently.
    fn focus_attention(&mut self) {
        while let Some(win) = self.attention.pop() {
            let Some(si) = self.screen_of(win) else {
                continue; // closed or no longer tiled
            };
            let strip = &mut self.screens[si].strip;
            if let Some(z) = strip.zones.as_mut() {
                z.raise(win);
            }
            strip.focus_win(win);
            self.cur = Some(si);
            if !position::is_hung(win) {
                let _ = position::focus(win);
            }
            self.log(format!("attention: went to \"{}\"", window::title(win)));
            self.scroll_and_apply(si);
            return;
        }
        self.notify("No window is asking for attention".to_string());
    }

    /// CapsLock + a key (the two-key layer). B toggles bento / pop out all.
    fn on_layer(&mut self, vk: u32) {
        if !self.opts.caps_layer {
            return;
        }
        let Some(mut action) = caps_action(vk) else {
            return;
        };
        if action == Action::Bento
            && self
                .active_screen()
                .is_some_and(|si| self.screens[si].strip.bento.is_some())
        {
            action = Action::PopOutAll;
        }
        self.log(format!("capslock layer: {}", action.id()));
        self.on_action(action);
    }

    /// A touchpad swipe (precision touchpads, three or four fingers):
    /// - 3 fingers sideways: the strip follows the fingers, then glides on
    ///   with the release speed and snaps to the nearest window;
    /// - 3 fingers up: overview; down: close it;
    /// - 4 fingers sideways: move the focused window left / right;
    /// - 4 fingers up: bento grid; down: pop every window back out.
    fn on_gesture(&mut self, g: Gesture) {
        if !self.opts.gestures {
            return;
        }
        const FLICK: f32 = 0.12; // of the pad, to count as a deliberate swipe
        match g {
            Gesture::Begin { fingers, axis } => {
                self.gesture = Some((fingers, axis));
                if fingers == 3 && axis == Axis::Horizontal {
                    self.pan_samples.clear();
                }
                self.log(format!("gesture: {fingers}-finger {axis:?} swipe"));
            }
            Gesture::Pan { dx, .. } => {
                if self.gesture == Some((3, Axis::Horizontal)) {
                    self.gesture_pan(dx);
                }
            }
            Gesture::End {
                fingers,
                axis,
                dx,
                dy,
                ..
            } => {
                self.gesture = None;
                let action = match (fingers.min(4), axis) {
                    (3, Axis::Horizontal) => {
                        if self.panning {
                            self.pan_settle();
                        }
                        None
                    }
                    (3, Axis::Vertical) if dy < -FLICK && !self.overview.is_open() => {
                        Some(Action::Overview)
                    }
                    (3, Axis::Vertical) if dy > FLICK && self.overview.is_open() => {
                        Some(Action::Overview)
                    }
                    (4, Axis::Horizontal) if dx.abs() > FLICK => Some(if dx > 0.0 {
                        Action::MoveRight
                    } else {
                        Action::MoveLeft
                    }),
                    (4, Axis::Vertical) if dy < -FLICK => Some(Action::Bento),
                    (4, Axis::Vertical) if dy > FLICK => Some(Action::PopOutAll),
                    _ => None,
                };
                if let Some(a) = action {
                    self.log(format!("gesture: {}", a.id()));
                    self.on_action(a);
                }
            }
        }
    }

    /// Move the strip with three fingers: a full pad width is one screen.
    fn gesture_pan(&mut self, dx: f32) {
        let Some(si) = self.active_screen() else {
            return;
        };
        if self.screens[si].strip.bento.is_some() || self.screens[si].strip.zones.is_some() {
            return;
        }
        let s = &mut self.screens[si];
        let w = usable(&s.area.work, &s.cfg).w as f32;
        // Natural direction: the windows follow the fingers.
        let step = (-dx * w).round() as i32;
        if step == 0 {
            return;
        }
        s.strip.scroll_x += step;
        self.panning = true;
        let now = Instant::now();
        self.pan_samples.push_back((now, step));
        while self
            .pan_samples
            .front()
            .is_some_and(|(t, _)| now - *t > Duration::from_millis(150))
        {
            self.pan_samples.pop_front();
        }
        self.apply();
        self.show_indicator(si);
        // If the lift is ever missed, still snap once the fingers stop.
        self.host.set_timer(PAN_TIMER, 700);
    }

    fn pan_settle(&mut self) {
        self.host.kill_timer(PAN_TIMER);
        self.panning = false;
        let Some(si) = self.cur.filter(|c| *c < self.screens.len()) else {
            return;
        };
        let s = &self.screens[si];
        let geo = geometry(&s.strip, &s.cfg, &s.area.work);
        // Momentum: a quick flick carries on past where the wheel stopped,
        // like a touch screen; a slow scroll lands where it is.
        let now = Instant::now();
        let recent: Vec<(Instant, i32)> = self
            .pan_samples
            .drain(..)
            .filter(|(t, _)| now - *t <= Duration::from_millis(150))
            .collect();
        let carry = pan_carry(&recent, now, geo.scroll_area.w);
        let mid = s.strip.scroll_x + carry + geo.scroll_area.w / 2;
        let nearest = geo
            .spans
            .iter()
            .enumerate()
            .filter_map(|(i, sp)| match sp {
                Span::Scroll { x, w } => Some((i, (x + w / 2 - mid).abs())),
                Span::Pinned(_) => None,
            })
            .min_by_key(|(_, d)| *d)
            .map(|(i, _)| i);
        if let Some(i) = nearest {
            self.screens[si].strip.focused = Some(i);
            if let Some(w) = self.screens[si].strip.focused_win()
                && !position::is_hung(w)
            {
                let _ = position::focus(w);
            }
            let s = &mut self.screens[si];
            s.strip.scroll_x = scroll_to_center(&s.strip, &s.cfg, &s.area.work, i);
            if self.opts.align != Align::Center {
                s.strip.scroll_x = scroll_for_focus(&s.strip, &s.cfg, &s.area.work);
            }
            self.log("scroll: snapped to nearest window");
            self.apply();
            self.show_indicator(si);
        }
    }

    fn send_to_next_display(&mut self, si: usize) {
        let Some(win) = self.screens[si].strip.focused_win() else {
            return;
        };
        let here = self
            .monitors
            .iter()
            .position(|m| m.name == self.screens[si].monitor.name)
            .unwrap_or(0);
        let n = self.monitors.len();
        let Some(next) = (1..n).map(|k| (here + k) % n).find(|i| self.enabled(*i)) else {
            self.log("send to next display: there is no other display");
            return;
        };
        let desk = self.screens[si].desktop;
        let width =
            self.screens[si].strip.columns[self.screens[si].strip.focused.unwrap_or(0)].width;
        self.screens[si].strip.remove(win);
        self.screens[si].strip.reflow_bento();
        let to = self.screen_index(next, desk);
        self.screens[to].strip.insert_right_of_focused(win, width);
        self.screens[to].strip.reflow_bento();
        self.cur = Some(to);
        self.log(format!("sent window to {}", self.monitors[next].name));
        self.scroll_and_apply_all();
        let _ = position::focus(win);
    }

    fn on_overlay(&mut self, e: OverlayEvent) {
        if self.opts.verbose {
            self.log(format!("overlay: {e:?}"));
        }
        match e {
            OverlayEvent::OverviewPick { win } => {
                if let Some(si) = self.screen_of(win) {
                    let strip = &mut self.screens[si].strip;
                    if let Some(z) = strip.zones.as_mut() {
                        z.raise(win);
                    }
                    strip.focus_win(win);
                    self.cur = Some(si);
                    if !position::is_hung(win) {
                        let _ = position::focus(win);
                    }
                    self.log(format!("overview: picked \"{}\"", window::title(win)));
                    self.scroll_and_apply(si);
                }
            }
            OverlayEvent::OverviewClosed => {
                self.log("overview: closed");
                if let Some(w) = self
                    .cur
                    .and_then(|c| self.screens.get(c))
                    .and_then(|s| s.strip.focused_win())
                    && !position::is_hung(w)
                {
                    let _ = position::focus(w);
                }
            }
            OverlayEvent::IndicatorClick { column } => {
                let si = self.indicator_screen;
                if si < self.screens.len() && column < self.screens[si].strip.len() {
                    self.screens[si].strip.focused = Some(column);
                    if let Some(w) = self.screens[si].strip.focused_win() {
                        let _ = position::focus(w);
                    }
                    self.cur = Some(si);
                    self.scroll_and_apply(si);
                    self.show_indicator(si);
                }
            }
            OverlayEvent::IndicatorDrag { from, to } => {
                let si = self.indicator_screen;
                let strip = &mut self.screens[si].strip;
                if from < strip.len() && to < strip.len() {
                    let col = strip.columns.remove(from);
                    strip.columns.insert(to, col);
                    strip.focused = Some(to);
                    self.log(format!(
                        "moved column {} -> {} (strip indicator)",
                        from + 1,
                        to + 1
                    ));
                    self.scroll_and_apply(si);
                    self.show_indicator(si);
                }
            }
            OverlayEvent::TabClick { column, tab } => {
                let (si, c) = (column / 1000, column % 1000);
                if si < self.screens.len()
                    && c < self.screens[si].strip.len()
                    && tab < self.screens[si].strip.columns[c].tiles.len()
                {
                    self.screens[si].strip.focused = Some(c);
                    self.screens[si].strip.columns[c].active = tab;
                    if let Some(w) = self.screens[si].strip.focused_win() {
                        let _ = position::focus(w);
                    }
                    self.scroll_and_apply(si);
                }
            }
        }
    }

    fn on_system(&mut self, c: SystemChange) {
        self.log(format!("system: {c:?}"));
        match c {
            SystemChange::Suspending | SystemChange::SessionLocked => self.save_session(),
            _ => {
                // Windows shuffles windows itself during these; let it finish.
                self.host.set_timer(RECOVER_TIMER, 1500);
            }
        }
    }

    /// After a display/work-area change, resume or unlock: re-read the
    /// monitors, move strips of vanished displays to the primary one, and
    /// put every window back where it belongs.
    fn recovery_session(&self) -> Option<&Session> {
        let (key, saved) = self.recovery.as_ref()?;
        (!self.paused && self.opts.preview_reconnect && key == &self.display_setup).then_some(saved)
    }

    fn recover(&mut self) {
        self.host.kill_timer(RECOVER_TIMER);
        let next = monitor::monitors();
        if next.is_empty() { return; }
        if self.opts.preview_reconnect && next.len() < self.monitors.len() {
            let saved = self.session_snapshot(true);
            if !saved.screens.is_empty() { self.recovery = Some((self.display_setup.clone(), saved)); }
        }
        self.monitors = next;
        self.monitor_rects = self.monitors.iter().map(|m| m.rect).collect();
        let mut orphans: Vec<(u128, Vec<Column>)> = Vec::new();
        let mut unplugged: Vec<Screen> = Vec::new();
        let mut i = 0;
        while i < self.screens.len() {
            if let Some(m) = self
                .monitors
                .iter()
                .find(|m| m.name == self.screens[i].monitor.name)
                .cloned()
            {
                let cfg = self.make_cfg(&m);
                let area = self.area_for(&m);
                let s = &mut self.screens[i];
                s.area = area;
                s.cfg = cfg;
                s.monitor = m;
                i += 1;
            } else {
                let s = self.screens.remove(i);
                orphans.push((s.desktop, s.strip.columns.clone()));
                unplugged.push(s);
            }
        }
        self.away.retain(|a| unplugged.iter().all(|s| s.monitor.name != a.monitor.name));
        self.away.extend(unplugged);
        for (desk, cols) in orphans {
            let to = self.screen_index(0, desk);
            self.screens[to].strip.columns.extend(cols);
            if self.screens[to].strip.focused.is_none() && !self.screens[to].strip.is_empty() {
                self.screens[to].strip.focused = Some(0);
            }
        }
        self.cur = self.cur.filter(|c| *c < self.screens.len());
        if !self.opts.preview_reconnect {
            self.bring_back_away();
        }
        self.adopt_missing();
        // Force every window to be re-placed: Windows may have moved them.
        self.targets.clear();
        self.log(format!(
            "recovered: {} display(s), {} windows",
            self.monitors.len(),
            self.total_windows()
        ));
        self.scroll_and_apply_all();
        // Display profiles (beta): a new display setup with a remembered
        // arrangement gets it back.
        let setup = display_key(&self.monitors);
        if setup != self.display_setup {
            self.pending_workspace = None;
            self.display_setup = setup.clone();
            if let Some(saved) = self.recovery_session().cloned() {
                for screen in &saved.screens {
                    if let Some(i) = self.monitors.iter().position(|m| m.name == screen.monitor)
                        && self.enabled(i) { self.screen_index(i, self.current_desktop); }
                }
                self.notify("Display reconnected · Choose apps in Displays".into());
                return;
            }
            let setup = self.opts.display_workspaces.get(&setup).cloned()
                .unwrap_or_else(|| display_profile_name(&self.monitors));
            if let Some(l) = crate::layouts::load(&setup).filter(|l| l.name == setup) {
                self.log(format!("display setup changed: applying \"{setup}\""));
                self.apply_layout(&l.session, &l.name);
            }
        }
    }

    /// Displays that are connected again get the windows they had, in the
    /// same columns and workspaces. Newest first, so a window that was moved
    /// along twice ends up on the display it started on.
    fn bring_back_away(&mut self) {
        for i in (0..self.away.len()).rev() {
            let name = &self.away[i].monitor.name;
            let Some(mi) = self.monitors.iter().position(|m| m.name == *name) else {
                continue;
            };
            if !self.enabled(mi) {
                continue;
            }
            let back = self.away.remove(i);
            let strip = still_open(&back.strip, |w| self.screen_of(w).is_some());
            let wins = strip.all_wins();
            if wins.is_empty() {
                continue;
            }
            for w in &wins {
                if let Some(si) = self.screen_of(*w) {
                    self.screens[si].strip.remove(*w);
                }
            }
            let si = self.workspace_index(mi, back.desktop, back.workspace);
            if self.screens[si].strip.is_empty() {
                self.screens[si].strip = strip;
            } else {
                self.screens[si].strip.columns.extend(strip.columns);
            }
            self.log(format!("{} is back: returned {} window(s)", back.monitor.name, wins.len()));
        }
    }

    /// Focus mode: the focused window goes to the middle at 60 % width and
    /// everything else is dimmed. Again: the width and dimming come back.
    fn toggle_focus_mode(&mut self) {
        if let Some(saved) = self.focus_mode.take() {
            self.opts.dim_inactive = saved.dim;
            self.opts.dim_alpha = saved.alpha;
            if let Some((w, spec)) = saved.column
                && let Some(si) = self.screen_of(w)
            {
                let strip = &mut self.screens[si].strip;
                if let Some(i) = strip.index_of(w) {
                    strip.columns[i].width = spec;
                }
                self.scroll_and_apply(si);
            }
            self.refresh_overlays(None);
            self.log("focus mode off");
            self.notify("Focus mode off".to_string());
            return;
        }
        let Some(si) = self.active_screen() else {
            return;
        };
        let strip = &self.screens[si].strip;
        let free = strip.bento.is_none() && strip.zones.is_none();
        let column = strip
            .focused
            .filter(|_| free)
            .map(|f| (strip.columns[f].win(), strip.columns[f].width));
        self.focus_mode = Some(FocusModeSaved {
            dim: self.opts.dim_inactive,
            alpha: self.opts.dim_alpha,
            column,
        });
        self.opts.dim_inactive = true;
        self.opts.dim_alpha = 200;
        if let Some((w, _)) = column {
            let strip = &mut self.screens[si].strip;
            if let Some(i) = strip.index_of(w) {
                strip.columns[i].width = WidthSpec::Fraction(0.6);
            }
            self.on_action(Action::Center);
        } else {
            self.refresh_overlays(None);
        }
        self.log("focus mode on");
        let key = if self.opts.caps_layer {
            "CapsLock+/"
        } else {
            "Ctrl+Alt+Shift+F"
        };
        self.notify(format!("Focus mode on · {key} again to leave"));
    }

    // ------------------------------------------------------------ commands

    /// Handle everything the settings app sent (DESIGN.md 2.2 "live apply").
    fn on_commands(&mut self) {
        loop {
            let next = match &self.commands {
                Some(rx) => rx.try_recv().ok(),
                None => None,
            };
            let Some(cmd) = next else { break };
            match cmd {
                Command::Apply(settings, reply) => {
                    let t0 = Instant::now();
                    let before_hotkeys = self.opts.hotkeys.clone();
                    let before_extra = self.opts.extra_hotkeys.clone();
                    let before_disabled = self.opts.disabled_displays.clone();
                    settings.apply_to(&mut self.opts);
                    if !self.opts.preview_reconnect { self.recovery = None; }
                    for i in 0..self.screens.len() {
                        let m = self.screens[i].monitor.clone();
                        self.screens[i].cfg = self.make_cfg(&m);
                        self.screens[i].area = self.area_for(&m);
                    }
                    if self.paused {
                        self.capture_input(false);
                    } else {
                        if self.opts.hotkeys != before_hotkeys
                            || self.opts.extra_hotkeys != before_extra
                            || self.opts.hotkeys.is_none()
                        {
                            self.register_hotkeys();
                        }
                        self.watch_mouse();
                    }
                    if !self.paused && self.opts.disabled_displays != before_disabled {
                        self.update_disabled_displays();
                    }
                    if self.opts.anim_ms == 0 && self.anim_start.is_some() {
                        self.finish_animation();
                    }
                    if !self.paused {
                        self.scroll_and_apply_all();
                    }
                    self.log(format!(
                        "settings applied in {:.1} ms (gap {}px, align {:?}, anim {}ms, border {}, dim {})",
                        t0.elapsed().as_secs_f32() * 1000.0,
                        self.screens.first().map(|s| s.cfg.inner_gap).unwrap_or(0),
                        self.opts.align,
                        self.opts.anim_ms,
                        self.opts.focus_border,
                        self.opts.dim_inactive
                    ));
                    let _ = reply.send(self.report());
                }
                Command::Ping(reply) => {
                    let _ = reply.send(());
                }
                Command::Report(reply) => {
                    let _ = reply.send(self.report());
                }
                Command::Pause => self.pause(),
                Command::Resume => {
                    if self.paused {
                        self.paused = false;
                        let monitors = monitor::monitors();
                        if !monitors.is_empty() {
                            self.monitors = monitors;
                            self.monitor_rects = self.monitors.iter().map(|m| m.rect).collect();
                            self.display_setup = display_key(&self.monitors);
                        }
                        self.capture_input(true);
                        self.log("resumed");
                        self.start();
                    }
                }
                Command::Rescue(reply) => {
                    let n = rescue::rescue_offscreen(false);
                    self.log(format!("rescue: brought back {n} window(s)"));
                    let _ = reply.send(n);
                }
                Command::DesktopActions(sender) => self.desktop_actions = Some(sender),
                Command::Rewind(display, id, reply) => {
                    let ok = !self.paused && self.rewind(&display, id);
                    let _ = reply.send(ok);
                }
                Command::Run(action) => {
                    // Never let an external URI or CLI trigger application launches.
                    if action == Action::Quit || (!self.paused && action != Action::StartWorkspace) {
                        self.log(format!("run: {}", action.id()));
                        self.on_action(action);
                    }
                }
                Command::RecoverSelected(selected, reply) => {
                    let count = self.recovery_session().cloned().map(|mut snapshot| {
                        select_apps(&mut snapshot, &selected);
                        if snapshot.screens.is_empty() { return 0; }
                        let placed = self.apply_layout(&snapshot, "Reconnect");
                        if placed > 0 { self.recovery = None; }
                        placed
                    }).unwrap_or(0);
                    let _ = reply.send(count);
                }
                Command::Windows(reply) => {
                    let list = window::top_level_windows()
                        .into_iter()
                        .map(WindowInfo::read)
                        .filter(|w| {
                            (matches!(w.verdict(), Verdict::Tile | Verdict::Float(_))
                                || (w.visible && w.minimized && w.cloaked == 0 && !w.title.is_empty()))
                                && !w.own_process
                        })
                        .map(|w| AppWindow {
                            id: w.id.0.to_string(),
                            exe: w.exe_name().to_string(),
                            title: w.title.clone(),
                            tiled: self.screen_of(w.id).is_some(),
                            mini: self.minis.contains_key(&w.id),
                            reason: self.window_reason(&w),
                        })
                        .collect();
                    let _ = reply.send(list);
                }
                Command::SaveDisplayProfile(reply) => {
                    let name = display_profile_name(&self.monitors);
                    let session = self.session_snapshot(true);
                    let result = if session.screens.is_empty() {
                        Err("There are no windows on screen to remember.".to_string())
                    } else {
                        crate::layouts::save(&name, &session).map(|_| name.clone())
                    };
                    if result.is_ok() {
                        self.log(format!("saved display profile \"{name}\""));
                    }
                    let _ = reply.send(result);
                }
                Command::SaveLayout(name, reply) => {
                    let session = self.session_snapshot(true);
                    let n: usize = session
                        .screens
                        .iter()
                        .map(|s| s.columns.iter().map(|c| c.tiles.len()).sum::<usize>())
                        .sum();
                    let result = if n == 0 {
                        Err("There are no windows on screen to save.".to_string())
                    } else {
                        crate::layouts::save(&name, &session).map(|_| n)
                    };
                    if result.is_ok() {
                        self.log(format!("saved layout \"{}\" ({n} windows)", name.trim()));
                    }
                    let _ = reply.send(result);
                }
                Command::ApplyLayout(name, reply) => {
                    self.pending_workspace = None;
                    let result = match crate::layouts::load(&name) {
                        Some(l) if !self.paused => Ok(self.apply_layout(&l.session, &l.name)),
                        Some(_) => Err("Tiling is paused. Resume it first.".to_string()),
                        None => Err("That layout doesn't exist any more.".to_string()),
                    };
                    let _ = reply.send(result);
                }
                Command::Icons(ids, reply) => {
                    let _ = reply.send(self.app_icons(&ids));
                }
                Command::Strips(reply) => {
                    let _ = reply.send(self.strip_views());
                }
                Command::WindowOp(id, op, reply) => {
                    let ok = !self.paused && self.window_op(WinId(id), op);
                    let _ = reply.send(ok);
                }
                Command::FocusApp(app, reply) => {
                    let ok = !self.paused && self.focus_app(&app);
                    let _ = reply.send(ok);
                }
                Command::ShowScratchpad(show) => self.show_scratchpad(Some(show)),
                Command::ShowWorkspace(display, ws, reply) => {
                    let mi = self.monitors.iter().position(|m| m.name == display);
                    let mi = mi.filter(|mi| !self.paused && (1..=9).contains(&ws) && self.enabled(*mi));
                    if let Some(mi) = mi {
                        self.show_workspace(mi, self.current_desktop, ws);
                    }
                    let _ = reply.send(mi.is_some());
                }
                Command::Notify(text) => self.notify(text),
                Command::Quit => self.shutdown(),
            }
        }
    }

    /// Icons for the apps of these windows, read once per app and cached.
    fn app_icons(&mut self, ids: &[isize]) -> Vec<AppIcon> {
        let mut out: Vec<AppIcon> = Vec::new();
        for &id in ids.iter().take(64) {
            let win = WinId(id);
            let exe = match self.meta.get(&win) {
                Some(m) => m.0.clone(),
                None => WindowInfo::read(win).exe_name().to_string(),
            };
            let key = exe.to_ascii_lowercase();
            if key.is_empty() || out.iter().any(|i| i.exe.eq_ignore_ascii_case(&exe)) {
                continue;
            }
            let data = self
                .icons
                .entry(key)
                .or_insert_with(|| {
                    strider_platform::icon::app_icon_rgba(win, 64)
                        .and_then(|px| png_data_url(&px, 64))
                })
                .clone();
            if let Some(data) = data {
                out.push(AppIcon { exe, data });
            }
        }
        out
    }

    /// Every strip on the current desktop, for the settings Windows page.
    fn strip_views(&self) -> Vec<StripView> {
        // Strips are created lazily. An empty enabled monitor is still a valid
        // destination for Next display. Reporting it must not change saved layouts.
        let visible = self.visible_screens();
        self.monitors.iter().enumerate()
            .filter(|(mi, _)| self.enabled(*mi))
            .map(|(_, monitor)| {
                let mut workspaces: Vec<(u8, usize)> = (0..self.screens.len())
                    .filter(|i| self.on_this_desktop(*i))
                    .map(|i| &self.screens[i])
                    .filter(|s| s.monitor.name == monitor.name && !s.strip.is_empty())
                    .map(|s| (s.workspace, s.strip.window_count()))
                    .collect();
                workspaces.sort_unstable();
                let Some(s) = visible.iter().map(|&si| &self.screens[si])
                    .find(|s| s.monitor.name == monitor.name) else {
                    return StripView {
                        history: Vec::new(),
                        focusing: false,
                        display: monitor.name.clone(),
                        primary: monitor.primary,
                        mode: "strip",
                        focused: None,
                        columns: Vec::new(),
                        workspace: self.shown.get(&monitor.name, self.current_desktop),
                        workspaces,
                    };
                };
                let usable_w = usable(&s.area.work, &s.cfg).w.max(1);
                let columns = s
                    .strip
                    .columns
                    .iter()
                    .map(|c| ColumnView {
                        width: match c.width {
                            WidthSpec::Fraction(f) => (f * 100.0).round() as u32,
                            WidthSpec::Pixels(px) => {
                                (fraction_of(px, usable_w, s.cfg.inner_gap) * 100.0).round() as u32
                            }
                        },
                        pinned: c.pinned.map(|p| match p {
                            PinSide::Left => "left",
                            PinSide::Right => "right",
                        }),
                        tabbed: c.mode == ColumnMode::Tabbed,
                        windows: c
                            .tiles
                            .iter()
                            .enumerate()
                            .map(|(i, t)| WinView {
                                id: t.win.0.to_string(),
                                title: window::title(t.win),
                                exe: self
                                    .meta
                                    .get(&t.win)
                                    .map(|m| m.0.clone())
                                    .unwrap_or_default(),
                                active: i == c.active,
                                attention: self.attention.contains(&t.win),
                            })
                            .collect(),
                    })
                    .collect();
                StripView {
                    history: self.undo.iter().rev()
                        .filter(|u| u.monitor == s.monitor.name && u.desktop == s.desktop
                            && u.workspace == s.workspace)
                        .map(|u| (u.id, u.label)).collect(),
                    focusing: self.focus_mode.is_some(),
                    display: s.monitor.name.clone(),
                    primary: s.monitor.primary,
                    mode: if s.strip.zones.is_some() {
                        "zones"
                    } else if s.strip.bento.is_some() {
                        "bento"
                    } else {
                        "strip"
                    },
                    focused: s.strip.focused,
                    columns,
                    workspace: s.workspace,
                    workspaces,
                }
            })
            .collect()
    }

    /// Arrange the open windows like `session` (a saved layout): windows are
    /// matched like a restart (same app + class + title, then app + class),
    /// moved to the display they were saved on if it's here, and put back in
    /// their columns, widths, stacks, tabs and pins. Windows the layout
    /// doesn't know keep their own columns after the rest. Undo reverses it.
    fn apply_layout(&mut self, session: &Session, name: &str) -> usize {
        let visible = self.visible_screens();
        let mut used: Vec<WinId> = Vec::new();
        let mut placed = 0;
        for ss in &session.screens {
            let Some(si) = visible
                .iter()
                .copied()
                .find(|i| self.screens[*i].monitor.name == ss.monitor)
            else {
                continue;
            };
            let pool: Vec<(usize, WinId)> = visible
                .iter()
                .flat_map(|i| {
                    self.screens[*i]
                        .strip
                        .all_wins()
                        .into_iter()
                        .map(|w| (*i, w))
                        .collect::<Vec<_>>()
                })
                .filter(|(_, w)| !used.contains(w))
                .collect();
            let lives: Vec<LiveWin> = pool
                .iter()
                .map(|(_, w)| {
                    let (exe, class) = self.meta.get(w).cloned().unwrap_or_default();
                    LiveWin {
                        hwnd: w.0,
                        exe,
                        class,
                        title: window::title(*w),
                    }
                })
                .collect();
            let all: Vec<SavedTile> = ss.columns.iter().flat_map(|c| c.tiles.clone()).collect();
            let matched = match_windows(&all, &lives);
            let mut k = 0;
            let mut columns = Vec::new();
            for sc in &ss.columns {
                let mut tiles = Vec::new();
                for st in &sc.tiles {
                    if let Some(j) = matched[k] {
                        tiles.push(Tile {
                            win: pool[j].1,
                            weight: st.weight.clamp(MIN_WEIGHT, MAX_WEIGHT),
                        });
                    }
                    k += 1;
                }
                if let Some(col) = column_from_saved(sc, tiles) {
                    columns.push(col);
                }
            }
            if columns.is_empty() {
                continue;
            }
            let wins: Vec<WinId> = columns.iter().flat_map(|c| c.wins()).collect();
            // Windows saved on this display but open on another come over.
            for (i, w) in &pool {
                if *i != si && wins.contains(w) {
                    self.screens[*i].strip.remove(*w);
                    self.screens[si].strip.push(*w, WidthSpec::Fraction(0.5));
                }
            }
            let before = self.screens[si].strip.clone();
            let target = Strip {
                columns,
                focused: ss.focused,
                ..Strip::default()
            };
            self.screens[si].strip = restore_like(&self.screens[si].strip, &target);
            self.push_undo(si, before, "apply layout");
            placed += wins.len();
            used.extend(wins);
        }
        if placed > 0 {
            self.log(format!(
                "applied layout \"{name}\": {placed} window(s) arranged"
            ));
            self.notify(format!("Layout \"{name}\": {placed} window(s) arranged"));
            if self.opts.layout_hides_others {
                for si in &visible {
                    let s = &self.screens[*si];
                    if !session.screens.iter().any(|x| x.monitor == s.monitor.name) {
                        continue;
                    }
                    for w in s.strip.all_wins() {
                        if !used.contains(&w) {
                            position::minimize(w);
                        }
                    }
                }
            }
            self.scroll_and_apply_all();
            self.save_session();
        } else {
            self.notify(format!("None of the windows in \"{name}\" are open"));
        }
        placed
    }

    /// Remember `before` as the layout to go back to on undo.
    fn push_undo(&mut self, si: usize, before: Strip, label: &'static str) {
        if before == self.screens[si].strip {
            return;
        }
        let s = &self.screens[si];
        self.history_id = self.history_id.wrapping_add(1);
        self.undo.push(UndoStep {
            id: self.history_id,
            monitor: s.monitor.name.clone(),
            desktop: s.desktop,
            workspace: s.workspace,
            strip: before,
            label,
        });
        if self.undo.len() > UNDO_STEPS {
            self.undo.remove(0);
        }
    }

    // Keep a way back. A stale selection must never act on another desktop.
    fn rewind(&mut self, monitor: &str, id: u64) -> bool {
        if self.focus_mode.is_some() { return false; }
        let Some(si) = self.visible_screens().into_iter()
            .find(|&i| self.screens[i].monitor.name == monitor) else { return false; };
        let screen = &self.screens[si];
        let Some(step) = self.undo.iter().find(|u| u.id == id &&
            u.monitor == monitor && u.desktop == screen.desktop
            && u.workspace == screen.workspace) else { return false; };
        let before = screen.strip.clone();
        let mut restored = restore_like(&before, &step.strip);
        if restored.bento.is_some() { restored.reflow_bento(); }
        self.screens[si].strip = restored;
        self.push_undo(si, before, "timeline restore");
        self.cur = Some(si);
        self.scroll_and_apply(si);
        self.save_session();
        true
    }

    /// Ctrl+Alt+U: put this screen's strip back as it was before the last
    /// change. Windows closed since are skipped; new ones keep their place.
    fn undo(&mut self) {
        let Some(si) = self.active_screen() else {
            return;
        };
        let (monitor, desktop, workspace) = (
            self.screens[si].monitor.name.clone(),
            self.screens[si].desktop,
            self.screens[si].workspace,
        );
        while let Some(pos) = self
            .undo
            .iter()
            .rposition(|u| {
                u.monitor == monitor && u.desktop == desktop && u.workspace == workspace
            })
        {
            let step = self.undo.remove(pos);
            let restored = restore_like(&self.screens[si].strip, &step.strip);
            if restored == self.screens[si].strip {
                continue; // that change was already undone some other way
            }
            self.screens[si].strip = restored;
            if self.screens[si].strip.bento.is_some() {
                self.screens[si].strip.reflow_bento();
            }
            self.log(format!("undo: {}", step.label));
            self.notify(format!("Undo: {}", step.label));
            if let Some(w) = self.screens[si].strip.focused_win()
                && !position::is_hung(w)
            {
                let _ = position::focus(w);
            }
            self.scroll_and_apply(si);
            return;
        }
        self.notify("Nothing to undo".to_string());
    }

    /// Where the scratchpad sits: the middle of the display in use.
    fn scratch_rect(&self) -> Rect {
        let mi = self.current_display().map_or(0, |(mi, _)| mi);
        let work = self.area_for(&self.monitors[mi]).work;
        let (w, h) = (work.w * 3 / 5, work.h * 7 / 10);
        Rect::new(work.x + (work.w - w) / 2, work.y + (work.h - h) / 2, w, h)
    }

    /// `None` toggles: hide it if it has focus, otherwise bring it forward.
    fn show_scratchpad(&mut self, show: Option<bool>) {
        let Some((win, showing)) = self.scratch.filter(|(w, _)| {
            self.minis.get(w).is_some_and(|pid| window::process_id(*w) == *pid)
        }) else {
            self.scratch = None;
            self.notify("No scratchpad yet. Focus a window and press its shortcut with Shift".into());
            return;
        };
        if position::is_hung(win) {
            return;
        }
        // Already out but behind other windows: bring it forward, don't hide.
        if !show.unwrap_or(!showing || window::foreground() != Some(win)) {
            if showing {
                self.hide_scratchpad(win);
            }
            return;
        }
        position::set_mini(win, Some(self.scratch_rect()));
        self.scratch = Some((win, true));
        let _ = position::focus(win);
        self.fg_managed = false;
        self.refresh_overlays(None);
    }

    fn hide_scratchpad(&mut self, win: WinId) {
        let r = self.scratch_rect();
        let mi = self.current_display().map_or(0, |(mi, _)| mi);
        let mon = self.monitors[mi].rect;
        let spot = parking_spot(&mon, &self.monitor_rects, r.w, r.h)
            .unwrap_or_else(|| sliver(&mon, r.w, r.h, 5));
        position::set_mini(win, Some(spot));
        self.scratch = Some((win, false));
        if let Some(si) = self.active_screen() {
            self.focus_screen(si);
        }
    }

    fn set_scratchpad(&mut self) {
        let fg = window::foreground();
        if let Some((win, true)) = self.scratch.filter(|(w, _)| fg == Some(*w)) {
            self.toggle_mini(win);
            self.notify("Tiled again".into());
            return;
        }
        let Some(win) = self
            .active_screen()
            .and_then(|si| self.screens[si].strip.focused_win())
        else {
            return;
        };
        if let Some((old, _)) = self.scratch {
            self.toggle_mini(old);
        }
        // Becoming a mini takes it out of the strip and keeps it on top.
        if self.toggle_mini(win) {
            self.scratch = Some((win, true));
            self.hide_scratchpad(win);
            self.notify("Saved as your scratchpad. Use its shortcut to show or hide it".into());
        }
    }

    fn release_minis(&mut self) {
        self.scratch = None;
        for (win, pid) in self.minis.drain() {
            if window::process_id(win) == pid { position::set_mini(win, None); rescue::mark_mini(win, false); }
            else { rescue::forget(win); }
        }
    }

    fn toggle_mini(&mut self, win: WinId) -> bool {
        if let Some(&pid) = self.minis.get(&win) {
            if window::process_id(win) != pid || !position::set_mini(win, None) { return false; }
            self.minis.remove(&win);
            rescue::mark_mini(win, false);
            let mut info = WindowInfo::read(win);
            if self.scratch.is_some_and(|(w, _)| w == win) {
                // It may be parked: tile it on the display in use.
                info.frame = Some(self.scratch_rect());
                self.scratch = None;
            }
            if !info.minimized && let (Some(frame), Some(rect)) = (info.frame, info.window_rect) {
                self.adopt(win, &info, frame, rect, false);
            }
            self.scroll_and_apply_all();
            return true;
        }
        let Some(si) = self.screen_of(win) else { return false; };
        let pid = window::process_id(win);
        if pid == 0 || position::is_hung(win) || self.focus_mode.is_some() { return false; }
        if self.anim_start.is_some() { self.finish_animation(); }
        let work = self.screens[si].area.work;
        if !position::set_mini(win, Some(mini_rect(work))) { return false; }
        self.minis.insert(win, pid);
        rescue::mark_mini(win, true);
        self.screens[si].strip.remove(win);
        self.screens[si].strip.reflow_bento();
        self.targets.remove(&win);
        self.undo.clear();
        self.scroll_and_apply_all();
        true
    }

    fn focus_app(&mut self, app: &str) -> bool {
        let wanted = app_stem(app);
        let mut wins: Vec<WinId> = self
            .screens
            .iter()
            .flat_map(|s| s.strip.all_wins())
            .filter(|w| self.meta.get(w).is_some_and(|m| app_stem(&m.0) == wanted))
            .collect();
        wins.sort_by_key(|w| self.recent.iter().position(|r| r == w).unwrap_or(usize::MAX));
        wins.first().is_some_and(|w| self.window_op(*w, WinOp::Focus))
    }

    /// Focus `win` (scrolling it into view), then apply `op` to it.
    fn window_op(&mut self, win: WinId, op: WinOp) -> bool {
        if op == WinOp::Mini { return self.toggle_mini(win); }
        let Some(si) = self.screen_of(win) else {
            return false;
        };
        if let WinOp::Pair { right, percent } = op {
            if self.focus_mode.is_some() {
                return false;
            }
            let before = self.screens[si].strip.clone();
            if !self.screens[si].strip.pair_windows(win, WinId(right), percent) {
                return false;
            }
            self.cur = Some(si);
            self.push_undo(si, before, "pair windows");
            // Keep both columns visible even when automatic centering is enabled.
            self.retries.clear();
            self.pending_width.clear();
            self.apply();
            if !position::is_hung(win) {
                let _ = position::focus(win);
            }
            self.save_session();
            return true;
        }
        if !self.is_shown(si) {
            let s = &self.screens[si];
            self.shown.set(&s.monitor.name, s.desktop, s.workspace);
        }
        {
            let strip = &mut self.screens[si].strip;
            if let Some(z) = strip.zones.as_mut() {
                z.raise(win);
            }
            strip.focus_win(win);
        }
        self.cur = Some(si);
        if !position::is_hung(win) {
            let _ = position::focus(win);
        }
        match op {
            WinOp::Mini | WinOp::Pair { .. } => unreachable!("handled before changing focus"),
            WinOp::Focus => self.scroll_and_apply(si),
            WinOp::Run(action) => {
                self.log(format!(
                    "settings: {} on \"{}\"",
                    action.id(),
                    window::title(win)
                ));
                self.on_action(action);
            }
            WinOp::Width(f) => {
                let f = f.clamp(0.1, 2.0);
                let before = self.screens[si].strip.clone();
                let strip = &mut self.screens[si].strip;
                if let Some(c) = strip.index_of(win).and_then(|i| strip.columns.get_mut(i)) {
                    c.width = WidthSpec::Fraction(f);
                    c.restore_width = None;
                }
                self.push_undo(si, before, "width change");
                self.log(format!(
                    "settings: width {:.0}% for \"{}\"",
                    f * 100.0,
                    window::title(win)
                ));
                self.scroll_and_apply(si);
            }
        }
        true
    }

    /// A display was turned off in settings: give its windows back. One
    /// turned back on: pick up the windows on it.
    fn update_disabled_displays(&mut self) {
        let mut i = 0;
        while i < self.screens.len() {
            if self
                .opts
                .disabled_displays
                .contains(&self.screens[i].monitor.name)
            {
                let s = self.screens.remove(i);
                for w in s.strip.all_wins() {
                    rescue::restore_one(w);
                    self.targets.remove(&w);
                }
                self.log(format!("Strider off for {}", s.monitor.name));
            } else {
                i += 1;
            }
        }
        self.cur = None;
        self.adopt_missing();
    }

    /// Stop tiling: put every window back where it was before Strider.
    fn pause(&mut self) {
        if self.paused {
            return;
        }
        if self.focus_mode.is_some() { self.toggle_focus_mode(); }
        self.capture_input(false);
        self.initializing.clear();
        self.host.kill_timer(STARTUP_TIMER);
        self.pending_adopt.clear();
        self.host.kill_timer(ADOPT_TIMER);
        self.undo.clear();
        self.save_session();
        self.animator.set_active(false);
        self.anims.clear();
        self.anim_start = None;
        self.host.kill_timer(SETTLE_TIMER);
        self.release_minis();
        let n = rescue::restore_all();
        self.screens.clear();
        self.cur = None;
        self.targets.clear();
        self.last_virtual.clear();
        self.dragging = None;
        self.pending_workspace = None;
        self.away.clear();
        self.paused = true;
        self.clear_overlays();
        self.log(format!("paused: restored {n} windows"));
    }

    // -------------------------------------------------------------- layout

    /// Re-aim the screen's viewport at its focused column, then move windows.
    fn scroll_and_apply(&mut self, si: usize) {
        if si < self.screens.len() {
            let s = &mut self.screens[si];
            // A bento grid is exactly one screen: it never scrolls, whatever
            // the alignment setting (Center would slide the whole grid).
            s.strip.scroll_x = if s.strip.bento.is_some() || s.strip.zones.is_some() {
                0
            } else {
                scroll_for_focus(&s.strip, &s.cfg, &s.area.work)
            };
        }
        for si in 0..if self.opts.verbose {
            self.screens.len()
        } else {
            0
        } {
            let s = &self.screens[si];
            let cols: Vec<String> = s
                .strip
                .columns
                .iter()
                .map(|c| {
                    let names: Vec<String> = c
                        .wins()
                        .map(|w| window::title(w).replace("Strider test ", "#"))
                        .collect();
                    let w = match c.width {
                        WidthSpec::Fraction(f) => format!("{:.0}%", f * 100.0),
                        WidthSpec::Pixels(p) => format!("{p}px"),
                    };
                    let pin = match c.pinned {
                        Some(PinSide::Left) => " pinned-left",
                        Some(PinSide::Right) => " pinned-right",
                        None => "",
                    };
                    let tabs = if c.mode == ColumnMode::Tabbed {
                        " tabs"
                    } else {
                        ""
                    };
                    format!("[{} {w}{pin}{tabs}]", names.join("/"))
                })
                .collect();
            self.log(format!(
                "strip {si} ({} desk {:x}): {} focus {:?} scroll {}",
                s.monitor.name,
                s.desktop,
                cols.join(" "),
                s.strip.focused,
                s.strip.scroll_x
            ));
        }
        self.retries.clear();
        self.pending_width.clear();
        self.apply();
    }

    fn scroll_and_apply_all(&mut self) {
        for s in &mut self.screens {
            s.strip.scroll_x = scroll_for_focus(&s.strip, &s.cfg, &s.area.work);
        }
        self.retries.clear();
        self.pending_width.clear();
        self.apply();
    }

    fn place(&self, win: WinId, frame: Rect, why: &str) -> Placed {
        if self.opts.verbose {
            self.log(format!(
                "move \"{}\" -> {},{} {}x{} ({why})",
                window::title(win),
                frame.x,
                frame.y,
                frame.w,
                frame.h
            ));
        }
        position::place_frame(win, frame)
    }

    /// Where each animating window is at this moment (its mid-flight rect).
    fn in_flight(&self) -> HashMap<WinId, Rect> {
        let Some(start) = self.anim_start else {
            return HashMap::new();
        };
        let e =
            ease_out_expo(start.elapsed().as_secs_f32() * 1000.0 / self.opts.anim_ms.max(1) as f32);
        self.anims
            .iter()
            .map(|a| {
                (
                    a.win,
                    Rect::new(
                        lerp(a.from.x, a.to.x, e),
                        lerp(a.from.y, a.to.y, e),
                        a.size.0,
                        a.size.1,
                    ),
                )
            })
            .collect()
    }

    /// Move each window whose target changed (DESIGN.md 3.2 step 4), sliding
    /// those that are or will be on screen (DESIGN.md 5).
    fn apply(&mut self) {
        let in_flight = self.in_flight();
        let mut anims = Vec::new();
        let visible = self.visible_screens();
        for si in visible {
            let (plans, mon_rect, can_animate) = {
                let s = &self.screens[si];
                let p = if s.strip.zones.is_some() {
                    zone_plan(&s.strip, &s.cfg, &s.area)
                } else {
                    plan(&s.strip, &s.cfg, &s.area)
                };
                (
                    p,
                    s.monitor.rect,
                    self.opts.anim_ms > 0
                        && !self.live_resizing
                        && !s.area.hard.left
                        && !s.area.hard.right,
                )
            };
            for mut p in plans {
                let win = p.win;
                if self.fullscreen.contains(&win) {
                    continue;
                }
                if window::frame_bounds(win).is_some_and(|f| self.covers_a_monitor(&f)) {
                    self.fullscreen.insert(win);
                    self.log(format!(
                        "\"{}\" went fullscreen; leaving it alone",
                        window::title(win)
                    ));
                    self.host.set_timer(FULLSCREEN_TIMER, 700);
                    continue;
                }
                // Keep original height: single windows keep the height they
                // opened with, aligned to the top of the column.
                if self.opts.keep_height
                    && let Some(&h0) = self.orig_h.get(&win)
                    && self.screens[si]
                        .strip
                        .tile_of(win)
                        .is_some_and(|(c, _)| self.screens[si].strip.columns[c].tiles.len() == 1)
                {
                    let cap = |r: Rect| Rect::new(r.x, r.y, r.w, r.h.min(h0));
                    if let Placement::Visible(r) = p.placement {
                        p.placement = Placement::Visible(cap(r));
                    }
                    p.virt = p.virt.map(cap);
                    p.size.1 = p.size.1.min(h0);
                }
                if self.dragging == Some(win) {
                    continue;
                }
                let (frame, visible) = match p.placement {
                    Placement::Visible(r) => (r, true),
                    Placement::Parked => (
                        parking_spot(&mon_rect, &self.monitor_rects, p.size.0, p.size.1)
                            .unwrap_or_else(|| sliver(&mon_rect, p.size.0, p.size.1, 5)),
                        false,
                    ),
                };
                self.targets.insert(win, (frame, visible));
                let actual = window::frame_bounds(win);
                if !in_flight.contains_key(&win) && actual.is_some_and(|f| close(&f, &frame)) {
                    if let Some(v) = p.virt {
                        self.last_virtual.insert(win, v);
                    }
                    continue;
                }
                if can_animate && let Some(v) = p.virt {
                    let from = in_flight
                        .get(&win)
                        .copied()
                        .or_else(|| actual.filter(|f| f.intersects(&mon_rect)))
                        .or_else(|| self.last_virtual.get(&win).copied());
                    if let Some(from) = from
                        && from != v
                        && (from.intersects(&mon_rect) || v.intersects(&mon_rect))
                    {
                        anims.push(WinAnim::new(win, from, v, frame, position::insets(win)));
                        self.last_virtual.insert(win, v);
                        continue;
                    }
                }
                if let Some(v) = p.virt {
                    self.last_virtual.insert(win, v);
                }
                match self.place(win, frame, if visible { "layout" } else { "park" }) {
                    Placed::Requested => {}
                    Placed::Hung => self.log("skipped a hung window"),
                    Placed::Failed => self.log("Windows refused to move a window (elevated?)"),
                }
            }
        }
        self.park_hidden_workspaces();
        self.host.set_timer(SESSION_TIMER, 1000);
        self.anims = anims;
        if self.anims.is_empty() {
            self.anim_start = None;
            self.animator.set_active(false);
            self.host.set_timer(SETTLE_TIMER, SETTLE_MS);
            self.refresh_overlays(None);
            return;
        }
        for a in &self.anims {
            if a.grows() {
                let r = Rect::new(a.from.x, a.from.y, a.size.0, a.size.1).outset(a.insets);
                position::set_window_rect(a.win, r);
            }
        }
        self.anim_start = Some(Instant::now());
        self.stats = Stats::start(self.anims.len());
        self.animator.set_active(true);
        let f = self.in_flight();
        self.refresh_overlays(Some(&f));
    }

    /// Keep the windows of workspaces that aren't showing off-screen.
    fn park_hidden_workspaces(&mut self) {
        for si in 0..self.screens.len() {
            if self.is_shown(si) || !self.on_this_desktop(si) {
                continue;
            }
            let s = &self.screens[si];
            let mon = s.monitor.rect;
            for p in plan(&s.strip, &s.cfg, &s.area) {
                let (w, h) = p.size;
                let spot = parking_spot(&mon, &self.monitor_rects, w, h)
                    .unwrap_or_else(|| sliver(&mon, w, h, 5));
                // A maximized or full-screen window leaves with the rest.
                self.fullscreen.remove(&p.win);
                self.targets.insert(p.win, (spot, false));
                if window::frame_bounds(p.win).is_some_and(|f| close(&f, &spot)) {
                    continue;
                }
                let _ = self.place(p.win, spot, "other workspace");
            }
        }
    }

    /// One animation frame from the animator thread (DESIGN.md 5.2).
    fn on_frame(&mut self) {
        self.animator.frame_handled();
        let Some(start) = self.anim_start else {
            self.animator.set_active(false);
            return;
        };
        let t = start.elapsed().as_secs_f32() * 1000.0 / self.opts.anim_ms.max(1) as f32;
        let e = ease_out_expo(t);
        let moves: Vec<(WinId, i32, i32)> = self
            .anims
            .iter()
            .filter(|a| self.dragging != Some(a.win))
            .map(|a| {
                let (x, y) = a.raw_pos(e);
                (a.win, x, y)
            })
            .collect();
        let began = Instant::now();
        match self.opts.anim_mode {
            AnimMode::Async => {
                for (win, x, y) in &moves {
                    position::move_window(*win, *x, *y);
                }
            }
            AnimMode::Defer => {
                if position::move_windows_batched(&moves).is_none() {
                    for (win, x, y) in &moves {
                        position::move_window(*win, *x, *y);
                    }
                }
            }
        }
        self.stats.frame(began, began.elapsed());
        if t >= 1.0 {
            self.finish_animation();
        } else {
            let f = self.in_flight();
            self.refresh_overlays(Some(&f));
        }
    }

    /// Final frame: exact sizes, parking spots, then the settle check.
    fn finish_animation(&mut self) {
        self.animator.set_active(false);
        self.anim_start = None;
        for a in std::mem::take(&mut self.anims) {
            if self.dragging != Some(a.win) {
                self.place(a.win, a.end, "animation end");
            }
        }
        if self.opts.verbose {
            self.log(format!(
                "animation ({:?}): {}",
                self.opts.anim_mode,
                self.stats.summary()
            ));
        }
        self.host.set_timer(SETTLE_TIMER, SETTLE_MS);
        self.refresh_overlays(None);
    }

    /// Check where windows really landed (DESIGN.md 4.3, "Clamping").
    fn settle(&mut self) {
        self.host.kill_timer(SETTLE_TIMER);
        if self.anim_start.is_some() {
            return;
        }
        let mut again = false;
        let mut adopted = None;
        let targets: Vec<(WinId, (Rect, bool))> =
            self.targets.iter().map(|(k, v)| (*k, *v)).collect();
        for (win, (target, visible)) in targets {
            if !visible || self.dragging == Some(win) || self.fullscreen.contains(&win) {
                continue;
            }
            let (Some(si), Some(actual)) = (self.screen_of(win), window::frame_bounds(win)) else {
                continue;
            };
            // A window that went fullscreen since it was placed: leave it
            // alone (don't adopt its fullscreen size as its column width).
            if self.covers_a_monitor(&actual) {
                self.fullscreen.insert(win);
                self.log(format!(
                    "\"{}\" went fullscreen; leaving it alone",
                    window::title(win)
                ));
                self.host.set_timer(FULLSCREEN_TIMER, 700);
                continue;
            }
            if close(&actual, &target) {
                self.pending_width.remove(&win);
                self.pending_height.remove(&win);
                continue;
            }
            let stacked = self.screens[si].strip.tile_of(win).is_some_and(|(c, _)| {
                let col = &self.screens[si].strip.columns[c];
                col.tiles.len() > 1 && col.mode == ColumnMode::Stacked
            });
            if stacked && actual.h > target.h + 2 {
                match self.pending_height.get(&win) {
                    Some(&seen)
                        if (seen - actual.h).abs() <= 1
                            && self.screens[si].strip.bento.is_some()
                            && !self.screens[si].strip.solo.contains(&win) =>
                    {
                        // In a bento grid every window must stay visible:
                        // give it a full-height column instead of tabs.
                        self.pending_height.remove(&win);
                        let strip = &mut self.screens[si].strip;
                        strip.solo.push(win);
                        strip.reflow_bento();
                        let app = self
                            .meta
                            .get(&win)
                            .map(|m| m.0.trim_end_matches(".exe").to_string())
                            .unwrap_or_else(|| window::title(win));
                        self.log(format!(
                            "\"{}\" won't shrink to a grid cell ({}px tall, wanted {}px); it gets its own column",
                            window::title(win),
                            actual.h,
                            target.h
                        ));
                        self.notify(format!(
                            "{app} can't get any shorter, so it has its own column in the grid"
                        ));
                        adopted = Some(si);
                    }
                    Some(&seen) if (seen - actual.h).abs() <= 1 => {
                        self.pending_height.remove(&win);
                        if let Some((c, _)) = self.screens[si].strip.tile_of(win) {
                            let col = &mut self.screens[si].strip.columns[c];
                            col.mode = ColumnMode::Tabbed;
                            if let Some(t) = col.tiles.iter().position(|t| t.win == win) {
                                col.active = t;
                            }
                        }
                        let title = window::title(win);
                        let app = self
                            .meta
                            .get(&win)
                            .map(|m| m.0.trim_end_matches(".exe").to_string())
                            .unwrap_or_else(|| title.clone());
                        self.log(format!(
                            "\"{title}\" won't shrink to fit the stack ({}px tall, wanted {}px); the stack is now tabs",
                            actual.h, target.h
                        ));
                        self.notify(format!(
                            "{app} can't get any shorter, so this stack is now tabs"
                        ));
                        adopted = Some(si);
                    }
                    _ => {
                        self.pending_height.insert(win, actual.h);
                        again = true;
                    }
                }
                continue;
            }
            if (actual.w - target.w).abs() > 2 {
                // Chromium and other slow starters can reapply their initial width.
                // Retry before treating the first observed size as a hard minimum.
                let attempts = *self.retries.get(&win).unwrap_or(&0);
                if attempts < 2 && self.managed_since.get(&win)
                    .is_some_and(|t| t.elapsed() < Duration::from_secs(20)) {
                    self.retries.insert(win, attempts + 1);
                    self.place(win, target, "startup resize retry");
                    again = true;
                    continue;
                }
                match self.pending_width.get(&win) {
                    Some(&seen) if (seen - actual.w).abs() <= 1 => {
                        self.pending_width.remove(&win);
                        if let Some(c) = self.screens[si].strip.index_of(win) {
                            self.screens[si].strip.columns[c].width = WidthSpec::Pixels(actual.w);
                        }
                        self.log(format!(
                            "\"{}\" keeps its own width ({}px, wanted {}px)",
                            window::title(win),
                            actual.w,
                            target.w
                        ));
                        adopted = Some(si);
                    }
                    _ => {
                        self.pending_width.insert(win, actual.w);
                        again = true;
                    }
                }
                continue;
            }
            let tries = *self.retries.get(&win).unwrap_or(&0);
            if tries < 2 {
                self.retries.insert(win, tries + 1);
                self.place(win, target, "settle retry");
                again = true;
            } else if tries == 2 {
                self.retries.insert(win, 3);
                self.log(format!(
                    "\"{}\" won't sit at its target (off by {:?})",
                    window::title(win),
                    Insets::between(&actual, &target)
                ));
            }
        }
        if let Some(si) = adopted {
            self.scroll_and_apply(si);
        } else if again {
            self.host.set_timer(SETTLE_TIMER, SETTLE_MS);
        } else {
            self.refresh_overlays(None);
        }
    }

    // ------------------------------------------------------------ overlays

    fn clear_overlays(&mut self) {
        self.border.hide();
        self.outlines.clear();
        self.dims.clear();
        self.tabbars.sync(&[]);
        self.indicator.hide();
    }

    /// Focus border, dimming and tab bars follow the windows (mid-flight
    /// rects while animating).
    fn refresh_overlays(&mut self, flight: Option<&HashMap<WinId, Rect>>) {
        if self.paused || self.quitting {
            self.clear_overlays();
            return;
        }
        let rect_of = |w: WinId| -> Option<Rect> {
            flight
                .and_then(|f| f.get(&w).copied())
                .or_else(|| self.targets.get(&w).filter(|t| t.1).map(|t| t.0))
        };
        let visible = self.visible_screens();
        let focused = self
            .cur
            .filter(|c| visible.contains(c))
            .and_then(|c| self.screens[c].strip.focused_win());
        let dpi = self
            .cur
            .map(|c| self.screens[c].monitor.dpi as i32)
            .unwrap_or(96);
        let radius = 8 * dpi / 96;
        // Border around the focused tiled window.
        match focused
            .filter(|w| self.opts.focus_border && self.fg_managed && !self.fullscreen.contains(w))
            .and_then(rect_of)
        {
            Some(r) => {
                self.border.show(
                    r,
                    self.opts.border_color,
                    (self.opts.border_width * dpi / 96).max(1),
                    radius,
                );
                let step = if self.opts.border_glow { (2 * dpi / 96).max(1) } else { 0 };
                self.border.set_glow(step);
            }
            None => self.border.hide(),
        }
        // Every other visible tiled window: dimmed, outlined, or both.
        let dim = self.opts.dim_inactive && self.opts.dim_alpha > 0;
        let mut others = Vec::new();
        if dim || self.opts.outline_others {
            for si in &visible {
                for w in self.screens[*si].strip.all_wins() {
                    if Some(w) != focused
                        && !self.fullscreen.contains(&w)
                        && let Some(r) = rect_of(w)
                    {
                        others.push((w, r));
                    }
                }
            }
        }
        if dim {
            self.dims.sync(&others, self.opts.dim_alpha, radius);
        } else {
            self.dims.clear();
        }
        if self.opts.outline_others {
            let thickness = (dpi / 96).max(1);
            self.outlines.sync(&others, self.opts.outline_color, thickness, radius);
        } else {
            self.outlines.clear();
        }
        // Tab bars above tabbed columns.
        let mut bars = Vec::new();
        for si in &visible {
            let s = &self.screens[*si];
            for (c, bar) in tab_bars(&s.strip, &s.cfg, &s.area) {
                let col = &s.strip.columns[c];
                bars.push((
                    bar,
                    TabModel {
                        column: si * 1000 + c,
                        titles: col.tiles.iter().map(|t| window::title(t.win)).collect(),
                        active: col.active,
                        accent: self.opts.border_color,
                    },
                ));
            }
        }
        self.tabbars.sync(&bars);
    }

    /// Show the strip indicator for screen `si` (hides itself after a second
    /// unless Ctrl+Alt is held).
    fn show_indicator(&mut self, si: usize) {
        if !self.opts.indicator || si >= self.screens.len() || self.screens[si].strip.is_empty() {
            return;
        }
        let s = &self.screens[si];
        let geo = geometry(&s.strip, &s.cfg, &s.area.work);
        let sa = geo.scroll_area;
        let spans: Vec<(i32, i32)> = geo
            .spans
            .iter()
            .map(|sp| match sp {
                Span::Scroll { x, w } => (*x, *w),
                Span::Pinned(r) => (r.x - sa.x + s.strip.scroll_x, r.w),
            })
            .collect();
        // ChainYourMac's scroller: one fixed-size square per column (same
        // size whatever the window or screen width), the focused one in the
        // accent colour, and a white outline round the columns on screen.
        let view = (s.strip.scroll_x, sa.w);
        let on_screen: Vec<usize> = spans
            .iter()
            .enumerate()
            // "On screen" = at least half visible, so windows peeking in
            // at an edge stay outside the outline (as in ChainYourMac).
            .filter(|(i, (x, w))| {
                let seen = (*x + *w).min(view.0 + view.1) - (*x).max(view.0);
                matches!(geo.spans[*i], Span::Pinned(_)) || seen * 2 >= *w
            })
            .map(|(i, _)| i)
            .collect();
        if self.opts.verbose {
            self.log(format!(
                "indicator: spans {spans:?} view {view:?} on screen {on_screen:?}"
            ));
        }
        let k = s.monitor.dpi as i32;
        let px = |v: i32| v * k / 96;
        let st = &self.opts.indicator_style;
        let focused = s.strip.focused;
        let dots = (0..s.strip.len())
            .map(|i| IslandDot {
                focused: Some(i) == focused,
                on_screen: on_screen.contains(&i),
                title: window::title(s.strip.columns[i].win()),
                attention: s.strip.columns[i]
                    .wins()
                    .any(|w| self.attention.contains(&w)),
            })
            .collect();
        let model = IslandModel {
            dots,
            dot_w: px(st.min_width),
            dot_h: px(st.height),
            focus_w: px(st.full_width),
            gap: px(st.spacing),
            dot_radius: px(st.block_radius),
            bg_radius: px(st.background_radius),
            pad_x: px(10),
            pad_y: px(7),
            font_px: px(12),
            accent: self.opts.border_color,
            bg_color: parse_color_or(&st.background_color, 0x1C1C1E),
            dot_color: parse_color_or(&st.block_color, 0x5C5C60),
        };
        let work = s.area.work;
        self.indicator
            .show(work.x + work.w / 2, work.bottom() - px(10), model);
        self.indicator_screen = si;
        self.indicator_until = Some(Instant::now() + Duration::from_millis(1000));
        self.host.set_timer(INDICATOR_TIMER, 100);
    }

    fn indicator_tick(&mut self) {
        if overlay::modifiers_held() || self.indicator.hovered() {
            self.indicator_until = Some(Instant::now() + Duration::from_millis(400));
        }
        if self.indicator_until.is_none_or(|t| Instant::now() >= t) {
            self.indicator.hide();
            self.indicator_until = None;
            self.host.kill_timer(INDICATOR_TIMER);
        }
    }

    /// Quit cleanly: stop listening, save the layout, put every window back,
    /// end the loop.
    pub(crate) fn shutdown(&mut self) {
        if self.quitting {
            return;
        }
        self.save_session();
        self.quitting = true;
        self.hooks = None; // unhook first so our own moves don't come back as events
        self.animator.set_active(false);
        self.anims.clear();
        self.anim_start = None;
        self.clear_overlays();
        self.release_minis();
        let n = rescue::restore_all();
        self.log(format!("quit: restored {n} windows"));
        console::mark_shutdown_done();
        host::post_quit();
    }
}

/// Extra distance a pan carries on for after the last wheel step: recent
/// speed (px/s over the last 150 ms) times a short glide, capped at one
/// screen. One lone notch carries nothing.
fn pan_carry(samples: &[(Instant, i32)], now: Instant, screen_w: i32) -> i32 {
    if samples.len() < 2 {
        return 0;
    }
    let Some(first) = samples.first().map(|(t, _)| *t) else {
        return 0;
    };
    let span = (now - first).as_secs_f32().max(0.05);
    let dist: i32 = samples.iter().map(|(_, d)| *d).sum();
    let v = dist as f32 / span;
    ((v * 0.18) as i32).clamp(-screen_w, screen_w)
}

/// Sizes at the start of a drag in a grid that fits the screen.
#[derive(Clone, Debug)]
struct DragStart {
    win: WinId,
    column: usize,
    /// Pixel width of every column.
    widths: Vec<i32>,
    /// Pixel height of every tile in the dragged column.
    heights: Vec<i32>,
    /// Where the dragged tile was.
    target: Rect,
    /// The columns fill the screen exactly (a bento grid): its outer edges
    /// stay put. Otherwise an outer edge resizes freely.
    full: bool,
}

#[derive(Debug, PartialEq)]
struct GridPlan {
    widths: Vec<i32>,
    /// New tile weights for the dragged column, if its height changed.
    weights: Option<Vec<f32>>,
}

/// Bento-style resize: the dragged edge moves, the tile next to that edge
/// absorbs the difference, everything else stays. Nothing gets smaller than
/// `min_w` / `min_h`, and the total never changes, so the grid always fills
/// exactly one screen.
fn grid_resize(st: &DragStart, f: Rect, tile: usize, min_w: i32, min_h: i32) -> GridPlan {
    let c = st.column;
    let mut widths = st.widths.clone();
    let dw = f.w - st.target.w;
    if dw.abs() > 2 && c < widths.len() {
        // Left edge dragged if the left side moved; otherwise the right.
        let left = (f.x - st.target.x).abs() > 2;
        let nb = if left {
            c.checked_sub(1)
        } else {
            Some(c + 1).filter(|j| *j < widths.len())
        };
        if let Some(nb) = nb {
            let pair = st.widths[c] + st.widths[nb];
            let mine = (st.widths[c] + dw).clamp(min_w, (pair - min_w).max(min_w));
            widths[c] = mine;
            widths[nb] = pair - mine;
        } else if !st.full {
            widths[c] = (st.widths[c] + dw).max(min_w);
        }
    }
    let mut weights = None;
    let dh = f.h - st.target.h;
    if st.heights.len() > 1 && dh.abs() > 2 && tile < st.heights.len() {
        let top = (f.y - st.target.y).abs() > 2;
        let nb = if top {
            tile.checked_sub(1)
        } else {
            Some(tile + 1).filter(|j| *j < st.heights.len())
        };
        let mut h = st.heights.clone();
        let total: i32 = h.iter().sum();
        let ok = if let Some(nb) = nb {
            let pair = h[tile] + h[nb];
            let mine = (h[tile] + dh).clamp(min_h, (pair - min_h).max(min_h));
            h[tile] = mine;
            h[nb] = pair - mine;
            true
        } else {
            // Outer edge of the column: the others share what's left.
            let others = total - h[tile];
            let mine =
                (h[tile] + dh).clamp(min_h, (total - min_h * (h.len() as i32 - 1)).max(min_h));
            let rest = total - mine;
            if others > 0 {
                for (j, x) in h.iter_mut().enumerate() {
                    if j != tile {
                        *x = (*x as f32 * rest as f32 / others as f32).round() as i32;
                    }
                }
            }
            h[tile] = mine;
            others > 0
        };
        if ok {
            let mean = h.iter().sum::<i32>() as f32 / h.len() as f32;
            if mean > 0.0 {
                weights = Some(
                    h.iter()
                        .map(|x| (*x as f32 / mean).clamp(MIN_WEIGHT, MAX_WEIGHT))
                        .collect(),
                );
            }
        }
    }
    GridPlan { widths, weights }
}

#[cfg(test)]
mod grid_tests {
    use super::*;

    fn start() -> DragStart {
        DragStart {
            win: WinId(1),
            column: 1,
            widths: vec![600, 600, 600],
            heights: vec![500, 500],
            target: Rect::new(620, 10, 600, 500),
            full: true,
        }
    }

    #[test]
    fn dragging_the_right_edge_takes_space_from_the_right_neighbour() {
        let p = grid_resize(&start(), Rect::new(620, 10, 700, 500), 0, 190, 120);
        assert_eq!(p.widths, vec![600, 700, 500]);
        assert_eq!(
            p.widths.iter().sum::<i32>(),
            1800,
            "grid still fills the screen"
        );
    }

    #[test]
    fn dragging_the_left_edge_takes_space_from_the_left_neighbour() {
        let p = grid_resize(&start(), Rect::new(520, 10, 700, 500), 0, 190, 120);
        assert_eq!(p.widths, vec![500, 700, 600]);
    }

    #[test]
    fn neighbours_never_shrink_below_the_minimum() {
        let p = grid_resize(&start(), Rect::new(620, 10, 1150, 500), 0, 190, 120);
        assert_eq!(p.widths, vec![600, 1010, 190]);
    }

    #[test]
    fn dragging_the_bottom_edge_trades_height_with_the_tile_below() {
        let p = grid_resize(&start(), Rect::new(620, 10, 600, 600), 0, 190, 120);
        let w = p.weights.unwrap_or_default();
        assert!(
            (w[0] - 1.2).abs() < 0.01 && (w[1] - 0.8).abs() < 0.01,
            "{w:?}"
        );
        assert_eq!(p.widths, start().widths, "width untouched");
    }

    #[test]
    fn dragging_the_top_edge_of_the_lower_tile_trades_with_the_one_above() {
        let p = grid_resize(&start(), Rect::new(620, 410, 600, 600), 1, 190, 120);
        let w = p.weights.unwrap_or_default();
        assert!(
            (w[0] - 0.8).abs() < 0.01 && (w[1] - 1.2).abs() < 0.01,
            "{w:?}"
        );
    }

    #[test]
    fn outer_edges_are_fixed_in_a_full_grid_but_free_otherwise() {
        let mut st = start();
        st.column = 2;
        st.target = Rect::new(1230, 10, 600, 500);
        let p = grid_resize(&st, Rect::new(1230, 10, 500, 500), 0, 190, 120);
        assert_eq!(p.widths, vec![600, 600, 600], "bento: outer edge stays");
        st.full = false;
        let p = grid_resize(&st, Rect::new(1230, 10, 500, 500), 0, 190, 120);
        assert_eq!(p.widths, vec![600, 600, 500], "not full: resizes freely");
    }

    #[test]
    fn a_plain_move_changes_nothing() {
        let p = grid_resize(&start(), Rect::new(900, 300, 600, 500), 0, 190, 120);
        assert_eq!(
            p,
            GridPlan {
                widths: start().widths,
                weights: None
            }
        );
    }
}

/// Friendly name of a zone layout, for notices.
fn zone_name(t: ZoneTemplate) -> String {
    match t {
        ZoneTemplate::Columns(n) => format!("{n} columns"),
        ZoneTemplate::Rows(n) => format!("{n} rows"),
        ZoneTemplate::Grid { rows, cols } => format!("{rows} x {cols} grid"),
        ZoneTemplate::Priority => "priority (wide centre)".into(),
        ZoneTemplate::MainAndSide => "main + side".into(),
    }
}

/// The layout after `t` when cycling with Ctrl+Alt+Shift+Z.
fn next_zone_template(t: ZoneTemplate) -> ZoneTemplate {
    const ORDER: [ZoneTemplate; 6] = [
        ZoneTemplate::Priority,
        ZoneTemplate::MainAndSide,
        ZoneTemplate::Columns(3),
        ZoneTemplate::Columns(2),
        ZoneTemplate::Grid { rows: 2, cols: 2 },
        ZoneTemplate::Rows(2),
    ];
    let i = ORDER
        .iter()
        .position(|o| *o == t)
        .map_or(0, |i| (i + 1) % ORDER.len());
    ORDER[i]
}

#[cfg(test)]
mod zone_wm_tests {
    use super::*;

    #[test]
    fn zone_layouts_cycle_through_every_template_and_back() {
        let mut t = ZoneTemplate::Priority;
        let mut seen = vec![t];
        for _ in 0..5 {
            t = next_zone_template(t);
            assert!(!seen.contains(&t));
            seen.push(t);
        }
        assert_eq!(next_zone_template(t), ZoneTemplate::Priority);
        assert_eq!(
            next_zone_template(ZoneTemplate::Rows(5)),
            ZoneTemplate::Priority,
            "custom counts restart the cycle"
        );
    }

    #[test]
    fn zone_names_read_well() {
        assert_eq!(
            zone_name(ZoneTemplate::Grid { rows: 2, cols: 2 }),
            "2 x 2 grid"
        );
        assert_eq!(zone_name(ZoneTemplate::Columns(3)), "3 columns");
    }
}

/// RGBA pixels as a `data:image/png;base64,...` URL.
fn png_data_url(rgba: &[u8], size: u32) -> Option<String> {
    use base64::Engine;
    let mut buf = Vec::new();
    {
        let mut enc = png::Encoder::new(&mut buf, size, size);
        enc.set_color(png::ColorType::Rgba);
        enc.set_depth(png::BitDepth::Eight);
        let mut w = enc.write_header().ok()?;
        w.write_image_data(rgba).ok()?;
    }
    Some(format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(&buf)
    ))
}

/// Resolve internal gutters to the nearest cell. Never snap outside the grid.
fn smart_target(rects: &[Rect], x: i32, y: i32) -> Option<usize> {
    if let Some(hit) = zone_at(rects, x, y) { return Some(hit); }
    let x = i64::from(x);
    let y = i64::from(y);
    let edges = |r: &Rect| (i64::from(r.x), i64::from(r.y),
        i64::from(r.x) + i64::from(r.w), i64::from(r.y) + i64::from(r.h));
    let cells = rects.iter().enumerate().filter(|(_,r)| r.w > 0 && r.h > 0);
    if !cells.clone().any(|(_, r)| edges(r).0 <= x)
        || !cells.clone().any(|(_, r)| edges(r).1 <= y)
        || !cells.clone().any(|(_, r)| edges(r).2 > x)
        || !cells.clone().any(|(_, r)| edges(r).3 > y) { return None; }
    cells.min_by_key(|(_, r)| {
        let (l,t,right,b) = edges(r);
        (x - x.clamp(l, right-1)).abs() + (y - y.clamp(t, b-1)).abs()
    }).map(|(i,_)| i)
}

#[test]
fn smart_snap_resolves_gaps_and_respects_screen_edges() {
    let cells = [Rect { x: -205, y: -15, w: 100, h: 90 },
                 Rect { x: -95, y: -15, w: 100, h: 90 }];
    assert_eq!(smart_target(&[], 0, 0), None);
    assert_eq!(smart_target(&cells, -104, 2), Some(0));
    assert_eq!(smart_target(&cells, -98, 0), Some(1));
    assert_eq!(smart_target(&cells, -95, 0), Some(1));
    assert_eq!(smart_target(&cells, -206, 0), None);
    assert_eq!(smart_target(&cells, -103, 75), None);
}

/// How many layout changes Ctrl+Alt+U can go back through.
const UNDO_STEPS: usize = 30;

/// One screen's strip before a change (see `Wm::undo`).
struct UndoStep {
    id: u64,
    monitor: String,
    desktop: u128,
    workspace: u8,
    strip: Strip,
    label: &'static str,
}

/// The CapsLock layer: hold CapsLock and press one key. Exactly two keys for
/// every action, and none clash with apps (CapsLock isn't a shortcut key).
/// (virtual-key code, key as shown, action)
pub const CAPS_LAYER: &[(u32, &str, Action)] = &[
    (0x25, "Left", Action::FocusLeft),
    (0x27, "Right", Action::FocusRight),
    (0x26, "Up", Action::FocusUp),
    (0x28, "Down", Action::FocusDown),
    (0x41, "A", Action::MoveLeft),
    (0x44, "D", Action::MoveRight),
    (0x57, "W", Action::MoveUp),
    (0x53, "S", Action::MoveDown),
    (0x52, "R", Action::CycleWidth),
    (0x45, "E", Action::CycleWidthBack),
    (0x46, "F", Action::ToggleFull),
    (0x43, "C", Action::Center),
    (0xDB, "[", Action::StackLeft),
    (0xDD, "]", Action::StackRight),
    (0x58, "X", Action::PopOut),
    (0x54, "T", Action::ToggleTabs),
    (0x42, "B", Action::Bento),
    (0xBC, ",", Action::PinLeft),
    (0xBE, ".", Action::PinRight),
    (0x4D, "M", Action::NextDisplay),
    (0x4E, "N", Action::FocusDisplay),
    (0x56, "V", Action::Fill),
    (0x21, "PageUp", Action::Wider),
    (0x22, "PageDown", Action::Narrower),
    (0x5A, "Z", Action::ToggleZones),
    (0x09, "Tab", Action::NextZoneLayout),
    (0x4F, "O", Action::Overview),
    (0x4B, "K", Action::CommandBar),
    (0x4C, "L", Action::StartWorkspace),
    (0x20, "Space", Action::JumpSearch),
    (0x55, "U", Action::Undo),
    (0x47, "G", Action::FocusAttention),
    (0xBF, "/", Action::ToggleFocusMode),
    (0x0D, "Enter", Action::ToggleFloat),
    (0x50, "P", Action::Scratchpad),
    (0x49, "I", Action::SetScratchpad),
    (0xBB, "=", Action::Taller),
    (0xBD, "-", Action::Shorter),
    (0x30, "0", Action::EqualizeHeights),
    (0x24, "Home", Action::FocusFirst),
    (0x23, "End", Action::FocusLast),
    (0x31, "1", Action::Jump(1)),
    (0x32, "2", Action::Jump(2)),
    (0x33, "3", Action::Jump(3)),
    (0x34, "4", Action::Jump(4)),
    (0x35, "5", Action::Jump(5)),
    (0x36, "6", Action::Jump(6)),
    (0x37, "7", Action::Jump(7)),
    (0x38, "8", Action::Jump(8)),
    (0x39, "9", Action::Jump(9)),
    (0x70, "F1", Action::Workspace(1)),
    (0x71, "F2", Action::Workspace(2)),
    (0x72, "F3", Action::Workspace(3)),
    (0x73, "F4", Action::Workspace(4)),
    (0x74, "F5", Action::Workspace(5)),
    (0x75, "F6", Action::Workspace(6)),
    (0x76, "F7", Action::Workspace(7)),
    (0x77, "F8", Action::Workspace(8)),
    (0x78, "F9", Action::Workspace(9)),
];

/// The action for CapsLock + `vk`, if any.
pub(crate) fn caps_action(vk: u32) -> Option<Action> {
    CAPS_LAYER
        .iter()
        .find(|(k, _, _)| *k == vk)
        .map(|(_, _, a)| *a)
}
#[cfg(test)]
mod caps_layer_tests {
    use super::*;

    #[test]
    fn every_capslock_key_is_unique_and_maps_to_one_action() {
        let mut seen = std::collections::HashSet::new();
        for (vk, name, _) in CAPS_LAYER {
            assert!(seen.insert(*vk), "{name} is used twice");
            assert!(*vk != 0x14 && !name.is_empty());
        }
        assert_eq!(caps_action(0x4B), Some(Action::CommandBar));
        assert_eq!(caps_action(0x4C), Some(Action::StartWorkspace));
        assert_eq!(caps_action(0x42), Some(Action::Bento));
        assert_eq!(caps_action(0x55), Some(Action::Undo));
        assert_eq!(caps_action(0x39), Some(Action::Jump(9)));
        assert_eq!(
            caps_action(0x51),
            None,
            "Q is left free (no quit by accident)"
        );
    }

    #[test]
    fn the_layer_covers_every_everyday_action() {
        let covered: Vec<Action> = CAPS_LAYER.iter().map(|(_, _, a)| *a).collect();
        for a in Action::ALL {
            let rare = matches!(
                a,
                Action::Quit
                    | Action::ToggleBorder
                    | Action::ToggleDim
                    | Action::PopOutLeft
                    | Action::PopOutAll
                    | Action::SendToWorkspace(_)
            );
            assert!(
                rare || covered.contains(&a),
                "{} has no CapsLock key",
                a.id()
            );
        }
    }
}

/// A column from a saved layout, with the windows that matched (`None` if
/// none did).
fn column_from_saved(sc: &SavedColumn, tiles: Vec<Tile>) -> Option<Column> {
    if tiles.is_empty() {
        return None;
    }
    let width = if sc.width > 0.0 {
        WidthSpec::Fraction(sc.width)
    } else {
        WidthSpec::Pixels(-sc.width as i32)
    };
    let mut col = Column::new(tiles[0].win, width);
    col.active = sc.active.min(tiles.len() - 1);
    col.tiles = tiles;
    col.mode = if sc.tabbed {
        ColumnMode::Tabbed
    } else {
        ColumnMode::Stacked
    };
    col.pinned = match sc.pinned.as_deref() {
        Some("left") => Some(PinSide::Left),
        Some("right") => Some(PinSide::Right),
        _ => None,
    };
    Some(col)
}

/// What focus mode changed, to put back when it ends.
struct FocusModeSaved {
    dim: bool,
    alpha: u8,
    column: Option<(WinId, WidthSpec)>,
}

// Compute percentages in logical pixels. Avoid an unreadably narrow editor
// on a small laptop and leave room for three windows on a wide monitor.
/// A column's width one step wider or narrower, between a tenth of the
/// screen and `max`.
fn nudge_width(current: f32, wider: bool, max: f32) -> f32 {
    let step = if wider { WIDTH_STEP } else { -WIDTH_STEP };
    (current + step).clamp(0.1, max.max(current))
}

#[test]
fn width_nudges_stay_on_the_screen() {
    assert!((nudge_width(0.5, true, 1.0) - 0.55).abs() < 0.001);
    assert!((nudge_width(0.5, false, 1.0) - 0.45).abs() < 0.001);
    assert_eq!(nudge_width(0.98, true, 1.0), 1.0);
    assert_eq!(nudge_width(0.12, false, 1.0), 0.1);
    assert!(nudge_width(1.5, false, 1.0) < 1.5, "a wide column can always shrink");
}

fn adaptive_width(physical: i32, scale: u32) -> u32 {
    match physical.max(0) as u64 * 100 / scale.max(1) as u64 {
        0..=1199 => 67,
        1200..=2199 => 50,
        _ => 33,
    }
}

/// `strip` without the windows that were closed in the meantime.
fn still_open(strip: &Strip, open: impl Fn(WinId) -> bool) -> Strip {
    let mut strip = strip.clone();
    for w in strip.all_wins() {
        if !open(w) {
            strip.remove(w);
        }
    }
    if strip.bento.is_some() {
        strip.reflow_bento();
    }
    strip
}

// A pair of identical monitors swapped left-to-right is a different desk.
// Ignore transient handles, taskbar changes and enumeration order.
fn display_key(monitors: &[MonitorInfo]) -> String {
    let mut parts: Vec<_> = monitors.iter().map(|m| format!(
        "{}{} {}x{} @{},{} {}%", m.name.trim_start_matches(r"\\.\"),
        if m.primary { "*" } else { "" }, m.rect.w, m.rect.h, m.rect.x, m.rect.y,
        m.scale_percent()
    )).collect();
    parts.sort();
    parts.join(" + ")
}

#[cfg(test)]
mod workspace_tests {
    use super::*;
    #[test]
    fn profiles_match_topology_not_enumeration_order() {
        let make = |n: &str, x| MonitorInfo {name:n.to_string(), handle:0,
            rect:Rect::new(x,0,1920,1080), work_area:Rect::new(x,0,1920,1040), primary:x==0, dpi:96};
        let a=make("A",0);
        let b=make("B",1920);
        let key=display_key(&[a.clone(),b.clone()]);
        assert_eq!(key,display_key(&[b.clone(),a.clone()]));
        assert_ne!(key,display_key(&[a.clone(),make("B",-1920)]));
        assert_ne!(key,display_key(&[a.clone(),MonitorInfo{dpi:144,..b}]));
        assert_ne!(key,display_key(&[a]));
    }
    #[test]
    fn a_display_that_returns_gets_the_windows_still_open() {
        let mut strip = Strip::new();
        for (id, width) in [(1, 0.3), (2, 0.5), (3, 0.7)] {
            strip.push(WinId(id), WidthSpec::Fraction(width));
        }
        assert_eq!(still_open(&strip, |_| true), strip);
        let back = still_open(&strip, |w| w != WinId(2));
        assert_eq!(back.all_wins(), vec![WinId(1), WinId(3)]);
        assert_eq!(back.columns[1].width, WidthSpec::Fraction(0.7));
        assert!(back.focused.is_some());
        assert!(still_open(&strip, |_| false).is_empty());
    }
    #[test]
    fn widths_follow_available_logical_space() {
        assert_eq!(adaptive_width(1920, 200),67);
        assert_eq!(adaptive_width(1920, 100),50);
        assert_eq!(adaptive_width(3300, 150),33);
        assert_eq!(adaptive_width(0, 0),67);
    }
    #[test]
    fn mappings_are_normalized_and_legacy_settings_default_to_off() {
        let mut s = Settings::from_json("{}");
        assert!(s.app_workspaces.is_empty() && s.display_workspaces.is_empty());
        s.app_workspaces.insert(" CODE.EXE ".into(), " Coding ".into());
        s.app_workspaces.insert("c:/other.exe".into(), "Other".into());
        s.app_workspaces.insert("app.exe".into(), "".into());
        let clean = s.clamped();
        assert_eq!(clean.app_workspaces.len(),1);
        assert_eq!(clean.app_workspaces["code.exe"], "Coding");
    }
}

/// The saved-layout name for this display setup: its screen sizes, e.g.
/// "display profile 1920x1080" or "display profile 2560x1440 + 1920x1080".
pub(crate) fn display_profile_name(monitors: &[MonitorInfo]) -> String {
    let mut sizes: Vec<String> = monitors
        .iter()
        .map(|m| format!("{}x{}", m.rect.w, m.rect.h))
        .collect();
    sizes.sort();
    format!("display profile {}", sizes.join(" + "))
}


fn matching_rule<'a>(rules: &'a [Rule], exe: &str, title: &str) -> Option<&'a Rule> {
    let title = title.to_lowercase();
    rules.iter().filter(|r| r.matches(exe) && title.contains(&r.title_contains.to_lowercase()))
        .max_by_key(|r| r.title_contains.len())
}

#[test]
fn title_rule_beats_legacy_default_and_ignores_case() {
    let rules: Vec<Rule> = serde_json::from_str(r#"[{"app":"code.exe","action":"float"},
        {"app":"Code.exe","titleContains":"WORK","action":"tile","display":"right"}]"#).unwrap();
    assert_eq!(matching_rule(&rules,"code.exe","work folder").unwrap().display, "right");
    assert_eq!(matching_rule(&rules,"CODE.exe","personal").unwrap().action, "float");
    assert!(matching_rule(&rules,"notepad.exe","work").is_none());
}

/// "Code.exe" and "code" name the same app.
fn app_stem(app: &str) -> String {
    let app = app.trim().to_ascii_lowercase();
    app.strip_suffix(".exe").unwrap_or(&app).to_string()
}

#[test]
fn apps_match_with_or_without_the_extension() {
    assert_eq!(app_stem(" Code.exe"), app_stem("CODE"));
    assert_ne!(app_stem("code"), app_stem("code-insiders.exe"));
}

fn mini_rect(area: Rect) -> Rect {
    let w = (area.w / 3).max(320).min(area.w);
    let h = (area.h / 3).max(180).min(area.h);
    Rect::new(area.x + (area.w - w - 16).max(0), area.y + (area.h - h - 16).max(0), w, h)
}

fn recovery_apps(session: &Session) -> Vec<String> {
    let mut apps: Vec<_> = session.screens.iter().flat_map(|s| &s.columns)
        .flat_map(|c| &c.tiles).map(|t| t.exe.clone()).filter(|e| !e.is_empty()).collect();
    apps.sort();
    apps.dedup();
    apps
}

fn select_apps(session: &mut Session, selected: &[String]) {
    for s in &mut session.screens {
        for c in &mut s.columns {
            c.tiles.retain(|t| selected.contains(&t.exe));
            c.active = c.active.min(c.tiles.len().saturating_sub(1));
        }
        s.columns.retain(|c| !c.tiles.is_empty());
        s.focused = s.focused.filter(|i| *i < s.columns.len());
    }
    session.screens.retain(|s| !s.columns.is_empty());
}

#[test]
fn small_and_negative_origin_monitors_keep_mini_windows_visible() {
    assert_eq!(mini_rect(Rect::new(-200, 0, 200, 120)), Rect::new(-200, 0, 200, 120));
    assert_eq!(mini_rect(Rect::new(0, 0, 1920, 1080)), Rect::new(1264, 704, 640, 360));
}


#[test]
fn reconnect_selection_prunes_empty_monitors_and_resets_missing_tab() {
    let screen = |monitor: &str, names: &[&str]| SavedScreen {
        monitor: monitor.into(), desktop:"0".into(), focused:Some(0), workspace:1, showing:true,
        columns: vec![SavedColumn { active:names.len()-1, width:0.5, pinned:None, tabbed:true,
            tiles:names.iter().map(|exe|SavedTile{hwnd:0,exe:exe.to_string(),class:String::new(),
                title:"private".into(),weight:1.0}).collect() }]
    };
    let mut layout = Session { screens: vec![screen("A",&["editor.exe","notes.exe"]),screen("B",&["notes.exe"])] };
    assert_eq!(recovery_apps(&layout), vec!["editor.exe","notes.exe"]);
    select_apps(&mut layout,&["editor.exe".into()]);
    assert_eq!(layout.screens.len(),1);
    assert_eq!(layout.screens[0].columns[0].active,0);
    assert_eq!(recovery_apps(&layout),vec!["editor.exe"]);
    select_apps(&mut layout,&[]);
    assert!(layout.screens.is_empty());
}
