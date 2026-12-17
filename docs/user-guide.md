# Strider user guide

- **Full screen** — Settings opens maximized after onboarding. Press **F11** or use the sidebar button for full screen. **Esc** exits. Restore the window to resize it down to 420 × 400 logical pixels.
- **Compact view** — The sidebar folds to icons in narrow windows. Expand it for labels and timers. Tiles wrap under Quick Pair. [Compare the layouts](https://striderwm.vercel.app/#features).
- **Open windows** — Filter by title, app or display. Press **Enter** to switch to the first match or select a result to edit it. **Esc** clears an active filter first.
- **Quick restore** — Apply up to three saved layouts directly from Home, with your pinned workspace first. Apply only moves matching windows that are already open.

## Your workspace, one shortcut

1. On **Home**, arrange two open windows or use **Workspaces** to preview one of six starter templates. Adjust the split before applying it.
2. In **Workspaces**, name the current arrangement and choose **Save current layout**. Use **Apply** for open windows. **Start** asks before launching supported apps and restoring the arrangement.
3. Pin one workspace to **CapsLock+L** or **Ctrl+Alt+Shift+W**. Use **CapsLock+K** or **Ctrl+Alt+Shift+K** to open the floating command bar. Ctrl+K still searches inside Settings.

**What opens?** Start recognizes selected standard installations including VS Code, Chrome, Edge, Firefox, Notepad, Paint, desktop Office, VLC, OBS, Spotify and Slack. Review the list before starting. Strider starts up to eight missing apps, once per executable. Open other apps yourself. Apply again if an app takes more than eight seconds to appear. In Start, you can explicitly add up to six local folders or HTTPS addresses for this PC. Strider does not replay previously open files, tabs or command arguments. An app may resume its own previous session.

**Small details** · Home’s Timeline restores recent arrangements for the same monitor and virtual desktop during this session. Focus centres the current window and dims others. Smart Snap resolves gaps between zones. The eye button masks titles in Home, templates and search only. It cannot hide other apps from screen recording. The sidebar timer tracks 25 or 5 minutes. Use Settings → General to back up preferences on this PC.

**Share a split** · Copy the text from a template preview into Workspaces → Share a split on another PC. It contains the ratio only. Window titles, paths and local settings stay on the original device.

- **Ctrl+K** in Settings finds open windows, saved layouts, actions and settings. Use the arrow keys and Enter to choose or Escape to close.
- **General → Workspace presets** switches between Compact, Deep work and Present. Restore your initial appearance in the same settings session.
- **Workspaces → Saved layouts** filters by name or app. Star favorites on this PC. Replacing or deleting a layout asks for confirmation.
- Click a window tile to edit its settings without switching apps. Choose **Bring to front** to focus it.

## Quick Pair

Open **Home** in Strip mode. On one display choose two unpinned windows, drag the divider to choose a split between 25% and 75% or use a preset, then select **Pair windows**. Swap exchanges the selections. Undo with the default Ctrl+Alt+U. Save the result in **Workspaces**.

[Try the interactive workspace](https://striderwm.vercel.app/#demo) · [Split-screen guide](https://striderwm.vercel.app/guides/split-screen-windows/) · [Restore a saved layout](https://striderwm.vercel.app/guides/save-window-layouts/)

## Daily use

- **Move between windows:** `Ctrl+Alt+←` / `Ctrl+Alt+→`, or click any window, or hold `Ctrl+Alt` and turn the mouse wheel.
- **Settings:** left-click the tray icon. Every change applies immediately and is saved automatically, so there's no Save button.
- **Saved layouts, pause, rescue or quit:** right-click the tray icon. Select a saved layout to arrange its currently open windows.
- **See where you are:** the dot island appears at the bottom of the screen whenever the strip moves. Hold `Ctrl+Alt` to keep it up, or hover it and click a dot.

## Keyboard shortcuts

**Two keys for everything:** hold `CapsLock` and press one key.

| CapsLock + | Action | CapsLock + | Action |
|---|---|---|---|
| `←` `→` `↑` `↓` | Focus left / right / up / down | `W` `A` `S` `D` | Move up / left / down / right |
| `R` / `E` | Cycle width forward / back | `F` | Full width |
| `C` | Centre | `B` | Bento grid / pop out all |
| `[` / `]` | Stack into left / right column | `X` | Pop out of the stack |
| `T` | Tabs on/off | `,` / `.` | Pin left / right |
| `M` | Next display | `Z` / `Tab` | Zones on/off / next zone layout |
| `O` | Overview | `Space` | Jump search |
| `U` | Undo | `G` | Go to the window asking for attention |
| `/` | Focus mode | `Enter` | Float / unfloat |
| `=` / `-` / `0` | Taller / shorter / equal heights | `1`…`9`, `Home`, `End` | Jump to a window |

Hold `CapsLock` on its own to see the list on screen. Turn the CapsLock key off in Shortcuts if you need Caps Lock as it was.

**Ctrl+Alt shortcuts** work too, and can all be changed (or set to a Vim, niri or PaperWM preset) in **Shortcuts**. If Windows or another app already uses a combination, Strider tells you and keeps the previous one. If a *default* is taken, it adds `Win`, and takes the default back as soon as it is free.

| Keys | Action |
|---|---|
| `Ctrl+Alt+←` / `→` | Focus the window to the left / right |
| `Ctrl+Alt+↑` / `↓` | Focus up / down inside a stack (or switch tabs) |
| `Ctrl+Alt+Shift+` arrows | Move the window left / right / up / down |
| `Ctrl+Alt+Home` / `End` | Focus the first / last window |
| `Ctrl+Alt+1` … `9` | Jump to window 1–9 |
| `Ctrl+Alt+R` / `Shift+R` | Cycle width forward / backward |
| `Ctrl+Alt+F` | Full width (again to go back) |
| `Ctrl+Alt+C` | Centre the window |
| `Ctrl+Alt+[` / `]` | Stack into the left / right column |
| `Ctrl+Alt+Shift+]` / `Shift+[` | Pop out of the stack to the right / left |
| `Ctrl+Alt+=` / `-` | Taller / shorter in the stack |
| `Ctrl+Alt+0` | Equalise heights in the stack |
| `Ctrl+Alt+Shift+T` | Tabs on/off for this stack |
| `Ctrl+Alt+B` | **Bento**: every window in one screen-filling grid (again: Focus, then Columns) |
| `Ctrl+Alt+Z` | **Zones** on/off for this display |
| `Ctrl+Alt+Shift+Z` | Next zone layout |
| `Ctrl+Alt+Shift+B` | **Pop out all**: every window side by side again |
| `Ctrl+Alt+P` / `Shift+P` | Pin to the left / right edge (again to unpin) |
| `Ctrl+Alt+T` | Float / unfloat the window |
| `Ctrl+Alt+N` | Send the window to the next display |
| `Ctrl+Alt+Shift+O` / `Shift+D` | Focus border / dim inactive on/off |
| `Ctrl+Alt+O` | Overview of every window |
| `Ctrl+Alt+J` | Jump search |
| `Ctrl+Alt+U` | Undo the last layout change |
| `Ctrl+Alt+G` | Go to the window asking for attention |
| `Ctrl+Alt+Shift+F` | Focus mode on/off |
| hold `Ctrl+Alt` | Show every shortcut |
| `Ctrl+Alt` + mouse wheel | Pan the strip; it snaps to the nearest window |
| `Ctrl+Alt+Shift+Q` | Quit and put every window back |

With the mouse, you can:
- drag a window's edge to resize it (Strider keeps the new size; in a bento grid the neighbour adjusts live);
- drag a window by its title bar to move it along the strip or onto another display.

## Settings

| Page | What's there |
|---|---|
| **Settings → General** | Start with Windows, pause, restore layout, gaps, alignment (nearest edge or centre), keep original height, wheel panning, touchpad swipes, width presets, animation speed |
| **Workspaces** | Saved layouts, app startup, pinned workspace, favourites, pair templates and shared splits |
| **Home** | Your strips live, with each app's icon: click a window to shape it (width, pin, move, stack, full width, next display, app rule), Focus and Timeline |
| **Appearance** | Your Windows accent colour, focus border (colour, thickness), dim inactive (amount), dot island on/off and its full style |
| **Shortcuts** | The CapsLock key and its list, keymap presets, and every Ctrl+Alt shortcut with conflict detection |
| **Layouts** | Pick the zone layout (with live previews) or a custom grid, and whether Shift is needed to pick a zone while dragging |
| **Automation → Rules** | Per-app rules (float, width, slot, pin left/right), one-click app chips, and the list of windows that float automatically |
| **Automation → Displays** | Turn Strider on or off for each connected display; display profiles (beta) |
| **Settings → About** | Version, status, support email, bug report, automation help and "bring back off-screen windows" |
