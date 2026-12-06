//! Precision touchpad fingers, read straight from the hardware (raw input).
//!
//! Windows turns touchpad touches into pointer movement and its own
//! gestures; it doesn't tell other apps about three- and four-finger swipes.
//! So Strider asks for the touchpad's raw HID reports (usage page 0x0D
//! "Digitizer", usage 0x05 "Touch Pad") on its hidden window, reads every
//! finger's position, and hands frames to [`strider_layout::gesture`].
//!
//! The reports are described by the device itself (its "preparsed data"):
//! each finger is a link collection with X, Y, a contact id and a tip
//! switch, and one value says how many fingers are down.

use std::cell::RefCell;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Instant;

use strider_layout::gesture::{Assembler, Contact, Gesture, Recognizer};
use windows::Win32::Devices::HumanInterfaceDevice::{
    HIDP_CAPS, HIDP_VALUE_CAPS, HidP_GetCaps, HidP_GetUsageValue, HidP_GetUsages,
    HidP_GetValueCaps, HidP_Input, PHIDP_PREPARSED_DATA,
};
use windows::Win32::Foundation::{HANDLE, HWND, LPARAM};
use windows::Win32::UI::Input::{
    GetRawInputData, GetRawInputDeviceInfoW, GetRawInputDeviceList, HRAWINPUT, RAWINPUT,
    RAWINPUTDEVICE, RAWINPUTDEVICELIST, RAWINPUTHEADER, RID_DEVICE_INFO, RID_INPUT,
    RIDEV_INPUTSINK, RIDI_DEVICEINFO, RIDI_PREPARSEDDATA, RIM_TYPEHID, RegisterRawInputDevices,
};

const PAGE_GENERIC: u16 = 0x01;
const PAGE_DIGITIZER: u16 = 0x0D;
const USAGE_TOUCHPAD: u16 = 0x05;
const USAGE_X: u16 = 0x30;
const USAGE_Y: u16 = 0x31;
const USAGE_TIP: u16 = 0x42;
const USAGE_CONFIDENCE: u16 = 0x47;
const USAGE_CONTACT_ID: u16 = 0x51;
const USAGE_CONTACT_COUNT: u16 = 0x54;

static ENABLED: AtomicBool = AtomicBool::new(true);

/// Turn gesture recognition on or off (registration stays; reports are
/// just ignored while off).
pub fn set_enabled(on: bool) {
    ENABLED.store(on, Ordering::Relaxed);
}

fn debug() -> bool {
    std::env::var_os("STRIDER_DEBUG_TOUCHPAD").is_some()
}

/// Where one finger's values are in the report.
#[derive(Clone, Copy, Debug)]
struct Finger {
    link: u16,
    x: (i32, i32),
    y: (i32, i32),
    has_id: bool,
}

struct Device {
    preparsed: Vec<u8>,
    fingers: Vec<Finger>,
    count_link: Option<u16>,
    /// The pad reports a confidence bit (palm rejection): once seen,
    /// contacts without it (a resting palm or thumb) are ignored.
    confidence: bool,
}

impl Device {
    fn pp(&self) -> PHIDP_PREPARSED_DATA {
        PHIDP_PREPARSED_DATA(self.preparsed.as_ptr() as isize)
    }
}

struct State {
    devices: HashMap<isize, Option<Device>>,
    assembler: Assembler,
    recognizer: Recognizer,
    start: Instant,
    reports: u64,
    /// Fingers in the last frame (for the debug log).
    last_n: usize,
}

thread_local! {
    static STATE: RefCell<Option<State>> = const { RefCell::new(None) };
}

/// Ask Windows to send touchpad reports to `hwnd` (as `WM_INPUT`), even
/// when another app has focus. Returns false if that failed.
pub fn register(hwnd: HWND) -> bool {
    let dev = RAWINPUTDEVICE {
        usUsagePage: PAGE_DIGITIZER,
        usUsage: USAGE_TOUCHPAD,
        dwFlags: RIDEV_INPUTSINK,
        hwndTarget: hwnd,
    };
    // SAFETY: one well-formed RAWINPUTDEVICE for our own window.
    let ok = unsafe { RegisterRawInputDevices(&[dev], size_of::<RAWINPUTDEVICE>() as u32) }.is_ok();
    if ok {
        STATE.with(|s| {
            *s.borrow_mut() = Some(State {
                devices: HashMap::new(),
                assembler: Assembler::new(),
                recognizer: Recognizer::new(),
                start: Instant::now(),
                reports: 0,
                last_n: 0,
            })
        });
    }
    ok
}

/// Is there a precision touchpad on this PC?
pub fn present() -> bool {
    let mut n = 0u32;
    let size = size_of::<RAWINPUTDEVICELIST>() as u32;
    // SAFETY: first call asks for the count only.
    unsafe { GetRawInputDeviceList(None, &mut n, size) };
    if n == 0 {
        return false;
    }
    let mut list = vec![RAWINPUTDEVICELIST::default(); n as usize];
    // SAFETY: `list` holds `n` entries.
    let got = unsafe { GetRawInputDeviceList(Some(list.as_mut_ptr()), &mut n, size) };
    if got == u32::MAX {
        return false;
    }
    list.iter()
        .take(got as usize)
        .filter(|d| d.dwType == RIM_TYPEHID)
        .any(|d| {
            // SAFETY: RID_DEVICE_INFO is plain data; all-zero is valid.
            let mut info: RID_DEVICE_INFO = unsafe { std::mem::zeroed() };
            info.cbSize = size_of::<RID_DEVICE_INFO>() as u32;
            let mut sz = info.cbSize;
            // SAFETY: `info` is a correctly sized RID_DEVICE_INFO.
            let r = unsafe {
                GetRawInputDeviceInfoW(
                    Some(d.hDevice),
                    RIDI_DEVICEINFO,
                    Some(&mut info as *mut _ as *mut _),
                    &mut sz,
                )
            };
            // SAFETY: for a HID device the `hid` member is the valid one.
            r != u32::MAX
                && unsafe {
                    info.Anonymous.hid.usUsagePage == PAGE_DIGITIZER
                        && info.Anonymous.hid.usUsage == USAGE_TOUCHPAD
                }
        })
}

/// Read a device's report layout once.
fn describe(h: HANDLE) -> Option<Device> {
    let mut size = 0u32;
    // SAFETY: size query only.
    unsafe { GetRawInputDeviceInfoW(Some(h), RIDI_PREPARSEDDATA, None, &mut size) };
    if size == 0 {
        return None;
    }
    let mut preparsed = vec![0u8; size as usize];
    // SAFETY: reads at most `size` bytes into `preparsed`.
    let r = unsafe {
        GetRawInputDeviceInfoW(
            Some(h),
            RIDI_PREPARSEDDATA,
            Some(preparsed.as_mut_ptr() as *mut _),
            &mut size,
        )
    };
    if r == u32::MAX {
        return None;
    }
    let pp = PHIDP_PREPARSED_DATA(preparsed.as_ptr() as isize);
    let mut caps = HIDP_CAPS::default();
    // SAFETY: `pp` points at the preparsed data we just read.
    if unsafe { HidP_GetCaps(pp, &mut caps) }.is_err() {
        return None;
    }
    let mut n = caps.NumberInputValueCaps;
    let mut vcaps = vec![HIDP_VALUE_CAPS::default(); n as usize];
    // SAFETY: `vcaps` holds `n` entries.
    if unsafe { HidP_GetValueCaps(HidP_Input, vcaps.as_mut_ptr(), &mut n, pp) }.is_err() {
        return None;
    }
    let usage = |v: &HIDP_VALUE_CAPS| {
        // SAFETY: the union member read matches IsRange.
        unsafe {
            if v.IsRange {
                v.Anonymous.Range.UsageMin
            } else {
                v.Anonymous.NotRange.Usage
            }
        }
    };
    let mut fingers: Vec<Finger> = Vec::new();
    let mut count_link = None;
    for v in vcaps.iter().take(n as usize) {
        let u = usage(v);
        if v.UsagePage == PAGE_DIGITIZER && u == USAGE_CONTACT_COUNT {
            count_link = Some(v.LinkCollection);
        }
        if v.UsagePage == PAGE_GENERIC && (u == USAGE_X || u == USAGE_Y) {
            let range = (v.LogicalMin, v.LogicalMax.max(v.LogicalMin + 1));
            let at = match fingers.iter().position(|f| f.link == v.LinkCollection) {
                Some(i) => i,
                None => {
                    fingers.push(Finger {
                        link: v.LinkCollection,
                        x: (0, 1),
                        y: (0, 1),
                        has_id: false,
                    });
                    fingers.len() - 1
                }
            };
            if u == USAGE_X {
                fingers[at].x = range;
            } else {
                fingers[at].y = range;
            }
        }
    }
    for v in vcaps.iter().take(n as usize) {
        if v.UsagePage == PAGE_DIGITIZER
            && usage(v) == USAGE_CONTACT_ID
            && let Some(f) = fingers.iter_mut().find(|f| f.link == v.LinkCollection)
        {
            f.has_id = true;
        }
    }
    fingers.sort_by_key(|f| f.link);
    (!fingers.is_empty()).then_some(Device {
        preparsed,
        fingers,
        count_link,
        confidence: false,
    })
}

/// Fingers in one report: (contact count, slots with tip state).
fn read_report(d: &mut Device, report: &mut [u8]) -> (usize, Vec<(Contact, bool)>) {
    let pp = d.pp();
    let mut count = 0u32;
    if let Some(link) = d.count_link {
        // SAFETY: reads one value out of `report` as the device describes it.
        let _ = unsafe {
            HidP_GetUsageValue(
                HidP_Input,
                PAGE_DIGITIZER,
                Some(link),
                USAGE_CONTACT_COUNT,
                &mut count,
                pp,
                report,
            )
        };
    }
    let mut slots = Vec::with_capacity(d.fingers.len());
    for (i, f) in d.fingers.iter().enumerate() {
        let value = |page: u16, usage: u16, report: &[u8]| -> Option<u32> {
            let mut v = 0u32;
            // SAFETY: as above.
            unsafe { HidP_GetUsageValue(HidP_Input, page, Some(f.link), usage, &mut v, pp, report) }
                .is_ok()
                .then_some(v)
        };
        let (Some(x), Some(y)) = (
            value(PAGE_GENERIC, USAGE_X, report),
            value(PAGE_GENERIC, USAGE_Y, report),
        ) else {
            continue;
        };
        let id = if f.has_id {
            value(PAGE_DIGITIZER, USAGE_CONTACT_ID, report).unwrap_or(i as u32)
        } else {
            i as u32
        };
        let mut usages = [0u16; 16];
        let mut len = usages.len() as u32;
        // SAFETY: `usages` holds `len` entries.
        let ok = unsafe {
            HidP_GetUsages(
                HidP_Input,
                PAGE_DIGITIZER,
                Some(f.link),
                usages.as_mut_ptr(),
                &mut len,
                pp,
                report,
            )
        }
        .is_ok();
        // No tip switch described: trust the contact count instead.
        let got = &usages[..(len as usize).min(usages.len())];
        if ok && got.contains(&USAGE_CONFIDENCE) {
            d.confidence = true;
        }
        let tip =
            !ok || (got.contains(&USAGE_TIP) && (!d.confidence || got.contains(&USAGE_CONFIDENCE)));
        let norm = |v: u32, (lo, hi): (i32, i32)| {
            ((v as i32 - lo) as f32 / (hi - lo) as f32).clamp(0.0, 1.0)
        };
        slots.push((
            Contact {
                id,
                x: norm(x, f.x),
                y: norm(y, f.y),
            },
            tip,
        ));
    }
    (count as usize, slots)
}

/// Handle a `WM_INPUT`: returns the gestures it completed (often none).
pub fn on_input(lp: LPARAM) -> Vec<Gesture> {
    if !ENABLED.load(Ordering::Relaxed) {
        return Vec::new();
    }
    let mut size = 0u32;
    let header = size_of::<RAWINPUTHEADER>() as u32;
    let h = HRAWINPUT(lp.0 as *mut _);
    // SAFETY: size query only.
    unsafe { GetRawInputData(h, RID_INPUT, None, &mut size, header) };
    if size == 0 || size > 64 * 1024 {
        return Vec::new();
    }
    let mut buf = vec![0u64; (size as usize).div_ceil(8)]; // 8-byte aligned
    // SAFETY: reads at most `size` bytes into `buf`.
    let got = unsafe {
        GetRawInputData(
            h,
            RID_INPUT,
            Some(buf.as_mut_ptr() as *mut _),
            &mut size,
            header,
        )
    };
    if got == u32::MAX || got < header {
        return Vec::new();
    }
    // SAFETY: `buf` holds a RAWINPUT of `got` bytes, suitably aligned.
    let raw = unsafe { &*(buf.as_ptr() as *const RAWINPUT) };
    if raw.header.dwType != RIM_TYPEHID.0 {
        return Vec::new();
    }
    // SAFETY: the `hid` member is valid for RIM_TYPEHID.
    let (each, count) = unsafe {
        (
            raw.data.hid.dwSizeHid as usize,
            raw.data.hid.dwCount as usize,
        )
    };
    let data_at = std::mem::offset_of!(RAWINPUT, data) + 8; // after dwSizeHid, dwCount
    let total = each * count;
    if each == 0 || data_at + total > got as usize {
        return Vec::new();
    }
    // SAFETY: bounds checked against the bytes Windows wrote.
    let bytes =
        unsafe { std::slice::from_raw_parts((buf.as_ptr() as *const u8).add(data_at), total) };
    let device = raw.header.hDevice;
    STATE.with(|s| {
        let mut s = s.borrow_mut();
        let Some(st) = s.as_mut() else {
            return Vec::new();
        };
        let key = device.0 as isize;
        st.devices.entry(key).or_insert_with(|| {
            let d = describe(device);
            if debug() {
                match &d {
                    Some(d) => eprintln!(
                        "touchpad: device {key:#x}: {} finger slots, contact count: {}",
                        d.fingers.len(),
                        d.count_link.is_some()
                    ),
                    None => eprintln!("touchpad: device {key:#x}: not usable"),
                }
            }
            d
        });
        let t_ms = st.start.elapsed().as_millis() as u64;
        let mut out = Vec::new();
        let State {
            devices,
            assembler,
            recognizer,
            reports,
            last_n,
            ..
        } = st;
        let Some(Some(d)) = devices.get_mut(&key) else {
            return out;
        };
        for chunk in bytes.chunks_exact(each) {
            let mut report = chunk.to_vec();
            let (count, slots) = read_report(d, &mut report);
            *reports += 1;
            if let Some(frame) = assembler.push(count, &slots, t_ms) {
                if debug() && frame.contacts.len() != *last_n {
                    *last_n = frame.contacts.len();
                    eprintln!("touchpad: {} finger(s) at {t_ms} ms", *last_n);
                }
                out.extend(recognizer.frame(&frame));
            }
        }
        if debug() {
            for g in &out {
                if !matches!(g, Gesture::Pan { .. }) {
                    eprintln!("touchpad: {g:?} (report {reports})");
                }
            }
        }
        out
    })
}
