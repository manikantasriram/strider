//! Animation maths and frame statistics (DESIGN.md 5.1–5.3, M4 spike).
//!
//! Animations are **time-based**: each frame computes where a window should
//! be *now* from the elapsed time, so a late frame jumps ahead instead of
//! making the whole animation slower.

use std::time::{Duration, Instant};

use strider_layout::geom::{Insets, Rect};
use strider_layout::model::WinId;

/// How animation frames move windows (the M4 spike compares the two).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AnimMode {
    /// One `SetWindowPos(SWP_ASYNCWINDOWPOS)` per window: never blocks on an app.
    Async,
    /// One `DeferWindowPos` batch per frame: windows move together.
    Defer,
}

/// Fast start with a long, soft landing (exponential ease-out, scaled so it
/// lands exactly on 1). Feels like a spring without the overshoot, and a
/// retarget mid-flight continues at speed instead of restarting slowly.
pub(crate) fn ease_out_expo(t: f32) -> f32 {
    let t = t.clamp(0.0, 1.0);
    if t >= 1.0 {
        return 1.0;
    }
    const K: f32 = 7.0;
    (1.0 - (-K * t).exp()) / (1.0 - (-K).exp())
}

pub(crate) fn lerp(a: i32, b: i32, e: f32) -> i32 {
    a + ((b - a) as f32 * e).round() as i32
}

/// One window sliding from `from` to `to` (virtual, unclipped rects).
#[derive(Clone, Copy, Debug)]
pub(crate) struct WinAnim {
    pub win: WinId,
    pub from: Rect,
    pub to: Rect,
    /// Where it really ends up (its visible target, or its parking spot).
    pub end: Rect,
    /// Invisible borders, read once at the start instead of every frame.
    pub insets: Insets,
    /// Size held during the slide: the larger of the two, so a growing
    /// window grows first and a shrinking one shrinks last (rule 1).
    pub size: (i32, i32),
}

impl WinAnim {
    pub(crate) fn new(win: WinId, from: Rect, to: Rect, end: Rect, insets: Insets) -> Self {
        let size = (from.w.max(to.w), from.h.max(to.h));
        Self {
            win,
            from,
            to,
            end,
            insets,
            size,
        }
    }

    /// Top-left of the raw window rect at eased progress `e`.
    pub(crate) fn raw_pos(&self, e: f32) -> (i32, i32) {
        (
            lerp(self.from.x, self.to.x, e) - self.insets.left,
            lerp(self.from.y, self.to.y, e) - self.insets.top,
        )
    }

    /// True if the window needs resizing before it starts sliding.
    pub(crate) fn grows(&self) -> bool {
        self.size != (self.from.w, self.from.h)
    }
}

/// Frame timing for one animation, for the spike numbers.
#[derive(Default)]
pub(crate) struct Stats {
    ticks: Vec<Instant>,
    move_time: Vec<Duration>,
    windows: usize,
}

impl Stats {
    pub(crate) fn start(windows: usize) -> Self {
        Self {
            windows,
            ..Default::default()
        }
    }

    pub(crate) fn frame(&mut self, at: Instant, spent_moving: Duration) {
        self.ticks.push(at);
        self.move_time.push(spent_moving);
    }

    /// e.g. `11 frames for 3 windows · interval median 16.6 ms, max 33.4 ms ·
    /// 1 late (>1.5× median) · moving: avg 0.31 ms, max 0.90 ms`.
    pub(crate) fn summary(&self) -> String {
        let mut iv: Vec<f64> = self
            .ticks
            .windows(2)
            .map(|w| (w[1] - w[0]).as_secs_f64() * 1000.0)
            .collect();
        let moving: Vec<f64> = self
            .move_time
            .iter()
            .map(|d| d.as_secs_f64() * 1000.0)
            .collect();
        if iv.is_empty() {
            return format!("{} frame(s) for {} windows", self.ticks.len(), self.windows);
        }
        iv.sort_by(|a, b| a.total_cmp(b));
        let median = iv[iv.len() / 2];
        let max = *iv.last().unwrap();
        let late = iv.iter().filter(|v| **v > median * 1.5).count();
        let avg_move = moving.iter().sum::<f64>() / moving.len() as f64;
        let max_move = moving.iter().cloned().fold(0.0, f64::max);
        format!(
            "{} frames for {} windows · interval median {median:.1} ms, max {max:.1} ms · {late} late (>1.5× median) · moving: avg {avg_move:.2} ms, max {max_move:.2} ms",
            self.ticks.len(),
            self.windows
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn expo_easing_is_smooth_monotonic_and_lands_exactly() {
        assert_eq!(ease_out_expo(0.0), 0.0);
        assert_eq!(ease_out_expo(1.0), 1.0);
        assert_eq!(ease_out_expo(3.0), 1.0);
        let mut prev = 0.0;
        for i in 1..=100 {
            let e = ease_out_expo(i as f32 / 100.0);
            assert!(e >= prev, "never moves backwards");
            assert!(e - prev < 0.08, "no jumps between 1 % steps");
            prev = e;
        }
        assert!(
            ease_out_expo(0.3) > 0.85,
            "most of the way early, soft landing"
        );
    }

    #[test]
    fn anim_holds_the_larger_size() {
        let a = WinAnim::new(
            WinId(1),
            Rect::new(0, 0, 800, 600),
            Rect::new(100, 0, 400, 600),
            Rect::new(100, 0, 400, 600),
            Insets::default(),
        );
        assert_eq!(a.size, (800, 600));
        assert!(!a.grows(), "shrinking: keep the size until the end");
        let b = WinAnim::new(
            WinId(1),
            Rect::new(0, 0, 400, 600),
            Rect::new(100, 0, 800, 600),
            Rect::new(100, 0, 800, 600),
            Insets::default(),
        );
        assert!(b.grows(), "growing: resize first, then slide");
    }

    #[test]
    fn raw_position_subtracts_insets() {
        let a = WinAnim::new(
            WinId(1),
            Rect::new(0, 10, 500, 500),
            Rect::new(1000, 10, 500, 500),
            Rect::new(1000, 10, 500, 500),
            Insets {
                left: 8,
                top: 0,
                right: 8,
                bottom: 8,
            },
        );
        assert_eq!(a.raw_pos(0.0), (-8, 10));
        assert_eq!(a.raw_pos(1.0), (992, 10));
    }
}
