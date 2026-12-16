# Strider 1.0 | Microsoft Store release

**Archived Store plan. The current 1.0 release uses direct download and Dodo licensing.**

**Historical status** Prelaunch. No listing, product identity or live checkout is assumed. The validation identity is only for Windows CI. No third-party checkout, key or desktop trial.

## Partner Center

1. [Enroll and verify the publisher](https://learn.microsoft.com/windows/apps/publish/get-started), complete the applicable agreements, payout and tax profiles, and reserve the app name. Check naming rights and availability. Choose a packaged Windows app (MSIX). If Strider is unavailable, reconcile the new name in the app, site, screenshots and listing before shipping.
2. In Product identity copy the exact assigned values to GitHub Actions repository variables. Keep the Store ID separate from the manifest name.

| Variable | Source |
|---|---|
| STORE_IDENTITY_NAME | Package/Identity/Name |
| STORE_PUBLISHER | Package/Identity/Publisher including CN= |
| STORE_PUBLISHER_DISPLAY_NAME | Package/Properties/PublisherDisplayName |
| STORE_RESERVED_NAME | Exact reserved customer-facing app name |

3. Review markets and availability. Choose **paid**, nearest available US tier to **$12**, **no free trial**, no subscription or add-ons. Check local currency conversions and taxes. Select a controlled release after certification. Review whether existing purchasers should receive eligible promo codes before directing them to purchase again.
4. Run **Strider Microsoft Store** manually from the tested commit on main. Wait for the build, all three validation jobs and package verification. Inspect the manifest, SHA-256, package version **1.0.0.0**, display name and publisher. Submit only the unsigned **strider-partner-center** artifact's `*_Store.msix`. Microsoft signs Store MSIX packages. The separate `VALIDATION-ONLY` package, helper executable and ephemeral certificate never go to customers.
5. Select desktop, Productivity or the closest utility category, English (US), x64. Complete IARC truthfully, rights declarations, privacy and capability questions, market-specific declarations, support and contact details. Review the current policies before submission. Do not claim accessibility certification or a Windows version you have not tested.

## Suggested listing

**Short description**

Pair apps, scroll between windows and bring back a saved desktop when you reconnect your monitor.

**Description**

A call ends. Your editor is under three windows and your notes are on the wrong screen. In Strider, choose your saved workspace and bring the open apps back into place.

Keep windows side by side on a scrolling strip. Use Quick Pair to give your editor more room than your terminal. Drag the divider or choose a preset. When you sit down to work, opening the first window of a linked app can arrange the others for you.

Save a workspace for your laptop and another for your desk. Link a layout to a monitor setup and restore open windows when it returns. Use adaptive widths to fit different screens. Search windows by title or app, switch with the keyboard, or pause tiling from the tray.

Purchase once through Microsoft Store. No subscription, separate activation key or trial. The app runs in the system tray. Choose Quit Strider to exit. Startup at sign-in is optional.

Requires Windows 10 build 19041 or later or Windows 11, x64 and Microsoft Edge WebView2 Runtime. Multi-monitor profiles are in beta. Photoshop, Premiere Pro and After Effects have reported tiling issues. Custom panels, elevated apps, fixed-size windows and dialogs can stay outside the strip. On first launch, Firefox may stay full width. Try its main window after startup. Windows in S mode may restrict starting other apps. Open them manually and choose Apply. Strider does not reopen documents or browser tabs.

**Search terms** window manager, window tiling, split screen, desktop layouts, workspace, keyboard shortcuts, multiple monitors

**What’s new** First Store edition. Automate a saved workspace, adapt window widths and restore a layout when displays reconnect.

**Public links**

- [Website](https://striderwm.vercel.app/) and [compatibility](https://striderwm.vercel.app/install/#compatibility)
- [Privacy](https://striderwm.vercel.app/privacy/) and [terms](https://striderwm.vercel.app/terms/)
- [Support](https://striderwm.vercel.app/support/) and strider.support@gmail.com. Verify the inbox and response process before publishing.

## Screenshots

These are rendered Strider UI previews with sample windows, 1440 × 900 PNG. Verify against the final installed package and capture the equivalent real screens using non-sensitive sample documents before submission. Check the listing requirements for each selected device family. Use the packaged icons from app/src-tauri/icons as the logo source.

| Preview | Caption |
|---|---|
| [Home](store-assets/home.png) | Pair two windows and restore a layout from Home. |
| [Workspaces](store-assets/library.png) | Save a layout and pin the one you use every day. |
| [Automation](store-assets/automation.png) | Arrange open windows when a linked app opens. |
| [Displays](store-assets/displays.png) | Match a saved workspace to your monitor setup. |
| [Layouts](store-assets/layouts.png) | Choose a layout for the task in front of you. |

## Reviewer notes

No additional login, activation key or payment is required inside the app. Launch Strider from Start under a standard Windows account. Open two normal resizable windows, for example Notepad and File Explorer. Use the tray icon to open Home. Select both windows, choose a split and press Pair windows. Save the layout in Workspaces. Move a window and choose Apply. Open Automation, link the saved workspace to notepad.exe, close the Notepad windows after saving changes and reopen Notepad. Confirm that focus changes alone do not trigger repeated restores. Use the tray menu to pause or quit. Closing the settings panel leaves the manager in the tray.

**runFullTrust justification** Strider is a Win32 desktop window manager. It needs to enumerate and position other normal desktop windows, register user-selected global shortcuts, observe foreground and display changes and provide a tray menu. The process uses the signed-in user's rights. It does not require an elevated account, system service or driver. Startup is disabled by default and user-controlled. Layout actions are exposed via strider://. Window titles and layout data are processed locally.

The 1.0 licence migration also uses a fixed Windows PowerShell script to read local hardware identifiers for checking old signatures. New activations use a Windows installation identifier. Setup and uninstall do not depend on that script. The optional Kit report flags that executable path. The test verifies short DNx matches in both .pdata function entries and .rdata IP-to-state maps using alignment, address ranges and neighbouring EH state records. Keep the original optional findings in the report.

## Test evidence

The Windows workflow produces a separate windows-desktop-evidence archive with native WebView screenshots from the disposable validation desktop. They use synthetic test windows and should be treated as test evidence. The removal workflow checks the last standalone installer on a fresh standard account, verifies its published checksum and tests the fallback described on the support page. A passing fallback does not diagnose an existing machine.

### Interpreting the report

The Kit must identify the complete validation package, report an overall pass and pass all mandatory checks. The CI report reader also tests seven invalid reports. Every unexpected advisory fails the check. Each suite downloads the validation package from the same run and commit. The packaging job compares the tested executable SHA-256 with the original build before applying a reserved identity. The first complete [Kit report](https://github.com/manikantasriram/strider/actions/runs/49079191079/job/150970083944) passed 13 mandatory tests and 10 optional tests. It failed the optional **Blocked executables** test. Retain the XML and disclose the finding to reviewers even when CI is green.

Microsoft documents this [Desktop Bridge test](https://learn.microsoft.com/en-us/windows/uwp/debug-test-perf/windows-desktop-bridge-app-tests#42-blocked-executables) for Windows in S mode. Strider uses Windows process creation to start selected workspace apps. It only accepts built-in program names from a catalog, uses a fixed path per installation and passes no command arguments. External links are a closed set of Windows Settings, release notes, support and privacy destinations. The binary also contains command processor strings detected by the Kit. Neither imported layouts nor protocol links are permitted to run commands. The [December 16 validation build](https://github.com/manikantasriram/strider/actions/runs/49774559765/job/153347065263) also reported `DNx`. The executable contains it once, as the little-endian end address `0x00784E44` in the x64 exception table. CI verifies the executable hash and checks that every match is an aligned address in that table before accepting this advisory. Other new findings still require review. Test with the user's actual S-mode configuration before making support claims. If an app cannot start, open it manually and choose Apply.

### What the Windows tests cover

- A separate standard user installs the validation MSIX. The UI suite checks navigation, resizing, pairing, undo, snapshots, workspace links, timers, commands, search and backup. Removal must stop the running tray app. A second install and closed-app removal must complete without rebooting. Windows may need a short delay while it releases the previous app data.
- A [separate run](https://github.com/manikantasriram/strider/actions/runs/49079191079/job/150970084230) measured actual window bounds for two Quick Pair splits. Notepad, Paint, Chrome, Edge, Firefox and PowerShell ISE resized. A [follow-up run](https://github.com/manikantasriram/strider/actions/runs/49079938828/job/150972429119) verified Visual Studio Code. PowerShell ISE was intermittent across runs. Firefox stayed full width on first launch in an earlier run. One successful configuration does not establish support across versions.
- Hosted checks use a Windows Server 2025 desktop and a temporary signing certificate. They do not test Adobe apps, physical touchpads, real display disconnects, Microsoft Store payment or a customer's PC. The reported Adobe cases remain open compatibility limitations.

## Release gates

- Test the final reserved identity on clean Windows 10 and 11 x64 machines, as a standard user. Verify actual Store acquisition, offline reopen, reinstall from Library, update, and removal while closed and running. Confirm no loose executable, copied key or test package is offered. Check WebView2 availability and fresh-machine setup.
- Run the current Windows App Certification Kit on the installed candidate. Keep the report with the release. Resolve failures and review all warnings. Hosted smoke tests do not substitute for certification. On a test PC use the Windows App Certification Kit from the Windows SDK, choose Validate a Windows Store app, select the installed candidate and save the report. For command-line testing, run the following in an elevated PowerShell session with STORE_IDENTITY_NAME set to the exact reserved package name.

```powershell
$pkg = Get-AppxPackage -Name $env:STORE_IDENTITY_NAME
if (!$pkg -or $pkg.Name -ne $env:STORE_IDENTITY_NAME) { throw 'Install the correct candidate first.' }
$kit = Join-Path $(${env:ProgramFiles(x86)}) 'Windows Kits\10\App Certification Kit\appcert.exe'
& $kit reset
if ($LASTEXITCODE -ne 0) { throw 'Kit reset failed' }
& $kit test -packagefullname $pkg.PackageFullName -reportoutputpath "$PWD\Strider-report.xml"
if ($LASTEXITCODE -ne 0) { throw 'Inspect the kit output and report' }
```

- Confirm first launch, quitting, reconnecting a physical dock, different scaling, shortcuts already in use, accessibility with Narrator, keyboard navigation, reduced motion, high contrast and recovery after sleep. Test admin and fixed windows, fullscreen, empty workspaces and missing apps. Recheck the reported Adobe limitations against real installations.
- Verify clean transition from an earlier installation. Back up layouts, quit and remove the legacy app first. The two editions have different distribution identities. Do not make a previous purchaser buy again without resolving their receipt.
- Recheck all public links, support inbox, publisher details, local data disclosures and third-party rights. Have the verified account owner approve final legal declarations, pricing and release timing.
- Once the Store listing is published and a clean account can acquire it, set Vercel production NEXT_PUBLIC_MICROSOFT_STORE_ID to the Store product ID and NEXT_PUBLIC_STORE_LIVE to true. Optionally set NEXT_PUBLIC_STORE_PACKAGE_FAMILY_NAME to the verified package family name to open Strider’s Windows Settings page directly. Without it, the button opens Installed apps. Redeploy and verify the actual destination, publisher and pricing from a logged-out browser. Revert the flag and redeploy if availability changes. Keep all payment handling in Microsoft Store.

## Microsoft references

- [Store policies](https://learn.microsoft.com/windows/apps/publish/store-policies)
- [Microsoft Store MSIX readiness checklist](https://learn.microsoft.com/windows/apps/publish/store-readiness-checklist)
- [Certification process](https://learn.microsoft.com/windows/apps/publish/publish-your-app/msix/app-certification-process)
- [Windows App Certification Kit](https://learn.microsoft.com/windows/uwp/debug-test-perf/windows-app-certification-kit)
