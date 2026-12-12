// Strider's default shortcuts, grouped as on the Shortcuts page of the app.
// Each entry: what it does, the CapsLock version, the Ctrl+Alt version.
// Keep in step with the app (crates/core/src/wm.rs) and the README.

export type Shortcut = { what: string; caps: string; ctrlAlt: string };
export type ShortcutGroup = { title: string; about: string; items: Shortcut[] };

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Workspaces',
    about: 'Open a command or restore the workspace you pinned.',
    items: [
      { what: 'Command bar', caps: 'CapsLock+K', ctrlAlt: 'Ctrl+Alt+Shift+K' },
      { what: 'Start pinned workspace', caps: 'CapsLock+L', ctrlAlt: 'Ctrl+Alt+Shift+W' },
    ],
  },
  {
    title: 'Move focus',
    about: 'Move along the strip, up and down a stack, or straight to a window by its number.',
    items: [
      { what: 'Focus left / right', caps: 'CapsLock+← / →', ctrlAlt: 'Ctrl+Alt+← / →' },
      { what: 'Focus up / down in a stack', caps: 'CapsLock+↑ / ↓', ctrlAlt: 'Ctrl+Alt+↑ / ↓' },
      { what: 'First / last window', caps: 'CapsLock+Home / End', ctrlAlt: 'Ctrl+Alt+Home / End' },
      { what: 'Jump to window 1 to 9', caps: 'CapsLock+1…9', ctrlAlt: 'Ctrl+Alt+1…9' },
      { what: 'Jump search', caps: 'CapsLock+Space', ctrlAlt: 'Ctrl+Alt+J' },
      { what: 'Overview of every window', caps: 'CapsLock+O', ctrlAlt: 'Ctrl+Alt+O' },
    ],
  },
  {
    title: 'Move windows',
    about: 'Carry the focused window along the strip, onto another display, or pin it to an edge.',
    items: [
      { what: 'Move left / right / up / down', caps: 'CapsLock+A / D / W / S', ctrlAlt: 'Ctrl+Alt+Shift+arrows' },
      { what: 'Send to the next display', caps: 'CapsLock+M', ctrlAlt: 'Ctrl+Alt+N' },
      { what: 'Pin to the left / right edge', caps: 'CapsLock+, / .', ctrlAlt: 'Ctrl+Alt+P / Shift+P' },
      { what: 'Float / tile again', caps: 'CapsLock+Enter', ctrlAlt: 'Ctrl+Alt+T' },
    ],
  },
  {
    title: 'Size',
    about: 'Widths cycle through presets you can edit (25, 33, 50, 66 and 75% by default). Drag an edge and Strider keeps the new width.',
    items: [
      { what: 'Cycle width forward / back', caps: 'CapsLock+R / E', ctrlAlt: 'Ctrl+Alt+R / Shift+R' },
      { what: 'Full width (again to go back)', caps: 'CapsLock+F', ctrlAlt: 'Ctrl+Alt+F' },
      { what: 'Centre the window', caps: 'CapsLock+C', ctrlAlt: 'Ctrl+Alt+C' },
      { what: 'Taller / shorter in a stack', caps: 'CapsLock+= / -', ctrlAlt: 'Ctrl+Alt+= / -' },
      { what: 'Equal heights in a stack', caps: 'CapsLock+0', ctrlAlt: 'Ctrl+Alt+0' },
    ],
  },
  {
    title: 'Layouts',
    about: 'Bento fits every window on one screen; zones give a display a fixed layout; stacks share a column.',
    items: [
      { what: 'Bento grid, then Focus, then Columns', caps: 'CapsLock+B', ctrlAlt: 'Ctrl+Alt+B' },
      { what: 'Pop every window out again', caps: 'CapsLock+B (again)', ctrlAlt: 'Ctrl+Alt+Shift+B' },
      { what: 'Stack into the left / right column', caps: 'CapsLock+[ / ]', ctrlAlt: 'Ctrl+Alt+[ / ]' },
      { what: 'Pop out of the stack', caps: 'CapsLock+X', ctrlAlt: 'Ctrl+Alt+Shift+]' },
      { what: 'Tabs on / off for a stack', caps: 'CapsLock+T', ctrlAlt: 'Ctrl+Alt+Shift+T' },
      { what: 'Zones on / off, next zone layout', caps: 'CapsLock+Z / Tab', ctrlAlt: 'Ctrl+Alt+Z / Shift+Z' },
    ],
  },
  {
    title: 'Focus and undo',
    about: 'Take back a layout change, find the window that wants you, or put one in the middle and dim the rest.',
    items: [
      { what: 'Undo the last layout change', caps: 'CapsLock+U', ctrlAlt: 'Ctrl+Alt+U' },
      { what: 'Go to the window asking for attention', caps: 'CapsLock+G', ctrlAlt: 'Ctrl+Alt+G' },
      { what: 'Focus mode on / off', caps: 'CapsLock+/', ctrlAlt: 'Ctrl+Alt+Shift+F' },
      { what: 'Show every shortcut', caps: 'hold CapsLock', ctrlAlt: 'hold Ctrl+Alt' },
    ],
  },
  {
    title: 'Mouse',
    about: 'Everything works with the mouse too.',
    items: [
      { what: 'Pan the strip', caps: '', ctrlAlt: 'Ctrl+Alt+wheel' },
      { what: 'Resize a window (it keeps the width)', caps: '', ctrlAlt: 'drag its edge' },
      { what: 'Reorder windows', caps: '', ctrlAlt: 'drag the title bar' },
      { what: 'Drop a window into a zone', caps: '', ctrlAlt: 'Shift while dragging' },
    ],
  },
];
