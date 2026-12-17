# Windows validation evidence

Strider 1.0.0 ships as a per-user Windows installer. The MSIX in CI is an internal validation fixture with a temporary identity. It must stay out of public downloads. See the [release procedure](RELEASING.md).

## Test evidence

The Windows workflow captures desktop screenshots with synthetic windows. The direct installer suite separately checks the registered uninstaller, running tray and trial expiry. Download the evidence for the same commit as the installer.

### Interpreting the report

The Kit must identify the complete validation package, report an overall pass and pass all mandatory checks. The CI report reader also tests seven invalid reports. Every unexpected advisory fails the check. Each suite downloads the validation package from the same run and commit. The packaging job compares the tested executable SHA-256 with the original build before applying a reserved identity. The first complete [Kit report](https://github.com/manikantasriram/strider/actions/runs/49079191079/job/150970083944) passed 13 mandatory tests and 10 optional tests. It failed the optional **Blocked executables** test. Retain the XML and disclose the finding to reviewers even when CI is green.

Microsoft documents this [Desktop Bridge test](https://learn.microsoft.com/en-us/windows/uwp/debug-test-perf/windows-desktop-bridge-app-tests#42-blocked-executables) for Windows in S mode. Strider uses Windows process creation to start selected workspace apps. It only accepts built-in program names from a catalog, uses a fixed path per installation and passes no command arguments. External links are a closed set of Windows Settings, release notes, support and privacy destinations. The binary also contains command processor strings detected by the Kit. Neither imported layouts nor protocol links are permitted to run commands. The [December 16 validation build](https://github.com/manikantasriram/strider/actions/runs/49774559765/job/153347065263) also reported `DNx`. The executable contains it once, as the little-endian end address `0x00784E44` in the x64 exception table. CI verifies the executable hash and checks that every match is an aligned address in that table before accepting this advisory. Other new findings still require review. Test with the user's actual S-mode configuration before making support claims. If an app cannot start, open it manually and choose Apply.

### What the Windows tests cover

- A separate standard user installs the validation MSIX. The UI suite checks navigation, resizing, pairing, undo, snapshots, workspace links, timers, commands, search and backup. Removal must stop the running tray app. A second install and closed-app removal must complete without rebooting. Windows may need a short delay while it releases the previous app data.
- A [separate run](https://github.com/manikantasriram/strider/actions/runs/49079191079/job/150970084230) measured actual window bounds for two Quick Pair splits. Notepad, Paint, Chrome, Edge, Firefox and PowerShell ISE resized. A [follow-up run](https://github.com/manikantasriram/strider/actions/runs/49079938828/job/150972429119) verified Visual Studio Code. PowerShell ISE was intermittent across runs. Firefox stayed full width on first launch in an earlier run. One successful configuration does not establish support across versions.
- Hosted checks use a Windows Server 2025 desktop and a temporary signing certificate. They do not test Adobe apps, physical touchpads, real display disconnects, live payments or a customer's PC. The reported Adobe cases remain open compatibility limitations.


## Build 2 verification on 17 December 2026

The [Windows build](https://github.com/manikantasriram/strider/actions/runs/49999291372) at `3101603` supplied the direct installer. SHA-256 is `196af824cf54212e80915df519d3a178a214377c26091bdf7d92272ae22a5ac3`. The installed executable matched the Windows job's digest.

- **Physical desktop** — Windows 11 build 26300, two extended displays. A managed test window moved from the primary display to the empty second display and back. Closing Settings left one tray process. Setup replaced the existing installation, and registered uninstall followed by reinstall preserved the profile checks. The local test uses a Windows PowerShell form after Windows blocked the original temporary test executable.
- **Recovery** — [Automated Windows tests](https://github.com/manikantasriram/strider/actions/runs/50002464727) checked Build 1 replacement with a saved layout, rollback after a failed startup and removal with the tray running. After twelve Settings cycles, five idle minutes measured 0.01% of one core and 7.21 MiB of private memory for the host.
- **Updates and docking** — The [rehearsal](https://github.com/manikantasriram/strider/actions/runs/50002464720) checked automatic installation on quit, manual restart and selective restore on a simulated 150% display. The [desktop suite](https://github.com/manikantasriram/strider/actions/runs/50002464783) checked meeting titles, workspace launch and both production feeds.
- **Limits** — Cable disconnect and reconnect, precision touchpad gestures and Adobe compatibility require separate physical tests. Positive activation requires a dedicated Dodo test licence. Windows publisher signing remains separate from the signed update feeds.
