//! Where scrolled-out windows go (DESIGN.md 4.3).
//!
//! A parked window must not overlap **any** monitor, or it would show up on
//! one. It should also sit next to its **own** monitor, so Windows keeps
//! giving it that monitor's DPI and the app doesn't resize itself.

use crate::geom::Rect;

/// Space between the monitor edge and a parked window.
pub const PARK_MARGIN: i32 = 32;

/// Find a spot for a `w`×`h` window just outside `own` that touches no
/// monitor. Tries below, right, left, then above. Returns `None` if every side
/// is blocked by another monitor; then the caller falls back to [`sliver`].
pub fn parking_spot(own: &Rect, monitors: &[Rect], w: i32, h: i32) -> Option<Rect> {
    let candidates = [
        Rect::new(own.x, own.bottom() + PARK_MARGIN, w, h),
        Rect::new(own.right() + PARK_MARGIN, own.y, w, h),
        Rect::new(own.x - w - PARK_MARGIN, own.y, w, h),
        Rect::new(own.x, own.y - h - PARK_MARGIN, w, h),
    ];
    candidates
        .into_iter()
        .find(|c| monitors.iter().all(|m| !c.intersects(m)))
}

/// Paneru-style fallback: leave `visible_px` of the window showing at the
/// right edge of its own monitor.
pub fn sliver(own: &Rect, w: i32, h: i32, visible_px: i32) -> Rect {
    Rect::new(own.right() - visible_px, own.y, w, h)
}

/// A window that overlaps no monitor at all is stranded. Used by the
/// startup and `--rescue` checks to bring such windows back.
///
/// Callers must skip **minimized** windows: Windows keeps them at
/// (-32000, -32000), which is off every monitor but not stranded
/// (seen with `strider-probe list --all`, 2026-11-29).
pub fn is_off_all_monitors(rect: &Rect, monitors: &[Rect]) -> bool {
    monitors.iter().all(|m| !rect.intersects(m))
}

#[cfg(test)]
mod tests {
    use super::*;

    const A: Rect = Rect::new(0, 0, 1920, 1080);

    #[test]
    fn single_monitor_parks_below() {
        let r = parking_spot(&A, &[A], 960, 1000).unwrap();
        assert_eq!(r.y, 1080 + PARK_MARGIN);
        assert!(is_off_all_monitors(&r, &[A]));
    }

    #[test]
    fn monitor_below_pushes_parking_to_the_side() {
        let below = Rect::new(0, 1080, 1920, 1080);
        let r = parking_spot(&A, &[A, below], 960, 1000).unwrap();
        assert_eq!(r.x, 1920 + PARK_MARGIN, "parks to the right");
        assert!(is_off_all_monitors(&r, &[A, below]));
    }

    #[test]
    fn side_by_side_monitors_still_park_below() {
        let right = Rect::new(1920, 0, 2560, 1440);
        let r = parking_spot(&A, &[A, right], 1200, 1000).unwrap();
        assert!(is_off_all_monitors(&r, &[A, right]));
        assert_eq!(r.x, A.x, "stays under its own monitor");
    }

    #[test]
    fn boxed_in_monitor_has_no_spot() {
        let monitors = [
            A,
            Rect::new(0, 1080, 1920, 1080),
            Rect::new(1920, 0, 1920, 1080),
            Rect::new(-1920, 0, 1920, 1080),
            Rect::new(0, -1080, 1920, 1080),
        ];
        assert_eq!(parking_spot(&A, &monitors, 960, 1000), None);
        let s = sliver(&A, 960, 1000, 5);
        assert_eq!(s.x, 1915);
    }
}
