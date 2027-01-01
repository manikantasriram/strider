// Strider's default shortcuts: what each does, with CapsLock, with Ctrl+Alt.
// Keep in step with BINDINGS and CAPS_LAYER in crates/core/src/wm.rs;
// site/scripts/check.mjs compares them.

export const SHORTCUTS: [string, [string, string, string][]][] = [
  ['Go to a window', [
    ['The window on the left or right', 'CapsLock+← / →', 'Ctrl+Alt+← / →'],
    ['The window above or below in a stack', 'CapsLock+↑ / ↓', 'Ctrl+Alt+↑ / ↓'],
    ['The first or last window', 'CapsLock+Home / End', 'Ctrl+Alt+Home / End'],
    ['Window 1 to 9', 'CapsLock+1 to 9', 'Ctrl+Alt+1 to 9'],
    ['Search every window', 'CapsLock+Space', 'Ctrl+Alt+J'],
    ['Overview with live pictures', 'CapsLock+O', 'Ctrl+Alt+O'],
    ['The window asking for attention', 'CapsLock+G', 'Ctrl+Alt+G'],
    ['The next display', 'CapsLock+N', 'Ctrl+Alt+Shift+N'],
  ]],
  ['Move a window', [
    ['Left or right', 'CapsLock+A / D', 'Ctrl+Alt+Shift+← / →'],
    ['Up or down in a stack', 'CapsLock+W / S', 'Ctrl+Alt+Shift+↑ / ↓'],
    ['To the next display', 'CapsLock+M', 'Ctrl+Alt+N'],
    ['Pin to the left edge, or unpin', 'CapsLock+,', 'Ctrl+Alt+P'],
    ['Pin to the right edge, or unpin', 'CapsLock+.', 'Ctrl+Alt+Shift+P'],
    ['Float, or tile again', 'CapsLock+Enter', 'Ctrl+Alt+T'],
  ]],
  ['Change size', [
    ['Next width', 'CapsLock+R', 'Ctrl+Alt+R'],
    ['Previous width', 'CapsLock+E', 'Ctrl+Alt+Shift+R'],
    ['A little wider or narrower', 'CapsLock+PageUp / PageDown', 'Ctrl+Alt+Shift+= / -'],
    ['Full width, and back', 'CapsLock+F', 'Ctrl+Alt+F'],
    ['Center it', 'CapsLock+C', 'Ctrl+Alt+C'],
    ['Taller or shorter in a stack', 'CapsLock+= / -', 'Ctrl+Alt+= / -'],
    ['Equal heights in a stack', 'CapsLock+0', 'Ctrl+Alt+0'],
  ]],
  ['Arrange the screen', [
    ['Bento Grid of every window', 'CapsLock+B', 'Ctrl+Alt+B'],
    ['Every window back on the strip', '', 'Ctrl+Alt+Shift+B'],
    ['Fill the screen with 2, 3, 4 or 1 windows', 'CapsLock+V', 'Ctrl+Alt+V'],
    ['Stack with the window on the left or right', 'CapsLock+[ / ]', 'Ctrl+Alt+[ / ]'],
    ['Take it out of the stack, to the right', 'CapsLock+X', 'Ctrl+Alt+Shift+]'],
    ['Take it out of the stack, to the left', '', 'Ctrl+Alt+Shift+['],
    ['Turn a stack into tabs', 'CapsLock+T', 'Ctrl+Alt+Shift+T'],
    ['Zones on or off', 'CapsLock+Z', 'Ctrl+Alt+Z'],
    ['Next zone layout', 'CapsLock+Tab', 'Ctrl+Alt+Shift+Z'],
    ['Undo the last change', 'CapsLock+U', 'Ctrl+Alt+U'],
  ]],
  ['Workspaces and layouts', [
    ['Show workspace 1 to 9', 'CapsLock+F1 to F9', 'Ctrl+Alt+Shift+1 to 9'],
    ['Send the window to workspace 1 to 9', '', 'Ctrl+Win+Alt+1 to 9'],
    ['Show or hide the scratchpad', 'CapsLock+P', 'Ctrl+Alt+S'],
    ['Make this window the scratchpad', 'CapsLock+I', 'Ctrl+Alt+Shift+S'],
    ['Start your pinned layout', 'CapsLock+L', 'Ctrl+Alt+Shift+W'],
  ]],
  ['Everything else', [
    ['Command bar', 'CapsLock+K', 'Ctrl+Alt+Shift+K'],
    ['Focus mode', 'CapsLock+/', 'Ctrl+Alt+Shift+F'],
    ['Border on or off', '', 'Ctrl+Alt+Shift+O'],
    ['Dim other windows', '', 'Ctrl+Alt+Shift+D'],
    ['Quit and put windows back', '', 'Ctrl+Alt+Shift+Q'],
  ]],
];
