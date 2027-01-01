# Contributing

Bug reports, ideas and pull requests are welcome. For a bug, say what you did, what happened, and which versions of Windows and Strider you have. Cover private window titles in screenshots. Report security problems [privately](SECURITY.md).

## Where things are

| Folder | What it holds |
| --- | --- |
| `crates/layout` | The arithmetic of the strip, with no Windows code |
| `crates/platform` | Every call into Windows, and the only place `unsafe` is allowed |
| `crates/core` | The window manager, settings, saved layouts and updates |
| `crates/strider` | A command-line version without the window |
| `crates/probe`, `crates/testwin` | Tools for the tests |
| `app/src-tauri` | The tray program |
| `app/src` | Strider’s window, in React and TypeScript |
| `site` | The website, in Next.js |
| `packaging` | The installer (Inno Setup 6) |

[docs/DESIGN.md](docs/DESIGN.md) records the original design and the reasons behind it.

## Run it

You need Windows x64, Rust (MSVC), the Visual Studio C++ build tools and Node.js 24 or later.

```powershell
cd app
npm ci
npx tauri dev
```

Quit an installed Strider first, because only one can run. To work on the screens alone, run `npm run dev` and open http://localhost:5174, which uses sample data.

## Test it

There is no hosted CI. Run these on your own PC, one after the other, because they share a build folder. They open their windows on an invisible desktop, so you can keep working.

```powershell
node scripts/test-fast.mjs
node scripts/test-desktop.mjs
node scripts/test-app.mjs
```

[docs/TESTING.md](docs/TESTING.md) says what each one covers and what still needs a person.

## Before you open a pull request

- Keep it to one change, and add a test that fails without it.
- Check screens in both themes, at a narrow width and with the keyboard.
- If you change a default shortcut, update `site/app/shortcuts-data.ts`. The website check compares the two.
- Don’t commit keys, installers, or logs with private titles.
