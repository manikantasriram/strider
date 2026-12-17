# Run in a native, non-elevated Windows PowerShell 5.1 session.
# Default is read-only. -Exercise replaces Strider, tests removal and reinstalls it.
[CmdletBinding()]
param([switch]$Exercise, [switch]$RequireDual, [switch]$ProbeWindow)
$ErrorActionPreference = 'Stop'
if ($ProbeWindow) {
    Add-Type -AssemblyName System.Windows.Forms
    $form = New-Object Windows.Forms.Form
    $form.Text = "Strider monitor test $PID"
    $form.SetBounds(80,80,620,480)
    $form.StartPosition = 'Manual'
    # The hidden console startup flag applies to the first ShowWindow call.
    # Show the test form explicitly once its message loop starts.
    $timer = New-Object Windows.Forms.Timer
    $timer.Add_Tick({
        $timer.Stop()
        $form.Hide()
        $form.Show()
        $form.Activate()
    })
    $timer.Start()
    [Windows.Forms.Application]::Run($form)
    $timer.Dispose()
    return
}
if ($env:OS -ne 'Windows_NT' -or $PSVersionTable.PSEdition -ne 'Desktop' -or ![Environment]::Is64BitProcess) {
    throw 'Use 64-bit Windows PowerShell 5.1 on the Windows desktop.'
}
$principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator) -or
    ![Environment]::UserInteractive -or [Diagnostics.Process]::GetCurrentProcess().SessionId -eq 0 -or $env:STRIDER_HOME) {
    throw 'Run as the normal signed-in Windows user with an interactive desktop and no STRIDER_HOME override.'
}
Add-Type -AssemblyName System.Windows.Forms
$displays = [Windows.Forms.Screen]::AllScreens
Write-Output "Windows reports $($displays.Count) extended desktop screen(s)."
foreach ($screen in $displays) { Write-Output "$($screen.DeviceName) $($screen.Bounds) Primary=$($screen.Primary)" }
if ($RequireDual -and $displays.Count -lt 2) { throw 'Extend the Windows desktop to at least two monitors.' }

$installer = (Resolve-Path "$PSScriptRoot/../site/public/windows/Strider_1.0.0_x64-setup.exe").Path
$expected = '196af824cf54212e80915df519d3a178a214377c26091bdf7d92272ae22a5ac3'
$payload = '2616c4b75034b6cf3c4d4a1ba9d6b7b0db57b32e86585ee2f71268875b7a7b58'
$folder = Join-Path $env:LOCALAPPDATA 'Programs\Strider'
$exe = Join-Path $folder 'strider-app.exe'
$entry = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\app.strider.wm_is1'
$profileDir = Join-Path $env:APPDATA 'Strider'
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
function Confirm-Binary($file, $digest) {
    if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $digest) { throw "Unexpected hash for $file" }
}
function Get-RemovalPath {
    $command = (Get-ItemProperty -LiteralPath $entry).UninstallString
    if ($command -notmatch '^"([^"]+)"$') { throw 'Unexpected uninstall command' }
    $path = (Get-Item -LiteralPath $Matches[1]).FullName
    if ((Split-Path $path -Parent) -ne $folder -or (Split-Path $path -Leaf) -notmatch '^unins\d{3}\.exe$') {
        throw 'Custom install or unexpected uninstaller. Inspect it before making changes.'
    }
    return $path
}
function Get-StriderProcesses {
    Get-Process -Name strider-app -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq [Diagnostics.Process]::GetCurrentProcess().SessionId }
}
Confirm-Binary $installer $expected
if (!(Test-Path $exe) -or !(Test-Path $entry)) {
    throw 'Expected an existing per-user direct installation. No changes made.'
}
foreach ($path in @($folder,$exe,(Get-RemovalPath),$profileDir)) {
    if ((Test-Path $path) -and ((Get-Item -LiteralPath $path).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Unexpected link in install or data path'
    }
}
if (@(Get-StriderProcesses | Where-Object Path -ne $exe).Count) { throw 'A different Strider copy is running.' }
$oldDigest = (Get-FileHash $exe).Hash
Write-Output "Verified Build 2 installer. Existing executable SHA256 $oldDigest"
if (!$Exercise) { Write-Output 'Read-only preflight complete.'; return }
$work = Join-Path $env:LOCALAPPDATA ("StriderQA\" + [guid]::NewGuid().ToString('N'))
$isolated = Join-Path $work 'test-profile'
New-Item -ItemType Directory -Path $isolated | Out-Null
Write-Output "Local backup and setup logs in $work. Keep these files private."
if (Test-Path $profileDir) {
    if (Get-ChildItem $profileDir -Force -Recurse -Attributes ReparsePoint) { throw 'Linked data in profile. Inspect manually.' }
    Copy-Item -LiteralPath $profileDir -Destination "$work\profile" -Recurse
}
$startup = @{}
foreach ($name in @('Strider','strider-app')) {
    $value = (Get-ItemProperty $runKey -Name $name -ErrorAction SilentlyContinue).$name
    if ($value -and $value.Trim('"') -eq $exe) { $startup[$name] = $value }
}
$preserved = @{}
foreach ($file in @(Get-ChildItem "$profileDir\layouts\*.json","$profileDir\update-options.json","$profileDir\settings.json" -File -ErrorAction SilentlyContinue)) {
    $preserved[$file.FullName] = (Get-FileHash -LiteralPath $file.FullName).Hash
}
function Read-Entitlement {
    $path = "$profileDir\license.json"
    if (Test-Path $path) { return ((Get-Content $path -Raw -Encoding UTF8 | ConvertFrom-Json).data | ConvertFrom-Json) }
}
$initial = Read-Entitlement
function Confirm-Profile {
    foreach ($f in $preserved.Keys) { Confirm-Binary $f $preserved[$f] }
    $state = Read-Entitlement
    if ($initial -and ($initial.trial_start -ne $state.trial_start -or $initial.key -cne $state.key)) {
        throw 'Trial timestamp or licence key changed. Check the local backup.'
    }
}
function Invoke-Installer($path, $phase, $options) {
    if ($path -eq $installer) { Confirm-Binary $path $expected }
    $opts = '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /LOG="' + $work + '\' + $phase + '.log" ' + $options
    $process = Start-Process -FilePath $path -ArgumentList $opts -PassThru
    if (!$process.WaitForExit(120000)) { throw "Timeout during $phase. Check the setup log." }
    $process.WaitForExit()
    if ($process.ExitCode -ne 0) { throw "$phase failed with exit code $($process.ExitCode)" }
}
function Wait-ForCondition([scriptblock]$Check, $failure) {
    for ($i=0; $i -lt 80; $i++) {
        if (& $Check) { return }
        Start-Sleep -Milliseconds 250
    }
    throw $failure
}
# Use an inbox host for the test form. Avoid creating an unsigned executable
# on the user's desktop. Strider filters by process name, so require exclusivity.
function Confirm-ProbeHost {
    if (Get-Process powershell -ErrorAction SilentlyContinue | Where-Object {
        $_.SessionId -eq [Diagnostics.Process]::GetCurrentProcess().SessionId -and
        $_.Id -ne $PID -and $_.Id -ne $probe.Id -and
        $_.MainWindowHandle -and [StriderProbeWindow]::IsWindowVisible($_.MainWindowHandle)
    }) { throw 'Close other Windows PowerShell forms before testing.' }
}
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class StriderProbeWindow {
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr w);
    [DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr w, uint m, IntPtr a, IntPtr b);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowW(string c, string title);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr w,out uint owner);
    public static IntPtr Settings(int id) {
        var w = FindWindowW(null,"Strider settings");
        uint owner;
        GetWindowThreadProcessId(w,out owner);
        return owner == id && IsWindowVisible(w) ? w : IntPtr.Zero;
    }
}
'@
$opts = '/DIR="' + $folder + '"'
$probe = $null
$tray = $null
$removed = $false
$upgraded = $false
try {
    Confirm-ProbeHost
    Invoke-Installer $installer upgrade ($opts + ' /STRIDERUPDATE=1')
    Confirm-Binary $exe $payload
    if (!(Select-String -LiteralPath "$work\upgrade.log" -SimpleMatch -Pattern 'Strider update health check passed.' -Quiet)) { throw 'Missing health check' }
    $upgraded = $true
    Wait-ForCondition { @(Get-StriderProcesses).Count -eq 0 } 'Background probe did not shut down'
    Confirm-Profile
    if ($oldDigest -ne $payload) { Write-Output 'PASS replaced previous build in place' }
    else { Write-Output 'PASS reinstalled same build in place. No older build was present.' }

    $probe = Start-Process "$PSHOME\powershell.exe" -WindowStyle Hidden -ArgumentList ('-NoProfile -STA -ExecutionPolicy Bypass -File "' + $PSCommandPath + '" -ProbeWindow') -PassThru
    Wait-ForCondition { $probe.Refresh(); $probe.MainWindowTitle -eq "Strider monitor test $($probe.Id)" } 'Test window did not appear'
    Confirm-ProbeHost
    $handle = $probe.MainWindowHandle
    if (Test-Path "$profileDir\license.json") { Copy-Item "$profileDir\license.json" $isolated }
    '{"tourDone":true,"hintShown":true}' | Set-Content "$isolated\settings.json" -Encoding ascii
    $env:STRIDER_HOME = $isolated
    $tray = Start-Process $exe -ArgumentList '--only powershell.exe --settings --page windows' -PassThru
    Wait-ForCondition { [StriderProbeWindow]::Settings($tray.Id) -ne [IntPtr]::Zero } 'Settings did not open'
    Start-Sleep -Seconds 2
    $hwnd = [StriderProbeWindow]::Settings($tray.Id)
    if ($hwnd -eq [IntPtr]::Zero -or ![StriderProbeWindow]::PostMessageW($hwnd,16,[IntPtr]::Zero,[IntPtr]::Zero)) { throw 'Could not close Settings' }
    Wait-ForCondition { [StriderProbeWindow]::Settings($tray.Id) -eq [IntPtr]::Zero } 'Settings still visible'
    Start-Sleep -Seconds 2
    if ($tray.HasExited -or @(Get-StriderProcesses).Count -ne 1) { throw 'Expected one background tray' }
    Write-Output 'PASS closed Settings with a single tray left running'
    $save = Start-Process $exe -ArgumentList '--layout-save MonitorProbe' -PassThru
    if (!$save.WaitForExit(15000)) { throw 'Layout handoff timeout' }
    Wait-ForCondition { (Test-Path "$isolated\layouts\monitorprobe.json") -and (Select-String -LiteralPath "$isolated\layouts\monitorprobe.json" -SimpleMatch -Pattern 'powershell.exe' -Quiet) } 'Probe not in layout. Check trial or activation and window eligibility.'
    Write-Output 'PASS Strider managed the test window'
    if ($displays.Count -gt 1) {
        $first = [Windows.Forms.Screen]::FromHandle($handle).DeviceName
        $visited = @($first)
        foreach ($i in 1..$displays.Count) {
            $before = [Windows.Forms.Screen]::FromHandle($handle).DeviceName
            $handoff = Start-Process $exe -ArgumentList '--cmd next-display' -PassThru
            if (!$handoff.WaitForExit(12000)) { throw 'Display command timed out' }
            Wait-ForCondition { [Windows.Forms.Screen]::FromHandle($handle).DeviceName -ne $before } 'Window did not move across displays'
            Start-Sleep -Milliseconds 1000
            $after = [Windows.Forms.Screen]::FromHandle($handle).DeviceName
            if ($after -eq $before -or $probe.HasExited) { throw 'Window did not stay on the destination display' }
            $visited += $after
            Write-Output "PASS moved probe $before to $after"
        }
        if ($after -ne $first -or @($visited | Sort-Object -Unique).Count -ne $displays.Count) { throw 'Display round trip incomplete' }
    } else { Write-Output 'SKIP physical display transfer. Only one display detected.' }
    Remove-Item Env:STRIDER_HOME
    Confirm-Binary $installer $expected
    Confirm-Binary $exe $payload
    $remove = Get-RemovalPath
    try { Invoke-Installer $remove uninstall '' }
    finally { $removed = !(Test-Path $exe) }
    if (!$removed -or !$tray.WaitForExit(10000) -or (Test-Path $entry)) { throw 'Incomplete tray removal' }
    Confirm-Profile
    Write-Output 'PASS registered uninstall removed executable, tray and Installed apps entry'
} finally {
    Remove-Item Env:STRIDER_HOME -ErrorAction SilentlyContinue
    if ($probe -and !$probe.HasExited) {
        if (!$probe.CloseMainWindow() -or !$probe.WaitForExit(5000)) { $probe.Kill() }
    }
    if ($tray -and !$tray.HasExited) {
        $quit = Start-Process $exe -ArgumentList '--cmd quit' -PassThru
        $null = $tray.WaitForExit(15000)
    }
    Remove-Item "$isolated\license.json" -ErrorAction SilentlyContinue
    if ($removed) { Invoke-Installer $installer reinstall $opts }
    if ($upgraded) {
        Confirm-Binary $exe $payload
        $null = Get-RemovalPath
        foreach ($name in $startup.Keys) {
            if (!(Get-ItemProperty $runKey -Name $name -ErrorAction SilentlyContinue)) {
                New-ItemProperty $runKey -Name $name -Value $startup[$name] -PropertyType String | Out-Null
            }
        }
        Confirm-Profile
        Start-Process $exe -ArgumentList '--settings'
        Wait-ForCondition { $active = @(Get-StriderProcesses); $active.Count -eq 1 -and $active[0].Path -eq $exe -and [StriderProbeWindow]::Settings($active[0].Id) -ne [IntPtr]::Zero } 'Final relaunch failed'
        Confirm-Profile
        Write-Output 'PASS Build 2 opened with the original profile. Saved preferences, layouts and entitlement checked.'
    }
}
Write-Output 'COMPLETE Strider 1.0.0 Build 2'
