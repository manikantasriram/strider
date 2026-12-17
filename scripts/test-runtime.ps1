param([Parameter(Mandatory)][ValidateSet('recovery','stability','upgrade')][string]$Suite, [switch]$Interactive)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$log = Join-Path $root 'qa/results'
$installer = Join-Path $root 'qa/installer/Strider_1.0.0_x64-setup.exe'
$result = Join-Path $log 'result.txt'
$summary = Join-Path $log 'summary.txt'
if (!$Interactive) {
    if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
        throw 'Only run on a disposable hosted Windows desktop.'
    }
    New-Item -ItemType Directory -Path $log | Out-Null
    "Disposable runner" | Set-Content "$log/hosted.txt"
    $task = "StriderQA-$PID"
    $taskArgs = '-NoProfile -NonInteractive -File "' + $PSCommandPath + '" -Suite ' + $Suite + ' -Interactive'
    $action = New-ScheduledTaskAction -Execute (Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe') -Argument $taskArgs
    $principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
    try {
        Register-ScheduledTask -TaskName $task -Action $action -Principal $principal | Out-Null
        Start-ScheduledTask -TaskName $task
        $limit = (Get-Date).AddMinutes(14)
        while (!(Test-Path $result) -and (Get-Date) -lt $limit) {
            Start-Sleep -Seconds 3
            if ((Get-ScheduledTask -TaskName $task).State -eq 'Ready' -and !(Test-Path $result)) {
                throw "Desktop stopped early, task result $((Get-ScheduledTaskInfo -TaskName $task).LastTaskResult)"
            }
        }
        if (Test-Path $summary) {
            Get-Content $summary | Write-Host
            Get-Content $summary | Out-File $env:GITHUB_STEP_SUMMARY -Encoding utf8 -Append
        }
        if (!(Test-Path $result)) { throw 'Runtime test timed out.' }
        $status = (Get-Content $result -Raw).Trim()
        if ($status -ne 'PASS') { throw $status }
    } finally {
        Unregister-ScheduledTask -TaskName $task -Confirm:$false -ErrorAction SilentlyContinue
    }
    return
}

if (!(Test-Path $log) -or (Test-Path $result)) { throw 'Expected a clean hosted test directory.' }
try {
    . "$root/scripts/qa/standard-user.ps1"
    if ($Suite -eq 'upgrade' -and (Invoke-StandardDesktop $root $PSCommandPath $Suite)) { return }
} catch {
    "$($_.Exception.Message) at $($_.InvocationInfo.ScriptLineNumber)" | Set-Content $result
    throw
}
$folder = Join-Path $env:LOCALAPPDATA 'Programs/Strider'
$exe = Join-Path $folder 'strider-app.exe'
$entry = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\app.strider.wm_is1'
$env:STRIDER_HOME = Join-Path $env:TEMP "strider-runtime-$PID"
$license = Join-Path $env:STRIDER_HOME 'license.json'
function TrialStart { ((Get-Content $license -Raw | ConvertFrom-Json).data | ConvertFrom-Json).trial_start }
function Invoke-Setup([string]$file, [string]$phase, [string]$options='') {
    $trace = Join-Path $log "$phase.log"
    $arguments = '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /LOG="' + $trace + '" ' + $options
    $setup = Start-Process $file -ArgumentList $arguments -PassThru
    if (!$setup.WaitForExit(100000)) { throw "Timeout during $phase" }
    if ($phase -ne 'broken' -and $setup.ExitCode -ne 0) { throw "$phase exit $($setup.ExitCode)" }
    if ($phase -eq 'broken' -and !(Select-String -Path $trace -SimpleMatch 'Restored the previous executable after a failed startup.' -Quiet)) {
        throw 'Missing rollback evidence.'
    }
    if ($phase -eq 'reopen' -and !(Select-String -Path $trace -SimpleMatch 'Strider update health check passed.' -Quiet)) {
        throw 'Missing startup signal.'
    }
}
function Wait-Settings($app, [bool]$visible) {
    for ($i=0; $i -lt 100; $i++) {
        if ($app.HasExited) { throw 'Strider stopped unexpectedly.' }
        if (([SettingsWindow]::Find($app.Id) -ne [IntPtr]::Zero) -eq $visible) { return }
        Start-Sleep -Milliseconds 200
    }
    throw "Settings visibility did not reach $visible."
}
function Close-Settings($app) {
    Wait-Settings $app $true
    Start-Sleep -Seconds 2
    if (![SettingsWindow]::Close([SettingsWindow]::Find($app.Id))) { throw 'Could not close Settings.' }
    Wait-Settings $app $false
    Start-Sleep -Seconds 2
    if ($app.HasExited) { throw 'Tray did not survive closing Settings.' }
}
function Measure-Tray($app, [string]$phase) {
    $app.Refresh()
    if ($app.HasExited) { throw "Tray stopped during $phase" }
    $point = [pscustomobject]@{
        phase=$phase
        seconds=$clock.Elapsed.TotalSeconds
        cpu=$app.TotalProcessorTime.TotalSeconds
        privateMiB=[math]::Round($app.PrivateMemorySize64/1MB,2)
        workingMiB=[math]::Round($app.WorkingSet64/1MB,2)
        handles=$app.HandleCount
    }
    $point | Export-Csv (Join-Path $log 'tray.csv') -NoTypeInformation -Append
    return $point
}
try {
    if ((Test-Path $folder) -or (Test-Path $entry)) { throw 'Expected a clean desktop.' }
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
    New-Item -ItemType Directory -Path $env:STRIDER_HOME | Out-Null
    $settings = Join-Path $env:STRIDER_HOME 'settings.json'
    '{"tourDone":true,"hintShown":true}' | Set-Content $settings -Encoding ascii
    if ($Suite -eq 'upgrade') {
        Invoke-Setup (Join-Path $root 'qa/old/Strider_1.0.0_x64-setup.exe') previous
        Start-Process notepad.exe
        Start-Sleep -Seconds 2
    } else {
        Invoke-Setup $installer initial
    }
    $digest = (Get-FileHash $exe).Hash
    $start = TrialStart
    if (!$start) { throw 'No registered trial.' }
    $app = Start-Process $exe -ArgumentList '--settings' -PassThru
    Close-Settings $app
    if ($Suite -eq 'upgrade') {
        $layout = Join-Path $env:STRIDER_HOME 'layouts/upgradeqa.json'
        $save = Start-Process $exe -ArgumentList '--layout-save UpgradeQA' -PassThru
        if (!$save.WaitForExit(15000)) { throw 'Could not save a workspace in the original version' }
        for ($i=0; $i -lt 40 -and !(Test-Path $layout); $i++) { Start-Sleep -Milliseconds 250 }
        if (!(Test-Path $layout) -or !(Select-String -Path $layout -Pattern 'notepad.exe' -Quiet)) { throw 'Original workspace missing Notepad' }
        $before = (Get-FileHash $layout).Hash
        $prefs = Join-Path $env:STRIDER_HOME 'update-options.json'
        '{"check":false,"download":false,"onQuit":false,"beta":false}' | Set-Content $prefs -Encoding ascii
        $prefsDigest = (Get-FileHash $prefs).Hash
        Invoke-Setup $installer inplace
        if (!$app.WaitForExit(8000) -or $digest -eq (Get-FileHash $exe).Hash) { throw 'Existing tray or executable survived upgrade' }
        $app = Start-Process $exe -ArgumentList '--settings' -PassThru
        Close-Settings $app
        if ((Get-FileHash $layout).Hash -ne $before -or (Get-FileHash $prefs).Hash -ne $prefsDigest) { throw 'User workspace or update preference changed' }
        'PASS in-place replacement over the running Build 1 tray, Notepad layout and update choices preserved byte for byte.' | Add-Content $summary
    } elseif ($Suite -eq 'recovery') {
        $broken = Join-Path $root 'target/installer/Strider_1.0.0_x64-setup.exe'
        Invoke-Setup $broken broken '/STRIDERUPDATE=1'
        if (!$app.WaitForExit(5000) -or (Get-FileHash $exe).Hash -ne $digest -or (Test-Path (Join-Path $folder 'Strider-recovery.bak'))) {
            throw 'The failed upgrade did not restore the original executable cleanly.'
        }
        $app = Start-Process $exe -ArgumentList '--settings' -PassThru
        Close-Settings $app
        'PASS failed startup restored identical bytes and a usable tray.' | Add-Content $summary
        Invoke-Setup $installer reopen '/STRIDERUPDATE=1 /STRIDEROPEN=1'
        if (!$app.WaitForExit(5000)) { throw 'Old tray still active.' }
        $app = Get-Process -Name strider-app | Where-Object { $_.Path -eq $exe }
        if (@($app).Count -ne 1) { throw 'Expected exactly one restarted instance.' }
        Close-Settings $app
        'PASS healthy in-place setup reopened Settings and kept a single tray.' | Add-Content $summary
    } else {
        $clock = [Diagnostics.Stopwatch]::StartNew()
        Start-Sleep -Seconds 10
        $first = Measure-Tray $app baseline
        foreach ($cycle in 1..12) {
            $request = Start-Process $exe -ArgumentList '--settings' -PassThru
            if (!$request.WaitForExit(15000)) { throw 'Second launch failed to hand off.' }
            Close-Settings $app
            $null = Measure-Tray $app cycle
        }
        $idle = Measure-Tray $app idle
        foreach ($sample in 1..60) {
            Start-Sleep -Seconds 5
            $last = Measure-Tray $app idle
        }
        $cpu = [math]::Round(100*($last.cpu-$idle.cpu)/($last.seconds-$idle.seconds),2)
        $growth = [math]::Round($last.privateMiB-$first.privateMiB,2)
        $handles = $last.handles-$first.handles
        "Strider host after 12 Settings cycles and five idle minutes. CPU $cpu% of one core while idle. Private memory $($last.privateMiB) MiB, change $growth MiB. Working set $($last.workingMiB) MiB. Handle change $handles." | Add-Content $summary
        if ($growth -gt 64 -or $handles -gt 200 -or $cpu -gt 15) { throw 'Tray exceeded regression budget. Inspect tray.csv.' }
    }
    if ((TrialStart) -ne $start -or !(Get-Content $settings -Raw | ConvertFrom-Json).tourDone) { throw 'Trial or settings changed.' }
    $command = (Get-ItemProperty $entry).UninstallString
    if ($command -notmatch '^"([^"]+)"$') { throw 'Unexpected uninstaller command.' }
    $remove = $Matches[1]
    if ((Split-Path $remove -Parent) -ne $folder) { throw 'Wrong uninstall path.' }
    Invoke-Setup $remove uninstall
    if (!$app.WaitForExit(5000) -or (Test-Path $exe) -or (Test-Path $entry) -or (TrialStart) -ne $start) {
        throw 'Removal left the application behind or changed the trial.'
    }
    'PASS retained trial and removed the app through the registered command with the tray running.' | Add-Content $summary
    'PASS' | Set-Content $result
} catch {
    "$($_.Exception.Message) at line $($_.InvocationInfo.ScriptLineNumber)" | Set-Content $result
    throw
}
