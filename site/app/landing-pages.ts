export const landingPages = {
  "guides/split-screen-windows": [
    "How to split your screen on Windows 11 or 10",
    "Use Windows Snap for a quick 50/50 split or use Strider Quick Pair to put two open apps in a 2:1 layout and keep other windows on the strip.",
    [
      [
        "Start with Windows Snap",
        "Select your first window and press Windows key + Left Arrow. Choose a second window from Snap Assist, or focus the other app and press Windows key + Right Arrow. If a basic split does the job, you can stop here. Pause Strider while using native Snap."
      ],
      [
        "Give your editor two thirds of the screen",
        "With Strider running in Strip mode, open your editor and browser on the same display. Open Home. Under Quick Pair, choose the editor on the left and the browser on the right. Select Wide left and click Pair windows. You can also choose Equal or Wide right."
      ],
      [
        "Reverse the split or undo it",
        "Select Swap and then Pair windows to exchange sides. Other apps stay on the strip. With the default shortcuts, Ctrl+Alt+U undoes the last layout change. If you separated two tabs, undo brings them back together."
      ],
      [
        "If a window is missing",
        "Check that both windows are tiled on this display, unpinned and outside full screen. Exit Focus mode and return to Strip mode from Bento or Zones. A pinned column keeps its space, so the pair shares the remaining width. Apps with large minimum widths may need an equal split or more screen space."
      ]
    ]
  ],
  "guides/save-window-layouts": [
    "Save and restore window layouts on Windows",
    "Keep a layout for writing, another for coding and a third for calls. Reapply widths, order and stacks to open windows from the Strider tray.",
    [
      [
        "Make one layout worth saving",
        "Open a document and the browser you use for research. Use Quick Pair in Home to put the document on the wide side. Keep your notes in a separate column so you can scroll to them."
      ],
      [
        "Give the arrangement a specific name",
        "Go to Workspaces → Saved layouts. Enter a distinct name such as Writing – laptop, then choose Save current layout. Use a different name when you save a second arrangement."
      ],
      [
        "Restore it from the system tray",
        "Open the apps you need first. Choose the saved layout from the tray menu, which lists the ten most recent layouts, or use Apply under Saved layouts. Strider matches open windows by app and title. For one shortcut, pin the setup in Workspaces and press CapsLock+L. Strider can start supported apps, but does not reopen specific files or browser tabs."
      ],
      [
        "When your monitor changes",
        "A laptop panel and a wide external screen have different useful widths. Save a separate named layout for each setup. If two windows share a title, open the right document before applying the layout and check its position afterward."
      ]
    ]
  ],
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
