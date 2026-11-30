//! Basic geometry. All values are physical pixels (DESIGN.md 4.1).

/// An axis-aligned rectangle: top-left corner plus size.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

impl Rect {
    pub const fn new(x: i32, y: i32, w: i32, h: i32) -> Self {
        Self { x, y, w, h }
    }

    /// Build from Win32-style edges (left, top, right, bottom).
    pub const fn from_ltrb(l: i32, t: i32, r: i32, b: i32) -> Self {
        Self {
            x: l,
            y: t,
            w: r - l,
            h: b - t,
        }
    }

    pub const fn right(&self) -> i32 {
        self.x + self.w
    }

    pub const fn bottom(&self) -> i32 {
        self.y + self.h
    }

    /// True if the two rectangles share at least one pixel.
    pub fn intersects(&self, o: &Rect) -> bool {
        self.x < o.right() && o.x < self.right() && self.y < o.bottom() && o.y < self.bottom()
    }

    /// Shrink by `insets` on each side (used for outer gaps).
    pub fn inset(&self, i: Insets) -> Rect {
        Rect::new(
            self.x + i.left,
            self.y + i.top,
            self.w - i.left - i.right,
            self.h - i.top - i.bottom,
        )
    }

    /// Grow by `insets` on each side (visible frame -> full window rect).
    pub fn outset(&self, i: Insets) -> Rect {
        Rect::new(
            self.x - i.left,
            self.y - i.top,
            self.w + i.left + i.right,
            self.h + i.top + i.bottom,
        )
    }
}

/// Distances from a rectangle's edges inward.
///
/// For a window, `frame_insets = window_rect - visible_frame` (DESIGN.md 4.2):
/// on Windows 10/11 this is the invisible resize border, about 7 px on the
/// left, right and bottom at 100 % scale.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Insets {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

impl Insets {
    pub const fn uniform(v: i32) -> Self {
        Self {
            left: v,
            top: v,
            right: v,
            bottom: v,
        }
    }

    /// How much bigger `outer` is than `inner` on each side.
    pub fn between(outer: &Rect, inner: &Rect) -> Self {
        Self {
            left: inner.x - outer.x,
            top: inner.y - outer.y,
            right: outer.right() - inner.right(),
            bottom: outer.bottom() - inner.bottom(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn insets_round_trip() {
        let window = Rect::new(-7, 0, 1294, 807);
        let visible = Rect::new(0, 0, 1280, 800);
        let i = Insets::between(&window, &visible);
        assert_eq!(
            i,
            Insets {
                left: 7,
                top: 0,
                right: 7,
                bottom: 7
            }
        );
        assert_eq!(visible.outset(i), window);
        assert_eq!(window.inset(i), visible);
    }

    #[test]
    fn touching_edges_do_not_intersect() {
        let a = Rect::new(0, 0, 100, 100);
        let b = Rect::new(100, 0, 100, 100);
        assert!(!a.intersects(&b));
        assert!(a.intersects(&Rect::new(99, 0, 10, 10)));
    }
}
