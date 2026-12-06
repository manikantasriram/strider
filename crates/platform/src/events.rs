//! WinEvent hooks and the message loop (DESIGN.md 3.1, 3.3).
//!
//! Out-of-context hooks deliver callbacks on the thread that installed them,
//! and only while that thread pumps messages. So: install hooks, then call
//! [`run_message_loop`] on the same thread.

use std::cell::{Cell, RefCell};
use std::collections::VecDeque;

use windows::Win32::Foundation::HWND;
use windows::Win32::UI::Accessibility::{HWINEVENTHOOK, SetWinEventHook, UnhookWinEvent};
use windows::Win32::UI::WindowsAndMessaging::{
    CHILDID_SELF, DispatchMessageW, EVENT_OBJECT_CLOAKED, EVENT_OBJECT_DESTROY, EVENT_OBJECT_HIDE,
    EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_NAMECHANGE, EVENT_OBJECT_SHOW,
    EVENT_OBJECT_UNCLOAKED, EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_MINIMIZEEND,
    EVENT_SYSTEM_MINIMIZESTART, EVENT_SYSTEM_MOVESIZEEND, EVENT_SYSTEM_MOVESIZESTART, GA_ROOT,
    GetAncestor, GetMessageW, MSG, OBJID_WINDOW, TranslateMessage, WINEVENT_OUTOFCONTEXT,
    WINEVENT_SKIPOWNPROCESS,
};

use crate::WinId;
use crate::window::win_id;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WinEventKind {
    Show,
    Hide,
    Destroy,
    Cloaked,
    Uncloaked,
    Foreground,
    MinimizeStart,
    MinimizeEnd,
    MoveSizeStart,
    MoveSizeEnd,
    LocationChange,
    NameChange,
}

impl WinEventKind {
    fn from_raw(event: u32) -> Option<Self> {
        Some(match event {
            EVENT_OBJECT_SHOW => Self::Show,
            EVENT_OBJECT_HIDE => Self::Hide,
            EVENT_OBJECT_DESTROY => Self::Destroy,
            EVENT_OBJECT_CLOAKED => Self::Cloaked,
            EVENT_OBJECT_UNCLOAKED => Self::Uncloaked,
            EVENT_SYSTEM_FOREGROUND => Self::Foreground,
            EVENT_SYSTEM_MINIMIZESTART => Self::MinimizeStart,
            EVENT_SYSTEM_MINIMIZEEND => Self::MinimizeEnd,
            EVENT_SYSTEM_MOVESIZESTART => Self::MoveSizeStart,
            EVENT_SYSTEM_MOVESIZEEND => Self::MoveSizeEnd,
            EVENT_OBJECT_LOCATIONCHANGE => Self::LocationChange,
            EVENT_OBJECT_NAMECHANGE => Self::NameChange,
            _ => return None,
        })
    }

    pub fn name(&self) -> &'static str {
        match self {
            Self::Show => "show",
            Self::Hide => "hide",
            Self::Destroy => "destroy",
            Self::Cloaked => "cloaked",
            Self::Uncloaked => "uncloaked",
            Self::Foreground => "foreground",
            Self::MinimizeStart => "minimize",
            Self::MinimizeEnd => "restore",
            Self::MoveSizeStart => "drag-start",
            Self::MoveSizeEnd => "drag-end",
            Self::LocationChange => "location",
            Self::NameChange => "title",
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct WinEvent {
    pub kind: WinEventKind,
    pub win: WinId,
    /// Milliseconds since boot, from the event itself.
    pub time_ms: u32,
}

type Sink = Box<dyn FnMut(WinEvent)>;

thread_local! {
    static SINK: RefCell<Option<Sink>> = RefCell::new(None);
    static QUEUE: RefCell<VecDeque<WinEvent>> = const { RefCell::new(VecDeque::new()) };
    static DRAINING: Cell<bool> = const { Cell::new(false) };
}

/// Called by Windows for every hooked event.
///
/// The sink may call Win32 functions that wait on other processes. While
/// waiting, Windows can deliver the *next* event into this same callback
/// (re-entrancy). So we queue events and let only the outermost call drain
/// the queue, instead of calling the sink twice at once.
unsafe extern "system" fn on_event(
    _hook: HWINEVENTHOOK,
    event: u32,
    hwnd: HWND,
    id_object: i32,
    id_child: i32,
    _thread: u32,
    time_ms: u32,
) {
    // Only whole windows, not carets, scrollbars or other child objects.
    if hwnd.is_invalid() || id_object != OBJID_WINDOW.0 || id_child != CHILDID_SELF as i32 {
        return;
    }
    let Some(kind) = WinEventKind::from_raw(event) else {
        return;
    };
    // Only top-level windows. Modern apps (WinUI, Electron) fire show/hide
    // for many child windows inside them. A destroyed window has no
    // ancestor any more, so let destroy through and check it against our own
    // list instead.
    if kind != WinEventKind::Destroy && !is_top_level(hwnd) {
        return;
    }
    QUEUE.with(|q| {
        q.borrow_mut().push_back(WinEvent {
            kind,
            win: win_id(hwnd),
            time_ms,
        })
    });

    if DRAINING.with(|d| d.replace(true)) {
        return; // an outer call is already draining
    }
    loop {
        let next = QUEUE.with(|q| q.borrow_mut().pop_front());
        let Some(ev) = next else { break };
        SINK.with(|s| {
            if let Some(sink) = s.borrow_mut().as_mut() {
                sink(ev);
            }
        });
    }
    DRAINING.with(|d| d.set(false));
}

fn is_top_level(hwnd: HWND) -> bool {
    // SAFETY: read-only query; a stale handle just returns null.
    let root = unsafe { GetAncestor(hwnd, GA_ROOT) };
    root == hwnd
}

/// Installed hooks. Dropping this removes them.
pub struct Hooks(Vec<HWINEVENTHOOK>);

impl Drop for Hooks {
    fn drop(&mut self) {
        for h in &self.0 {
            // SAFETY: each handle came from SetWinEventHook and is unhooked once.
            let _ = unsafe { UnhookWinEvent(*h) };
        }
        SINK.with(|s| *s.borrow_mut() = None);
    }
}

/// Install the hooks from DESIGN.md 3.3 on the current thread.
///
/// One narrow hook per event instead of one big range, so we don't get
/// flooded by unrelated events. `location` adds `EVENT_OBJECT_LOCATIONCHANGE`,
/// which fires on every pixel of a drag.
pub fn install_hooks(location: bool, sink: impl FnMut(WinEvent) + 'static) -> Hooks {
    SINK.with(|s| *s.borrow_mut() = Some(Box::new(sink)));
    let mut events = vec![
        EVENT_OBJECT_SHOW,
        EVENT_OBJECT_HIDE,
        EVENT_OBJECT_DESTROY,
        EVENT_OBJECT_CLOAKED,
        EVENT_OBJECT_UNCLOAKED,
        EVENT_SYSTEM_FOREGROUND,
        EVENT_SYSTEM_MINIMIZESTART,
        EVENT_SYSTEM_MINIMIZEEND,
        EVENT_SYSTEM_MOVESIZESTART,
        EVENT_SYSTEM_MOVESIZEEND,
        EVENT_OBJECT_NAMECHANGE,
    ];
    if location {
        events.push(EVENT_OBJECT_LOCATIONCHANGE);
    }
    let hooks = events
        .into_iter()
        .filter_map(|ev| {
            // Our own windows are skipped, except for focus: when the settings
            // window (same process) comes to the front, the core must know a
            // window it doesn't manage has focus, so the focus border goes.
            let flags = if ev == EVENT_SYSTEM_FOREGROUND {
                WINEVENT_OUTOFCONTEXT
            } else {
                WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS
            };
            // SAFETY: `on_event` matches WINEVENTPROC and lives for the whole program.
            let h = unsafe { SetWinEventHook(ev, ev, None, Some(on_event), 0, 0, flags) };
            (!h.is_invalid()).then_some(h)
        })
        .collect();
    Hooks(hooks)
}

/// Pump messages until `WM_QUIT`. Hook callbacks run from inside this loop.
pub fn run_message_loop() {
    let mut msg = MSG::default();
    // SAFETY: standard Win32 message loop on the current thread.
    unsafe {
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }
}
