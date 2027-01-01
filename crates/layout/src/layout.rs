//! Strip -> screen rectangles. This is the pure "render" step (DESIGN.md 3.2).
//!
//! All rectangles here are **visible frames** (DWM extended frame bounds),
//! not `GetWindowRect` rects. The platform layer adds each window's frame
//! insets back on before calling `SetWindowPos` (DESIGN.md 4.2).

use crate::geom::{Insets, Rect};
use crate::model::{Column, ColumnMode, PinSide, Strip, WidthSpec, WinId};

/// Where the focused column sits after a focus change.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Align {
    /// Scroll as little as possible to bring it fully into view (PaperWM default).
    Edge,
    /// Always put it in the middle of the screen (niri's "center focused column").
    Center,
    /// Middle of the screen, but only once the strip is wider than it. Strips
    /// that fit stay put.
    Overflow,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct LayoutConfig {
    /// Gap between columns, in physical pixels (already DPI-scaled).
    pub inner_gap: i32,
    /// Gap between columns and the work-area edge, in physical pixels.
    pub outer_gap: i32,
    pub align: Align,
    /// Height of the tab bar drawn above a tabbed column (physical px).
    pub tab_bar: i32,
}

impl Default for LayoutConfig {
    fn default() -> Self {
        Self {
            inner_gap: 8,
            outer_gap: 8,
            align: Align::Edge,
            tab_bar: 0,
        }
    }
}

/// Split a column's rect among its tiles (stacked) or give the active tile
/// all of it (tabbed). `None` = this tile is hidden behind the active tab.
///
/// Heights use the same running-cursor rounding as widths, so tiles always
/// end exactly at the column's bottom edge.
pub fn tile_rects(col: &Column, rect: Rect, cfg: &LayoutConfig) -> Vec<Option<Rect>> {
    if col.mode == ColumnMode::Tabbed && col.tiles.len() > 1 {
        let body = Rect::new(rect.x, rect.y + cfg.tab_bar, rect.w, rect.h - cfg.tab_bar);
        return (0..col.tiles.len())
            .map(|i| (i == col.active).then_some(body))
            .collect();
    }
    let n = col.tiles.len() as i32;
    let g = cfg.inner_gap as f64;
    let total: f64 = col.tiles.iter().map(|t| t.weight as f64).sum();
    let unit = (rect.h as f64 + g) / total.max(0.0001);
    let mut cursor = 0.0_f64;
    col.tiles
        .iter()
        .enumerate()
        .map(|(i, t)| {
            let start = cursor.round();
            cursor += t.weight as f64 * unit;
            let end = if i as i32 == n - 1 {
                rect.h as f64
            } else {
                cursor.round() - g
            };
            Some(Rect::new(
                rect.x,
                rect.y + start as i32,
                rect.w,
                ((end - start) as i32).max(1),
            ))
        })
        .collect()
}

/// Everything the window manager needs to place one window.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Placed {
    pub win: WinId,
    pub placement: Placement,
    /// Unclipped rect for animation; `None` for hidden tabs (no animation).
    pub virt: Option<Rect>,
    /// Size to use when parked.
    pub size: (i32, i32),
}

/// Sides of the work area that touch another monitor. A column may not cross
/// such an edge, or it would show up on the neighbour (DESIGN.md 4.3).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct HardEdges {
    pub left: bool,
    pub right: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Area {
    /// Monitor work area (screen minus taskbar), physical pixels.
    pub work: Rect,
    pub hard: HardEdges,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Placement {
    /// Put the window's visible frame exactly here.
    Visible(Rect),
    /// Scrolled out of view: the platform moves it to a parking spot.
    Parked,
}

/// Keep `edges` free at the sides of the work area (for bars and widgets that
/// don't reserve their own space). At least half the work area always remains.
pub fn reserve_edges(work: Rect, edges: Insets) -> Rect {
    let share = |a: i32, b: i32, size: i32| {
        let (a, b) = (a.max(0), b.max(0));
        let (sum, max) = (a as i64 + b as i64, (size / 2).max(0) as i64);
        if sum <= max {
            (a, b)
        } else {
            let a = (a as i64 * max / sum) as i32;
            (a, max as i32 - a)
        }
    };
    let (left, right) = share(edges.left, edges.right, work.w);
    let (top, bottom) = share(edges.top, edges.bottom, work.h);
    work.inset(Insets { left, top, right, bottom })
}

/// The area columns are laid out in: the work area minus outer gaps.
pub fn usable(work: &Rect, cfg: &LayoutConfig) -> Rect {
    work.inset(Insets::uniform(cfg.outer_gap))
}

/// Each column's `(x, width)` in strip space.
///
/// Fractions are placed with a running floating-point cursor and rounded at
/// the edges, so rounding errors never pile up: three 1/3 columns always end
/// exactly at the usable width (some get 1 px more than others).
///
/// Ignores pinning: every column is placed in one row. Used for strips
/// without pins and by [`geometry`] for the scrolling part.
pub fn column_spans(strip: &Strip, cfg: &LayoutConfig, usable_w: i32) -> Vec<(i32, i32)> {
    spans_of(
        strip.columns.iter().map(|c| c.width),
        cfg.inner_gap,
        usable_w,
    )
}

fn spans_of(widths: impl Iterator<Item = WidthSpec>, gap: i32, usable_w: i32) -> Vec<(i32, i32)> {
    let g = gap as f64;
    // Every fraction "owns" its share of (usable + one gap); the trailing gap
    // of the last column falls outside the screen. See DESIGN.md 4.1.
    let unit = usable_w as f64 + g;
    let mut cursor = 0.0_f64;
    let mut spans = Vec::new();
    for width in widths {
        let start = cursor.round();
        match width {
            WidthSpec::Fraction(f) => {
                cursor += f as f64 * unit;
                let end = cursor.round() - g;
                spans.push((start as i32, ((end - start) as i32).max(1)));
            }
            WidthSpec::Pixels(p) => {
                let w = p.max(1);
                cursor = start + w as f64 + g;
                spans.push((start as i32, w));
            }
        }
    }
    spans
}

/// Inverse of the fraction formula: what fraction of the screen a column of
/// `px` pixels is. Lets "cycle width" step from an odd pixel width (e.g. one
/// the user dragged) to the neighbouring preset.
pub fn fraction_of(px: i32, usable_w: i32, inner_gap: i32) -> f32 {
    (px + inner_gap) as f32 / (usable_w + inner_gap).max(1) as f32
}

/// Where one column goes before scrolling is applied.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Span {
    /// A normal column: `x` in strip space (relative to the scroll area).
    Scroll { x: i32, w: i32 },
    /// A pinned column: fixed on-screen rectangle.
    Pinned(Rect),
}

impl Span {
    pub fn width(&self) -> i32 {
        match self {
            Span::Scroll { w, .. } => *w,
            Span::Pinned(r) => r.w,
        }
    }
}

/// The strip's shape on one screen (DESIGN.md 4.1, M3 pinning).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Geometry {
    /// Where scrolling columns live: the usable area minus pinned columns.
    pub scroll_area: Rect,
    /// One entry per column, same order as `Strip::columns`.
    pub spans: Vec<Span>,
    pub pinned_left: bool,
    pub pinned_right: bool,
}

/// Work out pinned rectangles, the scroll area left over, and each
/// scrolling column's place in it.
///
/// - Pinned widths are a share of the **whole** usable width (a pinned 1/3
///   column is a third of the screen).
/// - Scrolling widths are a share of the **scroll area**, so with a 1/3 pin,
///   two 50 % columns exactly fill the rest.
/// - Left pins stack from the left edge in strip order; right pins from the
///   right edge, the last one outermost.
pub fn geometry(strip: &Strip, cfg: &LayoutConfig, work: &Rect) -> Geometry {
    let u = usable(work, cfg);
    let g = cfg.inner_gap;
    let pinned_w = |w: WidthSpec| spans_of(std::iter::once(w), g, u.w)[0].1;

    let mut spans: Vec<Option<Span>> = vec![None; strip.columns.len()];
    let mut left = 0;
    for (i, c) in strip.columns.iter().enumerate() {
        if c.pinned == Some(PinSide::Left) {
            let w = pinned_w(c.width);
            spans[i] = Some(Span::Pinned(Rect::new(u.x + left, u.y, w, u.h)));
            left += w + g;
        }
    }
    let mut right = 0;
    for (i, c) in strip.columns.iter().enumerate().rev() {
        if c.pinned == Some(PinSide::Right) {
            let w = pinned_w(c.width);
            spans[i] = Some(Span::Pinned(Rect::new(u.right() - right - w, u.y, w, u.h)));
            right += w + g;
        }
    }
    let scroll_area = Rect::new(u.x + left, u.y, (u.w - left - right).max(1), u.h);

    let scrolling: Vec<usize> = (0..strip.columns.len())
        .filter(|i| spans[*i].is_none())
        .collect();
    let widths = scrolling.iter().map(|i| strip.columns[*i].width);
    for (i, (x, w)) in scrolling.iter().zip(spans_of(widths, g, scroll_area.w)) {
        spans[*i] = Some(Span::Scroll { x, w });
    }
    Geometry {
        scroll_area,
        spans: spans
            .into_iter()
            .map(|s| s.expect("every column placed"))
            .collect(),
        pinned_left: left > 0,
        pinned_right: right > 0,
    }
}

/// `scroll_x` that puts column `index` in the middle of the scroll area,
/// whatever the alignment mode (the "center" hotkey). Pinned columns don't
/// scroll, so for them the current scroll is kept.
pub fn scroll_to_center(strip: &Strip, cfg: &LayoutConfig, work: &Rect, index: usize) -> i32 {
    let geo = geometry(strip, cfg, work);
    match geo.spans[index] {
        Span::Scroll { x, w } => x + w / 2 - geo.scroll_area.w / 2,
        Span::Pinned(_) => strip.scroll_x,
    }
}

/// The `scroll_x` that shows the focused column according to `cfg.align`.
pub fn scroll_for_focus(strip: &Strip, cfg: &LayoutConfig, work: &Rect) -> i32 {
    let Some(f) = strip.focused else {
        return strip.scroll_x;
    };
    let geo = geometry(strip, cfg, work);
    let Span::Scroll { x, w } = geo.spans[f] else {
        return strip.scroll_x; // a pinned column is always on screen
    };
    let view = geo.scroll_area.w;
    match cfg.align {
        Align::Center => x + w / 2 - view / 2,
        Align::Overflow => {
            let end = geo
                .spans
                .iter()
                .filter_map(|s| match s {
                    Span::Scroll { x, w } => Some(x + w),
                    Span::Pinned(_) => None,
                })
                .max()
                .unwrap_or(0);
            if end <= view { 0 } else { x + w / 2 - view / 2 }
        }
        Align::Edge => {
            let s = strip.scroll_x;
            if w >= view || x < s {
                x
            } else if x + w > s + view {
                x + w - view
            } else {
                s
            }
        }
    }
}

/// Every column's on-screen rect for the current `scroll_x`, **ignoring
/// parking**: off-screen columns get their true off-screen position.
///
/// Animations slide between these (DESIGN.md 5.1), so a column scrolling into
/// view comes in from the side rather than up from its parking spot.
pub fn virtual_rects(strip: &Strip, cfg: &LayoutConfig, work: &Rect) -> Vec<Rect> {
    let geo = geometry(strip, cfg, work);
    let sa = geo.scroll_area;
    geo.spans
        .into_iter()
        .map(|s| match s {
            Span::Pinned(r) => r,
            Span::Scroll { x, w } => Rect::new(sa.x + x - strip.scroll_x, sa.y, w, sa.h),
        })
        .collect()
}

/// Full plan for every window: where it goes, its unclipped rect for
/// animation, and its size if parked. Stacked tiles split their column;
/// hidden tabs are parked.
pub fn plan(strip: &Strip, cfg: &LayoutConfig, area: &Area) -> Vec<Placed> {
    let geo = geometry(strip, cfg, &area.work);
    let sa = geo.scroll_area;
    // Scrolling columns may peek past a free screen edge, but never past a
    // neighbour monitor or underneath a pinned column (DESIGN.md 4.3).
    let band_left = if geo.pinned_left { sa.x } else { area.work.x };
    let band_right = if geo.pinned_right {
        sa.right()
    } else {
        area.work.right()
    };
    let hard_left = area.hard.left || geo.pinned_left;
    let hard_right = area.hard.right || geo.pinned_right;
    let mut out = Vec::with_capacity(strip.window_count());
    for (col, span) in strip.columns.iter().zip(geo.spans) {
        let (col_rect, column_visible) = match span {
            Span::Pinned(r) => (r, true),
            Span::Scroll { x, w } => {
                let rect = Rect::new(sa.x + x - strip.scroll_x, sa.y, w, sa.h);
                let off_screen = rect.right() <= band_left || rect.x >= band_right;
                let crosses =
                    (hard_left && rect.x < band_left) || (hard_right && rect.right() > band_right);
                (rect, !(off_screen || crosses))
            }
        };
        for (tile, r) in col.tiles.iter().zip(tile_rects(col, col_rect, cfg)) {
            let (placement, virt, size) = match r {
                Some(r) if column_visible => (Placement::Visible(r), Some(r), (r.w, r.h)),
                Some(r) => (Placement::Parked, Some(r), (r.w, r.h)),
                None => (
                    Placement::Parked,
                    None,
                    (col_rect.w, col_rect.h - cfg.tab_bar),
                ),
            };
            out.push(Placed {
                win: tile.win,
                placement,
                virt,
                size,
            });
        }
    }
    out
}

/// Lay out every window for the strip's current `scroll_x`
/// (one entry per window, column by column, top to bottom).
pub fn layout(strip: &Strip, cfg: &LayoutConfig, area: &Area) -> Vec<(WinId, Placement)> {
    plan(strip, cfg, area)
        .into_iter()
        .map(|p| (p.win, p.placement))
        .collect()
}

/// Rect of each tabbed column's tab bar that is on screen, with the column
/// index (for drawing tab overlays).
pub fn tab_bars(strip: &Strip, cfg: &LayoutConfig, area: &Area) -> Vec<(usize, Rect)> {
    if cfg.tab_bar <= 0 {
        return Vec::new();
    }
    let geo = geometry(strip, cfg, &area.work);
    let sa = geo.scroll_area;
    strip
        .columns
        .iter()
        .zip(geo.spans)
        .enumerate()
        .filter(|(_, (c, _))| c.mode == ColumnMode::Tabbed && c.tiles.len() > 1)
        .filter_map(|(i, (_, span))| {
            let r = match span {
                Span::Pinned(r) => r,
                Span::Scroll { x, w } => Rect::new(sa.x + x - strip.scroll_x, sa.y, w, sa.h),
            };
            let bar = Rect::new(r.x, r.y, r.w, cfg.tab_bar);
            bar.intersects(&area.work).then_some((i, bar))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{PinSide, WIDTH_PRESETS};

    const WORK: Rect = Rect::new(0, 0, 1920, 1040);

    fn area() -> Area {
        Area {
            work: WORK,
            hard: HardEdges::default(),
        }
    }

    fn cfg(gap: i32) -> LayoutConfig {
        LayoutConfig {
            inner_gap: gap,
            outer_gap: gap,
            align: Align::Edge,
            tab_bar: 0,
        }
    }

    fn strip(widths: &[WidthSpec]) -> Strip {
        let mut s = Strip::new();
        for (i, w) in widths.iter().enumerate() {
            s.push(WinId(i as isize + 1), *w);
        }
        s
    }

    fn visible(p: Placement) -> Rect {
        match p {
            Placement::Visible(r) => r,
            Placement::Parked => panic!("expected visible, got parked"),
        }
    }

    #[test]
    fn two_halves_fill_the_screen_exactly_with_gaps() {
        let c = cfg(8);
        let s = strip(&[WidthSpec::Fraction(0.5), WidthSpec::Fraction(0.5)]);
        let out = layout(&s, &c, &area());
        let a = visible(out[0].1);
        let b = visible(out[1].1);
        assert_eq!(a.x, 8, "outer gap on the left");
        assert_eq!(b.x - a.right(), 8, "inner gap between");
        assert_eq!(WORK.right() - b.right(), 8, "outer gap on the right");
        assert_eq!(a.y, 8);
        assert_eq!(a.h, 1040 - 16);
    }

    #[test]
    fn zero_gaps_leave_no_seam() {
        let s = strip(&[WidthSpec::Fraction(0.5), WidthSpec::Fraction(0.5)]);
        let out = layout(&s, &cfg(0), &area());
        let a = visible(out[0].1);
        let b = visible(out[1].1);
        assert_eq!((a.x, a.w, b.x, b.right()), (0, 960, 960, 1920));
    }

    #[test]
    fn every_preset_tiles_exactly_at_several_sizes_and_gaps() {
        // Common work-area widths at 100 %, 125 %, 150 % scale, plus odd ones.
        for usable_w in [1920, 1536, 1280, 2560, 1366, 1001] {
            for gap in [0, 4, 8, 13] {
                for p in WIDTH_PRESETS {
                    let n = (1.0 / p).round() as usize;
                    if (p * n as f32 - 1.0).abs() > 0.001 {
                        continue; // 2/3 and 3/4 don't tile by themselves
                    }
                    let s = strip(&vec![WidthSpec::Fraction(p); n]);
                    let c = cfg(gap);
                    let spans = column_spans(&s, &c, usable_w);
                    let (x, w) = *spans.last().unwrap();
                    assert_eq!(x + w, usable_w, "preset {p} gap {gap} width {usable_w}");
                    for pair in spans.windows(2) {
                        assert_eq!(pair[1].0 - (pair[0].0 + pair[0].1), gap);
                    }
                }
                // Mixed pair that should also tile: 1/3 + 2/3 and 1/4 + 3/4.
                for (a, b) in [(1.0 / 3.0, 2.0 / 3.0), (0.25, 0.75)] {
                    let s = strip(&[WidthSpec::Fraction(a), WidthSpec::Fraction(b)]);
                    let spans = column_spans(&s, &cfg(gap), usable_w);
                    assert_eq!(spans[1].0 + spans[1].1, usable_w);
                }
            }
        }
    }

    #[test]
    fn columns_past_the_right_edge_are_parked() {
        let s = strip(&[WidthSpec::Fraction(0.5); 4]);
        let out = layout(&s, &cfg(0), &area());
        assert!(matches!(out[0].1, Placement::Visible(_)));
        assert!(matches!(out[1].1, Placement::Visible(_)));
        assert_eq!(out[2].1, Placement::Parked);
        assert_eq!(out[3].1, Placement::Parked);
    }

    #[test]
    fn partly_visible_column_stays_visible_without_a_neighbour() {
        let mut s = strip(&[WidthSpec::Fraction(0.75), WidthSpec::Fraction(0.75)]);
        s.scroll_x = 0;
        let out = layout(&s, &cfg(0), &area());
        let b = visible(out[1].1);
        assert!(b.right() > WORK.right(), "peeks off the right edge");
    }

    #[test]
    fn partly_visible_column_is_parked_at_a_neighbour_edge() {
        let s = strip(&[WidthSpec::Fraction(0.75), WidthSpec::Fraction(0.75)]);
        let a = Area {
            work: WORK,
            hard: HardEdges {
                left: false,
                right: true,
            },
        };
        let out = layout(&s, &cfg(0), &a);
        assert!(matches!(out[0].1, Placement::Visible(_)));
        assert_eq!(out[1].1, Placement::Parked);
    }

    #[test]
    fn edge_align_scrolls_minimally() {
        let c = cfg(0);
        let mut s = strip(&[WidthSpec::Fraction(0.5); 4]);
        s.focused = Some(1);
        assert_eq!(scroll_for_focus(&s, &c, &WORK), 0, "already visible");
        s.focused = Some(2);
        assert_eq!(
            scroll_for_focus(&s, &c, &WORK),
            960,
            "just enough to show col 3"
        );
        s.scroll_x = 960;
        s.focused = Some(0);
        assert_eq!(scroll_for_focus(&s, &c, &WORK), 0, "back to the left edge");
    }

    #[test]
    fn center_align_puts_focus_in_the_middle() {
        let c = LayoutConfig {
            align: Align::Center,
            ..cfg(0)
        };
        let mut s = strip(&[WidthSpec::Fraction(0.5); 3]);
        s.focused = Some(1);
        s.scroll_x = scroll_for_focus(&s, &c, &WORK);
        let r = visible(layout(&s, &c, &area())[1].1);
        assert_eq!(r.x + r.w / 2, 960);
    }

    /// Focused column's on-screen rect after scrolling to it.
    fn focus_and_place(s: &mut Strip, c: &LayoutConfig, i: usize) -> Rect {
        s.focused = Some(i);
        s.scroll_x = scroll_for_focus(s, c, &WORK);
        visible(layout(s, c, &area())[i].1)
    }

    #[test]
    fn edge_align_first_middle_last() {
        let c = cfg(10);
        let mut s = strip(&[WidthSpec::Fraction(1.0 / 3.0); 5]);
        let first = focus_and_place(&mut s, &c, 0);
        assert_eq!(first.x, 10, "first column hugs the left edge");
        let last = focus_and_place(&mut s, &c, 4);
        assert_eq!(
            last.right(),
            WORK.right() - 10,
            "last column hugs the right edge"
        );
        let before = s.scroll_x;
        let middle = focus_and_place(&mut s, &c, 3);
        assert_eq!(s.scroll_x, before, "already visible: no scroll");
        assert!(middle.x >= 10 && middle.right() <= WORK.right() - 10);
    }

    #[test]
    fn center_align_first_middle_last() {
        let c = LayoutConfig {
            align: Align::Center,
            ..cfg(10)
        };
        let mut s = strip(&[WidthSpec::Fraction(1.0 / 3.0); 5]);
        for i in [0, 2, 4] {
            let r = focus_and_place(&mut s, &c, i);
            let center = r.x + r.w / 2;
            assert!((center - 960).abs() <= 1, "column {i} centered at {center}");
        }
    }

    #[test]
    fn center_hotkey_works_in_edge_mode_and_sticks() {
        let c = cfg(0);
        let mut s = strip(&[WidthSpec::Fraction(0.5); 4]);
        s.focused = Some(1);
        s.scroll_x = scroll_to_center(&s, &c, &WORK, 1);
        assert_eq!(s.scroll_x, 480);
        // Edge mode keeps it, because the column is fully visible.
        assert_eq!(scroll_for_focus(&s, &c, &WORK), 480);
    }

    // ---- M3: pinned columns -------------------------------------------

    /// 6 columns of 1/3; column `pin` pinned to `side`.
    fn pinned_strip(pin: usize, side: PinSide) -> Strip {
        let mut s = strip(&[WidthSpec::Fraction(1.0 / 3.0); 6]);
        s.columns[pin].pinned = Some(side);
        s
    }

    #[test]
    fn left_pin_stays_still_while_focus_moves_through_the_rest() {
        let c = cfg(10);
        let mut s = pinned_strip(0, PinSide::Left);
        s.focused = Some(0);
        let pinned_at_start = visible(layout(&s, &c, &area())[0].1);
        assert_eq!(pinned_at_start.x, 10, "hugs the left edge");
        for i in 1..6 {
            let r = focus_and_place(&mut s, &c, i);
            assert_eq!(
                visible(layout(&s, &c, &area())[0].1),
                pinned_at_start,
                "pin moved at focus {i}"
            );
            assert!(
                r.x > pinned_at_start.right(),
                "focused column {i} is right of the pin"
            );
        }
    }

    #[test]
    fn right_pin_hugs_the_right_edge() {
        let c = cfg(10);
        let mut s = pinned_strip(2, PinSide::Right);
        for i in [0, 1, 3, 4, 5] {
            focus_and_place(&mut s, &c, i);
            let pin = visible(layout(&s, &c, &area())[2].1);
            assert_eq!(pin.right(), WORK.right() - 10);
        }
    }

    #[test]
    fn scrolling_columns_fill_the_space_beside_a_pin() {
        // Pinned 1/3 plus two 1/2 columns: the halves split what's left.
        let c = cfg(10);
        let mut s = strip(&[
            WidthSpec::Fraction(1.0 / 3.0),
            WidthSpec::Fraction(0.5),
            WidthSpec::Fraction(0.5),
        ]);
        s.columns[0].pinned = Some(PinSide::Left);
        let out = layout(&s, &c, &area());
        let (pin, a, b) = (visible(out[0].1), visible(out[1].1), visible(out[2].1));
        assert_eq!(a.x - pin.right(), 10);
        assert_eq!(b.x - a.right(), 10);
        assert_eq!(b.right(), WORK.right() - 10);
    }

    #[test]
    fn nothing_slides_underneath_a_pin() {
        let c = cfg(10);
        let mut s = pinned_strip(0, PinSide::Left);
        focus_and_place(&mut s, &c, 5); // scroll far right
        let out = layout(&s, &c, &area());
        let pin = visible(out[0].1);
        for (i, (_, p)) in out.iter().enumerate().skip(1) {
            if let Placement::Visible(r) = p {
                assert!(r.x >= pin.right(), "column {i} overlaps the pin");
            }
        }
        assert!(out.iter().skip(1).any(|(_, p)| *p == Placement::Parked));
    }

    #[test]
    fn focusing_a_pinned_column_does_not_scroll() {
        let c = cfg(10);
        let mut s = pinned_strip(0, PinSide::Left);
        focus_and_place(&mut s, &c, 4);
        let before = s.scroll_x;
        s.focused = Some(0);
        assert_eq!(scroll_for_focus(&s, &c, &WORK), before);
        assert_eq!(scroll_to_center(&s, &c, &WORK, 0), before);
    }

    #[test]
    fn unpinning_restores_the_unpinned_layout() {
        let c = cfg(10);
        let plain = strip(&[WidthSpec::Fraction(1.0 / 3.0); 6]);
        let mut s = pinned_strip(3, PinSide::Left);
        s.columns[3].pinned = None;
        assert_eq!(layout(&s, &c, &area()), layout(&plain, &c, &area()));
    }

    #[test]
    fn left_and_right_pins_together() {
        let c = cfg(0);
        let mut s = strip(&[WidthSpec::Fraction(0.25); 4]);
        s.columns[0].pinned = Some(PinSide::Right);
        s.columns[3].pinned = Some(PinSide::Left);
        let geo = geometry(&s, &c, &WORK);
        assert_eq!(geo.spans[3], Span::Pinned(Rect::new(0, 0, 480, 1040)));
        assert_eq!(geo.spans[0], Span::Pinned(Rect::new(1440, 0, 480, 1040)));
        assert_eq!(geo.scroll_area, Rect::new(480, 0, 960, 1040));
    }

    #[test]
    fn virtual_rects_match_visible_and_extend_off_screen() {
        let c = cfg(10);
        let mut s = pinned_strip(0, PinSide::Left);
        focus_and_place(&mut s, &c, 5);
        let out = layout(&s, &c, &area());
        let virt = virtual_rects(&s, &c, &WORK);
        for ((_, p), v) in out.iter().zip(&virt) {
            match p {
                Placement::Visible(r) => assert_eq!(r, v),
                Placement::Parked => assert!(
                    v.right() <= 10 + 633 + 10
                        || v.x >= WORK.right() - 10
                        || v.x < 0
                        || v.right() > WORK.right(),
                    "parked column has a real off-screen or behind-pin position: {v:?}"
                ),
            }
        }
        // Consecutive scrolling columns stay one gap apart, even off-screen.
        for pair in virt[1..].windows(2) {
            assert_eq!(pair[1].x - pair[0].right(), 10);
        }
    }

    // ---- stacks and tabs ------------------------------------------------

    fn stacked(weights: &[f32]) -> Strip {
        let mut s = strip(&[WidthSpec::Fraction(0.5)]);
        for (i, w) in weights.iter().enumerate().skip(1) {
            s.columns[0].tiles.push(crate::model::Tile {
                win: WinId(100 + i as isize),
                weight: *w,
            });
        }
        s.columns[0].tiles[0].weight = weights[0];
        s
    }

    #[test]
    fn stacked_tiles_split_the_height_with_gaps() {
        let c = cfg(10);
        let s = stacked(&[1.0, 1.0]);
        let out = layout(&s, &c, &area());
        let (a, b) = (visible(out[0].1), visible(out[1].1));
        assert_eq!(a.x, b.x);
        assert_eq!(a.w, b.w);
        assert_eq!(b.y - a.bottom(), 10, "inner gap between stacked tiles");
        assert_eq!(a.y, 10);
        assert_eq!(
            b.bottom(),
            WORK.bottom() - 10,
            "last tile ends at the column bottom"
        );
        assert!((a.h - b.h).abs() <= 1);
    }

    #[test]
    fn taller_tile_gets_more_height_and_heights_always_fill() {
        let c = cfg(8);
        for weights in [[2.0, 1.0, 1.0], [0.25, 4.0, 1.0], [1.0, 1.0, 1.0]] {
            let s = stacked(&weights);
            let out = layout(&s, &c, &area());
            let rects: Vec<Rect> = out.iter().map(|(_, p)| visible(*p)).collect();
            assert_eq!(rects[2].bottom(), WORK.bottom() - 8);
            for pair in rects.windows(2) {
                assert_eq!(pair[1].y - pair[0].bottom(), 8);
            }
            if weights[0] > weights[1] {
                assert!(rects[0].h > rects[1].h);
            }
        }
    }

    #[test]
    fn tabbed_column_shows_only_the_active_tile_below_the_tab_bar() {
        let c = LayoutConfig {
            tab_bar: 30,
            ..cfg(10)
        };
        let mut s = stacked(&[1.0, 1.0, 1.0]);
        s.columns[0].mode = ColumnMode::Tabbed;
        s.columns[0].active = 1;
        let out = plan(&s, &c, &area());
        assert_eq!(out[0].placement, Placement::Parked);
        assert_eq!(out[2].placement, Placement::Parked);
        let shown = visible(out[1].placement);
        assert_eq!(shown.y, 10 + 30, "content starts under the tab bar");
        assert_eq!(shown.bottom(), WORK.bottom() - 10);
        assert_eq!(out[0].virt, None, "hidden tabs don't animate");
        let bars = tab_bars(&s, &c, &area());
        assert_eq!(bars, vec![(0, Rect::new(10, 10, shown.w, 30))]);
    }

    #[test]
    fn plan_lists_every_window_in_reading_order() {
        let mut s = strip(&[WidthSpec::Fraction(0.5), WidthSpec::Fraction(0.5)]);
        s.columns[0].tiles.push(crate::model::Tile {
            win: WinId(9),
            weight: 1.0,
        });
        let ids: Vec<isize> = plan(&s, &cfg(0), &area()).iter().map(|p| p.win.0).collect();
        assert_eq!(ids, vec![1, 9, 2]);
    }

    #[test]
    fn fraction_of_inverts_fraction_widths() {
        for (usable_w, gap) in [(1900, 10), (1920, 0), (2540, 13)] {
            let s = strip(&[WidthSpec::Fraction(1.0 / 3.0)]);
            let (_, w) = column_spans(&s, &cfg(gap), usable_w)[0];
            assert!((fraction_of(w, usable_w, gap) - 1.0 / 3.0).abs() < 0.002);
        }
    }

    #[test]
    fn oversized_column_aligns_its_left_edge() {
        let c = cfg(0);
        let mut s = strip(&[WidthSpec::Fraction(0.5), WidthSpec::Fraction(1.5)]);
        s.focused = Some(1);
        assert_eq!(scroll_for_focus(&s, &c, &WORK), 960);
    }

    #[test]
    fn pixel_widths_are_kept() {
        let s = strip(&[WidthSpec::Pixels(700), WidthSpec::Fraction(0.5)]);
        let spans = column_spans(&s, &cfg(10), 1900);
        assert_eq!(spans[0], (0, 700));
        assert_eq!(spans[1].0, 710);
    }

    #[test]
    fn work_area_offset_is_respected() {
        // Second monitor to the right, taskbar on top.
        let work = Rect::new(1920, 48, 2560, 1392);
        let a = Area {
            work,
            hard: HardEdges {
                left: true,
                right: false,
            },
        };
        let s = strip(&[WidthSpec::Fraction(1.0)]);
        let r = visible(layout(&s, &cfg(0), &a)[0].1);
        assert_eq!(r, work);
    }

    #[test]
    fn overflow_alignment_centres_only_when_the_strip_is_wider_than_the_screen() {
        let c = LayoutConfig { align: Align::Overflow, ..cfg(8) };
        let mut fits = strip(&[WidthSpec::Fraction(0.25); 3]);
        fits.focused = Some(2);
        fits.scroll_x = 400;
        assert_eq!(scroll_for_focus(&fits, &c, &WORK), 0);
        let mut long = strip(&[WidthSpec::Fraction(0.5); 4]);
        long.focused = Some(1);
        assert_eq!(scroll_for_focus(&long, &c, &WORK), scroll_to_center(&long, &c, &WORK, 1));
    }

    #[test]
    fn reserved_edges_shrink_the_work_area_but_never_swallow_it() {
        let r = reserve_edges(WORK, Insets { left: 10, top: 40, right: 20, bottom: 30 });
        assert_eq!(r, Rect::new(10, 40, 1890, 970));
        let huge = reserve_edges(WORK, Insets { left: 5000, top: 5000, right: 5000, bottom: 5000 });
        assert!(huge.w >= WORK.w / 2 && huge.h >= WORK.h / 2);
        assert!(huge.x >= WORK.x && huge.right() <= WORK.right() && huge.bottom() <= WORK.bottom());
        assert_eq!(reserve_edges(WORK, Insets { left: -5, top: -5, right: -5, bottom: -5 }), WORK);
    }
}
