# Strider launch kit

## Product Hunt

**Tagline**
Open another app. Keep your editor wide.

**Description**
Strider gives Windows 10 and 11 a horizontal strip for your apps. Scroll to any window, switch to a Bento Grid, or snap to custom zones. Use CapsLock shortcuts and native Settings to make it your own. Try every feature free for 14 days.

**Maker’s first comment**

Hey Product Hunt, I’m Manikanta. I built Strider because I wanted my editor, browser and terminal to stay at useful widths as I opened more apps. A horizontal strip lets me move between those windows without resizing them every time. I also wanted a grid for the moments when I need everything visible.

Strider runs on Windows 10 and 11. Hold CapsLock with an arrow to move between windows. Try CapsLock+B to open the Bento Grid, or CapsLock+Space to search by app or window title. I’d love to hear which Windows app behaves differently in your setup.

The download starts a 14-day trial. Personal is $12 USD once for one PC and includes 2.x updates.

**Gallery shot list**

- Hero capture with VS Code, a browser and terminal visible across the strip.
- 60 fps clip of the strip scrolling while each app keeps its width.
- 60 fps clip of resizing a Bento Grid tile from the edge.
- CapsLock shortcut sheet with focus, move, search and overview shortcuts visible.
- Native Settings showing an app rule and the current display.

## Hacker News

**Title**
Show HN: Strider, a Rust scrolling window manager for Windows

**Post**

I built Strider for the Windows desktop after trying the horizontal layouts in PaperWM and niri. New windows join a horizontal strip and keep a width I choose. The strip scrolls as I change focus. When I need every app visible, I can fit the same workspace into a grid.

The layout engine is Rust. Win32 event hooks feed window changes into the manager. It uses asynchronous SetWindowPos for moving windows and parks windows off-screen when they leave the visible strip. DwmFlush provides the animation clock, which follows the monitor’s refresh rate. There’s no DLL injection. A normal quit restores the windows, and there’s a tray action to bring off-screen windows back.

The build has a 14-day trial and a one-time licence. The installer is unsigned. The site provides its SHA-256. Feedback on multi-monitor setups, fullscreen apps and windows that enforce minimum sizes would be especially useful.

https://striderwm.vercel.app/

## AlternativeTo

Strider is a scrolling and tiling window manager for Windows 10 and 11 x64. It arranges windows in a horizontal strip, keeps each window at a chosen width and scrolls to the focused window. It also includes Bento Grid, custom zones, native Settings, per-app rules, multi-display support and CapsLock shortcuts. Commercial software with a 14-day trial.

## BetaList

Strider brings a scrolling workspace to Windows. Put your editor, browser and terminal in a horizontal strip, jump between them with CapsLock shortcuts, or fit everything into a Bento Grid. Try it on Windows 10 or 11 for 14 days.

## r/Windows11

**Title**
I built a scrolling window manager for Windows 11. Here’s what happens when I open a fourth window.

**Post**
I’m the developer of Strider. I wanted windows to keep their width as I opened more apps, so I made a strip that scrolls as I change focus. The clip shows opening a fourth app, switching to Bento Grid and returning to the strip. I’m interested in how it behaves on your monitor setup and which Windows shortcuts you’d expect it to preserve. It’s a paid app with a 14-day trial. https://striderwm.vercel.app/

## r/unixporn

Check the community’s current platform and self-promotion rules before submitting. If Windows setups are outside its scope, use this copy in a Windows desktop customization community that permits project posts.

**Title**
[Strider] A Windows workspace inspired by PaperWM and niri

**Post**
Windows 11, Strider, Windows Terminal and VS Code. The Apps in the clip live on one horizontal strip and keep their widths. I’m the author of Strider. The setup uses CapsLock+arrow for focus and CapsLock+B to switch to the Bento Grid. The app is commercial with a 14-day trial. https://striderwm.vercel.app/

## December sales check

Count completed paid Personal orders in Dodo and exclude complimentary keys,
test payments and refunds. The target is 25 paid licences by December 31.
Keep the advertised $12 USD price consistent with the live checkout.

- Start with Windows developers who use one screen. Capture the install and
  first-use steps with five willing testers and ask where they hesitated.
- Pin the short desktop demo on X. Follow up with one scrolling clip and one
  Bento clip. Share them only where project launches are allowed.
- Compare weekly Vercel visits and referrers with Dodo's completed orders.
  Record whether testers reach the trial and the first layout in their own words.
- Publish a user quote only after they agree to its wording and attribution.
