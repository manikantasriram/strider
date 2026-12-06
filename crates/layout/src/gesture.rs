//! Turns raw touchpad finger positions into swipe gestures.
//!
//! The platform layer feeds one [`Frame`] per touchpad report (finger
//! positions scaled to 0..1 of the pad). [`Recognizer`] watches for three or
//! more fingers moving together and reports:
//! - [`Gesture::Begin`] once they have moved far enough to be a swipe (so a
//!   resting hand or a 3-finger tap does nothing),
//! - [`Gesture::Pan`] for every movement after that (for 1:1 panning),
//! - [`Gesture::End`] when the fingers lift, with the release velocity (for
//!   momentum) and the total movement (for flick-style actions).
//!
//! Fingers rarely land or lift at exactly the same moment, so the finger
//! count is taken when the swipe starts, and a change in which fingers are
//! down re-anchors the centre instead of making it jump.

use std::collections::VecDeque;

/// One finger on the pad. `x`/`y` are 0..1 across the pad (y grows down).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Contact {
    pub id: u32,
    pub x: f32,
    pub y: f32,
}

/// All fingers on the pad at one moment.
#[derive(Clone, Debug, PartialEq)]
pub struct Frame {
    pub contacts: Vec<Contact>,
    /// Milliseconds, any steady clock.
    pub t_ms: u64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Axis {
    Horizontal,
    Vertical,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Gesture {
    /// A swipe with this many fingers started, mostly along `axis`.
    Begin { fingers: u8, axis: Axis },
    /// The fingers moved by this much since the last event (pad units).
    Pan { dx: f32, dy: f32 },
    /// The fingers lifted. `vx`/`vy` in pad widths per second at release;
    /// `dx`/`dy` the whole movement since the fingers landed.
    End {
        fingers: u8,
        axis: Axis,
        vx: f32,
        vy: f32,
        dx: f32,
        dy: f32,
    },
}

/// How far (in pad units) the fingers must move before it's a swipe.
pub const START_DISTANCE: f32 = 0.02;
/// Fewer fingers than this is ordinary pointing or two-finger scrolling.
pub const MIN_FINGERS: usize = 3;
/// Velocity is measured over this window before release.
const VELOCITY_MS: u64 = 90;

#[derive(Debug, Default)]
pub struct Recognizer {
    /// Fingers are down (3+), possibly not yet a swipe.
    tracking: bool,
    /// The swipe has begun (moved past START_DISTANCE).
    started: bool,
    /// A swipe ended but fingers are still down.
    cooldown: bool,
    fingers: u8,
    axis: Option<Axis>,
    ids: Vec<u32>,
    last: (f32, f32),
    /// Movement since landing (sum of deltas, so re-anchoring can't jump it).
    moved: (f32, f32),
    samples: VecDeque<(u64, f32, f32)>,
}

fn centroid(c: &[Contact]) -> (f32, f32) {
    let n = c.len().max(1) as f32;
    (
        c.iter().map(|p| p.x).sum::<f32>() / n,
        c.iter().map(|p| p.y).sum::<f32>() / n,
    )
}

impl Recognizer {
    pub fn new() -> Self {
        Self::default()
    }

    /// Is a swipe in progress (begun and not ended)?
    pub fn active(&self) -> bool {
        self.started
    }

    /// Feed one frame; returns what happened (often nothing).
    pub fn frame(&mut self, f: &Frame) -> Vec<Gesture> {
        let mut out = Vec::new();
        let n = f.contacts.len();
        if self.cooldown {
            // A swipe just ended: wait for the hand to come off before the
            // next one, so lifting one of four fingers doesn't start a
            // three-finger swipe.
            if n < MIN_FINGERS {
                self.cooldown = false;
            }
            return out;
        }
        if !self.tracking {
            if n >= MIN_FINGERS {
                self.tracking = true;
                self.started = false;
                self.fingers = n as u8;
                self.ids = ids_of(&f.contacts);
                self.last = centroid(&f.contacts);
                self.moved = (0.0, 0.0);
                self.samples.clear();
            }
            return out;
        }
        // The first finger to lift ends a swipe: speed and distance are
        // measured right then, not whenever the last finger gets off.
        if self.started && n < self.fingers as usize {
            let (vx, vy) = self.velocity(f.t_ms);
            out.push(Gesture::End {
                fingers: self.fingers,
                axis: self.axis.unwrap_or(Axis::Horizontal),
                vx,
                vy,
                dx: self.moved.0,
                dy: self.moved.1,
            });
            *self = Recognizer {
                cooldown: n >= MIN_FINGERS,
                ..Recognizer::default()
            };
            return out;
        }
        // Not a swipe yet and too few fingers: it was a tap or a rest.
        if !self.started && n < MIN_FINGERS {
            *self = Recognizer::default();
            return out;
        }
        let ids = ids_of(&f.contacts);
        let c = centroid(&f.contacts);
        if ids != self.ids {
            // A finger landed or lifted: re-anchor so the centre doesn't jump.
            self.ids = ids;
            self.last = c;
            if !self.started && n >= MIN_FINGERS {
                self.fingers = self.fingers.max(n as u8);
            }
            return out;
        }
        let (dx, dy) = (c.0 - self.last.0, c.1 - self.last.1);
        self.last = c;
        self.moved.0 += dx;
        self.moved.1 += dy;
        self.samples.push_back((f.t_ms, dx, dy));
        while self
            .samples
            .front()
            .is_some_and(|(t, _, _)| f.t_ms.saturating_sub(*t) > VELOCITY_MS)
        {
            self.samples.pop_front();
        }
        if !self.started {
            let dist = (self.moved.0.powi(2) + self.moved.1.powi(2)).sqrt();
            if dist < START_DISTANCE || n < MIN_FINGERS {
                return out;
            }
            self.started = true;
            let axis = if self.moved.0.abs() >= self.moved.1.abs() {
                Axis::Horizontal
            } else {
                Axis::Vertical
            };
            self.axis = Some(axis);
            out.push(Gesture::Begin {
                fingers: self.fingers,
                axis,
            });
            // Everything moved so far counts, so nothing is lost to the threshold.
            out.push(Gesture::Pan {
                dx: self.moved.0,
                dy: self.moved.1,
            });
            return out;
        }
        if dx != 0.0 || dy != 0.0 {
            out.push(Gesture::Pan { dx, dy });
        }
        out
    }

    fn velocity(&self, now: u64) -> (f32, f32) {
        let recent: Vec<_> = self
            .samples
            .iter()
            .filter(|(t, _, _)| now.saturating_sub(*t) <= VELOCITY_MS)
            .collect();
        let Some(first) = recent.first() else {
            return (0.0, 0.0);
        };
        let span = now.saturating_sub(first.0).max(16) as f32 / 1000.0;
        let sx: f32 = recent.iter().map(|s| s.1).sum();
        let sy: f32 = recent.iter().map(|s| s.2).sum();
        (sx / span, sy / span)
    }
}

/// Puts touchpad reports back together into whole frames.
///
/// A precision touchpad says how many fingers are down (the contact count)
/// in the first report of a moment; if there are more fingers than fit in
/// one report, the rest follow in reports with a count of 0 ("hybrid
/// mode"). Fingers whose tip switch is off are lifting and are left out.
#[derive(Debug, Default)]
pub struct Assembler {
    expected: usize,
    seen: usize,
    contacts: Vec<Contact>,
}

impl Assembler {
    pub fn new() -> Self {
        Self::default()
    }

    /// One report: its contact count and its finger slots (finger, tip
    /// down). Returns a frame once every finger of the moment is in.
    pub fn push(&mut self, count: usize, fingers: &[(Contact, bool)], t_ms: u64) -> Option<Frame> {
        if count > 0 {
            self.expected = count;
            self.seen = 0;
            self.contacts.clear();
        } else if self.expected == 0 {
            // Nothing pending and no fingers: everything lifted.
            return Some(Frame {
                contacts: Vec::new(),
                t_ms,
            });
        }
        for (c, tip) in fingers {
            if self.seen >= self.expected {
                break; // unused slots can hold stale data
            }
            self.seen += 1;
            if *tip {
                self.contacts.push(*c);
            }
        }
        if self.seen >= self.expected {
            self.expected = 0;
            return Some(Frame {
                contacts: std::mem::take(&mut self.contacts),
                t_ms,
            });
        }
        None
    }
}

fn ids_of(c: &[Contact]) -> Vec<u32> {
    let mut v: Vec<u32> = c.iter().map(|p| p.id).collect();
    v.sort_unstable();
    v
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fr(t: u64, pts: &[(u32, f32, f32)]) -> Frame {
        Frame {
            contacts: pts.iter().map(|&(id, x, y)| Contact { id, x, y }).collect(),
            t_ms: t,
        }
    }

    fn three(t: u64, x: f32) -> Frame {
        fr(t, &[(1, x, 0.5), (2, x + 0.1, 0.5), (3, x + 0.2, 0.5)])
    }

    #[test]
    fn a_three_finger_swipe_begins_pans_and_ends_with_velocity() {
        let mut r = Recognizer::new();
        assert!(r.frame(&three(0, 0.2)).is_empty());
        assert!(
            r.frame(&three(8, 0.21)).is_empty(),
            "under the start distance"
        );
        let ev = r.frame(&three(16, 0.23));
        assert_eq!(
            ev[0],
            Gesture::Begin {
                fingers: 3,
                axis: Axis::Horizontal
            }
        );
        assert!(matches!(ev[1], Gesture::Pan { dx, .. } if (dx - 0.03).abs() < 1e-4));
        let ev = r.frame(&three(24, 0.27));
        assert!(matches!(ev[0], Gesture::Pan { dx, .. } if (dx - 0.04).abs() < 1e-4));
        let ev = r.frame(&fr(32, &[]));
        match ev[0] {
            Gesture::End {
                fingers, vx, dx, ..
            } => {
                assert_eq!(fingers, 3);
                assert!(vx > 1.0, "fast flick: {vx}");
                assert!((dx - 0.07).abs() < 1e-4);
            }
            ref e => panic!("expected End, got {e:?}"),
        }
        assert!(!r.active());
    }

    #[test]
    fn two_fingers_and_resting_fingers_do_nothing() {
        let mut r = Recognizer::new();
        for t in 0..10 {
            let x = 0.2 + t as f32 * 0.05;
            assert!(
                r.frame(&fr(t * 8, &[(1, x, 0.5), (2, x + 0.1, 0.5)]))
                    .is_empty()
            );
        }
        let mut r = Recognizer::new();
        for t in 0..10 {
            assert!(
                r.frame(&three(t * 8, 0.3 + t as f32 * 0.001)).is_empty(),
                "tiny jitter"
            );
        }
        assert!(
            r.frame(&fr(100, &[])).is_empty(),
            "a tap ends with no event"
        );
    }

    #[test]
    fn a_finger_landing_late_re_anchors_instead_of_jumping() {
        let mut r = Recognizer::new();
        r.frame(&three(0, 0.2));
        // A 4th finger lands far to the right: the centre would jump.
        let four = |t, x: f32| {
            fr(
                t,
                &[
                    (1, x, 0.5),
                    (2, x + 0.1, 0.5),
                    (3, x + 0.2, 0.5),
                    (4, x + 0.3, 0.5),
                ],
            )
        };
        assert!(r.frame(&four(8, 0.2)).is_empty());
        let ev = r.frame(&four(16, 0.25));
        assert_eq!(
            ev[0],
            Gesture::Begin {
                fingers: 4,
                axis: Axis::Horizontal
            }
        );
        assert!(matches!(ev[1], Gesture::Pan { dx, .. } if (dx - 0.05).abs() < 1e-4));
    }

    #[test]
    fn vertical_swipes_lock_to_the_vertical_axis() {
        let mut r = Recognizer::new();
        let up = |t, y: f32| fr(t, &[(1, 0.3, y), (2, 0.4, y), (3, 0.5, y), (4, 0.6, y)]);
        r.frame(&up(0, 0.8));
        let ev = r.frame(&up(8, 0.7));
        assert_eq!(
            ev[0],
            Gesture::Begin {
                fingers: 4,
                axis: Axis::Vertical
            }
        );
        let ev = r.frame(&fr(16, &[]));
        assert!(matches!(ev[0], Gesture::End { axis: Axis::Vertical, dy, .. } if dy < -0.09));
    }

    #[test]
    fn lifting_one_of_four_fingers_ends_the_swipe_and_starts_nothing_new() {
        let mut r = Recognizer::new();
        let four = |t, x: f32| {
            fr(
                t,
                &[
                    (1, x, 0.5),
                    (2, x + 0.1, 0.5),
                    (3, x + 0.2, 0.5),
                    (4, x + 0.3, 0.5),
                ],
            )
        };
        let three = |t, x: f32| fr(t, &[(1, x, 0.5), (2, x + 0.1, 0.5), (3, x + 0.2, 0.5)]);
        r.frame(&four(0, 0.1));
        r.frame(&four(10, 0.2));
        let ev = r.frame(&four(20, 0.3));
        assert!(matches!(ev[0], Gesture::Pan { .. }));
        let ev = r.frame(&three(30, 0.3));
        assert!(
            matches!(ev[0], Gesture::End { fingers: 4, vx, dx, .. } if vx > 3.0 && (dx - 0.2).abs() < 1e-4),
            "{ev:?}"
        );
        // Three fingers still down and moving: no new swipe until they lift.
        for t in 1..6 {
            assert!(
                r.frame(&three(30 + t * 10, 0.3 + t as f32 * 0.05))
                    .is_empty()
            );
        }
        assert!(r.frame(&fr(100, &[])).is_empty());
        // A fresh swipe works again.
        r.frame(&three(110, 0.2));
        assert!(matches!(
            r.frame(&three(120, 0.3))[0],
            Gesture::Begin { fingers: 3, .. }
        ));
    }

    #[test]
    fn a_rest_that_drops_below_three_fingers_resets_quietly() {
        let mut r = Recognizer::new();
        r.frame(&three(0, 0.2));
        assert!(r.frame(&fr(10, &[(1, 0.2, 0.5), (2, 0.3, 0.5)])).is_empty());
        // Two fingers moving afterwards (scrolling) never becomes a swipe.
        for t in 2..10 {
            let x = 0.2 + t as f32 * 0.05;
            assert!(
                r.frame(&fr(t * 10, &[(1, x, 0.5), (2, x + 0.1, 0.5)]))
                    .is_empty()
            );
        }
    }

    fn slot(id: u32, x: f32, tip: bool) -> (Contact, bool) {
        (Contact { id, x, y: 0.5 }, tip)
    }

    #[test]
    fn reports_in_hybrid_mode_are_joined_into_one_frame() {
        let mut a = Assembler::new();
        // 4 fingers, 2 slots per report: the count comes only in the first.
        assert!(
            a.push(4, &[slot(1, 0.1, true), slot(2, 0.2, true)], 0)
                .is_none()
        );
        let f = a
            .push(0, &[slot(3, 0.3, true), slot(4, 0.4, true)], 1)
            .unwrap();
        assert_eq!(f.contacts.len(), 4);
        // Parallel mode: everything in one report, extra slots ignored.
        let f = a
            .push(
                2,
                &[slot(1, 0.1, true), slot(2, 0.2, true), slot(9, 0.9, true)],
                2,
            )
            .unwrap();
        assert_eq!(
            f.contacts.iter().map(|c| c.id).collect::<Vec<_>>(),
            vec![1, 2]
        );
    }

    #[test]
    fn lifting_fingers_are_left_out_and_an_empty_report_means_all_up() {
        let mut a = Assembler::new();
        let f = a
            .push(
                3,
                &[slot(1, 0.1, true), slot(2, 0.2, false), slot(3, 0.3, true)],
                0,
            )
            .unwrap();
        assert_eq!(f.contacts.len(), 2);
        let f = a.push(0, &[], 5).unwrap();
        assert!(f.contacts.is_empty());
    }

    #[test]
    fn a_slow_release_has_little_velocity() {
        let mut r = Recognizer::new();
        r.frame(&three(0, 0.2));
        r.frame(&three(100, 0.3));
        // Hold still for a while, then lift.
        for t in 1..=10 {
            r.frame(&three(100 + t * 20, 0.3));
        }
        match r.frame(&fr(400, &[]))[0] {
            Gesture::End { vx, .. } => assert!(vx.abs() < 0.01, "{vx}"),
            ref e => panic!("{e:?}"),
        }
    }
}
