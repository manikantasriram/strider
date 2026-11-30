//! Should a window tile, float, or be left alone? (DESIGN.md 7.1, 7.2)
//!
//! The platform crate gathers [`WindowFacts`] from Win32; this module makes
//! the decision. Keeping the decision pure means every rule is unit-tested,
//! and `strider-probe list` can print the reason for each verdict.

/// Shell and system windows that are never managed.
const SHELL_CLASSES: &[&str] = &[
    "Progman",
    "WorkerW",
    "Shell_TrayWnd",
    "Shell_SecondaryTrayWnd",
    "Windows.UI.Core.CoreWindow", // as a top-level: Start, Search, Action Center
    "XamlExplorerHostIslandWindow", // Win11 Alt-Tab, Snap Layouts flyouts
    "TopLevelWindowForOverflowXamlIsland", // tray overflow
    "NotifyIconOverflowWindow",
];

/// Raw facts about a top-level window, gathered by `strider-platform`.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct WindowFacts {
    pub class: String,
    pub title: String,
    pub visible: bool,
    pub minimized: bool,
    /// DWM is hiding it (other virtual desktop, suspended UWP, shell surface).
    pub cloaked: bool,
    pub own_process: bool,
    pub width: i32,
    pub height: i32,
    // Window styles (GWL_STYLE)
    pub caption: bool,     // WS_CAPTION
    pub thick_frame: bool, // WS_THICKFRAME: user can resize it
    pub popup: bool,       // WS_POPUP
    // Extended styles (GWL_EXSTYLE)
    pub tool_window: bool,     // WS_EX_TOOLWINDOW
    pub app_window: bool,      // WS_EX_APPWINDOW: forces a taskbar button
    pub no_activate: bool,     // WS_EX_NOACTIVATE
    pub topmost: bool,         // WS_EX_TOPMOST
    pub dlg_modal_frame: bool, // WS_EX_DLGMODALFRAME
    /// `None` = no owner. `Some(visible)` = owned by a window that is (not) visible.
    pub owner_visible: Option<bool>,
    /// `Some(true)` elevated, `Some(false)` not, `None` couldn't tell
    /// (usually means it is elevated and we were denied).
    pub elevated: Option<bool>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Verdict {
    /// Goes into the strip.
    Tile,
    /// Managed but keeps its own position, on top of the strip.
    Float(&'static str),
    /// Not a real app window, or not one we may touch right now.
    Ignore(&'static str),
}

impl Verdict {
    pub fn label(&self) -> &'static str {
        match self {
            Verdict::Tile => "TILE",
            Verdict::Float(_) => "float",
            Verdict::Ignore(_) => "-",
        }
    }

    pub fn reason(&self) -> &'static str {
        match self {
            Verdict::Tile => "",
            Verdict::Float(r) | Verdict::Ignore(r) => r,
        }
    }
}

pub fn classify(f: &WindowFacts) -> Verdict {
    // 1. Not an app window at all, or not one we can see.
    if f.own_process {
        return Verdict::Ignore("our own window");
    }
    if !f.visible {
        return Verdict::Ignore("not visible");
    }
    if f.cloaked {
        return Verdict::Ignore("cloaked (other desktop or suspended)");
    }
    if f.width <= 0 || f.height <= 0 {
        return Verdict::Ignore("zero size");
    }
    if SHELL_CLASSES.contains(&f.class.as_str()) {
        return Verdict::Ignore("shell window");
    }
    if f.tool_window && !f.app_window {
        return Verdict::Ignore("tool window");
    }
    if f.no_activate {
        return Verdict::Ignore("never takes focus");
    }
    // Frameless, captionless popups with a title (splash screens, launchers)
    // float. Custom-frame apps (Spotify, Discord, Steam...) are often WS_POPUP
    // but still resizable, so they fall through and tile.
    let frameless_popup = f.popup && !f.caption && !f.thick_frame;
    if frameless_popup && !f.title.is_empty() && !f.minimized {
        return Verdict::Float("popup without caption or frame");
    }
    let looks_like_app = f.caption || (f.thick_frame && !f.title.is_empty()) || f.app_window;
    if !looks_like_app {
        return Verdict::Ignore("no caption, frame or title");
    }
    if f.minimized {
        return Verdict::Ignore("minimized (adopted when restored)");
    }

    // 2. A real window, but it shouldn't go into the strip.
    if f.owner_visible == Some(true) {
        return Verdict::Float("owned by another window (dialog)");
    }
    if f.class == "#32770" || f.dlg_modal_frame {
        return Verdict::Float("dialog");
    }
    if !f.thick_frame {
        return Verdict::Float("not resizable");
    }
    if f.topmost {
        return Verdict::Float("always on top");
    }
    match f.elevated {
        Some(true) => return Verdict::Float("elevated (Windows blocks moving it)"),
        None => return Verdict::Float("probably elevated (access denied)"),
        Some(false) => {}
    }

    Verdict::Tile
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A typical resizable app window, like Notepad.
    fn app() -> WindowFacts {
        WindowFacts {
            class: "Notepad".into(),
            title: "Untitled - Notepad".into(),
            visible: true,
            width: 800,
            height: 600,
            caption: true,
            thick_frame: true,
            elevated: Some(false),
            ..Default::default()
        }
    }

    #[test]
    fn normal_app_tiles() {
        assert_eq!(classify(&app()), Verdict::Tile);
    }

    #[test]
    fn custom_frame_popup_app_still_tiles() {
        let f = WindowFacts {
            caption: false,
            popup: true,
            ..app()
        };
        assert_eq!(classify(&f), Verdict::Tile);
    }

    #[test]
    fn hidden_cloaked_and_own_windows_are_ignored() {
        for f in [
            WindowFacts {
                visible: false,
                ..app()
            },
            WindowFacts {
                cloaked: true,
                ..app()
            },
            WindowFacts {
                own_process: true,
                ..app()
            },
            WindowFacts { width: 0, ..app() },
        ] {
            assert!(matches!(classify(&f), Verdict::Ignore(_)), "{f:?}");
        }
    }

    #[test]
    fn shell_and_tool_windows_are_ignored() {
        let taskbar = WindowFacts {
            class: "Shell_TrayWnd".into(),
            ..app()
        };
        assert!(matches!(classify(&taskbar), Verdict::Ignore(_)));
        let tool = WindowFacts {
            tool_window: true,
            ..app()
        };
        assert!(matches!(classify(&tool), Verdict::Ignore(_)));
        let tool_with_taskbar_button = WindowFacts {
            tool_window: true,
            app_window: true,
            ..app()
        };
        assert_eq!(classify(&tool_with_taskbar_button), Verdict::Tile);
    }

    #[test]
    fn dialogs_float() {
        let owned = WindowFacts {
            owner_visible: Some(true),
            ..app()
        };
        assert!(matches!(classify(&owned), Verdict::Float(_)));
        let classic = WindowFacts {
            class: "#32770".into(),
            ..app()
        };
        assert!(matches!(classify(&classic), Verdict::Float(_)));
        // Owner exists but is hidden (common for app main windows): tiles.
        let hidden_owner = WindowFacts {
            owner_visible: Some(false),
            ..app()
        };
        assert_eq!(classify(&hidden_owner), Verdict::Tile);
    }

    #[test]
    fn fixed_size_topmost_and_elevated_float() {
        for f in [
            WindowFacts {
                thick_frame: false,
                ..app()
            },
            WindowFacts {
                topmost: true,
                ..app()
            },
            WindowFacts {
                elevated: Some(true),
                ..app()
            },
            WindowFacts {
                elevated: None,
                ..app()
            },
        ] {
            assert!(matches!(classify(&f), Verdict::Float(_)), "{f:?}");
        }
    }

    #[test]
    fn frameless_popup_floats() {
        let f = WindowFacts {
            caption: false,
            thick_frame: false,
            popup: true,
            ..app()
        };
        assert!(matches!(classify(&f), Verdict::Float(_)));
    }
}
