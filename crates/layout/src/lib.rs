//! Strider's brain, with no Win32 in sight.
//!
//! Everything here is plain Rust so it can be tested with `cargo test`:
//! - [`geom`]: rectangles and insets
//! - [`model`]: the strip of columns and the operations on it
//! - [`layout`]: turns a strip into on-screen rectangles (the "render" step)
//! - [`classify`]: decides whether a window should tile, float or be ignored
//! - [`parking`]: where to put windows that are scrolled off-screen
//! - [`zones`]: FancyZones-style fixed zones as an alternative to the strip
//! - [`gesture`]: 3/4-finger touchpad swipes from raw finger positions
//!
//! See `docs/DESIGN.md` sections 3.2, 4 and 7.

pub mod classify;
pub mod geom;
pub mod gesture;
pub mod layout;
pub mod model;
pub mod overview;
pub mod parking;
pub mod zones;
