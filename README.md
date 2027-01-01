<h1 align="center">Strider</h1>

<p align="center"><b>A scrolling window manager for Windows 10 and 11.</b><br>
Your windows sit side by side on one long strip, so opening another app never shrinks the rest.</p>

<p align="center">
  <a href="https://github.com/manikantasriram/strider/releases/download/v1.1.1/Strider_1.1.1_x64-setup.exe"><img alt="Download Strider for Windows" src="https://img.shields.io/badge/Download_for_Windows-065FCC?style=for-the-badge"></a>
</p>

<p align="center">
  <a href="https://striderwm.vercel.app/">Website</a> ·
  <a href="https://striderwm.vercel.app/guide/">User guide</a> ·
  <a href="https://striderwm.vercel.app/shortcuts/">All shortcuts</a> ·
  <a href="CHANGELOG.md">What’s new</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/public/media/home.webp">
  <img alt="Strider’s Home screen: Quick Pair with a blue split preview, the windows on the strip, saved layouts and open windows" src="site/public/media/home-light.webp">
</picture>

## What it does

- **The strip.** Every window keeps its width. Slide to the one you need with the keyboard, mouse wheel or touchpad.
- **Bento Grid, Quick Pair and fill.** See every window at once, split the screen between two, or fill it with exactly two, three or four.
- **Workspaces.** Nine on each display, with names.
- **Scratchpad.** One window, such as your notes, that a key shows and hides.
- **Saved layouts.** One key opens the apps you use together and puts them in place.
- **Zones, stacks and tabs,** for when you want a fixed arrangement.
- **Rules** for how each app should open, and windows that go back to a display when you reconnect it.
- **Backups.** Take your settings and layouts to another PC in one file.

It’s free, with no account and no tracking. Your windows go back where they were when you pause or quit.

## Install

1. [Download the installer](https://github.com/manikantasriram/strider/releases/download/v1.1.1/Strider_1.1.1_x64-setup.exe) and run it. It doesn’t need administrator rights.
2. Windows may say it doesn’t recognize the program, because the installer has no paid publisher certificate. You can [check your download](https://striderwm.vercel.app/install/#warning) first.
3. Open Strider from Start and take the one-minute tour.

You need Windows 11, or Windows 10 version 2004 or later, on an x64 PC. Photoshop, Premiere Pro and After Effects can resist being resized, and Strider leaves programs running as administrator alone.

## First keys to learn

| Hold CapsLock and press | To |
| --- | --- |
| <kbd>←</kbd> <kbd>→</kbd> | go to the next window |
| <kbd>A</kbd> <kbd>D</kbd> | move this window |
| <kbd>R</kbd> | change its width |
| <kbd>B</kbd> | see every window in Bento Grid |
| <kbd>F1</kbd> to <kbd>F9</kbd> | show a workspace |
| <kbd>K</kbd> | find a window, layout or command |

<kbd>Shift</kbd>+<kbd>CapsLock</kbd> still turns capitals on and off. Everything also works with <kbd>Ctrl</kbd>+<kbd>Alt</kbd>, and you can change the keys.

## Build it yourself

You need Rust (MSVC), the Visual Studio C++ build tools and Node.js 24 or later.

```powershell
cd app
npm ci
npx tauri build --no-bundle
```

The program is then at `target\release\strider-app.exe`. [CONTRIBUTING.md](CONTRIBUTING.md) explains the code and the tests.

## About me

I’m **Manikanta Sriram**, a frontend developer with over three years of experience building production web interfaces with React and TypeScript. I made Strider because working on Windows felt cramped: I wanted each app to have the room it needs, and a quick way to reach any of them. The part that arranges windows is written in Rust, and the part you see is React.

[Portfolio](https://manikantasriram.vercel.app/) · [GitHub](https://github.com/manikantasriram) · [Email](mailto:strider.support@gmail.com) · [Buy me a coffee](https://buymeacoffee.com/manikantasriram)

## License

[MIT](LICENSE). Strider isn’t affiliated with Microsoft.
