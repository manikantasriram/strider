//! The strip: an ordered row of columns plus a scroll position (DESIGN.md 4).
//!
//! A column holds one or more windows ("tiles"):
//! - **Stacked**: tiles share the column top to bottom, each with a height
//!   weight you can grow or shrink.
//! - **Tabbed**: only the active tile shows, at full height; the others wait
//!   behind it and you switch with up/down (ChainYourMac-style tabs).

/// A window handle that is safe to pass between threads.
///
/// An `HWND` is a raw pointer, which Rust won't let cross threads. The number
/// itself stays valid, so we store it as an `isize` and only turn it back into
/// an `HWND` inside `strider-platform` (DESIGN.md 3.1, "HWND and threads").
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct WinId(pub isize);

/// How wide a column wants to be.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum WidthSpec {
    /// Share of the usable width, e.g. 0.5 = half. Values above 1.0 make a
    /// column wider than the screen (Paneru-style 1.5x / 2x).
    Fraction(f32),
    /// Exact width, used after the user drags a window edge or when an app
    /// refuses the size we asked for.
    Pixels(i32),
}

/// The default width presets cycled by the "cycle width" hotkey. The user
/// can edit the list in Settings (ChainYourMac: "you can edit them").
pub const WIDTH_PRESETS: [f32; 5] = [1.0 / 4.0, 1.0 / 3.0, 1.0 / 2.0, 2.0 / 3.0, 3.0 / 4.0];

/// Optional extra presets wider than the screen (Paneru-style, DESIGN.md 2.5).
pub const WIDE_PRESETS: [f32; 7] = [
    1.0 / 4.0,
    1.0 / 3.0,
    1.0 / 2.0,
    2.0 / 3.0,
    3.0 / 4.0,
    1.5,
    2.0,
];

/// Which screen edge a pinned column sticks to (DESIGN.md phase 2, M3).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PinSide {
    Left,
    Right,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ColumnMode {
    Stacked,
    Tabbed,
}

/// One window inside a column.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Tile {
    pub win: WinId,
    /// Share of the column height when stacked (1.0 = normal).
    pub weight: f32,
}

/// Height weights stay within these bounds so no tile vanishes.
pub const MIN_WEIGHT: f32 = 0.25;
pub const MAX_WEIGHT: f32 = 4.0;

#[derive(Clone, Debug, PartialEq)]
pub struct Column {
    /// Never empty: a column with no tiles is removed.
    pub tiles: Vec<Tile>,
    /// Index of the focused tile (the visible tab when tabbed).
    pub active: usize,
    pub mode: ColumnMode,
    pub width: WidthSpec,
    /// Width to go back to when the 100 % toggle is switched off.
    pub restore_width: Option<WidthSpec>,
    /// Pinned columns stay at a screen edge while the rest scrolls. They
    /// keep their place in `Strip::columns`, so unpinning puts them back
    /// exactly where they were in the strip.
    pub pinned: Option<PinSide>,
}

impl Column {
    pub fn new(win: WinId, width: WidthSpec) -> Self {
        Self {
            tiles: vec![Tile { win, weight: 1.0 }],
            active: 0,
            mode: ColumnMode::Stacked,
            width,
            restore_width: None,
            pinned: None,
        }
    }

    /// The column's focused window.
    pub fn win(&self) -> WinId {
        self.tiles[self.active].win
    }

    pub fn contains(&self, win: WinId) -> bool {
        self.tiles.iter().any(|t| t.win == win)
    }

    pub fn wins(&self) -> impl Iterator<Item = WinId> + '_ {
        self.tiles.iter().map(|t| t.win)
    }

    pub fn is_full(&self) -> bool {
        matches!(self.width, WidthSpec::Fraction(f) if (f - 1.0).abs() < 0.001)
    }
}

/// How a bento grid is arranged. Pressing Bento again moves to the next one.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BentoLayout {
    /// About sqrt(n) equal columns, windows filled top to bottom.
    Grid,
    /// The focused window gets a big tile (60 % of the width, full height);
    /// the others share the rest.
    Focus,
    /// Every window side by side, equal widths.
    Columns,
}

impl BentoLayout {
    pub fn next(self) -> BentoLayout {
        match self {
            BentoLayout::Grid => BentoLayout::Focus,
            BentoLayout::Focus => BentoLayout::Columns,
            BentoLayout::Columns => BentoLayout::Grid,
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            BentoLayout::Grid => "grid",
            BentoLayout::Focus => "focus",
            BentoLayout::Columns => "columns",
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Strip {
    pub columns: Vec<Column>,
    /// Viewport left edge in strip space (pixels from the first column).
    pub scroll_x: i32,
    /// Index of the focused column, if any.
    pub focused: Option<usize>,
    /// Each window's column width before the last bento, so "pop out all"
    /// gives every window its own width back.
    pub before_bento: Vec<(WinId, WidthSpec)>,
    /// Set while the strip is a bento grid: windows that open or close
    /// re-flow the grid so it always fits exactly one screen.
    pub bento: Option<BentoLayout>,
    /// Set while this display uses zones instead of the scrolling strip.
    pub zones: Option<crate::zones::ZoneState>,
    /// Windows that won't shrink to a bento cell (their app has a minimum
    /// height): bento gives each a full-height column instead of hiding it
    /// behind a tab.
    pub solo: Vec<WinId>,
}

impl Strip {
    pub fn new() -> Self {
        Self::default()
    }

    /// Number of columns.
    pub fn len(&self) -> usize {
        self.columns.len()
    }

    pub fn is_empty(&self) -> bool {
        self.columns.is_empty()
    }

    /// Number of windows across all columns.
    pub fn window_count(&self) -> usize {
        self.columns.iter().map(|c| c.tiles.len()).sum()
    }

    /// Every window, column by column, top to bottom.
    pub fn all_wins(&self) -> Vec<WinId> {
        self.columns.iter().flat_map(|c| c.wins()).collect()
    }

    /// Column holding `win`.
    pub fn index_of(&self, win: WinId) -> Option<usize> {
        self.columns.iter().position(|c| c.contains(win))
    }

    /// (column, tile) holding `win`.
    pub fn tile_of(&self, win: WinId) -> Option<(usize, usize)> {
        let c = self.index_of(win)?;
        let t = self.columns[c].tiles.iter().position(|t| t.win == win)?;
        Some((c, t))
    }

    pub fn focused_win(&self) -> Option<WinId> {
        self.focused.map(|i| self.columns[i].win())
    }

    /// Add a window at the right end (used when adopting existing windows).
    pub fn push(&mut self, win: WinId, width: WidthSpec) {
        if self.index_of(win).is_some() {
            return;
        }
        self.columns.push(Column::new(win, width));
        if self.focused.is_none() {
            self.focused = Some(self.columns.len() - 1);
        }
    }

    /// New windows open to the right of the focused column and take focus
    /// (DESIGN.md phase 1). Returns the new column's index.
    pub fn insert_right_of_focused(&mut self, win: WinId, width: WidthSpec) -> usize {
        if let Some(i) = self.index_of(win) {
            return i;
        }
        let at = match self.focused {
            Some(i) => i + 1,
            None => self.columns.len(),
        };
        self.columns.insert(at, Column::new(win, width));
        self.focused = Some(at);
        at
    }

    /// Insert a window as a new column at `at` (clamped), without changing focus.
    pub fn insert_at(&mut self, at: usize, win: WinId, width: WidthSpec) -> usize {
        if let Some(i) = self.index_of(win) {
            return i;
        }
        let at = at.min(self.columns.len());
        self.columns.insert(at, Column::new(win, width));
        if let Some(f) = self.focused.as_mut()
            && *f >= at
        {
            *f += 1;
        }
        if self.focused.is_none() {
            self.focused = Some(at);
        }
        at
    }

    /// Put two unpinned windows side by side in the scrolling area.
    /// Validate both selections before mutating anything (settings polls asynchronously).
    pub fn pair_windows(&mut self, left: WinId, right: WinId, percent: u8) -> bool {
        let share = match percent {
            33 => 1.0 / 3.0,
            50 => 0.5,
            67 => 2.0 / 3.0,
            25..=75 => f32::from(percent) / 100.0,
            _ => return false,
        };
        if left == right || self.zones.is_some() || self.bento.is_some() {
            return false;
        }
        for win in [left, right] {
            let Some(i) = self.index_of(win) else {
                return false;
            };
            if self.columns[i].pinned.is_some() {
                return false;
            }
        }
        self.remove(left);
        self.remove(right);
        self.columns.insert(0, Column::new(right, WidthSpec::Fraction(1.0 - share)));
        self.columns.insert(0, Column::new(left, WidthSpec::Fraction(share)));
        self.focused = Some(0);
        self.scroll_x = 0;
        true
    }

    /// Remove a window. An emptied column disappears; focus then moves to
    /// the left neighbour, like closing a tab.
    pub fn remove(&mut self, win: WinId) -> bool {
        if let Some(z) = self.zones.as_mut() {
            z.forget(win);
        }
        self.solo.retain(|w| *w != win);
        let Some((c, t)) = self.tile_of(win) else {
            return false;
        };
        let col = &mut self.columns[c];
        if col.tiles.len() > 1 {
            col.tiles.remove(t);
            if col.active >= col.tiles.len() || col.active > t {
                col.active = col.active.saturating_sub(1).min(col.tiles.len() - 1);
            }
            return true;
        }
        self.remove_column(c);
        true
    }

    fn remove_column(&mut self, i: usize) -> Column {
        let col = self.columns.remove(i);
        self.focused = match self.focused {
            _ if self.columns.is_empty() => None,
            Some(f) if f > i => Some(f - 1),
            Some(f) if f == i => Some(i.saturating_sub(1).min(self.columns.len() - 1)),
            other => other,
        };
        col
    }

    /// Set focus to the column (and tile) holding `win`.
    pub fn focus_win(&mut self, win: WinId) -> bool {
        match self.tile_of(win) {
            Some((c, t)) => {
                self.focused = Some(c);
                self.columns[c].active = t;
                true
            }
            None => false,
        }
    }

    /// Move focus one column left (`delta = -1`) or right (`delta = 1`).
    /// Stops at the ends instead of wrapping.
    pub fn focus_step(&mut self, delta: isize) -> Option<WinId> {
        let f = self.focused? as isize;
        let next = (f + delta).clamp(0, self.columns.len() as isize - 1) as usize;
        self.focused = Some(next);
        Some(self.columns[next].win())
    }

    /// Move focus up/down inside the focused column (switches tabs when
    /// tabbed). Stops at the ends.
    pub fn focus_vertical(&mut self, delta: isize) -> Option<WinId> {
        let col = &mut self.columns[self.focused?];
        let next = (col.active as isize + delta).clamp(0, col.tiles.len() as isize - 1) as usize;
        col.active = next;
        Some(col.win())
    }

    /// Swap the focused column with its neighbour; focus follows it.
    pub fn move_focused(&mut self, delta: isize) -> bool {
        let Some(f) = self.focused else { return false };
        let target = f as isize + delta;
        if target < 0 || target as usize >= self.columns.len() {
            return false;
        }
        self.columns.swap(f, target as usize);
        self.focused = Some(target as usize);
        true
    }

    /// Move the focused window up/down inside its stack.
    pub fn move_in_stack(&mut self, delta: isize) -> bool {
        let Some(f) = self.focused else { return false };
        let col = &mut self.columns[f];
        let target = col.active as isize + delta;
        if target < 0 || target as usize >= col.tiles.len() {
            return false;
        }
        col.tiles.swap(col.active, target as usize);
        col.active = target as usize;
        true
    }

    /// Stack: take the focused window out of its column and put it at the
    /// bottom of the neighbouring column (`delta` -1 = left, 1 = right).
    /// Its old column disappears if it was alone there.
    pub fn stack_into(&mut self, delta: isize) -> bool {
        let Some(f) = self.focused else { return false };
        let target = f as isize + delta;
        if target < 0 || target as usize >= self.columns.len() {
            return false;
        }
        let target = target as usize;
        let win = self.columns[f].win();
        let src_len = self.columns[f].tiles.len();
        let tile = if src_len > 1 {
            let col = &mut self.columns[f];
            let t = col.tiles.remove(col.active);
            col.active = col.active.min(col.tiles.len() - 1);
            t
        } else {
            self.remove_column(f).tiles[0]
        };
        // Removing a column left of the target shifts the target down.
        let target = if src_len == 1 && target > f {
            target - 1
        } else {
            target
        };
        let dest = &mut self.columns[target];
        dest.tiles.push(Tile { win, weight: 1.0 });
        dest.active = dest.tiles.len() - 1;
        let _ = tile;
        self.focused = Some(target);
        true
    }

    /// Pop out: the focused window leaves its stack and becomes its own
    /// column, just right of the stack. Returns false if it's already alone.
    pub fn pop_out(&mut self) -> bool {
        let Some(f) = self.focused else { return false };
        let col = &mut self.columns[f];
        if col.tiles.len() < 2 {
            return false;
        }
        let tile = col.tiles.remove(col.active);
        col.active = col.active.min(col.tiles.len() - 1);
        if col.tiles.len() == 1 {
            col.mode = ColumnMode::Stacked;
        }
        let width = col.width;
        let mut new_col = Column::new(tile.win, width);
        new_col.pinned = None;
        self.columns.insert(f + 1, new_col);
        self.focused = Some(f + 1);
        true
    }

    /// Pop out all: every stacked window gets its own column, side by side,
    /// in reading order (columns left to right, tiles top to bottom).
    pub fn pop_out_all(&mut self) -> bool {
        if self.columns.iter().all(|c| c.tiles.len() == 1) {
            return false;
        }
        let focused = self.focused_win();
        let mut out = Vec::new();
        for col in self.columns.drain(..) {
            for t in &col.tiles {
                let own = self
                    .before_bento
                    .iter()
                    .find(|(w, _)| *w == t.win)
                    .map(|(_, w)| *w);
                let mut c = Column::new(t.win, own.unwrap_or(col.width));
                c.pinned = if col.tiles.len() == 1 {
                    col.pinned
                } else {
                    None
                };
                c.restore_width = if col.tiles.len() == 1 {
                    col.restore_width
                } else {
                    None
                };
                out.push(c);
            }
        }
        self.columns = out;
        self.before_bento.clear();
        self.bento = None;
        if let Some(w) = focused {
            self.focus_win(w);
        }
        true
    }

    /// Bento: every window on the strip goes into one arrangement that fits
    /// the screen exactly. The first press makes a [`BentoLayout::Grid`];
    /// pressing again cycles Grid -> Focus -> Columns. Pins and tabs are
    /// dropped (the grid is the whole screen). Returns false when there is
    /// nothing to arrange.
    pub fn bento(&mut self) -> bool {
        let layout = self.bento.map_or(BentoLayout::Grid, BentoLayout::next);
        self.bento_with(layout)
    }

    /// Re-arrange in the current bento layout (after a window opened or
    /// closed). Does nothing outside bento mode; leaves bento mode when
    /// fewer than two windows are left.
    pub fn reflow_bento(&mut self) -> bool {
        match self.bento {
            Some(layout) if self.columns.iter().map(|c| c.tiles.len()).sum::<usize>() >= 2 => {
                let saved = std::mem::take(&mut self.before_bento);
                let done = self.bento_with(layout);
                // Keep the widths from before the first bento, adding any
                // window that is new since then.
                let mut merged = saved;
                for (w, spec) in std::mem::take(&mut self.before_bento) {
                    if !merged.iter().any(|(m, _)| *m == w) {
                        merged.push((w, spec));
                    }
                }
                self.before_bento = merged;
                done
            }
            Some(_) => {
                self.bento = None;
                false
            }
            None => false,
        }
    }

    /// Arrange every window in `layout`, fitting one screen.
    pub fn bento_with(&mut self, layout: BentoLayout) -> bool {
        self.zones = None;
        let focused = self.focused_win();
        let mut wins: Vec<WinId> = self
            .columns
            .iter()
            .flat_map(|c| c.tiles.iter().map(|t| t.win))
            .collect();
        let n = wins.len();
        if n < 2 {
            return false;
        }
        // Remember each window's own width (only on entering bento; a
        // reflow merges these into the saved list itself).
        let entering = self.bento.is_none();
        let own: Vec<(WinId, WidthSpec)> = self
            .columns
            .iter()
            .flat_map(|c| {
                c.tiles
                    .iter()
                    .map(move |t| (t.win, c.restore_width.unwrap_or(c.width)))
            })
            .collect();
        if entering || self.before_bento.is_empty() {
            self.before_bento = own;
        }
        // Windows that refused to shrink to a grid cell before get a
        // full-height column each; the rest share the other columns.
        let (solo, rest): (Vec<WinId>, Vec<WinId>) =
            wins.iter().partition(|w| self.solo.contains(w));
        let out = match layout {
            BentoLayout::Grid if !solo.is_empty() => {
                let total = bento_columns(n).max(solo.len() + usize::from(!rest.is_empty()));
                let share = 1.0 / total as f32;
                let mut cols: Vec<Column> = solo
                    .iter()
                    .map(|w| Column::new(*w, WidthSpec::Fraction(share)))
                    .collect();
                if !rest.is_empty() {
                    let rest_cols = total - solo.len();
                    cols.extend(grid_columns(&rest, rest_cols, share * rest_cols as f32));
                }
                cols
            }
            BentoLayout::Grid => grid_columns(&wins, bento_columns(n), 1.0),
            BentoLayout::Columns => wins
                .iter()
                .map(|w| Column::new(*w, WidthSpec::Fraction(1.0 / n as f32)))
                .collect(),
            BentoLayout::Focus => {
                // The focused window leads; the rest keep their order.
                let main = focused.filter(|w| wins.contains(w)).unwrap_or(wins[0]);
                wins.retain(|w| *w != main);
                let mut cols = vec![Column::new(main, WidthSpec::Fraction(0.6))];
                // Windows that can't shrink get a full-height side column.
                let (tall, small): (Vec<WinId>, Vec<WinId>) =
                    wins.iter().partition(|w| self.solo.contains(w));
                let side = small.len().div_ceil(3).clamp(1, 3) * usize::from(!small.is_empty());
                let n_side = (side + tall.len()).max(1);
                let each = 0.4 / n_side as f32;
                cols.extend(
                    tall.iter()
                        .map(|w| Column::new(*w, WidthSpec::Fraction(each))),
                );
                if !small.is_empty() {
                    cols.extend(grid_columns(&small, side, each * side as f32));
                }
                cols
            }
        };
        self.columns = out;
        self.scroll_x = 0;
        self.focused = Some(0);
        self.bento = Some(layout);
        if let Some(w) = focused {
            self.focus_win(w);
        }
        true
    }

    /// Does every column fit side by side on a screen `screen_w` wide
    /// (with `gap` between them)? `px` turns a width into pixels.
    pub fn fits(&self, screen_w: i32, gap: i32, px: impl Fn(WidthSpec) -> i32) -> bool {
        let total: i32 = self
            .columns
            .iter()
            .filter(|c| c.pinned.is_none())
            .map(|c| px(c.width))
            .sum::<i32>()
            + gap * (self.columns.len() as i32 - 1).max(0);
        total <= screen_w + 2
    }

    /// Toggle the focused column between stacked and tabbed.
    pub fn toggle_tabs(&mut self) -> Option<ColumnMode> {
        let col = &mut self.columns[self.focused?];
        col.mode = match col.mode {
            ColumnMode::Stacked => ColumnMode::Tabbed,
            ColumnMode::Tabbed => ColumnMode::Stacked,
        };
        Some(col.mode)
    }

    /// Make the focused window taller (`factor` > 1) or shorter (< 1) in
    /// its stack. Returns the new weight, or None if it isn't in a stack.
    pub fn resize_tile(&mut self, factor: f32) -> Option<f32> {
        let col = &mut self.columns[self.focused?];
        if col.tiles.len() < 2 || col.mode == ColumnMode::Tabbed {
            return None;
        }
        let t = &mut col.tiles[col.active];
        t.weight = (t.weight * factor).clamp(MIN_WEIGHT, MAX_WEIGHT);
        Some(t.weight)
    }

    /// Move the focused column to the next preset up (`forward`) or down,
    /// wrapping at the ends.
    ///
    /// `current` is the column's width as a fraction. The caller works it
    /// out (with `layout::fraction_of`) because a pixel width only means a
    /// fraction once you know the screen size.
    pub fn cycle_focused_width(
        &mut self,
        presets: &[f32],
        forward: bool,
        current: f32,
    ) -> Option<f32> {
        let f = self.focused?;
        if presets.is_empty() {
            return None;
        }
        let next = if forward {
            presets
                .iter()
                .copied()
                .find(|p| *p > current + 0.01)
                .unwrap_or(presets[0])
        } else {
            presets
                .iter()
                .rev()
                .copied()
                .find(|p| *p < current - 0.01)
                .unwrap_or(presets[presets.len() - 1])
        };
        let col = &mut self.columns[f];
        col.width = WidthSpec::Fraction(next);
        col.restore_width = None;
        Some(next)
    }

    /// Pin the focused column to `side`, or unpin it if it's already pinned
    /// there. Pinning to the other side moves it across. Returns the new state.
    pub fn toggle_focused_pin(&mut self, side: PinSide) -> Option<Option<PinSide>> {
        let f = self.focused?;
        let col = &mut self.columns[f];
        col.pinned = if col.pinned == Some(side) {
            None
        } else {
            Some(side)
        };
        Some(col.pinned)
    }

    /// Fill the screen with `n` windows: the focused column and its right-hand
    /// neighbours (reaching back near the end of the strip). One to three sit
    /// side by side; four make a 2x2 grid. Returns the first column used, or
    /// `None` (nothing changed) if there aren't enough unpinned columns.
    pub fn fill(&mut self, n: u8) -> Option<usize> {
        let n = n as usize;
        if !(1..=4).contains(&n) {
            return None;
        }
        let focused = self.focused_win()?;
        let free: Vec<usize> = (0..self.columns.len())
            .filter(|i| self.columns[*i].pinned.is_none())
            .collect();
        let at = free.iter().position(|i| Some(*i) == self.focused)?;
        if free.len() < n {
            return None;
        }
        let from = at.min(free.len() - n);
        let used = &free[from..from + n];
        if n == 4 {
            // Later column first, so the earlier indices stay valid.
            for pair in [[used[2], used[3]], [used[0], used[1]]] {
                let below = self.columns.remove(pair[1]);
                let col = &mut self.columns[pair[0]];
                col.tiles.extend(below.tiles);
                col.mode = ColumnMode::Stacked;
                for t in &mut col.tiles {
                    t.weight = 1.0;
                }
            }
        }
        // The 2x2 grid's second column moved left by one when its neighbour
        // was merged into the first.
        let cols: Vec<usize> = if n == 4 {
            vec![used[0], used[2] - 1]
        } else {
            used.to_vec()
        };
        let width = WidthSpec::Fraction(1.0 / cols.len() as f32);
        for i in &cols {
            self.columns[*i].width = width;
            self.columns[*i].restore_width = None;
        }
        self.bento = None;
        self.zones = None;
        self.focus_win(focused);
        Some(used[0])
    }

    /// Toggle the focused column between 100 % and its previous width.
    /// Returns `Some(true)` if it is now full width.
    pub fn toggle_focused_full(&mut self) -> Option<bool> {
        let f = self.focused?;
        let col = &mut self.columns[f];
        if col.is_full() {
            if let Some(prev) = col.restore_width.take() {
                col.width = prev;
                return Some(false);
            }
            // Already 100 % with nothing to go back to: stay full.
            return Some(true);
        }
        col.restore_width = Some(col.width);
        col.width = WidthSpec::Fraction(1.0);
        Some(true)
    }
}

/// `wins` in `cols` columns sharing `share` of the screen width, filled top
/// to bottom in order, earlier columns taking any extra window.
fn grid_columns(wins: &[WinId], cols: usize, share: f32) -> Vec<Column> {
    let n = wins.len();
    let cols = cols.clamp(1, n.max(1));
    let width = WidthSpec::Fraction(share / cols as f32);
    let mut it = wins.iter().copied();
    let mut out = Vec::with_capacity(cols);
    for j in 0..cols {
        let rows = n / cols + usize::from(j < n % cols);
        let mut col: Option<Column> = None;
        for _ in 0..rows {
            let Some(w) = it.next() else { break };
            match col.as_mut() {
                Some(c) => c.tiles.push(Tile {
                    win: w,
                    weight: 1.0,
                }),
                None => col = Some(Column::new(w, width)),
            }
        }
        out.extend(col);
    }
    out
}

/// Number of bento columns for `n` windows: the smallest c with c*c >= n
/// (2 -> 2 side by side, 3-4 -> 2x2, 5-9 -> 3 columns, ...).
pub fn bento_columns(n: usize) -> usize {
    let mut c = 1;
    while c * c < n {
        c += 1;
    }
    c
}

/// `target`'s arrangement (column order, stacks, widths, pins, focus,
/// bento), built from the windows `current` has now: windows that have
/// closed since are dropped, and windows `target` doesn't know keep their
/// own columns after the rest. Zones stay as they are now. Used by undo and
/// by saved layouts.
pub fn restore_like(current: &Strip, target: &Strip) -> Strip {
    use std::collections::HashSet;
    let live: HashSet<WinId> = current.all_wins().into_iter().collect();
    let mut out = target.clone();
    out.zones = current.zones.clone();
    for c in &mut out.columns {
        c.tiles.retain(|t| live.contains(&t.win));
        c.active = c.active.min(c.tiles.len().saturating_sub(1));
    }
    out.columns.retain(|c| !c.tiles.is_empty());
    let placed: HashSet<WinId> = out.all_wins().into_iter().collect();
    for c in &current.columns {
        let mut extra = c.clone();
        extra.tiles.retain(|t| !placed.contains(&t.win));
        if !extra.tiles.is_empty() {
            extra.active = extra.active.min(extra.tiles.len() - 1);
            out.columns.push(extra);
        }
    }
    out.before_bento.retain(|(w, _)| live.contains(w));
    out.focused = out
        .focused
        .filter(|f| *f < out.columns.len())
        .or((!out.columns.is_empty()).then_some(0));
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    const HALF: WidthSpec = WidthSpec::Fraction(0.5);

    #[test]
    fn bento_gives_a_window_that_cannot_shrink_its_own_full_height_column() {
        // 3 windows normally make a 2x2-style grid with two stacked.
        let mut s = strip_of(3);
        s.solo.push(WinId(1));
        assert!(s.bento());
        // Window 1 alone at full height; 2 and 3 share the other column.
        assert_eq!(shape(&s), vec![vec![1], vec![2, 3]]);
        let total: f32 = s
            .columns
            .iter()
            .map(|c| match c.width {
                WidthSpec::Fraction(f) => f,
                _ => 0.0,
            })
            .sum();
        assert!((total - 1.0).abs() < 1e-4, "fits one screen: {total}");
        // Every window is visible: no column is tabbed.
        assert!(s.columns.iter().all(|c| c.mode == ColumnMode::Stacked));
        // Focus layout: the stubborn window also gets its own side column.
        let mut f = strip_of(4);
        f.solo.push(WinId(3));
        assert!(f.bento_with(BentoLayout::Focus));
        assert!(
            f.columns
                .iter()
                .any(|c| c.tiles.len() == 1 && c.win() == WinId(3))
        );
        // Closing it forgets it.
        f.remove(WinId(3));
        assert!(f.solo.is_empty());
    }

    #[test]
    fn restore_like_brings_back_the_old_arrangement() {
        let before = strip_of(3); // [1] [2] [3]
        let mut now = before.clone();
        assert!(now.focus_win(WinId(2)));
        assert!(now.stack_into(-1)); // [1,2] [3]
        now.columns[0].width = WidthSpec::Fraction(1.0);
        let back = restore_like(&now, &before);
        assert_eq!(shape(&back), vec![vec![1], vec![2], vec![3]]);
        assert_eq!(back.columns[0].width, HALF);
    }

    #[test]
    fn restore_like_drops_closed_windows_and_keeps_new_ones() {
        let before = strip_of(3);
        let mut now = before.clone();
        now.remove(WinId(2)); // closed since
        now.push(WinId(9), HALF); // opened since
        let back = restore_like(&now, &before);
        assert_eq!(shape(&back), vec![vec![1], vec![3], vec![9]]);
        assert!(back.focused.is_some_and(|f| f < back.columns.len()));
        // Nothing left at all: an empty strip, no focus.
        let gone = restore_like(&Strip::new(), &before);
        assert!(gone.columns.is_empty() && gone.focused.is_none());
    }

    #[test]
    fn pair_from_one_tab_group_is_reversible() {
        let mut s = strip_of(4);
        let tile = s.columns.remove(3).tiles.remove(0);
        s.columns[2].tiles.push(tile);
        s.columns[2].mode = ColumnMode::Tabbed;
        s.columns[2].active = 1;
        s.focused = Some(2);
        s.scroll_x = 250;
        s.columns[0].pinned = Some(PinSide::Left);
        let before = s.clone();
        assert!(s.pair_windows(WinId(4), WinId(3), 67));
        assert_eq!(shape(&s), vec![vec![4], vec![3], vec![1], vec![2]]);
        assert_eq!(s.columns[0].width, WidthSpec::Fraction(2.0 / 3.0));
        assert_eq!(s.columns[2].pinned, Some(PinSide::Left));
        assert_eq!((s.focused, s.scroll_x), (Some(0), 0));
        assert_eq!(restore_like(&s, &before), before);
    }

    #[test]
    fn custom_pair_keeps_both_columns_and_undo_for_every_split() {
        for pct in 0..=u8::MAX {
            let mut strip = strip_of(4);
            let before = strip.clone();
            let applied = strip.pair_windows(WinId(3), WinId(1), pct);
            assert_eq!(applied, (25..=75).contains(&pct));
            if !applied {
                assert_eq!(strip, before);
                continue;
            }
            let expected = match pct {
                33 => 1.0 / 3.0,
                67 => 2.0 / 3.0,
                _ => f32::from(pct) / 100.0,
            };
            assert_eq!(strip.columns[0].width, WidthSpec::Fraction(expected));
            assert_eq!(strip.columns[1].width, WidthSpec::Fraction(1.0 - expected));
            assert_eq!(shape(&strip), vec![vec![3], vec![1], vec![2], vec![4]]);
            assert_eq!(restore_like(&strip, &before), before);
        }
    }

    #[test]
    fn pair_rejects_invalid_requests_atomically() {
        let mut s = strip_of(3);
        s.columns[0].pinned = Some(PinSide::Left);
        let before = s.clone();
        for (a, b, pct) in [(1, 2, 50), (2, 2, 50), (2, 9, 33), (2, 3, 99)] {
            assert!(!s.pair_windows(WinId(a), WinId(b), pct));
            assert_eq!(s, before);
        }
        assert!(s.pair_windows(WinId(3), WinId(2), 50));
        assert_eq!(s.columns[1].width, HALF);
        assert!(s.pair_windows(WinId(2), WinId(3), 33));
        assert_eq!(s.columns[0].width, WidthSpec::Fraction(1.0 / 3.0));
        assert!(s.bento());
        let grid = s.clone();
        assert!(!s.pair_windows(WinId(2), WinId(3), 50));
        assert_eq!(s, grid);
    }

    fn strip_of(n: isize) -> Strip {
        let mut s = Strip::new();
        for i in 1..=n {
            s.push(WinId(i), HALF);
        }
        s
    }

    /// Column contents as nested ids, e.g. [[1], [2, 3]].
    fn shape(s: &Strip) -> Vec<Vec<isize>> {
        s.columns
            .iter()
            .map(|c| c.wins().map(|w| w.0).collect())
            .collect()
    }

    fn order(s: &Strip) -> Vec<isize> {
        s.columns.iter().map(|c| c.win().0).collect()
    }

    #[test]
    fn new_window_opens_right_of_focused_and_takes_focus() {
        let mut s = strip_of(3);
        s.focused = Some(0);
        let at = s.insert_right_of_focused(WinId(9), HALF);
        assert_eq!(at, 1);
        assert_eq!(order(&s), vec![1, 9, 2, 3]);
        assert_eq!(s.focused_win(), Some(WinId(9)));
    }

    #[test]
    fn insert_into_empty_strip() {
        let mut s = Strip::new();
        s.insert_right_of_focused(WinId(1), HALF);
        assert_eq!(order(&s), vec![1]);
        assert_eq!(s.focused, Some(0));
    }

    #[test]
    fn insert_at_keeps_focus_on_same_window() {
        let mut s = strip_of(3);
        s.focused = Some(1);
        s.insert_at(0, WinId(9), HALF);
        assert_eq!(order(&s), vec![9, 1, 2, 3]);
        assert_eq!(s.focused_win(), Some(WinId(2)));
    }

    #[test]
    fn duplicate_insert_is_ignored() {
        let mut s = strip_of(2);
        s.insert_right_of_focused(WinId(2), HALF);
        assert_eq!(order(&s), vec![1, 2]);
    }

    #[test]
    fn removing_focused_moves_focus_left() {
        let mut s = strip_of(3);
        s.focused = Some(1);
        assert!(s.remove(WinId(2)));
        assert_eq!(order(&s), vec![1, 3]);
        assert_eq!(s.focused_win(), Some(WinId(1)));
    }

    #[test]
    fn removing_first_focused_keeps_focus_on_new_first() {
        let mut s = strip_of(3);
        s.focused = Some(0);
        s.remove(WinId(1));
        assert_eq!(s.focused_win(), Some(WinId(2)));
    }

    #[test]
    fn removing_left_of_focus_keeps_same_window_focused() {
        let mut s = strip_of(3);
        s.focused = Some(2);
        s.remove(WinId(1));
        assert_eq!(s.focused_win(), Some(WinId(3)));
    }

    #[test]
    fn removing_last_window_clears_focus() {
        let mut s = strip_of(1);
        s.remove(WinId(1));
        assert!(s.is_empty());
        assert_eq!(s.focused, None);
    }

    #[test]
    fn focus_step_clamps_at_ends() {
        let mut s = strip_of(3);
        s.focused = Some(0);
        assert_eq!(s.focus_step(-1), Some(WinId(1)));
        assert_eq!(s.focus_step(1), Some(WinId(2)));
        assert_eq!(s.focus_step(5), Some(WinId(3)));
    }

    #[test]
    fn move_focused_swaps_and_follows() {
        let mut s = strip_of(3);
        s.focused = Some(0);
        assert!(s.move_focused(1));
        assert_eq!(order(&s), vec![2, 1, 3]);
        assert_eq!(s.focused_win(), Some(WinId(1)));
        s.focused = Some(0);
        assert!(!s.move_focused(-1));
    }

    fn frac(s: &Strip) -> f32 {
        match s.columns[s.focused.unwrap()].width {
            WidthSpec::Fraction(f) => f,
            WidthSpec::Pixels(_) => panic!("expected a fraction"),
        }
    }

    #[test]
    fn width_cycle_goes_up_then_wraps() {
        let mut s = strip_of(1);
        assert_eq!(
            s.cycle_focused_width(&WIDTH_PRESETS, true, 0.5),
            Some(2.0 / 3.0)
        );
        assert_eq!(
            s.cycle_focused_width(&WIDTH_PRESETS, true, frac(&s)),
            Some(3.0 / 4.0)
        );
        assert_eq!(
            s.cycle_focused_width(&WIDTH_PRESETS, true, frac(&s)),
            Some(1.0 / 4.0)
        );
    }

    #[test]
    fn width_cycle_goes_down_then_wraps() {
        let mut s = strip_of(1);
        assert_eq!(
            s.cycle_focused_width(&WIDTH_PRESETS, false, 0.5),
            Some(1.0 / 3.0)
        );
        assert_eq!(
            s.cycle_focused_width(&WIDTH_PRESETS, false, frac(&s)),
            Some(1.0 / 4.0)
        );
        assert_eq!(
            s.cycle_focused_width(&WIDTH_PRESETS, false, frac(&s)),
            Some(3.0 / 4.0)
        );
    }

    #[test]
    fn custom_presets_and_empty_list() {
        let mut s = strip_of(1);
        assert_eq!(s.cycle_focused_width(&[0.4, 0.6], true, 0.5), Some(0.6));
        assert_eq!(s.cycle_focused_width(&[], true, 0.5), None);
    }

    #[test]
    fn odd_pixel_width_snaps_to_neighbouring_preset() {
        let mut s = strip_of(1);
        assert_eq!(s.cycle_focused_width(&WIDTH_PRESETS, true, 0.41), Some(0.5));
        assert_eq!(
            s.cycle_focused_width(&WIDTH_PRESETS, false, 0.41),
            Some(1.0 / 3.0)
        );
    }

    #[test]
    fn wide_presets_go_past_the_screen() {
        let mut s = strip_of(1);
        assert_eq!(s.cycle_focused_width(&WIDE_PRESETS, true, 0.75), Some(1.5));
        assert_eq!(s.cycle_focused_width(&WIDE_PRESETS, true, 1.5), Some(2.0));
        assert_eq!(s.cycle_focused_width(&WIDE_PRESETS, true, 2.0), Some(0.25));
    }

    #[test]
    fn full_toggle_remembers_previous_width() {
        let mut s = strip_of(1);
        s.columns[0].width = WidthSpec::Pixels(700);
        assert_eq!(s.toggle_focused_full(), Some(true));
        assert_eq!(s.columns[0].width, WidthSpec::Fraction(1.0));
        assert_eq!(s.toggle_focused_full(), Some(false));
        assert_eq!(s.columns[0].width, WidthSpec::Pixels(700));
    }

    #[test]
    fn cycling_while_full_forgets_the_old_width() {
        let mut s = strip_of(1);
        s.toggle_focused_full();
        s.cycle_focused_width(&WIDTH_PRESETS, true, 1.0);
        assert_eq!(s.columns[0].restore_width, None);
        assert_eq!(s.toggle_focused_full(), Some(true));
    }

    #[test]
    fn pin_toggles_and_switches_sides() {
        let mut s = strip_of(3);
        s.focused = Some(1);
        assert_eq!(
            s.toggle_focused_pin(PinSide::Left),
            Some(Some(PinSide::Left))
        );
        assert_eq!(
            s.toggle_focused_pin(PinSide::Right),
            Some(Some(PinSide::Right))
        );
        assert_eq!(s.toggle_focused_pin(PinSide::Right), Some(None));
        assert_eq!(order(&s), vec![1, 2, 3], "pinning never reorders the strip");
    }

    // ---- stacks, tabs, bento -------------------------------------------

    #[test]
    fn stack_into_right_neighbour() {
        let mut s = strip_of(3);
        s.focused = Some(0);
        assert!(s.stack_into(1));
        assert_eq!(shape(&s), vec![vec![2, 1], vec![3]]);
        assert_eq!(
            s.focused_win(),
            Some(WinId(1)),
            "the moved window keeps focus"
        );
    }

    #[test]
    fn stack_into_left_neighbour() {
        let mut s = strip_of(3);
        s.focused = Some(2);
        assert!(s.stack_into(-1));
        assert_eq!(shape(&s), vec![vec![1], vec![2, 3]]);
        assert_eq!(s.focused_win(), Some(WinId(3)));
    }

    #[test]
    fn stacking_from_a_stack_leaves_the_rest() {
        let mut s = strip_of(3);
        s.focused = Some(1);
        s.stack_into(-1); // [[1,2],[3]]
        s.focused = Some(0);
        s.columns[0].active = 0; // window 1
        assert!(s.stack_into(1));
        assert_eq!(shape(&s), vec![vec![2], vec![3, 1]]);
    }

    #[test]
    fn stack_at_the_edge_does_nothing() {
        let mut s = strip_of(2);
        s.focused = Some(0);
        assert!(!s.stack_into(-1));
        assert_eq!(shape(&s), vec![vec![1], vec![2]]);
    }

    #[test]
    fn pop_out_makes_its_own_column_to_the_right() {
        let mut s = strip_of(3);
        s.focused = Some(0);
        s.stack_into(1); // [[2,1],[3]], focus on 1
        assert!(s.pop_out());
        assert_eq!(shape(&s), vec![vec![2], vec![1], vec![3]]);
        assert_eq!(s.focused_win(), Some(WinId(1)));
        assert!(!s.pop_out(), "already alone");
    }

    #[test]
    fn focus_vertical_and_reorder_within_stack() {
        let mut s = strip_of(3);
        s.focused = Some(1);
        s.stack_into(-1);
        s.focused = Some(0);
        s.focus_win(WinId(3));
        s.stack_into(-1); // [[1,2,3]] focus 3
        assert_eq!(shape(&s), vec![vec![1, 2, 3]]);
        assert_eq!(s.focus_vertical(-1), Some(WinId(2)));
        assert_eq!(s.focus_vertical(-5), Some(WinId(1)));
        assert!(s.move_in_stack(1));
        assert_eq!(shape(&s), vec![vec![2, 1, 3]]);
        assert_eq!(s.focused_win(), Some(WinId(1)));
        assert!(!s.move_in_stack(-5));
    }

    #[test]
    fn removing_a_stacked_window_keeps_the_column() {
        let mut s = strip_of(2);
        s.focused = Some(1);
        s.stack_into(-1); // [[1,2]] focus 2
        assert!(s.remove(WinId(2)));
        assert_eq!(shape(&s), vec![vec![1]]);
        assert_eq!(s.focused_win(), Some(WinId(1)));
        assert_eq!(s.window_count(), 1);
    }

    #[test]
    fn tabs_toggle_and_switch() {
        let mut s = strip_of(2);
        s.focused = Some(1);
        s.stack_into(-1);
        assert_eq!(s.toggle_tabs(), Some(ColumnMode::Tabbed));
        assert_eq!(
            s.focus_vertical(-1),
            Some(WinId(1)),
            "up switches to the previous tab"
        );
        assert_eq!(s.resize_tile(1.2), None, "no heights in tab mode");
        assert_eq!(s.toggle_tabs(), Some(ColumnMode::Stacked));
    }

    #[test]
    fn taller_and_shorter_are_clamped() {
        let mut s = strip_of(2);
        s.focused = Some(1);
        s.stack_into(-1);
        assert_eq!(s.resize_tile(1.5), Some(1.5));
        for _ in 0..10 {
            s.resize_tile(2.0);
        }
        assert_eq!(s.resize_tile(1.0), Some(MAX_WEIGHT));
        for _ in 0..20 {
            s.resize_tile(0.5);
        }
        assert_eq!(s.resize_tile(1.0), Some(MIN_WEIGHT));
    }

    #[test]
    fn bento_pairs_columns_into_a_grid_and_pop_out_all_undoes_it() {
        let mut s = strip_of(5);
        s.focused = Some(2);
        assert!(s.bento());
        assert_eq!(shape(&s), vec![vec![1, 2], vec![3, 4], vec![5]]);
        assert_eq!(s.focused_win(), Some(WinId(3)), "focus follows the window");
        assert!(s.pop_out_all());
        assert_eq!(shape(&s), vec![vec![1], vec![2], vec![3], vec![4], vec![5]]);
        assert_eq!(s.focused_win(), Some(WinId(3)));
        assert!(!s.pop_out_all(), "nothing stacked any more");
    }

    #[test]
    fn bento_puts_every_window_in_one_grid_even_pinned_ones() {
        let mut s = strip_of(3);
        s.columns[0].pinned = Some(PinSide::Left);
        assert!(s.bento());
        assert_eq!(shape(&s), vec![vec![1, 2], vec![3]]);
        assert!(s.columns.iter().all(|c| c.pinned.is_none()));
        assert!(
            s.columns
                .iter()
                .all(|c| c.width == WidthSpec::Fraction(0.5))
        );
    }

    #[test]
    fn bento_grid_shapes_fit_one_screen() {
        assert_eq!(bento_columns(2), 2);
        assert_eq!(bento_columns(4), 2);
        assert_eq!(bento_columns(5), 3);
        assert_eq!(bento_columns(9), 3);
        assert_eq!(bento_columns(10), 4);
        for n in 2..=16usize {
            let mut s = strip_of(n as isize);
            s.scroll_x = 500;
            assert!(s.bento());
            let c = bento_columns(n);
            assert_eq!(s.columns.len(), c, "n={n}");
            assert_eq!(
                s.columns.iter().map(|c| c.tiles.len()).sum::<usize>(),
                n,
                "every window kept"
            );
            let rows: Vec<usize> = s.columns.iter().map(|c| c.tiles.len()).collect();
            assert!(
                rows.iter().max().unwrap_or(&0) - rows.iter().min().unwrap_or(&0) <= 1,
                "balanced: {rows:?}"
            );
            assert_eq!(s.scroll_x, 0);
            assert!(s.fits(1900, 10, |w| match w {
                WidthSpec::Fraction(f) => ((1900.0 - 10.0 * (c as f32 - 1.0)) * f).floor() as i32,
                WidthSpec::Pixels(p) => p,
            }));
        }
        let mut one = strip_of(1);
        assert!(!one.bento());
    }

    fn fractions(s: &Strip) -> f32 {
        s.columns
            .iter()
            .map(|c| match c.width {
                WidthSpec::Fraction(f) => f,
                WidthSpec::Pixels(_) => 0.0,
            })
            .sum()
    }

    #[test]
    fn bento_cycles_grid_focus_columns_and_always_fills_one_screen() {
        let mut s = strip_of(5);
        s.focused = Some(3);
        assert!(s.bento());
        assert_eq!(s.bento, Some(BentoLayout::Grid));
        assert_eq!(shape(&s), vec![vec![1, 2], vec![3, 4], vec![5]]);
        assert!((fractions(&s) - 1.0).abs() < 1e-4);

        assert!(s.bento());
        assert_eq!(s.bento, Some(BentoLayout::Focus));
        assert_eq!(
            shape(&s)[0],
            vec![4],
            "the focused window gets the big tile"
        );
        assert_eq!(s.columns[0].width, WidthSpec::Fraction(0.6));
        assert_eq!(s.focused_win(), Some(WinId(4)));
        assert_eq!(
            shape(&s)[1..].concat(),
            vec![1, 2, 3, 5],
            "others keep their order"
        );
        assert!((fractions(&s) - 1.0).abs() < 1e-4);

        assert!(s.bento());
        assert_eq!(s.bento, Some(BentoLayout::Columns));
        assert_eq!(s.columns.len(), 5);
        assert!((fractions(&s) - 1.0).abs() < 1e-4);

        assert!(s.bento());
        assert_eq!(s.bento, Some(BentoLayout::Grid), "and round again");
    }

    #[test]
    fn focus_layout_fits_for_any_number_of_windows() {
        for n in 2..=12isize {
            let mut s = strip_of(n);
            assert!(s.bento_with(BentoLayout::Focus));
            assert!((fractions(&s) - 1.0).abs() < 1e-4, "n={n}");
            assert_eq!(
                s.columns.iter().map(|c| c.tiles.len()).sum::<usize>(),
                n as usize
            );
            assert!(s.columns.len() <= 4, "n={n}: at most 3 side columns");
        }
    }

    #[test]
    fn opening_or_closing_a_window_reflows_the_bento_grid() {
        let mut s = strip_of(4);
        s.columns[1].width = WidthSpec::Pixels(700);
        assert!(s.bento());
        // A window opens beside the grid at its own width...
        s.insert_right_of_focused(WinId(9), HALF);
        assert!(s.reflow_bento());
        assert_eq!(s.columns.iter().map(|c| c.tiles.len()).sum::<usize>(), 5);
        assert!((fractions(&s) - 1.0).abs() < 1e-4, "still one screen");
        // ...and one closes.
        s.remove(WinId(1));
        assert!(s.reflow_bento());
        assert!((fractions(&s) - 1.0).abs() < 1e-4);
        // Widths from before the first bento survive the reflows.
        assert!(s.pop_out_all());
        let w2 = s
            .columns
            .iter()
            .find(|c| c.win() == WinId(2))
            .map(|c| c.width);
        assert_eq!(w2, Some(WidthSpec::Pixels(700)));
        assert_eq!(s.bento, None);
    }

    #[test]
    fn bento_mode_ends_when_one_window_is_left() {
        let mut s = strip_of(2);
        assert!(s.bento());
        s.remove(WinId(2));
        assert!(!s.reflow_bento());
        assert_eq!(s.bento, None);
        let mut plain = strip_of(3);
        assert!(!plain.reflow_bento(), "outside bento mode nothing changes");
    }

    #[test]
    fn pop_out_all_after_bento_gives_each_window_its_own_width_back() {
        let mut s = strip_of(4);
        s.columns[2].width = WidthSpec::Pixels(700);
        assert!(s.bento());
        assert!(s.pop_out_all());
        let widths: Vec<WidthSpec> = s.columns.iter().map(|c| c.width).collect();
        assert_eq!(widths, vec![HALF, HALF, WidthSpec::Pixels(700), HALF]);
        assert!(s.before_bento.is_empty());
    }
}

#[cfg(test)]
mod fill_tests {
    use super::*;

    fn strip(n: isize) -> Strip {
        let mut s = Strip::new();
        for i in 1..=n {
            s.push(WinId(i), WidthSpec::Fraction(0.5));
        }
        s
    }

    #[test]
    fn fill_gives_the_focused_window_and_its_neighbours_equal_widths() {
        for n in 1..=3u8 {
            let mut s = strip(5);
            s.focus_win(WinId(2));
            assert_eq!(s.fill(n), Some(1));
            for column in &s.columns[1..=n as usize] {
                assert_eq!(column.width, WidthSpec::Fraction(1.0 / n as f32));
            }
            assert_eq!(s.columns[4].width, WidthSpec::Fraction(0.5), "others are untouched");
            assert_eq!(s.focused_win(), Some(WinId(2)));
        }
    }

    #[test]
    fn fill_near_the_end_reaches_back_so_the_screen_is_full() {
        let mut s = strip(4);
        s.focus_win(WinId(4));
        assert_eq!(s.fill(3), Some(1));
        assert_eq!(s.focused_win(), Some(WinId(4)));
    }

    #[test]
    fn fill_four_makes_a_two_by_two_grid_and_keeps_every_window() {
        let mut s = strip(6);
        s.focus_win(WinId(3));
        assert_eq!(s.fill(4), Some(2));
        assert_eq!(s.len(), 4);
        assert_eq!(s.columns[2].wins().collect::<Vec<_>>(), [WinId(3), WinId(4)]);
        assert_eq!(s.columns[3].wins().collect::<Vec<_>>(), [WinId(5), WinId(6)]);
        assert_eq!(s.window_count(), 6);
        assert_eq!(s.focused_win(), Some(WinId(3)));
    }

    #[test]
    fn fill_refuses_when_there_are_too_few_windows() {
        let mut s = strip(2);
        let before = s.clone();
        assert_eq!(s.fill(3), None);
        assert_eq!(s.fill(0), None);
        assert_eq!(s.fill(5), None);
        assert_eq!(s, before);
        assert_eq!(Strip::new().fill(1), None);
    }

    #[test]
    fn fill_skips_pinned_columns() {
        let mut s = strip(4);
        s.columns[1].pinned = Some(PinSide::Left);
        s.focus_win(WinId(1));
        assert_eq!(s.fill(2), Some(0));
        assert_eq!(s.columns[2].width, WidthSpec::Fraction(0.5));
        s.focus_win(WinId(2));
        assert_eq!(s.fill(2), None, "a pinned window already has its place");
    }
}
