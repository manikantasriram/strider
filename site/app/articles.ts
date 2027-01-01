/** Short pages people find through search: title, description, then sections. */
export const ARTICLES: Record<string, { title: string; text: string; parts: [string, string][] }> = {
  'guides/split-screen-windows': {
    title: 'How to split your screen on Windows 11 or 10',
    text: 'Snap two apps to equal halves with Windows, or give one of them more room with Strider and keep the rest close by.',
    parts: [
      ['Start with Windows Snap', 'Press the Windows key and the left arrow, then choose a second window. If two equal halves are all you need, you can stop here.'],
      ['Give one app more room', 'With Strider running, open its window and use Quick Pair on Home. Pick an app for each side, drag the divider anywhere from 25 to 75%, and choose Pair windows.'],
      ['Keep everything else', 'Your other windows stay on the strip at the size they were. Press CapsLock and an arrow key to slide over to them, and CapsLock+U to undo the pair.'],
      ['If a window isn’t in the list', 'Both windows need to be tiled, on the same display and not pinned. Leave the grid, zones or focus mode first. Some apps refuse to go below a minimum width and need more of the screen.'],
    ],
  },
  'guides/save-window-layouts': {
    title: 'How to save and restore window layouts on Windows',
    text: 'Keep one arrangement for writing, one for coding and one for calls, and bring any of them back with a key.',
    parts: [
      ['Arrange it once', 'Open the apps you use together and give each one the width it needs. Stack the small ones in a column.'],
      ['Save it', 'Go to Workspaces in Strider and save what’s on screen under a name you’ll recognize, such as Writing at home. Strider keeps the order, widths, stacks and tabs.'],
      ['Bring it back', 'Choose Apply to use the windows you already have open, or Start to open missing apps too. Pin one layout and CapsLock+L starts it from anywhere. Strider opens common desktop apps, but not the files or tabs you had in them.'],
      ['Do it automatically', 'Under Automation, link a layout to an app in Rules, or to a set of monitors in Displays. Strider restores it when that app opens or those monitors connect. Display links are in beta.'],
      ['Move it to another PC', 'Share a layout as a file, or save a backup of all your settings and layouts under Settings, General.'],
    ],
  },
  'features/bento-grid': {
    title: 'See every open window in one grid',
    text: 'One key fits every window on the screen. Another puts them back on the strip.',
    parts: [
      ['Open the grid', 'Hold CapsLock and press B. Press it again for one large window beside the rest, and again for columns.'],
      ['Change the sizes', 'Drag any edge. The window next to it makes room, so the grid always fills the screen.'],
      ['Go back', 'Press Ctrl+Alt+Shift+B and every window returns to the strip.'],
    ],
  },
  'features/capslock-shortcuts': {
    title: 'Use CapsLock to control your windows',
    text: 'Hold CapsLock and press one more key to move between windows, resize them and arrange them.',
    parts: [
      ['Move around', 'CapsLock and an arrow key goes to the next window. CapsLock with A or D moves the window itself.'],
      ['Find a window', 'CapsLock+Space searches by title or app. CapsLock+O shows a live picture of each window.'],
      ['Keep capitals', 'Shift+CapsLock turns capitals on and off. You can switch the CapsLock keys off in Strider and use the Ctrl+Alt shortcuts instead.'],
      ['See the keys', 'Hold CapsLock for a second and a list appears on screen.'],
    ],
  },
  'vs/fancyzones-alternative': {
    title: 'Strider and FancyZones',
    text: 'FancyZones divides a screen into fixed areas. Strider has zones too, and a strip for when you run out of them.',
    parts: [
      ['What FancyZones does', 'FancyZones is part of Microsoft PowerToys. You draw areas on the screen and drop windows into them. It suits a fixed arrangement on a large monitor.'],
      ['What Strider adds', 'Strider’s strip keeps going past the edge of the screen, so a new window never has to fit into an area you drew. Windows take their place by themselves when they open.'],
      ['Zones in Strider', 'CapsLock+Z turns zones on for one display and CapsLock+Tab changes the layout. Hold Shift while you drag a window to drop it into a zone. Turn zones off and the strip comes back.'],
      ['Use one at a time', 'Both programs move windows when you drag them, so turn FancyZones off while Strider is arranging your desktop.'],
    ],
  },
  'vs/glazewm-komorebi': {
    title: 'Strider, GlazeWM and komorebi',
    text: 'Three free ways to tile windows on Windows, for different tastes.',
    parts: [
      ['GlazeWM', 'A keyboard-driven tiling manager in the style of i3. Windows divide the screen between them, and you set it up in a configuration file.'],
      ['komorebi', 'A tiling manager with many layouts and a large set of commands. It suits people who like to script their desktop.'],
      ['Strider', 'Windows sit side by side on a strip and keep their width as you open more. You set it up in a window, with the mouse if you like, and every command can still be scripted.'],
      ['Which to choose', 'If you want all your windows visible at once and enjoy configuration files, try GlazeWM or komorebi. If you want each app at a comfortable width, try Strider. Run only one at a time.'],
    ],
  },
  'vs/niri-for-windows': {
    title: 'Looking for niri on Windows?',
    text: 'niri runs on Linux. Strider brings the same idea, an endless row of columns, to Windows 10 and 11.',
    parts: [
      ['What’s the same', 'Each window opens in its own column at a width you choose, and opening another never resizes it. Columns can hold a stack or tabs.'],
      ['What’s different', 'niri is a Wayland compositor and draws the whole desktop. Strider is an ordinary program that arranges the windows Windows already shows. It has nine numbered workspaces on each display, and it works alongside Windows virtual desktops.'],
      ['Familiar keys', 'Choose the niri set on the Shortcuts page, then change whatever you like.'],
    ],
  },
  'vs/paperwm-for-windows': {
    title: 'Looking for PaperWM on Windows?',
    text: 'PaperWM is an extension for GNOME on Linux. Strider gives Windows a scrolling strip of its own.',
    parts: [
      ['What’s the same', 'Windows line up side by side on a strip longer than the screen, and the view follows the one you’re using.'],
      ['What Strider adds', 'A grid of every window, pairs, zones, saved layouts that open their apps, a scratchpad, and a window where you can set all of it up.'],
      ['Familiar keys', 'Choose the PaperWM set on the Shortcuts page, then change whatever you like.'],
    ],
  },
};
