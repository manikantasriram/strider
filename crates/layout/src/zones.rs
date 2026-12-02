//! Zones (FancyZones-style): a display is split into fixed rectangles and
//! every window lives in one of them.
//!
//! A layout is a list of zones in fractions of the usable work area, so it
//! fits any screen. Zones use the same gap rule as strip columns: zones that
//! touch are exactly one gap apart and the outer edges sit flush with the
//! screen margins.
//!
//! Each zone works like a tab group: one window shows, any others in the same
//! zone wait behind it (parked) until you cycle to them.

use crate::geom::Rect;
use crate::layout::{Area, LayoutConfig, Placed, Placement, usable};
use crate::model::{Strip, WinId};

/// A zone in fractions (0..1) of the usable work area.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct FRect {
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
}

impl FRect {
    pub const fn new(x: f32, y: f32, w: f32, h: f32) -> FRect {
        FRect { x, y, w, h }
    }
}

/// Ready-made layouts, like FancyZones' templates.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ZoneTemplate {
    /// `n` equal columns.
    Columns(u8),
    /// `n` equal rows.
    Rows(u8),
    /// `rows` x `cols` equal cells.
    Grid { rows: u8, cols: u8 },
    /// A wide centre zone (50 %) with a narrower zone on each side.
    Priority,
    /// One big zone on the left (60 %) and two stacked on the right.
    MainAndSide,
}

impl ZoneTemplate {
    /// The zones of this template, left to right, top to bottom.
    pub fn zones(self) -> Vec<FRect> {
        match self {
            ZoneTemplate::Columns(n) => {
                let n = n.clamp(1, 8) as usize;
                (0..n)
                    .map(|i| FRect::new(i as f32 / n as f32, 0.0, 1.0 / n as f32, 1.0))
                    .collect()
            }
            ZoneTemplate::Rows(n) => {
                let n = n.clamp(1, 8) as usize;
                (0..n)
                    .map(|i| FRect::new(0.0, i as f32 / n as f32, 1.0, 1.0 / n as f32))
                    .collect()
            }
            ZoneTemplate::Grid { rows, cols } => {
                let (r, c) = (rows.clamp(1, 6) as usize, cols.clamp(1, 6) as usize);
                let mut out = Vec::with_capacity(r * c);
                for y in 0..r {
                    for x in 0..c {
                        out.push(FRect::new(
                            x as f32 / c as f32,
                            y as f32 / r as f32,
                            1.0 / c as f32,
                            1.0 / r as f32,
                        ));
                    }
                }
                out
            }
            ZoneTemplate::Priority => vec![
                FRect::new(0.0, 0.0, 0.25, 1.0),
                FRect::new(0.25, 0.0, 0.5, 1.0),
                FRect::new(0.75, 0.0, 0.25, 1.0),
            ],
            ZoneTemplate::MainAndSide => vec![
                FRect::new(0.0, 0.0, 0.6, 1.0),
                FRect::new(0.6, 0.0, 0.4, 0.5),
                FRect::new(0.6, 0.5, 0.4, 0.5),
            ],
        }
    }

    /// Short id used in settings files and logs.
    pub fn id(self) -> String {
        match self {
            ZoneTemplate::Columns(n) => format!("columns-{n}"),
            ZoneTemplate::Rows(n) => format!("rows-{n}"),
            ZoneTemplate::Grid { rows, cols } => format!("grid-{rows}x{cols}"),
            ZoneTemplate::Priority => "priority".into(),
            ZoneTemplate::MainAndSide => "main-side".into(),
        }
    }

    /// Parse an id written by [`ZoneTemplate::id`].
    pub fn from_id(s: &str) -> Option<ZoneTemplate> {
        let s = s.trim().to_ascii_lowercase();
        match s.as_str() {
            "priority" => return Some(ZoneTemplate::Priority),
            "main-side" => return Some(ZoneTemplate::MainAndSide),
            _ => {}
        }
        if let Some(n) = s.strip_prefix("columns-") {
            return n
                .parse()
                .ok()
                .filter(|n| (1..=8).contains(n))
                .map(ZoneTemplate::Columns);
        }
        if let Some(n) = s.strip_prefix("rows-") {
            return n
                .parse()
                .ok()
                .filter(|n| (1..=8).contains(n))
                .map(ZoneTemplate::Rows);
        }
        if let Some(rc) = s.strip_prefix("grid-") {
            let (r, c) = rc.split_once('x')?;
            let (rows, cols) = (r.parse::<u8>().ok()?, c.parse::<u8>().ok()?);
            if (1..=6).contains(&rows) && (1..=6).contains(&cols) {
                return Some(ZoneTemplate::Grid { rows, cols });
            }
        }
        None
    }
}

/// Zones on one display, and which window is in which zone.
#[derive(Clone, Debug, PartialEq)]
pub struct ZoneState {
    pub template: ZoneTemplate,
    /// (window, zone index). Later entries are more recent: the last window
    /// listed for a zone is the one showing in it.
    pub assign: Vec<(WinId, usize)>,
}

impl ZoneState {
    pub fn new(template: ZoneTemplate) -> ZoneState {
        ZoneState {
            template,
            assign: Vec::new(),
        }
    }

    pub fn count(&self) -> usize {
        self.template.zones().len()
    }

    pub fn zone_of(&self, win: WinId) -> Option<usize> {
        self.assign
            .iter()
            .rev()
            .find(|(w, _)| *w == win)
            .map(|(_, z)| *z)
    }

    /// The window showing in zone `z`.
    pub fn top_of(&self, z: usize) -> Option<WinId> {
        self.assign
            .iter()
            .rev()
            .find(|(_, zz)| *zz == z)
            .map(|(w, _)| *w)
    }

    /// Put `win` in zone `z` (on top of anything already there).
    pub fn put(&mut self, win: WinId, z: usize) {
        let z = z.min(self.count().saturating_sub(1));
        self.assign.retain(|(w, _)| *w != win);
        self.assign.push((win, z));
    }

    /// Bring `win` to the top of its zone.
    pub fn raise(&mut self, win: WinId) {
        if let Some(z) = self.zone_of(win) {
            self.put(win, z);
        }
    }

    pub fn forget(&mut self, win: WinId) {
        self.assign.retain(|(w, _)| *w != win);
    }

    /// The emptiest zone (fewest windows; the first one on a tie).
    pub fn emptiest(&self) -> usize {
        (0..self.count())
            .min_by_key(|z| self.assign.iter().filter(|(_, zz)| zz == z).count())
            .unwrap_or(0)
    }

    /// Windows in zone `z`, oldest first.
    pub fn members(&self, z: usize) -> Vec<WinId> {
        self.assign
            .iter()
            .filter(|(_, zz)| *zz == z)
            .map(|(w, _)| *w)
            .collect()
    }
}

/// Screen rectangles of `zones` inside `usable`, `gap` apart.
pub fn zone_rects(zones: &[FRect], usable: Rect, gap: i32) -> Vec<Rect> {
    let g = gap as f64;
    let (uw, uh) = (usable.w as f64 + g, usable.h as f64 + g);
    zones
        .iter()
        .map(|z| {
            let x0 = (usable.x as f64 + z.x as f64 * uw).round();
            let y0 = (usable.y as f64 + z.y as f64 * uh).round();
            let x1 = (usable.x as f64 + (z.x + z.w) as f64 * uw).round() - g;
            let y1 = (usable.y as f64 + (z.y + z.h) as f64 * uh).round() - g;
            Rect::new(
                x0 as i32,
                y0 as i32,
                ((x1 - x0) as i32).max(1),
                ((y1 - y0) as i32).max(1),
            )
        })
        .collect()
}

/// Zone under the point `(x, y)`, if any.
pub fn zone_at(rects: &[Rect], x: i32, y: i32) -> Option<usize> {
    rects
        .iter()
        .position(|r| x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)
}

impl Strip {
    /// Turn zones on with `template` (or switch template), putting every
    /// window in a zone: windows keep their zone number where it still
    /// exists; the rest spread over the emptiest zones.
    pub fn zones_on(&mut self, template: ZoneTemplate) {
        let mut st = ZoneState::new(template);
        let focused = self.focused_win();
        let old = self.zones.take();
        for w in self.all_wins() {
            let z = old
                .as_ref()
                .and_then(|o| o.zone_of(w))
                .filter(|z| *z < st.count())
                .unwrap_or_else(|| st.emptiest());
            st.put(w, z);
        }
        if let Some(f) = focused {
            st.raise(f);
        }
        self.zones = Some(st);
        self.bento = None;
        self.scroll_x = 0;
    }

    pub fn zones_off(&mut self) {
        self.zones = None;
    }

    /// A window that just joined the strip goes into the emptiest zone.
    pub fn zone_adopt(&mut self, win: WinId) {
        if let Some(z) = self.zones.as_mut() {
            let e = z.emptiest();
            z.put(win, e);
        }
    }

    /// Put `win` in zone `zone` (a Shift+drag drop).
    pub fn zone_assign(&mut self, win: WinId, zone: usize) -> bool {
        match self.zones.as_mut() {
            Some(z) if zone < z.count() => {
                z.put(win, zone);
                self.focus_win(win);
                true
            }
            _ => false,
        }
    }

    /// Move the focused window to the next (`dir` = 1) or previous (-1) zone.
    pub fn zone_move(&mut self, dir: i32) -> bool {
        let Some(w) = self.focused_win() else {
            return false;
        };
        let Some(z) = self.zones.as_mut() else {
            return false;
        };
        let n = z.count() as i32;
        let next = z.zone_of(w).unwrap_or(0) as i32 + dir;
        if next < 0 || next >= n {
            return false;
        }
        z.put(w, next as usize);
        true
    }

    /// Focus the window showing in the next (`dir` = 1) or previous zone,
    /// skipping empty zones.
    pub fn zone_focus(&mut self, dir: i32) -> bool {
        let Some(w) = self.focused_win() else {
            return false;
        };
        let Some(z) = self.zones.as_ref() else {
            return false;
        };
        let n = z.count() as i32;
        let mut cur = z.zone_of(w).unwrap_or(0) as i32;
        loop {
            cur += dir;
            if cur < 0 || cur >= n {
                return false;
            }
            if let Some(top) = z.top_of(cur as usize) {
                return self.focus_win(top);
            }
        }
    }

    /// Cycle the windows that share the focused window's zone.
    pub fn zone_cycle(&mut self, dir: i32) -> bool {
        let Some(w) = self.focused_win() else {
            return false;
        };
        let Some(z) = self.zones.as_mut() else {
            return false;
        };
        let Some(zi) = z.zone_of(w) else { return false };
        let members = z.members(zi);
        if members.len() < 2 {
            return false;
        }
        let i = members.iter().position(|m| *m == w).unwrap_or(0) as i32;
        let next = members[(i + dir).rem_euclid(members.len() as i32) as usize];
        z.raise(next);
        self.focus_win(next)
    }
}

/// Where every window goes in zone mode: the top window of each zone fills
/// it; others in the same zone are parked until cycled to.
pub fn zone_plan(strip: &Strip, cfg: &LayoutConfig, area: &Area) -> Vec<Placed> {
    let Some(z) = strip.zones.as_ref() else {
        return Vec::new();
    };
    let rects = zone_rects(&z.template.zones(), usable(&area.work, cfg), cfg.inner_gap);
    strip
        .all_wins()
        .into_iter()
        .map(|w| {
            let zi = z.zone_of(w).unwrap_or(0).min(rects.len().saturating_sub(1));
            let r = rects.get(zi).copied().unwrap_or(area.work);
            if z.top_of(zi) == Some(w) {
                Placed {
                    win: w,
                    placement: Placement::Visible(r),
                    virt: Some(r),
                    size: (r.w, r.h),
                }
            } else {
                Placed {
                    win: w,
                    placement: Placement::Parked,
                    virt: None,
                    size: (r.w, r.h),
                }
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::layout::{Align, HardEdges};
    use crate::model::WidthSpec;

    const U: Rect = Rect {
        x: 10,
        y: 10,
        w: 1900,
        h: 1000,
    };

    fn strip_of(n: isize) -> Strip {
        let mut s = Strip::new();
        for i in 1..=n {
            s.push(WinId(i), WidthSpec::Fraction(0.5));
        }
        s
    }

    #[test]
    fn templates_cover_the_area_without_overlap() {
        for t in [
            ZoneTemplate::Columns(3),
            ZoneTemplate::Rows(2),
            ZoneTemplate::Grid { rows: 2, cols: 3 },
            ZoneTemplate::Priority,
            ZoneTemplate::MainAndSide,
        ] {
            let zs = t.zones();
            let area: f32 = zs.iter().map(|z| z.w * z.h).sum();
            assert!((area - 1.0).abs() < 1e-4, "{t:?} covers {area}");
            for (i, a) in zs.iter().enumerate() {
                for b in zs.iter().skip(i + 1) {
                    let ox = (a.x + a.w).min(b.x + b.w) - a.x.max(b.x);
                    let oy = (a.y + a.h).min(b.y + b.h) - a.y.max(b.y);
                    assert!(ox <= 1e-4 || oy <= 1e-4, "{t:?}: zones overlap");
                }
            }
        }
    }

    #[test]
    fn zone_rects_are_one_gap_apart_and_flush_with_the_edges() {
        let r = zone_rects(&ZoneTemplate::Columns(3).zones(), U, 10);
        assert_eq!(r[0].x, 10);
        assert_eq!(r[2].x + r[2].w, 1910);
        assert_eq!(r[1].x - (r[0].x + r[0].w), 10);
        assert_eq!(r[2].x - (r[1].x + r[1].w), 10);
        assert!(r.iter().all(|z| z.y == 10 && z.h == 1000));
        let m = zone_rects(&ZoneTemplate::MainAndSide.zones(), U, 10);
        assert_eq!(
            m[1].y + m[1].h + 10,
            m[2].y,
            "stacked side zones, one gap apart"
        );
        assert_eq!(m[2].y + m[2].h, 1010);
    }

    #[test]
    fn ids_round_trip_and_junk_is_rejected() {
        for t in [
            ZoneTemplate::Columns(4),
            ZoneTemplate::Rows(3),
            ZoneTemplate::Grid { rows: 2, cols: 2 },
            ZoneTemplate::Priority,
            ZoneTemplate::MainAndSide,
        ] {
            assert_eq!(ZoneTemplate::from_id(&t.id()), Some(t));
        }
        for bad in [
            "",
            "columns-0",
            "columns-99",
            "grid-2",
            "grid-9x9",
            "spiral",
        ] {
            assert_eq!(ZoneTemplate::from_id(bad), None, "{bad}");
        }
    }

    #[test]
    fn turning_zones_on_spreads_windows_over_the_emptiest_zones() {
        let mut s = strip_of(4);
        s.scroll_x = 300;
        s.zones_on(ZoneTemplate::Columns(3));
        let counts = s
            .zones
            .as_ref()
            .map(|z| (0..3).map(|i| z.members(i).len()).collect::<Vec<_>>());
        assert_eq!(counts, Some(vec![2, 1, 1]));
        assert_eq!(s.scroll_x, 0);
    }

    #[test]
    fn plan_shows_one_window_per_zone_and_parks_the_rest() {
        let mut s = strip_of(4);
        s.zones_on(ZoneTemplate::Columns(3));
        let area = Area {
            work: Rect::new(0, 0, 1920, 1020),
            hard: HardEdges::default(),
        };
        let cfg = LayoutConfig {
            inner_gap: 10,
            outer_gap: 10,
            align: Align::Edge,
            tab_bar: 35,
        };
        let p = zone_plan(&s, &cfg, &area);
        assert_eq!(p.len(), 4);
        let visible: Vec<Rect> = p
            .iter()
            .filter_map(|x| match x.placement {
                Placement::Visible(r) => Some(r),
                Placement::Parked => None,
            })
            .collect();
        assert_eq!(visible.len(), 3);
        assert!(visible.iter().any(|r| r.x == 10));
        assert!(visible.iter().any(|r| r.x + r.w == 1910));
    }

    #[test]
    fn moving_focusing_and_cycling_between_zones() {
        let mut s = strip_of(3);
        s.zones_on(ZoneTemplate::Columns(3));
        s.focus_win(WinId(1));
        assert!(s.zone_move(1));
        assert_eq!(s.zones.as_ref().and_then(|z| z.zone_of(WinId(1))), Some(1));
        assert!(!s.zone_move(-5), "no zone that way");
        assert!(s.zone_move(1));
        assert!(!s.zone_move(1), "already in the last zone");
        // Zone 2 now holds windows 3 and 1; cycling switches between them.
        assert_eq!(
            s.zones.as_ref().map(|z| z.members(2)),
            Some(vec![WinId(3), WinId(1)])
        );
        assert!(s.zone_cycle(1));
        assert_eq!(s.focused_win(), Some(WinId(3)));
        // Zone 1 still holds window 2; zone 0 is empty and is skipped.
        assert!(s.zone_focus(-1));
        assert_eq!(s.focused_win(), Some(WinId(2)));
        assert!(
            !s.zone_focus(-1),
            "zone 0 is empty and there is nothing further left"
        );
    }

    #[test]
    fn new_and_closed_windows_keep_zones_tidy() {
        let mut s = strip_of(2);
        s.zones_on(ZoneTemplate::Columns(3));
        s.push(WinId(9), WidthSpec::Fraction(0.5));
        s.zone_adopt(WinId(9));
        assert_eq!(
            s.zones.as_ref().and_then(|z| z.zone_of(WinId(9))),
            Some(2),
            "emptiest zone"
        );
        s.remove(WinId(9));
        assert_eq!(s.zones.as_ref().and_then(|z| z.zone_of(WinId(9))), None);
    }

    #[test]
    fn switching_templates_keeps_windows_in_their_zone_where_it_exists() {
        let mut s = strip_of(3);
        s.zones_on(ZoneTemplate::Columns(3));
        s.focus_win(WinId(3));
        s.zones_on(ZoneTemplate::MainAndSide);
        let z = s.zones.as_ref();
        assert_eq!(z.and_then(|z| z.zone_of(WinId(1))), Some(0));
        assert_eq!(z.and_then(|z| z.zone_of(WinId(3))), Some(2));
    }

    #[test]
    fn dropping_on_a_zone_assigns_it_and_out_of_range_is_refused() {
        let mut s = strip_of(2);
        s.zones_on(ZoneTemplate::Priority);
        assert!(s.zone_assign(WinId(2), 1));
        assert_eq!(s.zones.as_ref().and_then(|z| z.top_of(1)), Some(WinId(2)));
        assert!(!s.zone_assign(WinId(2), 7));
    }

    #[test]
    fn zone_at_finds_the_zone_under_the_pointer() {
        let r = zone_rects(&ZoneTemplate::Columns(2).zones(), U, 10);
        assert_eq!(zone_at(&r, 100, 500), Some(0));
        assert_eq!(zone_at(&r, 1800, 500), Some(1));
        assert_eq!(zone_at(&r, 960, 500), None, "in the gap");
    }
}
