//! Strider's hidden window (DESIGN.md 3.1).
//!
//! An invisible top-level tool window owned by the core thread. It receives
//! hotkeys (`WM_HOTKEY`), timers (`WM_TIMER`) and our own quit request.
//! Later milestones add the broadcasts a message-only window can't get
//! (display, work-area and power changes, Explorer restarts).

use std::cell::RefCell;
use std::ffi::c_void;
use std::rc::Rc;

use windows::Win32::Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::RemoteDesktop::{
    NOTIFY_FOR_THIS_SESSION, WTSRegisterSessionNotification,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    HOT_KEY_MODIFIERS, MOD_ALT, MOD_CONTROL, MOD_NOREPEAT, MOD_SHIFT, MOD_WIN, RegisterHotKey,
    UnregisterHotKey,
};
use windows::Win32::UI::WindowsAndMessaging::RegisterWindowMessageW;
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, KillTimer, PostMessageW, PostQuitMessage, RegisterClassW,
    SetTimer, WM_APP, WM_HOTKEY, WM_TIMER, WNDCLASSW, WS_EX_TOOLWINDOW, WS_POPUP,
};
use windows::core::w;

/// Our private "please shut down" message, posted by [`QuitHandle`].
const WM_APP_QUIT: u32 = WM_APP + 1;
/// One animation frame, posted by the animator thread.
pub(crate) const WM_APP_FRAME: u32 = WM_APP + 2;
/// "Commands are waiting in the channel", posted by the settings app.
const WM_APP_WAKE: u32 = WM_APP + 3;
/// Ctrl+Alt + wheel, posted by the input thread (wparam = signed units).
pub(crate) const WM_APP_SCROLL: u32 = WM_APP + 4;
/// Ctrl+Alt went down alone (wParam 1) or the hold ended (0).
pub(crate) const WM_APP_MODS: u32 = WM_APP + 5;
/// CapsLock + a key (wParam = the virtual key), posted by the input thread.
pub(crate) const WM_APP_LAYER: u32 = WM_APP + 6;

#[derive(Clone, Copy, Debug)]
pub enum HostMsg {
    Hotkey(i32),
    Timer(usize),
    Frame,
    Wake,
    /// Pan the strip by this many wheel units (120 = one notch).
    Scroll(i32),
    /// Ctrl+Alt held on their own (true) or the hold ended (false).
    Mods(bool),
    /// A three- or four-finger touchpad swipe (see `touchpad`).
    Gesture(strider_layout::gesture::Gesture),
    /// CapsLock + this virtual key (the two-key Strider layer).
    Layer(u32),
    /// This window flashed for attention (its taskbar button lit up).
    Attention(crate::WinId),
    QuitRequested,
    /// The user clicked or dragged on one of our overlays.
    Overlay(crate::overlay::OverlayEvent),
    /// Display layout, work area, power or session changed (see `SystemChange`).
    System(SystemChange),
}

/// Broadcasts the hidden top-level window receives (DESIGN.md 8.8).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SystemChange {
    /// Monitor added/removed, resolution or scale changed.
    Displays,
    /// Taskbar moved/resized: work areas changed.
    WorkArea,
    /// Explorer restarted (taskbar recreated).
    ExplorerRestarted,
    Suspending,
    Resumed,
    SessionLocked,
    SessionUnlocked,
}

static TASKBAR_CREATED: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);
/// The "SHELLHOOK" message: Windows tells us when a window flashes for
/// attention (HSHELL_FLASH), as it tells the taskbar.
static SHELLHOOK: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);

/// Map system broadcasts to [`SystemChange`] (DESIGN.md 8.8). Numbers are
/// the documented values from winuser.h / pbt.h / wtsapi32.h.
fn system_change(msg: u32, wp: WPARAM) -> Option<HostMsg> {
    const WM_DISPLAYCHANGE: u32 = 0x007E;
    const WM_SETTINGCHANGE: u32 = 0x001A;
    const SPI_SETWORKAREA: usize = 0x002F;
    const WM_POWERBROADCAST: u32 = 0x0218;
    const PBT_APMSUSPEND: usize = 0x4;
    const PBT_APMRESUMESUSPEND: usize = 0x7;
    const PBT_APMRESUMEAUTOMATIC: usize = 0x12;
    const WM_WTSSESSION_CHANGE: u32 = 0x02B1;
    const WTS_SESSION_LOCK: usize = 0x7;
    const WTS_SESSION_UNLOCK: usize = 0x8;
    let change = match msg {
        WM_DISPLAYCHANGE => SystemChange::Displays,
        WM_SETTINGCHANGE if wp.0 == SPI_SETWORKAREA => SystemChange::WorkArea,
        WM_POWERBROADCAST if wp.0 == PBT_APMSUSPEND => SystemChange::Suspending,
        WM_POWERBROADCAST if wp.0 == PBT_APMRESUMEAUTOMATIC || wp.0 == PBT_APMRESUMESUSPEND => {
            SystemChange::Resumed
        }
        WM_WTSSESSION_CHANGE if wp.0 == WTS_SESSION_LOCK => SystemChange::SessionLocked,
        WM_WTSSESSION_CHANGE if wp.0 == WTS_SESSION_UNLOCK => SystemChange::SessionUnlocked,
        m if m != 0 && m == TASKBAR_CREATED.load(std::sync::atomic::Ordering::Relaxed) => {
            SystemChange::ExplorerRestarted
        }
        _ => return None,
    };
    Some(HostMsg::System(change))
}

/// Send a message to the core's handler from other modules on this thread
/// (overlay clicks).
pub(crate) fn dispatch(m: HostMsg) {
    let h = HANDLER.with(|h| h.borrow().clone());
    if let Some(h) = h {
        h(m);
    }
}

/// Where the animator thread sends frames (our hidden window, as a number
/// so it can cross threads).
#[derive(Clone, Copy, Debug)]
pub struct FrameTarget(pub(crate) isize);

type Handler = Rc<dyn Fn(HostMsg)>;

thread_local! {
    static HANDLER: RefCell<Option<Handler>> = const { RefCell::new(None) };
}

unsafe extern "system" fn wndproc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    const WM_INPUT: u32 = 0x00FF;
    if msg == WM_INPUT {
        for g in crate::touchpad::on_input(lp) {
            dispatch(HostMsg::Gesture(g));
        }
        // SAFETY: Windows asks that WM_INPUT also reach DefWindowProc.
        return unsafe { DefWindowProcW(hwnd, msg, wp, lp) };
    }
    let m = match msg {
        WM_HOTKEY => Some(HostMsg::Hotkey(wp.0 as i32)),
        WM_TIMER => Some(HostMsg::Timer(wp.0)),
        WM_APP_QUIT => Some(HostMsg::QuitRequested),
        WM_APP_FRAME => Some(HostMsg::Frame),
        WM_APP_WAKE => Some(HostMsg::Wake),
        WM_APP_SCROLL => Some(HostMsg::Scroll(wp.0 as isize as i32)),
        WM_APP_MODS => Some(HostMsg::Mods(wp.0 != 0)),
        WM_APP_LAYER => Some(HostMsg::Layer(wp.0 as u32)),
        // HSHELL_FLASH (HSHELL_REDRAW | HSHELL_HIGHBIT): lParam is the window.
        m if m != 0
            && m == SHELLHOOK.load(std::sync::atomic::Ordering::Relaxed)
            && wp.0 == 0x8006 =>
        {
            Some(HostMsg::Attention(crate::WinId(lp.0)))
        }
        _ => None,
    };
    let m = m.or_else(|| system_change(msg, wp));
    if let Some(m) = m {
        // Clone the Rc out first so no RefCell borrow is held while the
        // handler runs (it may cause more messages to arrive here).
        let h = HANDLER.with(|h| h.borrow().clone());
        if let Some(h) = h {
            h(m);
        }
        return LRESULT(0);
    }
    // SAFETY: default handling for every other message.
    unsafe { DefWindowProcW(hwnd, msg, wp, lp) }
}

/// Modifier keys for a hotkey.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Mods {
    pub win: bool,
    pub alt: bool,
    pub ctrl: bool,
    pub shift: bool,
}

impl Mods {
    fn to_win32(self) -> HOT_KEY_MODIFIERS {
        let mut m = MOD_NOREPEAT; // holding the key down doesn't repeat the action
        if self.win {
            m |= MOD_WIN;
        }
        if self.alt {
            m |= MOD_ALT;
        }
        if self.ctrl {
            m |= MOD_CONTROL;
        }
        if self.shift {
            m |= MOD_SHIFT;
        }
        m
    }
}

/// The hidden window. Lives on, and must be used from, the thread that made it.
pub struct Host {
    hwnd: HWND,
}

impl Host {
    /// Create the window. `handler` runs on this thread for every hotkey,
    /// timer and quit request, from inside the message loop.
    pub fn create(handler: impl Fn(HostMsg) + 'static) -> windows::core::Result<Host> {
        HANDLER.with(|h| *h.borrow_mut() = Some(Rc::new(handler)));
        // SAFETY: standard window-class registration and creation. The class
        // name and title are static wide strings from `w!`.
        unsafe {
            let module = GetModuleHandleW(None)?;
            let instance = HINSTANCE(module.0);
            let class = w!("StriderHost");
            let wc = WNDCLASSW {
                hCursor: crate::arrow_cursor(),
                lpfnWndProc: Some(wndproc),
                hInstance: instance,
                lpszClassName: class,
                ..Default::default()
            };
            RegisterClassW(&wc); // fails harmlessly if already registered
            let hwnd = CreateWindowExW(
                WS_EX_TOOLWINDOW, // never on the taskbar or in Alt-Tab
                class,
                w!("Strider"),
                WS_POPUP,
                0,
                0,
                0,
                0,
                None,
                None,
                Some(instance),
                None,
            )?;
            // Explorer broadcasts this when the taskbar is (re)created.
            // Attention flashes, like the taskbar gets them.
            if windows::Win32::UI::WindowsAndMessaging::RegisterShellHookWindow(hwnd).as_bool() {
                let sh = RegisterWindowMessageW(w!("SHELLHOOK"));
                SHELLHOOK.store(sh, std::sync::atomic::Ordering::Relaxed);
            }
            let msg = RegisterWindowMessageW(w!("TaskbarCreated"));
            TASKBAR_CREATED.store(msg, std::sync::atomic::Ordering::Relaxed);
            // Lock/unlock notifications (WM_WTSSESSION_CHANGE).
            let _ = WTSRegisterSessionNotification(hwnd, NOTIFY_FOR_THIS_SESSION);
            // Touchpad finger reports for 3/4-finger swipes.
            crate::touchpad::register(hwnd);
            Ok(Host { hwnd })
        }
    }

    /// Register a global hotkey. Returns false if Windows or another app
    /// already owns the combination (DESIGN.md 6.1).
    pub fn register_hotkey(&self, id: i32, mods: Mods, vk: u32) -> bool {
        // SAFETY: plain registration on our own window.
        unsafe { RegisterHotKey(Some(self.hwnd), id, mods.to_win32(), vk) }.is_ok()
    }

    pub fn unregister_hotkey(&self, id: i32) {
        // SAFETY: plain call on our own window; harmless if `id` isn't registered.
        let _ = unsafe { UnregisterHotKey(Some(self.hwnd), id) };
    }

    /// Start (or restart) a timer; the handler gets `Timer(id)` until killed.
    pub fn set_timer(&self, id: usize, ms: u32) {
        // SAFETY: timer on our own window, no callback.
        unsafe { SetTimer(Some(self.hwnd), id, ms, None) };
    }

    pub fn kill_timer(&self, id: usize) {
        // SAFETY: as above.
        let _ = unsafe { KillTimer(Some(self.hwnd), id) };
    }

    /// Where the animator thread should post frames.
    pub fn frame_target(&self) -> FrameTarget {
        FrameTarget(self.hwnd.0 as isize)
    }

    /// A handle other threads can use to ask us to shut down.
    pub fn quit_handle(&self) -> QuitHandle {
        QuitHandle(self.hwnd.0 as isize)
    }
}

/// Lets any thread (e.g. the Ctrl+C handler) request a clean shutdown.
#[derive(Clone, Copy, Debug)]
pub struct QuitHandle(isize);

impl QuitHandle {
    /// Tell the core thread that commands are waiting in its channel.
    pub fn wake(&self) {
        // SAFETY: as in `post`.
        let _ = unsafe {
            PostMessageW(
                Some(HWND(self.0 as *mut c_void)),
                WM_APP_WAKE,
                WPARAM(0),
                LPARAM(0),
            )
        };
    }

    pub fn post(&self) {
        // SAFETY: PostMessage is thread-safe and fails harmlessly if the
        // window is already gone.
        let _ = unsafe {
            PostMessageW(
                Some(HWND(self.0 as *mut c_void)),
                WM_APP_QUIT,
                WPARAM(0),
                LPARAM(0),
            )
        };
    }
}

/// End the message loop on the current thread.
pub fn post_quit() {
    // SAFETY: affects only this thread's message queue.
    unsafe { PostQuitMessage(0) };
}
