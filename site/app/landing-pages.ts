export const landingPages = {
  "vs/paperwm-for-windows": [
    "PaperWM for Windows users",
    "A scrolling window manager inspired by PaperWM, built for Windows 10 and 11.",
    [
      [
        "A horizontal strip on Windows",
        "PaperWM is an extension for GNOME Shell. Strider brings horizontal scrolling to native Windows windows. Each new window joins the strip at a useful width, and focusing it scrolls it into view."
      ],
      [
        "Controls that fit Windows",
        "Use CapsLock with an arrow key to move focus, CapsLock with W, A, S or D to move a window, and CapsLock+Space to find one by title. Manage widths and per-app rules in Settings."
      ]
    ]
  ],
  "vs/niri-for-windows": [
    "A niri alternative for Windows",
    "A native Windows scrolling layout for people who like niri’s continuous columns.",
    [
      [
        "A familiar scrolling workflow",
        "niri is a Wayland compositor for Linux. Strider manages windows on the Windows desktop, with a strip for each monitor and virtual desktop. Opening another window extends the strip."
      ],
      [
        "Work across monitors",
        "Use CapsLock+M to move a window to the next display. Save a layout in Settings and restore it after opening a workspace."
      ]
    ]
  ],
  "vs/fancyzones-alternative": [
    "A FancyZones alternative with scrolling layouts",
    "Combine custom snapping zones with a scrolling strip or one-key Bento Grid.",
    [
      [
        "Zones for fixed layouts",
        "FancyZones in Microsoft PowerToys provides custom snapping zones. Use Strider Zones when you want a fixed layout and switch to the strip when your workspace needs more room."
      ],
      [
        "Choose a layout from the keyboard",
        "CapsLock+Z toggles Zones and CapsLock+Tab cycles zone layouts. Press CapsLock+B to fit your windows on one screen using Bento Grid."
      ]
    ]
  ],
  "vs/glazewm-komorebi": [
    "Strider vs. GlazeWM and komorebi",
    "Compare three approaches to organising Windows workspaces.",
    [
      [
        "GlazeWM",
        "GlazeWM is a keyboard-driven tiling window manager for Windows. It suits users who want tiled workspaces and configuration-file control."
      ],
      [
        "komorebi",
        "komorebi provides automatic tiling and extensive command-line and configuration options. It suits workflows built around custom layouts and scripts."
      ],
      [
        "Strider",
        "Strider starts with a horizontal strip and includes native Settings, Bento Grid, Zones and a window search. Try it if you want consistent window widths as you open more apps."
      ]
    ]
  ],
  "features/bento-grid": [
    "Bento Grid for Windows",
    "Fit your open windows on one screen and resize neighbouring tiles together.",
    [
      [
        "Open a grid from the strip",
        "Hold CapsLock and tap B to arrange open windows into a screen-sized grid. Cycle Grid, Focus and Columns to pick a layout for the current task."
      ],
      [
        "Resize a tile",
        "Drag a tile edge. The neighbouring tile changes size to keep the grid filled. Use Focus mode when one window needs most of the screen."
      ]
    ]
  ],
  "features/capslock-shortcuts": [
    "CapsLock shortcuts for Windows window management",
    "Focus, move and find windows with two keys.",
    [
      [
        "Move and focus",
        "Hold CapsLock and press an arrow to focus a neighbouring window. Use W, A, S or D with CapsLock to move a window. Press Shift+CapsLock to toggle the normal Caps Lock state."
      ],
      [
        "Find a window quickly",
        "Press CapsLock+O for the overview or CapsLock+Space to search by title or app. Hold CapsLock to see the shortcut sheet. You can switch to Ctrl+Alt shortcuts in Settings."
      ]
    ]
  ]
} as const;
