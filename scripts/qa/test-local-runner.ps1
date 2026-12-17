param([ValidateSet('local','media')][string]$Suite='local',[switch]$Interactive)
$ErrorActionPreference = 'Stop'
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$log = "$root/qa/results"
$result = "$log/result.txt"
if (!$Interactive) {
    if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') { throw 'Hosted CI only' }
    New-Item -Type Directory $log -Force | Out-Null
    'Hosted CI' | Set-Content "$log/hosted.txt"
    $task = "StriderLocalRunner-$PID"
    $action = New-ScheduledTaskAction -Execute "$PSHOME/powershell.exe" -Argument ('-NoProfile -NonInteractive -WindowStyle Hidden -File "' + $PSCommandPath + '" -Interactive -Suite ' + $Suite)
    $who = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
    try {
        Register-ScheduledTask -TaskName $task -Action $action -Principal $who | Out-Null
        Start-ScheduledTask $task
        $limit = (Get-Date).AddMinutes(8)
        while (!(Test-Path $result) -and (Get-Date) -lt $limit) { Start-Sleep 3 }
        if (Test-Path "$log/local.txt") { Get-Content "$log/local.txt" }
        if (!(Test-Path $result)) { throw 'Missing desktop test result' }
        $status = (Get-Content $result -Raw).Trim()
        if ($status -ne 'PASS') { throw $status }
    } finally { Unregister-ScheduledTask -TaskName $task -Confirm:$false -ErrorAction SilentlyContinue }
    return
}
try {
    . "$root/scripts/qa/standard-user.ps1"
    if (Invoke-StandardDesktop $root $PSCommandPath $Suite) { return }
    if ($Suite -eq 'media') {
        & "$root/scripts/record-workspace.ps1" -Interactive
        if ((Get-Content "$log/recording-status.txt" -Raw).Trim() -ne 'OK') { throw 'Incomplete capture' }
        'PASS' | Set-Content $result
        return
    }
    $previous = "$root/qa/old/Strider_1.0.0_x64-setup.exe"
    if ((Get-FileHash $previous).Hash -ne '9d315ae13a42b59212497c0e9deaf08c402e09e1718d2c421952fbe065dbcc34') { throw 'Unknown previous build' }
    if (Test-Path "$env:LOCALAPPDATA/Programs/Strider") { throw 'Expected a fresh test desktop' }
    $old = Start-Process $previous -ArgumentList '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART' -PassThru
    if (!$old.WaitForExit(90000) -or $old.ExitCode -ne 0) { throw 'Missing Build 1' }
    Start-Process "$env:LOCALAPPDATA/Programs/Strider/strider-app.exe" -ArgumentList '--settings'
    Start-Sleep 5
    & "$root/scripts/test-local-windows.ps1" -Exercise | Out-File "$log/local.txt" -Encoding utf8
    if (!(Select-String -LiteralPath "$log/local.txt" -SimpleMatch -Pattern 'COMPLETE Strider' -Quiet)) { throw 'Incomplete local test' }
    'PASS' | Set-Content $result
} catch {
    "$($_.Exception.Message) $($_.ScriptStackTrace)" | Set-Content $result
    throw
}
