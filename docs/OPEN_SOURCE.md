# Open-source Strider

Strider is a Windows 10/11 x64 window manager built with Rust, Win32, Tauri and React. Its website uses Next.js. Source is licensed under [MIT](../LICENSE).

**Release status:** The free edition is being validated. The existing website download is still a legacy trial build. Do not claim it is the free release until a new installer is verified and published.

## Development

Use Windows with Rust and the MSVC toolchain, Node.js and npm. Clone this repository and consult [CONTRIBUTING.md](../CONTRIBUTING.md).

- Rust checks: `cargo test --locked -p strider-core -p strider-layout -p strider-platform`
- Desktop UI: `cd app && npm ci && npm run build`
- Website: `cd site && npm ci && npm run build`
- Desktop release builds and installer regression tests: [Windows workflow](../.github/workflows/windows-release.yml)

## Repository map

- `crates/layout`: cross-platform layout calculations
- `crates/platform`: Windows integration
- `crates/core`: window management and signed updater
- `app/src-tauri`: tray and native commands
- `app/src`: React desktop settings
- `site`: product website and release assets
- `packaging/windows`: installer

## Contributing

Open focused issues and pull requests, describe reproduction steps and include tests. Never commit private update-signing keys, credentials, customer data, generated installers or unredacted diagnostic logs.

## Release policy

Automated Windows CI cannot validate a real dual-monitor setup, mixed DPI, Adobe compatibility or physical touchpad gestures. These require hands-on verification before distribution. Check the [regression matrix](REGRESSION_MATRIX.md) and [release process](RELEASING.md).
