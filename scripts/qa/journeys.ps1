param([Parameter(Mandatory)][ValidateSet('automatic','restart','reconnect','desktop')][string]$Suite, [switch]$Interactive)
$ErrorActionPreference = 'Stop'
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$log = Join-Path $root 'qa/results'
$installer = Join-Path $root 'site/public/windows/Strider_1.0.0_x64-setup.exe'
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
    if ((Invoke-StandardDesktop $root $PSCommandPath $Suite)) { return }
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
try {
    Set-Location $root
    $env:STRIDER_QA_FIXTURE = Join-Path $root 'qa'
    $env:STRIDER_QA_CASE = $Suite
    New-Item -ItemType Directory -Path $env:STRIDER_HOME | Out-Null
    '{"tourDone":true,"hintShown":true,"innerGap":13,"previewReconnect":true}' | Set-Content "$env:STRIDER_HOME/settings.json" -Encoding ascii
    $previous = Join-Path $root 'qa/old/Strider_1.0.0_x64-setup.exe'
    $live = $Suite -in 'automatic','restart' -and (Test-Path $previous)
    if ($live) {
        Invoke-Setup $previous initial
        $digest = '2616C4B75034B6CF3C4D4A1BA9D6B7B0DB57B32E86585EE2F71268875B7A7B58'
        if ((Get-FileHash $exe).Hash -eq $digest) { throw 'Expected the prior executable' }
    } else {
        Invoke-Setup $installer initial
        $digest = (Get-FileHash $exe).Hash
    }
    $start = TrialStart
    if (!$start) { throw 'Missing trial' }
    $socket = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0)
    $socket.Start()
    try { $port = $socket.LocalEndpoint.Port } finally { $socket.Stop() }
    $browserArgs = "--remote-debugging-address=127.0.0.1 --remote-debugging-port=$port"
    if ($Suite -ne 'desktop' -and !$live) {
        Copy-Item qa/predecessor.exe $exe -Force
        if ($Suite -eq 'reconnect') { New-Item -Type File qa/docked | Out-Null }
    }
    if ($Suite -in 'desktop','reconnect') {
        Start-Process notepad.exe
        Start-Process mspaint.exe
        Start-Sleep -Seconds 3
    }
    $app = New-Object System.Diagnostics.Process
    $app.StartInfo.FileName = $exe
    $app.StartInfo.UseShellExecute = $false
    $app.StartInfo.WorkingDirectory = $folder
    $app.StartInfo.Arguments = '--settings --page windows'
    $app.StartInfo.EnvironmentVariables['WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS'] = $browserArgs
    $app.StartInfo.EnvironmentVariables['WEBVIEW2_USER_DATA_FOLDER'] = "$env:STRIDER_HOME/Webview"
    $app.StartInfo.EnvironmentVariables['STRIDER_QA_FIXTURE'] = $env:STRIDER_QA_FIXTURE
    $app.StartInfo.EnvironmentVariables['STRIDER_HOME'] = $env:STRIDER_HOME
    if (!$app.Start()) { throw 'Could not start Settings' }
    Start-Sleep -Seconds 5
    if ($app.HasExited) { throw "Unexpected exit: $($app.ExitCode)" }
    $views = Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'"
    "WebView2 port $port active: $([bool]($views.CommandLine -match "remote-debugging-port=$port")), window $($app.MainWindowTitle)" | Set-Content "$log/host.txt"
    $views | Where-Object { $_.CommandLine -match 'strider' } | Select-Object ParentProcessId,CommandLine | Format-List | Out-File "$log/webview.txt"
    $node = New-Object System.Diagnostics.Process
    $node.StartInfo.FileName = "$root/qa/node.exe"
    $node.StartInfo.WorkingDirectory = "$root/qa"
    $node.StartInfo.Arguments = "journeys.cjs $port"
    $node.StartInfo.UseShellExecute = $false
    $node.StartInfo.CreateNoWindow = $true
    $node.StartInfo.RedirectStandardOutput = $true
    $node.StartInfo.RedirectStandardError = $true
    $node.StartInfo.EnvironmentVariables['STRIDER_QA_CASE'] = $Suite
    if (!$node.Start()) { throw 'Unable to start test process' }
    $stdout = $node.StandardOutput.ReadToEndAsync()
    $stderr = $node.StandardError.ReadToEndAsync()
    if (!$node.WaitForExit(230000)) { throw "UI timeout for $Suite" }
    $stdout.Result | Set-Content $summary -Encoding utf8
    $stderr.Result | Set-Content "$log/errors.txt" -Encoding utf8
    if ($node.ExitCode -ne 0 -or $stdout.Result -notmatch 'COMPLETE') {
        throw "UI suite incomplete. $(Get-Content "$log/host.txt") $($stdout.Result) $($stderr.Result)"
    }
    if ($Suite -in 'automatic','restart') {
        if (!$app.WaitForExit(40000)) { throw 'Update did not close the existing app' }
        for ($i=0; $i -lt 80; $i++) {
            Start-Sleep -Milliseconds 500
            if ((Test-Path $exe) -and (Get-FileHash $exe).Hash -eq $digest) { break }
        }
        if ((Get-FileHash $exe).Hash -ne $digest) { throw 'Upgrade did not replace the predecessor with the exact release' }
        # Setup replaces the file before its 30-second health check finishes.
        # Require setup to exit and the requested restart policy to stay stable.
        $stable = 0
        $lastId = 0
        for ($i=0; $i -lt 110; $i++) {
            Start-Sleep -Milliseconds 500
            $setup = @(Get-Process -Name 'Strider-*' -ErrorAction SilentlyContinue | Where-Object {
                $_.ProcessName -match '^Strider-[a-f0-9]{64}$'
            })
            $running = @(Get-Process strider-app -ErrorAction SilentlyContinue | Where-Object Path -eq $exe)
            $ok = if ($Suite -eq 'restart') {
                $running.Count -eq 1 -and $running[0].Responding -and $running[0].MainWindowHandle -ne [IntPtr]::Zero
            } else { $running.Count -eq 0 }
            $currentId = if ($running.Count) { $running[0].Id } else { 0 }
            if (!$setup.Count -and $ok -and $lastId -eq $currentId) { $stable++ } else { $stable = 0 }
            $lastId = $currentId
            if ($stable -ge 10) { break }
        }
        if ($stable -lt 10) { throw "$Suite did not settle. Setup count $($setup.Count), app count $($running.Count), last PID $lastId" }
        if ((Get-FileHash $exe).Hash -ne $digest) { throw 'Installer rolled back after replacing the file' }
        if ((Get-Content "$env:STRIDER_HOME/settings.json" -Raw | ConvertFrom-Json).innerGap -ne 13) { throw 'Settings changed' }
        'PASS executable restored to the exact published digest. Restart policy and preferences preserved.' | Add-Content $summary
    }
    if ((TrialStart) -ne $start) { throw 'Trial reset' }
    $uninstaller = (Get-ItemProperty $entry).UninstallString.Trim('"')
    if ((Split-Path $uninstaller -Parent) -ne $folder) { throw 'Unexpected uninstall location' }
    Invoke-Setup $uninstaller uninstall
    if ((Test-Path $exe) -or (Test-Path $entry)) { throw 'Incomplete removal' }
    'PASS original trial timestamp and clean uninstall' | Add-Content $summary
    'PASS' | Set-Content $result
} catch {
    "$($_.Exception.Message) at line $($_.InvocationInfo.ScriptLineNumber)" | Set-Content $result
    throw
}
