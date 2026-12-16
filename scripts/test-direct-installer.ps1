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
        Write-Host 'PASS install, same-version reinstall, registered uninstall while running and stopped, and retained data.'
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
    $download = [DateTimeOffset]::UtcNow.AddDays(-2)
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
    for ($i=0; $i -lt 40 -and !$running.MainWindowHandle.ToInt64(); $i++) {
        Start-Sleep -Milliseconds 250
        $running.Refresh()
    }
    if (!$running.CloseMainWindow()) { throw 'Could not close the visible settings window.' }
    Start-Sleep -Seconds 2
    $running.Refresh()
    if ($running.HasExited -or $running.MainWindowHandle.ToInt64()) {throw 'Expected only a background tray after closing Settings.'}
    'PASS closed Settings and retained hidden tray' | Set-Content (Join-Path $log 'hidden.txt')
    Remove-Strider uninstall-while-running
    if (!$running.WaitForExit(4000)) { throw 'Uninstall left the tray process active.' }

    Install-Strider install-after-removal
    $day = ((Get-Content $license -Raw | ConvertFrom-Json).data | ConvertFrom-Json).trial_start
    if ($originalDay -ne $day) {throw 'Trial was reset by a reinstall.'}
    Remove-Strider uninstall-while-closed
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
