# Strider

**A keyboard-first, scrolling window manager for Windows 10 and Windows 11.**

Strider gives your desktop a continuous strip of windows instead of forcing every application into a small grid. Keep your editor, browser, terminal and other tools at useful sizes, then navigate between them with shortcuts, mouse or touchpad.

> **Free open-source RC1 available:** Strider 1.0.0 Free Edition RC1 is publicly released under the MIT license. The Windows installer is unsigned; verify its SHA-256 before running it. Older Build 1 and Build 2 releases are legacy trial builds.

[Installation guide](https://striderwm.vercel.app/install/) · [Website](https://striderwm.vercel.app/) · [Interactive demo](https://striderwm.vercel.app/#demo) · [User guide](docs/user-guide.md) · [Changelog](CHANGELOG.md) · [Engineering case study](https://striderwm.vercel.app/engineering/)

![Strider Home with Quick Pair and saved window layouts](site/public/media/home.webp)

## Why Strider?

- **Scrolling workspace:** Move between windows without constantly minimizing, maximizing or resizing them.
- **Quick Pair:** Put two resizable applications side by side and adjust their divider.
- **Bento Grid:** Switch to a compact tiled overview when you need one.
- **Saved workspaces:** Restore useful window arrangements.
- **Multiple displays:** Move supported windows between monitors and maintain display-specific layouts.
- **Native Windows integration:** Rust and Win32 handle window geometry; Tauri and React power the settings interface.

## Download Strider for Windows

[![Download Strider for Windows](https://img.shields.io/badge/Download-Strider%201.0.0%20Free%20RC1-2563EB?style=for-the-badge&logo=windows11&logoColor=white)](https://github.com/manikantasriram/strider/releases/download/v1.0.0-free-rc.1/Strider_1.0.0_x64-setup.exe)

**Windows 10 / 11 · x64 · Free and open source · No account or activation required**

[Installation guide and security checks](https://striderwm.vercel.app/install/) · [Release notes](https://github.com/manikantasriram/strider/releases/tag/v1.0.0-free-rc.1) · [Report an issue](https://github.com/manikantasriram/strider/issues)

**Release integrity:** The free RC1 installer is published and SHA-256 verified: `660df3a53dc3e57e190a0a4702412a7fcf59cc4a45c5c1b44d2705a17e7d2e85`. It is not publisher-signed, so Windows SmartScreen may warn. Older releases are legacy trial builds.

## Getting started

**System requirements:** Windows 10 build 19041+ or Windows 11, x64, with Microsoft Edge WebView2. Windows S mode is not supported. Some elevated, fixed-size and Adobe application windows may resist tiling.

1. **Download the free RC1 installer** from the link above. Verify its SHA-256 against `660df3a53dc3e57e190a0a4702412a7fcf59cc4a45c5c1b44d2705a17e7d2e85` before installing.
2. Open two resizable applications. In **Home → Quick Pair**, select both windows and drag the divider to resize them.
3. Hold **CapsLock** and press **← / →** to navigate. Use **CapsLock + B** for Bento Grid.
4. Open **Workspaces → Save current layout** to reuse your setup.
5. For multiple monitors, use **Win + P → Extend**. Focus a window, **hold CapsLock and press M** to send it to the next display; repeat to bring it back on a two-monitor setup. You can also use the **Next display** control in Strider's Home screen. In local testing, keyboard navigation and cross-display tiling worked with a 125% DPI primary and 100% DPI secondary display.

See the [complete user guide](docs/user-guide.md), [troubleshooting](https://striderwm.vercel.app/support/) and [privacy information](https://striderwm.vercel.app/privacy/).

## Free and open-source roadmap

**Strider 1.0.0 Free Edition RC1** is publicly available under the [MIT license](LICENSE), with no trial, activation key, subscription or feature paywall. This is a pre-release; please report issues through GitHub.

Donations are optional and never required to use features: [Support the creator](https://buymeacoffee.com/manikantasriram).

## Architecture

| Component | What it does |
| --- | --- |
| [Rust layout engine](crates/layout/) and [core](crates/core/) | Window geometry, focus and workspace state |
| [Windows platform integration](crates/platform/) | Native Win32 window discovery and positioning |
| [Tauri desktop host](app/src-tauri/) | System tray, shortcuts, native commands and updates |
| [React settings interface](app/src/) | Desktop controls and preferences |
| [Windows installer](packaging/windows/) | Installation, upgrade and removal |
| [Next.js website](site/) | Documentation, demos and release information |

Strider's native host can keep running from the system tray after the Settings window closes. The updater checks for releases periodically and validates signed update metadata and installer checksums; a standalone installer can still trigger Windows SmartScreen warnings.

## Contributing and building

Development documentation lives in [CONTRIBUTING.md](CONTRIBUTING.md). The repository contains legacy [Windows CI](.github/workflows/windows-release.yml) and [website workflow](.github/workflows/stage-desktop-release.yml) definitions. **The current release is being verified with local Windows builds and tests; do not run GitHub Actions or hosted compute.**

Read the [release procedure](docs/RELEASING.md), [Windows certification notes](docs/store-launch.md), [website setup](site/README.md), and [security policy](SECURITY.md) before shipping changes. The unsigned Free Edition RC1 is publicly released; publisher certification remains pending.

## Creator

**[Manikanta Sriram](https://manikantasriram.vercel.app/)** — independent developer and creator of Strider. Strider is an independent Windows productivity project combining native systems development with a modern web-based desktop interface.

- [Creator portfolio](https://manikantasriram.vercel.app/)
- [GitHub profile](https://github.com/manikantasriram)
- [Optional project support](https://buymeacoffee.com/manikantasriram)

## License and release integrity

Copyright © 2026 Manikanta Sriram. Source code is publicly available under the [MIT license](LICENSE).

**Legacy releases:** Existing GitHub release assets predate the free open-source edition. Avoid distributing them as the new release; release cleanup should preserve historical downloads until their references and migration path have been reviewed.
