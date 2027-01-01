//! `strider-probe`: milestone M0 (DESIGN.md 11).
//!
//! It answers "can we see everything?" before Strider moves a single window:
//!
//! ```text
//! strider-probe list [--all]    windows Strider would tile/float, with reasons
//! strider-probe watch [--location]   live window events (Ctrl+C to stop)
//! strider-probe monitors        monitors, work areas and DPI
//! ```

use strider_layout::classify::Verdict;
use strider_platform::events::{self, WinEventKind};
use strider_platform::window::{self, WindowInfo};
use strider_platform::{Rect, dpi, monitor, testing};

const HELP: &str = "\
strider-probe: see what Strider sees (milestone M0)

USAGE:
    strider-probe list [--all]        Windows Strider would tile or float, with reasons.
                                      --all also shows ignored windows.
    strider-probe watch [--location]  Print window events live. Ctrl+C to stop.
                                      --location adds move/resize events (noisy).
    strider-probe monitors            Monitors, work areas and DPI.
    strider-probe desktop <command>   Run a command on its own invisible desktop.
    strider-probe screen <command>    The same, but on screen for up to 50 s, so real keys work.
                                      Refuses unless the PC has been idle for 3 minutes.
    strider-probe press <codes>       Hold the first keys and tap the last (hex key codes).
    strider-probe mouse <x> <y>       Move the mouse pointer.
    strider-probe focus | idle        Title of the window in use; seconds since the last input.
    strider-probe freeze <class>      Hang the thread that owns a window of this class.
";

fn main() {
    // Physical pixels everywhere, same as Strider itself (DESIGN.md 4.1).
    dpi::set_per_monitor_v2();

    let args: Vec<String> = std::env::args().skip(1).collect();
    let flag = |f: &str| args.iter().any(|a| a == f);
    match args.first().map(String::as_str) {
        None | Some("list") => list(flag("--all")),
        Some("watch") => watch(flag("--location")),
        Some("monitors") => monitors(),
        Some("desktop") if args.len() > 1 => {
            match strider_platform::process::run_on_private_desktop(&args[1..], 70_000, false) {
                Ok(code) => std::process::exit(code as i32),
                Err(e) => {
                    eprintln!("{e}");
                    std::process::exit(1);
                }
            }
        }
        Some("screen") if args.len() > 1 => {
            let idle = testing::idle_seconds();
            if idle < 180 {
                eprintln!("someone used this PC {idle} s ago, so the screen was left alone");
                std::process::exit(3);
            }
            match strider_platform::process::run_on_private_desktop(&args[1..], 50_000, true) {
                Ok(code) => std::process::exit(code as i32),
                Err(e) => fail(&e),
            }
        }
        Some("focus") => println!("{}", window::foreground().map(window::title).unwrap_or_default()),
        Some("idle") => println!("{}", testing::idle_seconds()),
        Some("press") => {
            let keys: Option<Vec<u16>> = args[1..].iter().map(|k| u16::from_str_radix(k, 16).ok()).collect();
            done(keys.ok_or("key codes are hexadecimal".to_string()).and_then(|k| testing::press(&k)));
        }
        Some("mouse") => match (args.get(1).map(|v| v.parse()), args.get(2).map(|v| v.parse())) {
            (Some(Ok(x)), Some(Ok(y))) => done(testing::move_mouse(x, y)),
            _ => fail("mouse needs x and y"),
        },
        Some("freeze") if args.len() == 2 => done(testing::freeze(&args[1])),
        Some("-h" | "--help" | "help") => print!("{HELP}"),
        Some(other) => {
            eprintln!("unknown command: {other}\n\n{HELP}");
            std::process::exit(2);
        }
    }
}

fn fail(why: &str) -> ! {
    eprintln!("{why}");
    std::process::exit(1)
}

fn done(result: Result<(), String>) {
    if let Err(e) = result {
        fail(&e)
    }
}

fn truncate(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        s.to_string()
    } else {
        let cut: String = s.chars().take(max - 1).collect();
        format!("{cut}…")
    }
}

fn fmt_rect(r: Option<Rect>) -> String {
    match r {
        Some(r) => format!("{},{} {}x{}", r.x, r.y, r.w, r.h),
        None => "-".into(),
    }
}

fn list(all: bool) {
    let infos: Vec<WindowInfo> = window::top_level_windows()
        .into_iter()
        .map(WindowInfo::read)
        .collect();
    let (mut tile, mut float, mut ignored) = (0, 0, 0);

    println!(
        "{:<7} {:<10} {:<22} {:<28} {:<36} {:>4} {:<14} {:<22} REASON",
        "VERDICT", "HWND", "EXE", "CLASS", "TITLE", "DPI", "INSETS l,t,r,b", "VISIBLE FRAME"
    );
    for w in &infos {
        let verdict = w.verdict();
        match verdict {
            Verdict::Tile => tile += 1,
            Verdict::Float(_) => float += 1,
            Verdict::Ignore(_) => ignored += 1,
        }
        if !all && matches!(verdict, Verdict::Ignore(_)) {
            continue;
        }
        let insets = w
            .frame_insets()
            .map(|i| format!("{},{},{},{}", i.left, i.top, i.right, i.bottom))
            .unwrap_or_else(|| "-".into());
        let mut reason = verdict.reason().to_string();
        if w.elevated == Some(true) && !reason.contains("elevated") {
            reason.push_str(" [elevated]");
        }
        println!(
            "{:<7} {:<10} {:<22} {:<28} {:<36} {:>4} {:<14} {:<22} {}",
            verdict.label(),
            format!("{:#x}", w.id.0),
            truncate(w.exe_name(), 22),
            truncate(&w.class, 28),
            truncate(&w.title, 36),
            w.dpi,
            insets,
            fmt_rect(w.frame),
            reason.trim(),
        );
    }
    println!(
        "\n{} windows: {tile} tile, {float} float, {ignored} ignored{}",
        infos.len(),
        if all {
            ""
        } else {
            " (use --all to show ignored)"
        }
    );
}

fn watch(location: bool) {
    println!("Watching window events. Ctrl+C to stop.\n");
    println!(
        "{:>10}  {:<11} {:<10} {:<20} {:<26} TITLE",
        "TIME ms", "EVENT", "HWND", "EXE", "CLASS"
    );
    let _hooks = events::install_hooks(location, |ev| {
        // Reading full info for a destroyed window is pointless: it's gone.
        let (exe, class, title, note) = if ev.kind == WinEventKind::Destroy {
            (String::new(), String::new(), String::new(), String::new())
        } else {
            let w = WindowInfo::read(ev.win);
            let note = match ev.kind {
                // The moments Strider would decide to adopt a window.
                WinEventKind::Show | WinEventKind::Uncloaked | WinEventKind::MinimizeEnd => {
                    let v = w.verdict();
                    format!("  => {} {}", v.label(), v.reason())
                }
                WinEventKind::MoveSizeEnd | WinEventKind::LocationChange => {
                    format!("  @ {}", fmt_rect(w.frame))
                }
                _ => String::new(),
            };
            (w.exe_name().to_string(), w.class, w.title, note)
        };
        println!(
            "{:>10}  {:<11} {:<10} {:<20} {:<26} {}{}",
            ev.time_ms,
            ev.kind.name(),
            format!("{:#x}", ev.win.0),
            truncate(&exe, 20),
            truncate(&class, 26),
            truncate(&title, 40),
            note,
        );
    });
    events::run_message_loop();
}

fn monitors() {
    for (i, m) in monitor::monitors().iter().enumerate() {
        println!(
            "#{i}{}  screen {}  work area {}  {} DPI ({}%)",
            if m.primary { " (primary)" } else { "" },
            fmt_rect(Some(m.rect)),
            fmt_rect(Some(m.work_area)),
            m.dpi,
            m.scale_percent(),
        );
    }
}
