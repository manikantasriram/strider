# Changelog

## 1.1.1

Windows 10 and 11, x64.

- The original blue design is back, in Strider’s window and on the website. Everything added in 1.1.0 is still there and now fits that design.
- The border around the focused window is blue. If you still had the amber one Strider came with, it changes once. A color you picked yourself stays.
- Saved layouts and templates are on the Workspaces page again, and Displays is under Automation.
- Changing one key of a shortcut can no longer take the keys of another command.
- Restoring a backup from 1.1.0 brings its settings up to date.
- When you reconnect a display, the windows that were on it go back to it.

Checked with Narrator, with two displays at different scaling, and through sleep and wake. Not tested yet: touchpad swipes.

## 1.1.0

Windows 10 and 11, x64.

### New

- A redesigned window built around a live map of the strip, in a light and a dark theme.
- Nine numbered workspaces on each display, which you can name.
- A scratchpad: one window that a key shows and hides.
- Fill: one key shows exactly two, three, four or one windows.
- Back up settings, shortcuts, rules and layouts in one file, and restore them on another PC.
- Share a layout as a file, and arrange windows from one with `--layout-file`.
- New commands: `--focus`, `--layout-save` and `--notify`.
- Focus can follow the mouse, and the mouse can follow focus.
- A second shortcut for any command.
- Space kept free at the screen edges.
- A glow for the focused window and a thin outline for the others.
- A tour that uses your own windows.

### Better

- Strider’s window opens faster and uses less memory.
- Every screen works with the keyboard and has labels for screen readers.
- If Strider stops responding, it restarts and restores your layout.
- Strider warns you if another window manager is running.

### Removed

- The trial, activation and everything that went with them.

### Not tested yet

These need special hardware or a person: touchpad swipes, two or more displays, sleep and wake, and a real screen reader.

## 1.0.0, build 2

**17 December 2026** · Windows 10 and 11 x64

- Send a window to an empty monitor from Home. Connected displays now appear before their first window arrives.
- Adjust Quick Pair with a live split preview and keyboard controls.
- Navigate a more compact desktop map and Settings panels. Motion respects reduced-motion preferences.
- [Install over your current copy](https://striderwm.vercel.app/install/) using the same Windows account and folder. Keep your settings and workspaces.

Windows can warn about the unsigned installer. Display profiles remain in beta.

## 1.0.0, build 1

**17 December 2026** · Initial release for Windows 10 and 11 on x64.

[Download and verify the installer](https://striderwm.vercel.app/install/) · [User guide](https://striderwm.vercel.app/guide/) · [Support](https://striderwm.vercel.app/support/)

### Window management

- Open more apps on a scrolling desktop while preserving individual window widths.
- Adjust a two-app split with Quick Pair, see open windows in Bento Grid or define custom zones.
- Search windows with CapsLock + Space. Restore recent arrangements from Timeline.
- Save workspaces, link them to apps and try display profiles in beta.
- Save up to 12 appearance presets or pause tiling for 15, 30 or 60 minutes.

### Installation and updates

- Check for updates automatically at startup and every six hours. Strider verifies the update signature and installer checksum. A failed startup triggers an attempt to restore the previous executable.
- Uninstall through Installed apps or Control Panel. The uninstaller requests a clean exit from the tray process.

### Known limitations

The installer has no Windows publisher certificate. Windows may display a warning. S mode is unsupported. Some Adobe applications, elevated windows and fixed-size panels may stay outside the layout. [Check compatibility](https://striderwm.vercel.app/install/#compatibility).
