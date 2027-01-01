//! Saved settings and hotkey combos (DESIGN.md 2.2, M5).
//!
//! The settings app owns `%APPDATA%\Strider\settings.json`; this module is
//! the shape of that file (camelCase JSON, so React can use it as-is) plus
//! conversion into the core's runtime [`Options`].

use std::collections::BTreeMap;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use strider_platform::host::Mods;

use crate::anim::AnimMode;
use crate::wm::{Action, Options};
use strider_layout::layout::Align;

/// Everything the settings window can change.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    /// DIPs between windows.
    pub inner_gap: i32,
    /// DIPs at the screen edges.
    pub outer_gap: i32,
    /// "edge", "center", or "overflow" (centre only strips wider than the
    /// screen).
    pub align: String,
    /// Animation length; 0 = off.
    pub anim_ms: u32,
    /// "async" or "defer".
    pub anim_mode: String,
    pub wide_presets: bool,
    /// Action id (e.g. "focus-left") -> combo (e.g. "Ctrl+Alt+Left").
    /// Empty means "use the defaults".
    pub hotkeys: BTreeMap<String, String>,
    /// A second combo for an action, same shape as `hotkeys`.
    pub extra_hotkeys: BTreeMap<String, String>,
    /// Space kept free at the edges of every display.
    pub reserved_edges: ReservedEdges,
    /// Resting the mouse on a tiled window focuses it.
    pub focus_follows_mouse: bool,
    /// Moving focus with the keyboard brings the mouse pointer along.
    pub mouse_follows_focus: bool,
    /// Width presets in percent, cycled by "cycle width" (editable).
    pub width_presets: Vec<u32>,
    /// Coloured ring around the focused window.
    pub focus_border: bool,
    /// "#RRGGBB".
    pub border_color: String,
    /// Ring thickness in DIPs.
    pub border_width: i32,
    /// A soft glow around the ring.
    pub border_glow: bool,
    /// Thin outline around the tiled windows that don't have focus.
    pub outline_others: bool,
    /// "#RRGGBB".
    pub outline_color: String,
    /// Darken every window except the focused one.
    pub dim_inactive: bool,
    /// How dark, in percent (0–90).
    pub dim_amount: u32,
    /// Show the strip indicator (scroller) at the bottom when moving around.
    pub indicator: bool,
    /// Per-app rules.
    pub rules: Vec<Rule>,
    pub auto_meetings: bool,
    pub preview_reconnect: bool,
    /// Local, opt-in mappings. Neither trigger starts applications.
    pub app_workspaces: BTreeMap<String, String>,
    pub display_workspaces: BTreeMap<String, String>,
    /// Monitor device names Strider leaves alone (e.g. a presentation screen).
    pub disabled_displays: Vec<String>,
    /// Restoring a saved layout minimizes the windows that aren't in it.
    pub layout_hides_others: bool,
    /// Bring column order and stacks back after a restart.
    pub restore_session: bool,
    /// Strip indicator look (all in DIPs, colours "#RRGGBB").
    pub indicator_style: IndicatorStyle,
    /// Windows keep the height they opened with, aligned to the top.
    pub keep_original_height: bool,
    /// Ctrl+Alt + mouse wheel / two-finger swipe pans the strip.
    pub scroll_pan: bool,
    /// Three- and four-finger touchpad swipes (precision touchpads).
    pub gestures: bool,
    /// CapsLock + one key runs Strider actions (two-key shortcuts).
    pub caps_layer: bool,
    /// Zone layout used when zones are turned on (Ctrl+Alt+Z), e.g.
    /// "priority", "columns-3", "grid-2x2", "main-side", "rows-2".
    pub zone_layout: String,
    /// Hold Shift while dragging to see and pick zones (FancyZones'
    /// default). Off: the picker shows on every drag in zone mode.
    pub zone_snap_shift: bool,
    /// Format version of this file. Missing (0) or 1 = before the dot
    /// island: the old block sizes don't suit dots, so they're reset once.
    #[serde(default)]
    pub settings_version: u32,
    /// "Start with Windows" has been turned on once by default (first run).
    /// After that it is entirely the user's choice.
    #[serde(default)]
    pub autostart_initialized: bool,
    /// The first-run tour in settings has been seen (or skipped).
    #[serde(default)]
    pub tour_done: bool,
    /// How Strider's own windows look: "system", "light" or "dark".
    pub theme: String,
    /// Names for numbered workspaces, e.g. "1" -> "Build".
    pub workspace_names: BTreeMap<String, String>,
    /// Settings use the Windows accent colour instead of the theme's own.
    pub use_system_accent: bool,
    /// The one-time "hold CapsLock to see every shortcut" tip was shown.
    #[serde(default)]
    pub hint_shown: bool,
    /// Other window managers the user has already been told about.
    #[serde(default)]
    pub conflicts_told: Vec<String>,
}

/// Current settings format (see `settings_version`).
pub(crate) const SETTINGS_VERSION: u32 = 4;

/// Space kept free at each screen edge, in DIPs (for bars and widgets that
/// don't reserve their own).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct ReservedEdges {
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
    pub left: i32,
}

/// User-tunable look of the strip indicator (the dot island). All DIPs.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct IndicatorStyle {
    /// Width of a plain dot.
    pub min_width: i32,
    /// Width of the focused dot (it stretches into a pill).
    pub full_width: i32,
    /// Dot height.
    pub height: i32,
    /// Space between dots.
    pub spacing: i32,
    pub block_radius: i32,
    pub background_radius: i32,
    pub background_color: String,
    pub block_color: String,
}

impl Default for IndicatorStyle {
    fn default() -> Self {
        Self {
            min_width: 8,
            full_width: 26,
            height: 8,
            spacing: 6,
            block_radius: 4,
            background_radius: 14,
            background_color: "#1C1C1E".into(),
            block_color: "#5C5C60".into(),
        }
    }
}

impl IndicatorStyle {
    pub fn clamped(mut self) -> Self {
        self.min_width = self.min_width.clamp(4, 40);
        self.full_width = self.full_width.clamp(self.min_width, 120);
        self.height = self.height.clamp(4, 30);
        self.spacing = self.spacing.clamp(0, 30);
        self.block_radius = self.block_radius.clamp(0, 30);
        self.background_radius = self.background_radius.clamp(0, 40);
        self.background_color =
            format!("#{:06X}", parse_color_or(&self.background_color, 0x1C1C1E));
        self.block_color = format!("#{:06X}", parse_color_or(&self.block_color, 0x5C5C60));
        self
    }
}

/// "#RRGGBB" -> 0xRRGGBB, or `fallback` if unreadable.
pub(crate) fn parse_color_or(s: &str, fallback: u32) -> u32 {
    u32::from_str_radix(s.trim().trim_start_matches('#'), 16)
        .ok()
        .filter(|v| *v <= 0xFFFFFF)
        .unwrap_or(fallback)
}

/// A per-app rule ("choose apps that should always float, or give an app a
/// fixed spot on the strip").
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rule {
    #[serde(default)]
    pub title_contains: String,
    #[serde(default)]
    pub display: String,
    /// Executable name, e.g. "Spotify.exe" (case doesn't matter).
    pub app: String,
    /// "float" | "tile" | "width" | "slot" | "pin-left" | "pin-right".
    pub action: String,
    /// Percent for "width"; 1-based position for "slot".
    pub value: Option<i32>,
}

impl Rule {
    pub fn matches(&self, exe: &str) -> bool {
        self.app.trim().eq_ignore_ascii_case(exe)
    }
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            inner_gap: 8,
            outer_gap: 8,
            align: "edge".into(),
            anim_ms: 180,
            anim_mode: "async".into(),
            wide_presets: false,
            hotkeys: BTreeMap::new(),
            extra_hotkeys: BTreeMap::new(),
            reserved_edges: ReservedEdges::default(),
            focus_follows_mouse: false,
            mouse_follows_focus: false,
            width_presets: vec![25, 33, 50, 66, 75],
            focus_border: true,
            border_color: "#2B8CFF".into(),
            border_width: 3,
            border_glow: false,
            outline_others: false,
            outline_color: "#5C5C60".into(),
            dim_inactive: false,
            dim_amount: 30,
            indicator: true,
            rules: Vec::new(),
            auto_meetings: false,
            preview_reconnect: false,
            app_workspaces: BTreeMap::new(),
            display_workspaces: BTreeMap::new(),
            disabled_displays: Vec::new(),
            layout_hides_others: false,
            restore_session: true,
            indicator_style: IndicatorStyle::default(),
            keep_original_height: false,
            scroll_pan: true,
            gestures: true,
            caps_layer: true,
            zone_layout: "priority".into(),
            zone_snap_shift: true,
            settings_version: SETTINGS_VERSION,
            autostart_initialized: false,
            tour_done: false,
            theme: "system".into(),
            workspace_names: BTreeMap::new(),
            use_system_accent: false,
            hint_shown: false,
            conflicts_told: Vec::new(),
        }
    }
}

/// 33 % and 66 % mean exactly 1/3 and 2/3, so three thirds tile perfectly.
pub(crate) fn percent_to_fraction(p: u32) -> f32 {
    match p {
        33 => 1.0 / 3.0,
        66 | 67 => 2.0 / 3.0,
        p => p as f32 / 100.0,
    }
}

/// "#RRGGBB" -> 0xRRGGBB (Strider blue if unreadable).
pub(crate) fn parse_color(s: &str) -> u32 {
    u32::from_str_radix(s.trim().trim_start_matches('#'), 16)
        .ok()
        .filter(|v| *v <= 0xFFFFFF)
        .unwrap_or(0x2B8CFF)
}

impl Settings {
    /// `%APPDATA%\Strider\settings.json`.
    pub fn path() -> PathBuf {
        if let Some(home) = std::env::var_os("STRIDER_HOME") {
            return PathBuf::from(home).join("settings.json");
        }
        let base = std::env::var_os("APPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("."));
        base.join("Strider").join("settings.json")
    }

    /// Read the file; any problem (missing, half-written, old format)
    /// falls back to defaults for the missing parts.
    pub fn load() -> Settings {
        std::fs::read_to_string(Self::path())
            .ok()
            .map(|s| Self::from_json(&s))
            .unwrap_or_default()
            .clamped()
    }

    /// Parse a settings file, upgrading older formats. Unreadable JSON gives
    /// the defaults (the file is rewritten on the next save).
    pub fn from_json(text: &str) -> Settings {
        serde_json::from_str::<Settings>(text).unwrap_or_default().upgraded()
    }

    /// Bring settings written by an older version up to date.
    pub fn upgraded(mut self) -> Settings {
        let s = &mut self;
        if s.settings_version < SETTINGS_VERSION {
            // Block sizes from the old pill indicator would make giant,
            // touching dots: start the island from its own defaults.
            if s.settings_version < 2 {
                s.indicator_style = IndicatorStyle::default();
            }
            // 1.1 brings its own light and dark themes. The accent switch was
            // on by default before, so it says nothing about what you chose.
            if s.settings_version < 3 {
                s.use_system_accent = false;
            }
            // The border used to start out amber. Strider is blue.
            if s.border_color.eq_ignore_ascii_case("#F59E0B") {
                s.border_color = Settings::default().border_color;
            }
            s.settings_version = SETTINGS_VERSION;
        }
        self
    }

    /// Write atomically: temp file, then rename (DESIGN.md 9).
    pub fn save(&self) -> std::io::Result<()> {
        let path = Self::path();
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir)?;
        }
        let tmp = path.with_extension("json.tmp");
        let text = serde_json::to_string_pretty(self).map_err(std::io::Error::other)?;
        std::fs::write(&tmp, text)?;
        std::fs::rename(tmp, path)
    }

    /// Keep values in sane ranges whatever the file says.
    pub fn clamped(mut self) -> Settings {
        self.inner_gap = self.inner_gap.clamp(0, 200);
        self.outer_gap = self.outer_gap.clamp(0, 200);
        self.anim_ms = self.anim_ms.min(2000);
        if !matches!(self.align.as_str(), "center" | "overflow") {
            self.align = "edge".into();
        }
        if !matches!(self.theme.as_str(), "light" | "dark") {
            self.theme = "system".into();
        }
        self.workspace_names = std::mem::take(&mut self.workspace_names)
            .into_iter()
            .filter(|(k, _)| matches!(k.as_bytes(), [b'1'..=b'9']))
            .map(|(k, v)| (k, v.trim().chars().filter(|c| !c.is_control()).take(24).collect::<String>()))
            .filter(|(_, v)| !v.is_empty())
            .collect();
        if self.anim_mode != "defer" {
            self.anim_mode = "async".into();
        }
        self.width_presets.retain(|p| (5..=300).contains(p));
        self.width_presets.sort_unstable();
        self.width_presets.dedup();
        if self.width_presets.is_empty() {
            self.width_presets = vec![25, 33, 50, 66, 75];
        }
        let r = &mut self.reserved_edges;
        for edge in [&mut r.top, &mut r.right, &mut r.bottom, &mut r.left] {
            *edge = (*edge).clamp(0, 600);
        }
        self.extra_hotkeys.retain(|id, combo| {
            Action::from_id(id).is_some() && Combo::parse(combo).is_ok()
        });
        self.border_width = self.border_width.clamp(1, 12);
        self.dim_amount = self.dim_amount.min(90);
        self.border_color = format!("#{:06X}", parse_color(&self.border_color));
        self.outline_color = format!("#{:06X}", parse_color_or(&self.outline_color, 0x5C5C60));
        self.conflicts_told.truncate(16);
        self.rules.retain(|r| !r.app.trim().is_empty() && r.title_contains.len() <= 512 && r.display.len() <= 256);
        for rule in &mut self.rules { rule.title_contains = rule.title_contains.trim().to_string(); }
        self.app_workspaces = self.app_workspaces.into_iter()
            .map(|(k,v)| (k.trim().to_ascii_lowercase(), v.trim().to_owned()))
            .filter(|(k,v)| k.ends_with(".exe") && k.len() <= 255 &&
                !k.contains(['/', '\\', ':']) && !v.is_empty() && v.chars().count() <= 40)
            .take(64).collect();
        self.display_workspaces.retain(|k,v| !k.is_empty() && k.len() <= 2048
            && !v.is_empty() && v.chars().count() <= 40);
        self.indicator_style = self.indicator_style.clamped();
        if strider_layout::zones::ZoneTemplate::from_id(&self.zone_layout).is_none() {
            self.zone_layout = "priority".into();
        }
        self
    }

    /// Apply onto runtime options (keeps CLI-only fields like `only_exe`).
    pub fn apply_to(&self, opts: &mut Options) {
        opts.inner_gap = self.inner_gap;
        opts.outer_gap = self.outer_gap;
        opts.align = match self.align.as_str() {
            "center" => Align::Center,
            "overflow" => Align::Overflow,
            _ => Align::Edge,
        };
        opts.reserve = strider_layout::geom::Insets {
            left: self.reserved_edges.left,
            top: self.reserved_edges.top,
            right: self.reserved_edges.right,
            bottom: self.reserved_edges.bottom,
        };
        opts.focus_follows_mouse = self.focus_follows_mouse;
        opts.mouse_follows_focus = self.mouse_follows_focus;
        opts.extra_hotkeys = Action::ALL
            .iter()
            .filter_map(|a| Some((*a, Combo::parse(self.extra_hotkeys.get(a.id())?).ok()?)))
            .collect();
        opts.anim_ms = self.anim_ms;
        opts.anim_mode = if self.anim_mode == "defer" {
            AnimMode::Defer
        } else {
            AnimMode::Async
        };
        opts.wide_presets = self.wide_presets;
        let mut presets: Vec<f32> = self
            .width_presets
            .iter()
            .map(|p| percent_to_fraction(*p))
            .collect();
        if self.wide_presets {
            for w in [1.5, 2.0] {
                if !presets.iter().any(|p| (p - w).abs() < 0.01) {
                    presets.push(w);
                }
            }
        }
        opts.presets = presets;
        opts.focus_border = self.focus_border;
        opts.border_color = parse_color(&self.border_color);
        opts.border_width = self.border_width;
        opts.border_glow = self.border_glow;
        opts.outline_others = self.outline_others;
        opts.outline_color = parse_color_or(&self.outline_color, 0x5C5C60);
        opts.dim_inactive = self.dim_inactive;
        opts.dim_alpha = (self.dim_amount.min(90) * 255 / 100) as u8;
        opts.indicator = self.indicator;
        opts.rules = self.rules.clone();
        opts.preview_reconnect = self.preview_reconnect;
        opts.app_workspaces = self.app_workspaces.clone();
        opts.display_workspaces = self.display_workspaces.clone();
        opts.disabled_displays = self.disabled_displays.clone();
        opts.restore_session = self.restore_session;
        opts.layout_hides_others = self.layout_hides_others;
        opts.workspace_names = self.workspace_names.clone();
        opts.indicator_style = self.indicator_style.clone().clamped();
        opts.keep_height = self.keep_original_height;
        opts.scroll_pan = self.scroll_pan;
        opts.gestures = self.gestures;
        strider_platform::touchpad::set_enabled(self.gestures);
        opts.caps_layer = self.caps_layer;
        strider_platform::input::set_caps_layer(self.caps_layer);
        opts.zone_template = strider_layout::zones::ZoneTemplate::from_id(&self.zone_layout)
            .unwrap_or(strider_layout::zones::ZoneTemplate::Priority);
        opts.zone_snap_shift = self.zone_snap_shift;
        strider_platform::input::set_scroll_enabled(self.scroll_pan);
        opts.hotkeys = if self.hotkeys.is_empty() {
            None
        } else {
            Some(
                Action::ALL
                    .iter()
                    .map(|a| {
                        let combo = self.hotkeys.get(a.id()).and_then(|s| Combo::parse(s).ok());
                        (*a, combo.unwrap_or_else(|| a.default_combo()))
                    })
                    .collect(),
            )
        };
    }
}

/// A hotkey: modifiers plus one key.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Combo {
    pub mods: Mods,
    pub vk: u32,
}

/// Keys the settings app offers, with their Windows virtual-key codes.
pub fn key_names() -> Vec<(String, u32)> {
    let mut keys: Vec<(String, u32)> = Vec::new();
    for (name, vk) in [
        ("Left", 0x25),
        ("Right", 0x27),
        ("Up", 0x26),
        ("Down", 0x28),
    ] {
        keys.push((name.into(), vk));
    }
    for (name, vk) in [
        ("Home", 0x24),
        ("End", 0x23),
        ("PageUp", 0x21),
        ("PageDown", 0x22),
    ] {
        keys.push((name.into(), vk));
    }
    // Punctuation used by the ChainYourMac-style defaults (US layout keys).
    for (name, vk) in [
        ("[", 0xDB),
        ("]", 0xDD),
        ("=", 0xBB),
        ("-", 0xBD),
        ("Space", 0x20),
        // PaperWM-style presets use comma and period.
        (",", 0xBC),
        (".", 0xBE),
        ("/", 0xBF),
    ] {
        keys.push((name.into(), vk));
    }
    for c in b'A'..=b'Z' {
        keys.push(((c as char).to_string(), c as u32));
    }
    for c in b'0'..=b'9' {
        keys.push(((c as char).to_string(), c as u32));
    }
    for n in 1..=12u32 {
        keys.push((format!("F{n}"), 0x6F + n));
    }
    keys
}

impl Combo {
    /// Parse `"Ctrl+Win+Alt+Left"`. Needs at least one modifier, so a plain
    /// key can never be stolen from every app.
    pub fn parse(s: &str) -> Result<Combo, String> {
        let mut mods = Mods::default();
        let parts: Vec<&str> = s
            .split('+')
            .map(str::trim)
            .filter(|p| !p.is_empty())
            .collect();
        let (key, modifiers) = parts.split_last().ok_or("empty hotkey")?;
        for m in modifiers {
            match m.to_ascii_lowercase().as_str() {
                "ctrl" | "control" => mods.ctrl = true,
                "win" | "windows" | "super" => mods.win = true,
                "alt" => mods.alt = true,
                "shift" => mods.shift = true,
                other => return Err(format!("unknown modifier \"{other}\"")),
            }
        }
        if !(mods.ctrl || mods.win || mods.alt) {
            return Err("a hotkey needs Ctrl, Win or Alt".into());
        }
        let vk = key_names()
            .into_iter()
            .find(|(name, _)| name.eq_ignore_ascii_case(key))
            .map(|(_, vk)| vk)
            .ok_or(format!("unknown key \"{key}\""))?;
        Ok(Combo { mods, vk })
    }

    pub fn key_name(&self) -> String {
        key_names()
            .into_iter()
            .find(|(_, vk)| *vk == self.vk)
            .map(|(n, _)| n)
            .unwrap_or_else(|| format!("0x{:02X}", self.vk))
    }

    /// The canonical text form, e.g. `Ctrl+Win+Alt+Left`.
    pub fn name(&self) -> String {
        crate::wm::combo_name(self.mods, &self.key_name())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn combos_round_trip() {
        for s in [
            "Ctrl+Win+Alt+Left",
            "Win+Alt+Shift+P",
            "Alt+F4",
            "Ctrl+Alt+9",
        ] {
            assert_eq!(Combo::parse(s).unwrap().name(), s);
        }
        // Any order and case parse to the canonical form.
        assert_eq!(Combo::parse("alt + win + w").unwrap().name(), "Win+Alt+W");
    }

    #[test]
    fn bad_combos_are_rejected() {
        assert!(Combo::parse("").is_err());
        assert!(Combo::parse("Q").is_err(), "no modifier");
        assert!(
            Combo::parse("Shift+Q").is_err(),
            "Shift alone is not enough"
        );
        assert!(Combo::parse("Win+Banana").is_err());
        assert!(Combo::parse("Hyper+Q").is_err());
    }

    #[test]
    fn settings_json_is_camel_case_and_tolerant() {
        let s = Settings::default();
        let json = serde_json::to_string(&s).unwrap();
        assert!(json.contains("\"innerGap\":8") && json.contains("\"animMs\":180"));
        // Missing fields fall back to defaults; silly values are clamped.
        let partial: Settings =
            serde_json::from_str(r#"{"innerGap": 999, "align": "sideways"}"#).unwrap();
        let p = partial.clamped();
        assert_eq!(
            (p.inner_gap, p.outer_gap, p.align.as_str()),
            (200, 8, "edge")
        );
    }

    #[test]
    fn new_layout_and_focus_settings_reach_the_window_manager() {
        let json = r#"{"align": "overflow", "focusFollowsMouse": true, "mouseFollowsFocus": true,
            "reservedEdges": {"top": 32, "left": -4, "right": 99999},
            "extraHotkeys": {"quit": "Win+Alt+Q", "nope": "Win+Alt+X", "fill": "banana"}}"#;
        let s = Settings::from_json(json).clamped();
        let e = s.reserved_edges;
        assert_eq!((e.top, e.right, e.bottom, e.left), (32, 600, 0, 0));
        assert_eq!(s.extra_hotkeys.len(), 1, "unknown actions and keys are dropped");
        let mut o = Options::default();
        s.apply_to(&mut o);
        assert_eq!(o.align, Align::Overflow);
        assert!(o.focus_follows_mouse && o.mouse_follows_focus);
        assert_eq!(o.reserve.top, 32);
        assert_eq!(o.extra_hotkeys[0].0, Action::Quit);
        assert_eq!(Settings::from_json(&serde_json::to_string(&s).unwrap()), s);
    }

    #[test]
    fn settings_from_version_1_0_keep_working_and_change_nothing() {
        let s = Settings::from_json(r#"{"settingsVersion": 2, "align": "center", "outerGap": 3}"#);
        assert_eq!((s.align.as_str(), s.outer_gap), ("center", 3));
        assert!(s.extra_hotkeys.is_empty() && !s.focus_follows_mouse && !s.mouse_follows_focus);
        assert_eq!(s.reserved_edges, ReservedEdges::default());
    }

    #[test]
    fn punctuation_keys_parse() {
        for s in [
            "Ctrl+Alt+]",
            "Ctrl+Alt+Shift+]",
            "Ctrl+Alt+[",
            "Ctrl+Alt+=",
            "Ctrl+Alt+-",
        ] {
            assert_eq!(Combo::parse(s).unwrap().name(), s);
        }
    }

    #[test]
    fn presets_colours_and_rules_are_cleaned() {
        let s = Settings {
            width_presets: vec![75, 25, 25, 1000, 0],
            border_color: "nonsense".into(),
            dim_amount: 500,
            border_width: 99,
            rules: vec![Rule {
                title_contains: String::new(), display: String::new(),
                app: " ".into(),
                action: "float".into(),
                value: None,
            }],
            ..Default::default()
        }
        .clamped();
        assert_eq!(s.width_presets, vec![25, 75]);
        assert_eq!(s.border_color, "#2B8CFF");
        assert_eq!(s.dim_amount, 90);
        assert_eq!(s.border_width, 12);
        assert!(s.rules.is_empty());
        assert_eq!(percent_to_fraction(33), 1.0 / 3.0);
        assert_eq!(parse_color("#3366ff"), 0x3366FF);
    }

    #[test]
    fn the_old_amber_border_turns_blue_once() {
        let old = |v: u32, c: &str| Settings::from_json(&format!(r#"{{"settingsVersion":{v},"borderColor":"{c}","useSystemAccent":true}}"#));
        assert_eq!(old(3, "#f59e0b").border_color, "#2B8CFF");
        assert_eq!(old(1, "#F59E0B").border_color, "#2B8CFF");
        assert_eq!(old(3, "#AA3366").border_color, "#AA3366", "a colour you chose stays");
        assert_eq!(old(4, "#F59E0B").border_color, "#F59E0B", "choosing amber later is respected");
        assert!(old(3, "#F59E0B").use_system_accent && !old(2, "#F59E0B").use_system_accent);
    }

    #[test]
    fn rules_match_exe_names_case_insensitively() {
        let r = Rule {
            title_contains: String::new(), display: String::new(),
            app: "Spotify.exe".into(),
            action: "float".into(),
            value: None,
        };
        assert!(r.matches("spotify.EXE"));
        assert!(!r.matches("Code.exe"));
    }

    #[test]
    fn settings_apply_to_options() {
        let mut s = Settings {
            align: "center".into(),
            anim_ms: 0,
            ..Default::default()
        };
        s.hotkeys.insert("quit".into(), "Ctrl+Alt+Q".into());
        let mut o = Options::default();
        s.apply_to(&mut o);
        assert_eq!(o.align, Align::Center);
        assert_eq!(o.anim_ms, 0);
        let hk = o.hotkeys.unwrap();
        assert_eq!(hk.len(), Action::ALL.len(), "every action gets a combo");
        let quit = hk.iter().find(|(a, _)| *a == Action::Quit).unwrap().1;
        assert_eq!(quit.name(), "Ctrl+Alt+Q");
    }

    #[test]
    fn old_files_get_island_defaults_once_and_keep_everything_else() {
        let old = r#"{"innerGap": 12, "indicatorStyle": {"minWidth": 12, "fullWidth": 30, "height": 16, "spacing": 0}}"#;
        let s = Settings::from_json(old);
        assert_eq!(s.inner_gap, 12);
        assert_eq!(s.indicator_style, IndicatorStyle::default());
        assert_eq!(s.settings_version, SETTINGS_VERSION);
        assert!(!s.autostart_initialized);
        // A current file keeps the user's island style.
        let mut mine = Settings::default();
        mine.indicator_style.spacing = 10;
        let again = Settings::from_json(&serde_json::to_string(&mine).unwrap_or_default());
        assert_eq!(again.indicator_style.spacing, 10);
    }

    #[test]
    fn broken_or_hostile_json_falls_back_to_safe_defaults() {
        for bad in [
            "",
            "{",
            "null",
            "[1,2]",
            r#"{"innerGap": "wide"}"#,
            r#"{"animMs": -5}"#,
        ] {
            let s = Settings::from_json(bad).clamped();
            assert_eq!(s.width_presets, vec![25, 33, 50, 66, 75], "input {bad:?}");
        }
        let huge = r#"{"innerGap": 99999, "dimAmount": 4000000000, "borderWidth": -3, "widthPresets": [0, 9999], "indicatorStyle": {"height": 999, "minWidth": -1}}"#;
        let s = Settings::from_json(huge).clamped();
        assert_eq!(s.inner_gap, 200);
        assert_eq!(s.dim_amount, 90);
        assert_eq!(s.border_width, 1);
        assert_eq!(s.width_presets, vec![25, 33, 50, 66, 75]);
    }

    #[test]
    fn files_from_1_0_keep_choices_and_start_with_the_new_theme() {
        let old = r##"{"settingsVersion":2,"useSystemAccent":true,"innerGap":5,
            "indicatorStyle":{"minWidth":12}}"##;
        let s = Settings::from_json(old).clamped();
        assert_eq!((s.inner_gap, s.indicator_style.min_width), (5, 12));
        assert_eq!((s.use_system_accent, s.theme.as_str()), (false, "system"));
        // Turning it back on afterwards sticks.
        let text = serde_json::to_string(&Settings { use_system_accent: true, ..s }).unwrap();
        assert!(Settings::from_json(&text).use_system_accent);
    }

    #[test]
    fn workspace_names_and_themes_are_cleaned_up() {
        let s = Settings::from_json(
            r#"{"settingsVersion":3,"theme":"pink","workspaceNames":{"1":" Build\n","0":"x","10":"y","3":"  "}}"#,
        )
        .clamped();
        assert_eq!(s.theme, "system");
        assert_eq!(s.workspace_names.into_iter().collect::<Vec<_>>(), vec![("1".into(), "Build".into())]);
    }
}
