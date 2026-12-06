//! Pure helpers for the overview (zoomed-out strip) and jump search.
//!
//! - [`fit_overview`]: shrink the strip's window rectangles so the whole
//!   strip fits on one screen, keeping their arrangement.
//! - [`step_selection`]: move a selection to the nearest tile in a direction.
//! - [`fuzzy_score`]: rank a window by how well a typed query matches its
//!   title or app name (letters in order, bonuses for word starts and runs).

use crate::geom::Rect;

/// Scale `rects` (screen coordinates, may extend far off-screen) so their
/// bounding box fits inside `screen`, leaving a margin and `label_h` below
/// each tile for its title. Returns the new rectangle for each input.
pub fn fit_overview(rects: &[Rect], screen: Rect, label_h: i32) -> Vec<Rect> {
    if rects.is_empty() {
        return Vec::new();
    }
    let x0 = rects.iter().map(|r| r.x).min().unwrap_or(0);
    let y0 = rects.iter().map(|r| r.y).min().unwrap_or(0);
    let x1 = rects.iter().map(|r| r.x + r.w).max().unwrap_or(1);
    let y1 = rects.iter().map(|r| r.y + r.h).max().unwrap_or(1);
    let (bw, bh) = ((x1 - x0).max(1) as f64, (y1 - y0).max(1) as f64);
    // Room: 90 % of the width, the height minus a band for the filter text
    // at the top and the titles under the tiles.
    let avail_w = screen.w as f64 * 0.9;
    let avail_h = (screen.h as f64 * 0.78 - label_h as f64).max(1.0);
    // Never enlarge: a single small window stays its size.
    let s = (avail_w / bw).min(avail_h / bh).min(0.85);
    let (cw, ch) = (bw * s, bh * s);
    let ox = screen.x as f64 + (screen.w as f64 - cw) / 2.0;
    let oy =
        screen.y as f64 + (screen.h as f64 - ch - label_h as f64) / 2.0 + screen.h as f64 * 0.04;
    rects
        .iter()
        .map(|r| {
            let x = ox + (r.x - x0) as f64 * s;
            let y = oy + (r.y - y0) as f64 * s;
            let w = (r.w as f64 * s).max(24.0);
            let h = (r.h as f64 * s).max(16.0);
            Rect::new(
                x.round() as i32,
                y.round() as i32,
                w.round() as i32,
                h.round() as i32,
            )
        })
        .collect()
}

/// Direction for [`step_selection`].
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Dir {
    Left,
    Right,
    Up,
    Down,
}

/// The tile nearest to `rects[from]` in direction `dir`, among the indices
/// `allowed` says yes to; `from` itself if there is none.
pub fn step_selection(
    rects: &[Rect],
    from: usize,
    dir: Dir,
    allowed: impl Fn(usize) -> bool,
) -> usize {
    let Some(cur) = rects.get(from) else {
        return from;
    };
    let (cx, cy) = (cur.x + cur.w / 2, cur.y + cur.h / 2);
    let mut best: Option<(i64, usize)> = None;
    for (i, r) in rects.iter().enumerate() {
        if i == from || !allowed(i) {
            continue;
        }
        let (x, y) = (r.x + r.w / 2, r.y + r.h / 2);
        let (dx, dy) = ((x - cx) as i64, (y - cy) as i64);
        let ahead = match dir {
            Dir::Left => dx < 0,
            Dir::Right => dx > 0,
            Dir::Up => dy < 0,
            Dir::Down => dy > 0,
        };
        if !ahead {
            continue;
        }
        // Prefer straight ahead: sideways distance counts three times.
        let (along, side) = match dir {
            Dir::Left | Dir::Right => (dx.abs(), dy.abs()),
            Dir::Up | Dir::Down => (dy.abs(), dx.abs()),
        };
        let cost = along + 3 * side;
        if best.is_none_or(|(c, _)| cost < c) {
            best = Some((cost, i));
        }
    }
    best.map_or(from, |(_, i)| i)
}

/// How well `query` matches `text` (case-insensitive): every query letter
/// must appear in order. Higher is better; `None` means no match. An empty
/// query matches everything with score 0.
pub fn fuzzy_score(query: &str, text: &str) -> Option<i32> {
    let q: Vec<char> = query
        .to_lowercase()
        .chars()
        .filter(|c| !c.is_whitespace())
        .collect();
    if q.is_empty() {
        return Some(0);
    }
    let t: Vec<char> = text.to_lowercase().chars().collect();
    let orig: Vec<char> = text.chars().collect();
    let mut score = 0i32;
    let mut qi = 0;
    let mut prev_match: Option<usize> = None;
    for (i, &c) in t.iter().enumerate() {
        if qi < q.len() && c == q[qi] {
            score += 1;
            // Start of a word ("Visual Studio Code" -> "vsc", "WindowsTerminal").
            let word_start = i == 0
                || !t[i - 1].is_alphanumeric()
                || (orig.get(i).is_some_and(|o| o.is_uppercase())
                    && orig.get(i - 1).is_some_and(|o| o.is_lowercase()));
            if word_start {
                score += 8;
            }
            // Consecutive letters.
            if prev_match.is_some_and(|p| p + 1 == i) {
                score += 5;
            }
            prev_match = Some(i);
            qi += 1;
        }
    }
    if qi < q.len() {
        return None;
    }
    // A match at the very start wins more; shorter texts win ties.
    if t.starts_with(&q) {
        score += 10;
    }
    Some(score * 4 - (t.len() as i32).min(200) / 10)
}

/// Best score of `query` against any of `fields` (title, app name, ...).
pub fn best_score(query: &str, fields: &[&str]) -> Option<i32> {
    fields.iter().filter_map(|f| fuzzy_score(query, f)).max()
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCREEN: Rect = Rect {
        x: 0,
        y: 0,
        w: 1920,
        h: 1080,
    };

    #[test]
    fn a_long_strip_shrinks_to_fit_the_screen_in_order() {
        // Five 900-px columns, most of them off-screen.
        let rects: Vec<Rect> = (0..5)
            .map(|i| Rect::new(-1800 + i * 910, 10, 900, 1000))
            .collect();
        let out = fit_overview(&rects, SCREEN, 30);
        assert!(
            out.iter()
                .all(|r| r.x >= 0 && r.x + r.w <= 1920 && r.y >= 0 && r.y + r.h <= 1080)
        );
        for w in out.windows(2) {
            assert!(w[0].x + w[0].w <= w[1].x, "order and gaps kept");
        }
        let left = out[0].x;
        let right = 1920 - (out[4].x + out[4].w);
        assert!((left - right).abs() <= 2, "centred: {left} vs {right}");
    }

    #[test]
    fn a_single_window_is_never_blown_up() {
        let out = fit_overview(&[Rect::new(100, 100, 400, 300)], SCREEN, 30);
        assert!(out[0].w <= 400 && out[0].h <= 300);
    }

    #[test]
    fn stacks_keep_their_vertical_arrangement() {
        let rects = [
            Rect::new(10, 10, 900, 490),
            Rect::new(10, 510, 900, 490),
            Rect::new(920, 10, 900, 1000),
        ];
        let out = fit_overview(&rects, SCREEN, 30);
        assert!(out[0].y + out[0].h <= out[1].y);
        assert_eq!(out[0].x, out[1].x);
        assert!(out[2].x > out[0].x);
    }

    #[test]
    fn arrows_move_to_the_nearest_tile_that_way() {
        let rects = [
            Rect::new(0, 0, 100, 50),
            Rect::new(0, 60, 100, 50),
            Rect::new(110, 0, 100, 110),
            Rect::new(220, 0, 100, 110),
        ];
        let all = |_: usize| true;
        assert_eq!(step_selection(&rects, 0, Dir::Right, all), 2);
        assert_eq!(step_selection(&rects, 2, Dir::Right, all), 3);
        assert_eq!(step_selection(&rects, 3, Dir::Right, all), 3, "edge: stay");
        assert_eq!(step_selection(&rects, 0, Dir::Down, all), 1);
        assert_eq!(step_selection(&rects, 1, Dir::Up, all), 0);
        assert_eq!(step_selection(&rects, 2, Dir::Left, all), 0);
        // Filtered: skip tiles that don't match.
        assert_eq!(step_selection(&rects, 0, Dir::Right, |i| i != 2), 3);
    }

    #[test]
    fn fuzzy_matches_letters_in_order_and_ranks_word_starts() {
        assert!(fuzzy_score("vsc", "Visual Studio Code").is_some());
        assert!(fuzzy_score("csv", "Visual Studio Code").is_none());
        assert_eq!(fuzzy_score("", "anything"), Some(0));
        let code = fuzzy_score("code", "Visual Studio Code").unwrap_or(0);
        let scattered = fuzzy_score("code", "cathode diode").unwrap_or(0);
        assert!(code > scattered, "{code} vs {scattered}");
        let start = fuzzy_score("chr", "Chrome").unwrap_or(0);
        let mid = fuzzy_score("chr", "Arch rocks").unwrap_or(0);
        assert!(start > mid);
        assert!(best_score("term", &["Untitled", "WindowsTerminal.exe"]).is_some());
    }
}
