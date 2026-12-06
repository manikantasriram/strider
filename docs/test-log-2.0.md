# Strider 2.0 test log

How Strider 2.0 was tested, case by case. Each round runs the whole suite. A
failure is fixed, then the next round runs everything again. Rounds continue
until one passes with no failures; the last clean round runs on the installed
build.

**Safety rules for every run**
- Strider runs with `--only strider-testwin.exe`, so it never touches the
  owner's windows.
- Each run gets its own throwaway settings folder (`STRIDER_HOME`).
- Licence runs use a test-only registry value (`ts-test`) and a faked clock
  (`STRIDER_FAKE_NOW`; debug builds only).
- Synthetic clicks only fire when the Strider settings window is in front.

**Gates every round:** `cargo fmt --check`, `cargo clippy --workspace
--all-targets -D warnings`, `cargo test --workspace`, and a UI build.

Results are PASS or FAIL. "Fix" names the commit that fixed a failure.

## In-progress checks (before round 1)

These ran while each feature was built. Round 1 repeats all of them.

| Id | Area | Steps | Expected | Actual | Result | Fix |
|---|---|---|---|---|---|---|
| U00 | Unit | `cargo test --workspace` | All pass | 141 passed | PASS | |
| U01 | Gates | fmt, clippy `-D warnings` | Clean | Clean | PASS | |
| V01–V12 | Overview, search, cheat sheet | audit-v2 suite (open, arrows, filter, Enter, Esc, mouse pick, search ranking, hold Ctrl+Alt) | All behave as specified | All 12 as specified | PASS | |
| L01 | Licence: fresh | Clean `STRIDER_HOME`, no `ts-test`; start app | Trial starts; signed `license.json` and `ts-test` written | 220-byte signed file; `ts-test` = `<unix>.<hmac>` | PASS | |
| L02 | Licence: expired at start | Same home, clock +15 days; start app | Starts paused, touches no window, settings opens on Licence | Log "started paused"; settings window opened maximized | PASS | |
| L03 | Licence: invalid key | Licence page, key `BOGUS-1234-5678` | Clear error, state unchanged | "That licence key wasn't recognised…" | PASS | |
| L04 | Licence: valid key | Key `STRIDER-TEST-VALID-WXYZ` (mock store) | Licensed, key hint shown, deactivate offered | "Licensed. Thank you!" with `•••• WXYZ` | PASS | |
| L05 | Licence: provider replies | Unit: Dodo 201/403/404/422 and validate replies | Mapped to the right messages | 10/10 licence unit tests | PASS | |
| W01 | Windows page: live strip | Open settings `--page windows` with 3 test windows | All 3 shown with widths; focused column outlined | 3 columns at 42 %, focus ring on the focused one | PASS | |
| W02 | Windows page: focus | Click a window tile | Real window scrolls into view and is focused | Probe: window moved to x=10 | PASS | |
| W03 | Windows page: width | Selected window, Width = Full | Real window 100 % wide | Probe: 1900×1000 | PASS | |
| W04 | Windows page: pin | Pin right | Column pinned | Log "settings: pin-right" | PASS | |
| W05 | Windows page: layout | Columns that fit the screen | No sideways scroll bar | Scroll bar shown | FAIL | c12f407 (flex widths) |
| W05r | Rerun of W05 | Same | No scroll bar | None | PASS | |
| D01 | Focus border vs settings | Open settings over a focused test window | Border hidden while settings is in front | Border stays over settings after a fresh launch. Cause: the focus hook skipped Strider's own process, so settings getting focus was never seen | FAIL | (this commit) focus hook includes own process |
| D01r | Rerun of D01 | Fresh launch, settings over a focused test window | No border over settings | None | PASS | |
| V01–V12r | Regression after D01 fix | audit-v2 suite again (overview, search, cheat sheet take focus too) | All pass | 12/12 | PASS | |
| I01 | App icons: Rules | Rules page with real apps open | Each open app shows its real icon; apps without one show a letter tile | Claude and Windows Terminal icons with transparency; test window shows "S" | PASS | |
| I02 | App icons: Windows page | Windows page with test windows | Icon or letter tile per window, no broken images | Letter tiles (test windows have no icon) | PASS | |
| U02 | Unit | `cargo test --workspace` after icons + gestures | All pass | 146 passed | PASS | |
| G01 | Touchpad: device | Owner's ASUS Precision Touchpad, debug build with touchpad log | Raw reports read; finger slots described | "1 finger slots, contact count: true" (hybrid mode, one finger per report) | PASS | |
| G02 | Touchpad: 3-finger pan | Owner swiped 3 fingers left/right over 6 test windows | Strip follows fingers, snaps to nearest window | Strip moved; "scroll: snapped to nearest window" | PASS | |
| G03 | Touchpad: separate swipes | Owner did several swipes in a row (3/4 fingers, all directions) | Each swipe recognised on its own | Only 4 recognised, each lasting 1000+ reports; no vertical swipes; release speed often 0; 4-finger moves did nothing | FAIL | (this commit): a swipe ends when the first finger lifts (speed measured then), cooldown until the hand lifts, palm/thumb contacts without the confidence bit ignored |
| G04 | Touchpad: recogniser units | 9 unit tests incl. lift-one-of-four, rest-then-scroll, hybrid reports | All pass | 9/9 | PASS | |
| G03r | Rerun of G03 on the owner's touchpad | Same swipes, one at a time | Each recognised | Not run yet: owner skipped round 2 | Pending | |
