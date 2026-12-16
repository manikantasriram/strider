param([Parameter(Mandatory)][string]$Installer, [switch]$Interactive)

$ErrorActionPreference = 'Stop'
if (!$Interactive -and ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted')) {
    throw 'Run this install and uninstall suite on a disposable GitHub-hosted runner.'
}

$Installer = (Resolve-Path $Installer).Path
$log = Join-Path (Split-Path $Installer -Parent) 'strider-installer-logs'
$results = Join-Path $log 'result.txt'
if (!$Interactive) {
    New-Item -Path $log -ItemType Directory -Force | Out-Null
    'Hosted Windows test' | Set-Content (Join-Path $log 'hosted.txt')
    $task = "StriderDirectInstallerTest-$PID"
    $arguments = '-NoProfile -NonInteractive -File "' + $PSCommandPath + '" -Installer "' + $Installer + '" -Interactive'
    $action = New-ScheduledTaskAction -Execute (Join-Path $env:SystemRoot "System32/WindowsPowerShell/v1.0/powershell.exe") -Argument $arguments
    $principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
    try {
        Register-ScheduledTask -TaskName $task -Action $action -Principal $principal | Out-Null
        Start-ScheduledTask -TaskName $task
        $limit = (Get-Date).AddMinutes(4)
        while (!(Test-Path $results) -and (Get-Date) -lt $limit) { Start-Sleep -Seconds 2 }
        if (!(Test-Path $results)) { throw 'The interactive installer suite did not report completion.' }
        $status = (Get-Content $results -Raw).Trim()
        if ($status -ne 'PASS') { throw $status }
        Write-Host 'PASS install, same-version reinstall, update health probe, closed Settings with tray still running.'
        Write-Host 'PASS registered uninstaller while running, stopped, expired and locked. Trial remained bound to original download.'
    } finally {
        Unregister-ScheduledTask -TaskName $task -Confirm:$false -ErrorAction SilentlyContinue
    }
    return
}

if (!(Test-Path (Join-Path $log 'hosted.txt'))) { throw 'Expected an isolated hosted job.' }
$folder = Join-Path $env:LOCALAPPDATA 'Programs\Strider'
$exe = Join-Path $folder 'strider-app.exe'
$entry = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\app.strider.wm_is1'
$env:STRIDER_HOME = Join-Path $env:TEMP "strider-install-$PID"
$marker = Join-Path $env:STRIDER_HOME 'preserve.txt'
New-Item -Path $env:STRIDER_HOME -ItemType Directory | Out-Null
'Keep my layouts' | Set-Content $marker
if (Test-Path $folder) { throw "Expected a clean install directory: $folder" }

function Install-Strider([string]$Phase, [int]$Update=0) {
    $process = Start-Process $Installer -ArgumentList @(
        '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', "/STRIDERUPDATE=$Update", ('/LOG="' + (Join-Path $log "$Phase.log") + '"')
    ) -Wait -PassThru
    if ($process.ExitCode -ne 0 -or !(Test-Path $exe) -or !(Test-Path $entry)) {
        throw "Setup failed in phase $Phase ($($process.ExitCode))."
    }
    if ((Get-ItemProperty $entry).DisplayVersion -ne '1.0.0') { throw 'Unexpected release version.' }
}

function Start-Strider {
    $process = Start-Process $exe -PassThru
    Start-Sleep -Seconds 4
    if ($process.HasExited) { throw "The standalone tray exited early ($($process.ExitCode))." }
    $process
}

function Remove-Strider([string]$Phase) {
    $command = (Get-ItemProperty $entry).UninstallString
    if ($command -notmatch '^"([^"]+)"$') { throw "Unexpected registered uninstaller: $command" }
    $uninstaller = $Matches[1]
    if ((Split-Path $uninstaller -Parent) -ne $folder) { throw 'The registered uninstaller belongs to a different installation.' }
    $process = Start-Process $uninstaller -ArgumentList @(
        '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', ('/LOG="' + (Join-Path $log "$Phase.log") + '"')
    ) -Wait -PassThru
    if ($process.ExitCode -ne 0 -or (Test-Path $exe) -or (Test-Path $entry)) {
        throw "Removal failed in phase $Phase ($($process.ExitCode))."
    }
    if ((Get-Content -LiteralPath $marker) -ne 'Keep my layouts') { throw 'Removal altered retained preferences.' }
}

try {
    $download = [DateTimeOffset]::UtcNow.AddDays(-7).AddSeconds(55)
    (Get-Item $Installer).CreationTimeUtc = $download.UtcDateTime
    Install-Strider initial-install
    $license = Join-Path $env:STRIDER_HOME 'license.json'
    if (!(Test-Path $license)) { throw 'Setup did not register the trial before opening the app.' }
    $originalDay = ((Get-Content $license -Raw | ConvertFrom-Json).data | ConvertFrom-Json).trial_start
    if (!$originalDay) { throw 'Missing trial start.' }
    if ([Math]::Abs($originalDay - $download.ToUnixTimeSeconds()) -gt 2) { throw 'The trial did not start at download.' }
    (Get-Item $Installer).CreationTimeUtc = [DateTime]::UtcNow
    $beforeUpdate = Start-Strider
    Install-Strider same-version-reinstall
    if (!$beforeUpdate.WaitForExit(4000)) { throw 'Setup left the old tray process active.' }

    $secondUpdate = Start-Strider
    Install-Strider repeat-update 1
    if (!(Select-String -Path (Join-Path $log 'repeat-update.log') -Pattern 'Strider update health check passed' -Quiet)) {
        throw 'Updated build did not report a healthy startup.'
    }
    if (!$secondUpdate.WaitForExit(4000)) { throw 'Repeated update left the tray active.' }
    $running = Start-Process $exe -ArgumentList '--settings' -PassThru
    # MainWindowHandle can refer to the indicator, notification or overlay.
    # Send the normal close-window message only to the visible Settings HWND.
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class SettingsWindow {
    private delegate bool Callback(IntPtr hwnd, IntPtr arg);
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback callback, IntPtr arg);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint processId);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd, StringBuilder text, int size);
    [DllImport("user32.dll")] static extern bool PostMessageW(IntPtr hwnd, uint msg, IntPtr wp, IntPtr lp);
    public static IntPtr Find(int pid) {
        IntPtr found = IntPtr.Zero;
        EnumWindows(delegate(IntPtr hwnd, IntPtr arg) {
            uint owner;
            GetWindowThreadProcessId(hwnd, out owner);
            if (owner != pid || !IsWindowVisible(hwnd)) return true;
            var title = new StringBuilder(256);
            GetWindowText(hwnd, title, title.Capacity);
            if (title.ToString() != "Strider settings") return true;
            found = hwnd;
            return false;
        }, IntPtr.Zero);
        return found;
    }
    public static bool Close(IntPtr hwnd) {
        return hwnd != IntPtr.Zero && PostMessageW(hwnd, 0x10, IntPtr.Zero, IntPtr.Zero);
    }
}
'@
    for ($i=0; $i -lt 80 -and [SettingsWindow]::Find($running.Id) -eq [IntPtr]::Zero; $i++) {
        Start-Sleep -Milliseconds 200
    }
    Start-Sleep -Seconds 2
    if (![SettingsWindow]::Close([SettingsWindow]::Find($running.Id))) { throw 'Could not close the visible Settings window.' }
    for ($i=0; $i -lt 50 -and [SettingsWindow]::Find($running.Id) -ne [IntPtr]::Zero; $i++) {
        Start-Sleep -Milliseconds 200
    }
    Start-Sleep -Seconds 2
    if ($running.HasExited) { throw "Closing Settings stopped the tray process ($($running.ExitCode))." }
    if ([SettingsWindow]::Find($running.Id) -ne [IntPtr]::Zero) { throw 'Settings remained visible after WM_CLOSE.' }
    'PASS closed Settings and retained hidden tray' | Set-Content (Join-Path $log 'hidden.txt')
    Remove-Strider uninstall-while-running
    if (!$running.WaitForExit(4000)) { throw 'Uninstall left the tray process active.' }

    Install-Strider install-after-removal
    $day = ((Get-Content $license -Raw | ConvertFrom-Json).data | ConvertFrom-Json).trial_start
    if ($originalDay -ne $day) {throw 'Trial was reset by a reinstall.'}
    Remove-Strider uninstall-while-closed

    # The same trial must expire seven days after the original download even
    # though the installer has since been replaced and the app reinstalled.
    $expiresAt = [DateTimeOffset]::FromUnixTimeSeconds($originalDay).AddDays(7)
    if (($expiresAt - [DateTimeOffset]::UtcNow).TotalSeconds -gt 60) { throw 'Unexpected remaining trial.' }
    while ([DateTimeOffset]::UtcNow -lt $expiresAt.AddSeconds(1)) { Start-Sleep -Milliseconds 250 }
    Install-Strider expired-trial
    # --only suppresses onboarding. A locked app must nevertheless open Licence.
    $expired = Start-Process $exe -ArgumentList '--only strider-testwin.exe' -PassThru
    for ($i=0; $i -lt 80 -and [SettingsWindow]::Find($expired.Id) -eq [IntPtr]::Zero; $i++) {
        Start-Sleep -Milliseconds 200
    }
    if ($expired.HasExited -or [SettingsWindow]::Find($expired.Id) -eq [IntPtr]::Zero) { throw 'Expired trial did not open activation.' }
    Remove-Strider uninstall-while-expired
    if (!$expired.WaitForExit(4000)) { throw 'Could not remove expired Strider.' }

    Install-Strider install-before-paused-removal
    # A damaged local record must start locked and still accept the installer's quit command.
    $license = Join-Path $env:STRIDER_HOME 'license.json'
    if (!(Test-Path $license)) { throw 'No persistent trial state created.' }
    'invalid test record' | Set-Content $license
    $paused = Start-Strider
    Remove-Strider uninstall-while-locked
    if (!$paused.WaitForExit(4000)) { throw 'A paused tray prevented uninstall.' }
    'PASS' | Set-Content $results
} catch {
    ($_.Exception.Message + ' at line ' + $_.InvocationInfo.ScriptLineNumber) | Set-Content $results
    throw
}
