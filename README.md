# Strider

**A scrolling window manager for Windows 10 and 11.** Keep your editor wide, put a browser beside it and open a terminal without squeezing the other two windows. Move along the strip with the keyboard, a mouse or a precision touchpad.

[Legacy 1.0.0 installer (paid/trial build)](https://striderwm.vercel.app/install/) · [Try the interactive demo](https://striderwm.vercel.app/#demo) · [Release notes](CHANGELOG.md) · [Engineering case study](https://striderwm.vercel.app/engineering/)

![Strider Home showing Quick Pair and saved window layouts](site/public/media/home.webp)

## Start in a minute

1. **The current installer is the legacy trial build, not the upcoming MIT-licensed free edition.** [Check compatibility and the installer checksum](https://striderwm.vercel.app/install/). Run Setup and open Strider from Start. Windows may warn about the unsigned installer.
2. Open two resizable apps. In **Home → Quick Pair**, choose the windows and drag the divider.
3. Open another app. Hold **CapsLock** and press **←** or **→** to move between windows. Press **CapsLock + B** for Bento Grid.
4. Select **Workspaces → Save current layout** to bring it back later.

[User guide and shortcuts](docs/user-guide.md) · [Troubleshooting and removal](https://striderwm.vercel.app/support/) · [Privacy](https://striderwm.vercel.app/privacy/)

## Working across two displays

Press **Win + P → Extend**. In Home, select a tiled window and choose **Next display**. Build 2 lists empty monitors, so you can move your first window straight onto the second screen. Press **CapsLock + M** or **Ctrl + Alt + N** to send the focused window back.

[Set up two displays](https://striderwm.vercel.app/guide/#two-displays) · [Troubleshoot a missing monitor](https://striderwm.vercel.app/support/#displays)

## Strider 1.0.0 · Build 2

| | Details |
|---|---|
| Access | Free and open source. No trial, activation or subscription in the upcoming release. |
| License | Open-source migration in progress. The public release is pending validation. |
| Requirements | Windows 10 build 19041 or later, or Windows 11, x64 with Edge WebView2. S mode is unsupported. |
| Updates | Automatic checks at startup and every six hours. Review pending updates in Settings → About. Choose Quit Strider from the tray to install a downloaded update. |
| Compatibility | Display profiles are in beta. Elevated or fixed-size windows and some Adobe apps may resist tiling. [Known limitations](https://striderwm.vercel.app/install/#compatibility) |

### Updating an existing installation

Open **Settings → About → Check for updates**. Choose **Update and restart** or quit from the tray after the download finishes. If your version has no updater, run [Setup](https://striderwm.vercel.app/install/) in the same Windows account and folder. Reinstalling preserves your local settings.

The updater verifies a signed manifest and the installer checksum. Windows can still show an unknown-publisher warning for the standalone installer. [Verify the download](https://striderwm.vercel.app/install/#updates) before running it.

## How it works

The Rust engine tracks windows and computes a layout for each display. Win32 applies the positions. React renders Settings through Tauri. Closing Settings leaves the native tray host running so shortcuts and tiling continue to work.

| Area | Responsibility |
|---|---|
| [Layout](crates/layout/) and [core](crates/core/) | Geometry, focus and workspace state |
| [Platform](crates/platform/) | Windows integration and window operations |
| [Desktop host](app/src-tauri/) and [Settings](app/src/) | Tray, commands, updates and UI |
| [Installer](packaging/windows/) | Per-user setup, upgrade recovery and removal |
| [Website](site/) | Next.js static export, Three.js previews, GSAP motion and downloads |

## Support the project

Strider's upcoming open-source edition is free to use. If the project helps you, you can [buy the creator a coffee](https://buymeacoffee.com/manikantasriram). Donations are entirely optional and do not unlock features or affect support priority.

## Development and releases

Start with the [development guide](CONTRIBUTING.md). Work on `develop` and promote a verified revision to `main`. The [Windows workflow](.github/workflows/windows-release.yml) builds the installer and checks app compatibility, the desktop UI and removal. The [website workflow](.github/workflows/stage-desktop-release.yml) checks the static website, the exported pages and the published installer.

[Release procedure](docs/RELEASING.md) · [Windows validation](docs/store-launch.md) · [Website setup](site/README.md) · [Security reports](SECURITY.md)

Copyright © 2026 Manikanta Sriram. Licensed under [MIT](LICENSE). The public release remains pending validation.
