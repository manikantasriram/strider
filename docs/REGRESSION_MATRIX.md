# Windows regression checklist

For each scenario record PASS, FAIL, BLOCKED or NOT RUN, plus build SHA, Windows version, monitor setup and logs. Do not mark physical-device tests as passed based on CI alone.

| Area | Required regression cases |
| --- | --- |
| Build | Rust tests, React build, Tauri release compilation |
| Installer | Clean install, reinstall, upgrade from previous build |
| Uninstaller | Close running tray, uninstall, no orphan process, retained settings |
| Updater | Valid stable/beta signature, tampered signature, wrong checksum, interrupted download |
| Tiling | Tile, float, pause/resume, restore, Quick Pair, Bento Grid |
| Monitors | Dual display, mixed DPI, unplug/replug, primary swap, off-screen recovery |
| Input | Keyboard, CapsLock, mouse wheel, touchpad gestures |
| Compatibility | Explorer, browsers, Photoshop, Premiere Pro, After Effects, elevated apps |
| Reliability | Sleep/wake, crash/restart, RDP, repeated app launch |
| Website | Build, accessibility, responsive layout, download SHA-256, legacy-installer warning |
| Security | No payment/activation requests, no secrets, verified updater signature |

**Release gate:** All automated checks pass, installer digest and signed update match, and critical real-Windows scenarios have evidence. Mark anything not tested as NOT RUN.
