# Testing

There is no hosted CI. Everything runs on a Windows PC, on a desktop of its own, so your windows aren’t touched. Install the tools once with `npm ci` in `app`, then run these one after the other.

| Command | What it checks |
| --- | --- |
| `node scripts/test-fast.mjs` | Unit tests, lints, types |
| `node scripts/test-desktop.mjs` | The window manager with real windows: layouts, workspaces, scratchpad, settings files, recovery. The two-display test needs a second display |
| `node scripts/test-app.mjs` | The real app, button by button: every page, the tour, accessibility, and that quitting puts windows back. Needs exactly one display: with two, press Win+P and choose “PC screen only” first |
| `node scripts/test-input.mjs` | Real key presses and mouse movement, and recovery from a hang. Shows a test desktop for about 30 seconds, and only if you’ve been away from the PC for 3 minutes |
| `node scripts/test-installer.mjs <new exe> [old exe]` | Installing, upgrading while running, undoing a broken update, and uninstalling |
| `npm run check` in `site` | The built website: links, accessibility, the demo, the shortcut list, and that no yellow creeps into the blue design |

The installer test uses its own name, “Strider Test”, so it never touches a real copy. Build the program for it with:

```powershell
cd app
npx tauri build --no-bundle --config '{\"identifier\":\"app.strider.test\"}'
```

## By hand

These need a person or special hardware. Write down what you checked and mark the rest as not tested.

- Touchpad swipes
- The file dialogs for backups and layouts (Windows doesn’t open them on a hidden desktop)
- Two displays at different scaling, and unplugging one
- Sleep and wake, and Remote Desktop
- Photoshop, Premiere Pro and After Effects
- A screen reader
- The installer’s pages and Windows’ warning about an unknown publisher
