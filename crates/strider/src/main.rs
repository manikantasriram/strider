//! `strider`: run the window manager from a terminal (milestone M1).

use strider_core::{Align, AnimMode, Options};

const HELP: &str = "\
strider: scrolling strip window manager (M1: one monitor, terminal only)

USAGE:
    strider [OPTIONS]

OPTIONS:
    --gap <dip>          Gap between windows (default 8; 0 for none)
    --outer <dip>        Gap at the screen edges (default: same as --gap)
    --align edge|center|overflow
                         Where the focused window goes (default edge; overflow
                         centres it only when the strip is wider than the screen)
    --only <exe>         Only manage this app, e.g. --only strider-testwin.exe
                         (repeat for more). Safe way to try Strider out.
    --wide               Add 150 % and 200 % (wider than the screen) to the width cycle.
    --anim-ms <ms>       Animation length (default 180; 0 = instant, no animation)
    --anim-mode async|defer
                         How frames move windows: one at a time without waiting
                         (async, default) or all together in one batch (defer).
    --keep-height        Windows keep the height they opened with (top-aligned).
    --verbose            Log every window move and animation frame timings.
    --rescue             Just bring back windows stranded off-screen, then exit.
    -h, --help           Show this help.

Quit with Ctrl+Alt+Shift+Q or Ctrl+C: every window goes back where it was.
";

fn parse() -> Result<Option<Options>, String> {
    let mut opts = Options::default();
    let mut outer: Option<i32> = None;
    let mut args = std::env::args().skip(1);
    let num = |v: Option<String>, name: &str| -> Result<i32, String> {
        v.ok_or(format!("{name} needs a number"))?
            .parse::<i32>()
            .ok()
            .filter(|n| (0..=200).contains(n))
            .ok_or(format!("{name} must be a number from 0 to 200"))
    };
    while let Some(a) = args.next() {
        match a.as_str() {
            "--gap" => opts.inner_gap = num(args.next(), "--gap")?,
            "--outer" => outer = Some(num(args.next(), "--outer")?),
            "--align" => {
                opts.align = match args.next().as_deref() {
                    Some("edge") => Align::Edge,
                    Some("center") => Align::Center,
                    Some("overflow") => Align::Overflow,
                    _ => return Err("--align must be edge, center or overflow".into()),
                }
            }
            "--only" => opts
                .only_exe
                .push(args.next().ok_or("--only needs an exe name")?),
            "--wide" => opts.wide_presets = true,
            "--anim-ms" => {
                opts.anim_ms = args
                    .next()
                    .and_then(|v| v.parse::<u32>().ok())
                    .filter(|n| *n <= 2000)
                    .ok_or("--anim-ms must be a number from 0 to 2000")?
            }
            "--anim-mode" => {
                opts.anim_mode = match args.next().as_deref() {
                    Some("async") => AnimMode::Async,
                    Some("defer") => AnimMode::Defer,
                    _ => return Err("--anim-mode must be async or defer".into()),
                }
            }
            "--verbose" => opts.verbose = true,
            "--keep-height" => opts.keep_height = true,
            "--rescue" => {
                let n = strider_core::rescue_offscreen(true);
                println!("Brought back {n} window(s).");
                return Ok(None);
            }
            "-h" | "--help" => {
                print!("{HELP}");
                return Ok(None);
            }
            other => return Err(format!("unknown option: {other}")),
        }
    }
    opts.outer_gap = outer.unwrap_or(opts.inner_gap);
    Ok(Some(opts))
}

fn main() {
    let opts = match parse() {
        Ok(Some(o)) => o,
        Ok(None) => return,
        Err(e) => {
            eprintln!("{e}\n\n{HELP}");
            std::process::exit(2);
        }
    };
    if let Err(e) = strider_core::run(opts) {
        eprintln!("strider: {e}");
        std::process::exit(1);
    }
}
