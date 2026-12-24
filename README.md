# Strider

**A keyboard-first, scrolling window manager for Windows 10 and Windows 11.**

Strider gives your desktop a continuous strip of windows instead of forcing every application into a small grid. Keep your editor, browser, terminal and other tools at useful sizes, then navigate between them with shortcuts, mouse or touchpad.

> **Open-source release status:** Strider is transitioning to a **free, MIT-licensed** project. The source repository is currently private while security and Windows certification checks finish. **The existing published installer is a legacy paid/trial build, not the new free edition.** Do not treat old GitHub release assets as the open-source release.

[Download for Windows — release status & safety notes](https://striderwm.vercel.app/install/) · [Website](https://striderwm.vercel.app/) · [Interactive demo](https://striderwm.vercel.app/#demo) · [User guide](docs/user-guide.md) · [Changelog](CHANGELOG.md) · [Engineering case study](https://striderwm.vercel.app/engineering/)

![Strider Home with Quick Pair and saved window layouts](site/public/media/home.webp)

## Why Strider?

- **Scrolling workspace:** Move between windows without constantly minimizing, maximizing or resizing them.
- **Quick Pair:** Put two resizable applications side by side and adjust their divider.
- **Bento Grid:** Switch to a compact tiled overview when you need one.
- **Saved workspaces:** Restore useful window arrangements.
- **Multiple displays:** Move supported windows between monitors and maintain display-specific layouts.
- **Native Windows integration:** Rust and Win32 handle window geometry; Tauri and React power the settings interface.

## Download Strider for Windows

**[Open the official download and installation page](https://striderwm.vercel.app/install/)** · [GitHub releases](https://github.com/manikantasriram/strider/releases)

**Release integrity:** The currently published download is a **legacy paid/trial installer**, **not** the locally verified free 1.0.0 build. The updated 1.0.0 installer has passed local install/uninstall and two-monitor smoke tests, but it is **not yet uploaded as a verified public release** and is **not publisher-signed**. Do not label an old asset as the new edition. The download page will be updated only after the new binary and SHA-256 checksum are published and verified.

## Getting started

**System requirements:** Windows 10 build 19041+ or Windows 11, x64, with Microsoft Edge WebView2. Windows S mode is not supported. Some elevated, fixed-size and Adobe application windows may resist tiling.

1. **Check the release status first.** The [installation page](https://striderwm.vercel.app/install/) currently describes the legacy trial installer; the new free installer is not yet published. Verify the checksum and publisher warning before installing any build.
2. Open two resizable applications. In **Home → Quick Pair**, select both windows and drag the divider to resize them.
3. Hold **CapsLock** and press **← / →** to navigate. Use **CapsLock + B** for Bento Grid.
4. Open **Workspaces → Save current layout** to reuse your setup.
5. For multiple monitors, use **Win + P → Extend**. Focus a window, **hold CapsLock and press M** to send it to the next display; repeat to bring it back on a two-monitor setup. You can also use the **Next display** control in Strider's Home screen. In local testing, keyboard navigation and cross-display tiling worked with a 125% DPI primary and 100% DPI secondary display.

See the [complete user guide](docs/user-guide.md), [troubleshooting](https://striderwm.vercel.app/support/) and [privacy information](https://striderwm.vercel.app/privacy/).

## Free and open-source roadmap

The upcoming **Strider 1.0.0 open-source edition** is intended to be free to use, without trials, activation keys, subscriptions or feature paywalls. The project includes an [MIT license](LICENSE), contribution guidance and security reporting instructions on the migration branch. Public source access and a verified free installer will follow the release checks; **neither is available yet**.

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

Read the [release procedure](docs/RELEASING.md), [Windows certification notes](docs/store-launch.md), [website setup](site/README.md), and [security policy](SECURITY.md) before shipping changes. The certification check is currently being investigated; passing application builds alone does not constitute a verified public release.

## Creator

**[Manikanta Sriram](https://manikantasriram.vercel.app/)** — independent developer and creator of Strider. Strider is an independent Windows productivity project combining native systems development with a modern web-based desktop interface.

- [Creator portfolio](https://manikantasriram.vercel.app/)
- [GitHub profile](https://github.com/manikantasriram)
- [Optional project support](https://buymeacoffee.com/manikantasriram)

## License and release integrity

Copyright © 2026 Manikanta Sriram. See the [MIT license](LICENSE) for the intended open-source edition. Until the source is publicly released, this repository's licensing materials should not be mistaken for public access to the code.

**Legacy releases:** Existing GitHub release assets predate the free open-source edition. Avoid distributing them as the new release; release cleanup should preserve historical downloads until their references and migration path have been reviewed.
