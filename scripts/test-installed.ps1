param(
    [Parameter(Mandatory)][string]$Build,
    [switch]$Interactive,
    [switch]$StandardUser
)
# This test installs two copies of Strider. Restrict it to an ephemeral
# GitHub-hosted Windows runner, never a developer's desktop.
$ErrorActionPreference = 'Stop'
$Build = (Resolve-Path $Build).Path
$marker = Join-Path $Build 'test-result.txt'
$log = Join-Path $Build 'test-output.txt'
$root = Split-Path $PSScriptRoot -Parent
if (!$Interactive) {
    if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_ACTIONS -ne 'true') { throw 'Requires GitHub-hosted Windows CI.' }
    'hosted' | Set-Content (Join-Path $Build 'hosted-test.txt')
    $task = "StriderDesktopTest-$PID"
    $arguments = '-NoProfile -NonInteractive -File "' + $PSCommandPath + '" -Build "' + $Build + '" -Interactive'
    $action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument $arguments -WorkingDirectory $root
    $principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
    try {
        Register-ScheduledTask -TaskName $task -Action $action -Principal $principal | Out-Null
        Start-ScheduledTask -TaskName $task
        $limit = (Get-Date).AddMinutes(3)
        while (!(Test-Path $marker) -and (Get-Date) -lt $limit) { Start-Sleep -Seconds 2 }
        if (Test-Path $log) { Get-Content $log }
        if (!(Test-Path $marker)) {
            Get-ScheduledTaskInfo -TaskName $task | Format-List
            throw 'The interactive test did not report completion.'
        }
        $status = Get-Content $marker -Raw
        if ($status.Trim() -ne 'PASS') { throw $status }
    } finally {
        Unregister-ScheduledTask -TaskName $task -Confirm:$false -ErrorAction SilentlyContinue
    }
    exit
}
$status = 'Incomplete'
try {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = [Security.Principal.WindowsPrincipal]::new($identity)
    if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        if ($StandardUser) {
            throw 'Expected an ordinary user desktop.'
        }
        # Some hosted images run even Limited interactive tasks as runneradmin.
        # Launch under a disposable local standard account on the same desktop.
        if (!(Test-Path (Join-Path $Build 'hosted-test.txt'))) { throw 'Requires an isolated hosted CI job.' }
        $user = 'StriderQA' + $PID
        $pw = ConvertTo-SecureString ('Qa!9' + [guid]::NewGuid().ToString('N')) -AsPlainText -Force
        $cred = [PSCredential]::new("$env:COMPUTERNAME\$user", $pw)
        $qa = Join-Path $env:PUBLIC "Documents\$user"
        New-LocalUser -Name $user -Password $pw | Out-Null
        try {
            if (!(Get-LocalGroupMember -SID 'S-1-5-32-545' | Where-Object Name -eq $cred.UserName)) {
                Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $user
            }
            New-Item -ItemType Directory -Path "$qa\scripts","$qa\site\public\downloads" -Force | Out-Null
            Copy-Item $PSCommandPath "$qa\scripts\test-installed.ps1"
            Copy-Item "$root\site\public\downloads\Strider_2.0.7_x64-setup.exe" "$qa\site\public\downloads"
            Copy-Item $Build "$qa\test-package" -Recurse
            $argsQA = '-NoProfile -NonInteractive -File "' + $qa + '\scripts\test-installed.ps1" -Build "' + $qa + '\test-package" -Interactive -StandardUser'
            $child = Start-Process "$PSHOME\powershell.exe" -ArgumentList $argsQA -Credential $cred -LoadUserProfile -WorkingDirectory $qa -PassThru -Wait
            if (Test-Path "$qa\test-package\test-output.txt") { Copy-Item "$qa\test-package\test-output.txt" $log }
            if (!(Test-Path "$qa\test-package\test-result.txt")) { throw "Standard user session did not finish ($($child.ExitCode))." }
            $status = (Get-Content "$qa\test-package\test-result.txt" -Raw).Trim()
            return
        } finally { Remove-LocalUser -Name $user }
    }
    'PASS ordinary Windows user' | Set-Content $log
    $exe = Join-Path $env:LOCALAPPDATA 'Strider\strider-app.exe'
    if (Test-Path $exe) { throw 'Use a clean test runner.' }
    $setup = 'Strider_2.0.8_x64-setup.exe'
    $old = Join-Path $root "site\public\downloads\Strider_2.0.7_x64-setup.exe"
    $new = Join-Path $Build $setup
    function Install-Desktop([string]$file, [string]$flags) {
        $install = Start-Process -FilePath $file -ArgumentList $flags -Wait -PassThru
        if ($install.ExitCode -ne 0 -or !(Test-Path $exe)) { throw "NSIS install failed: $($install.ExitCode)" }
        return (Get-FileHash $exe).Hash
    }
    # Tauri stamps the bundle type into the executable while packaging NSIS.
    # Compare with the actual archive payload, not the pre-bundle Cargo output.
    $payload = (Get-FileHash (Join-Path $Build 'payload\strider-app.exe')).Hash
    $original = Install-Desktop $old '/S'
    $updated = Install-Desktop $new '/S'
    "EXE old $original new $updated payload $payload" | Add-Content $log
    if ($original -eq $payload) { throw 'This test requires distinct original and new executables.' }
    if ($updated -eq $original) {
        'Retrying the upgrade with the NSIS update flag' | Add-Content $log
        $updated = Install-Desktop $new '/S /UPDATE'
    }
    if ($updated -ne $payload) { throw 'Installed binary differs from the new NSIS payload.' }
    'PASS existing 2.0.7 updated to the tested build' | Add-Content $log
    $sample = Start-Process (Join-Path $Build 'strider-testwin.exe') -ArgumentList '3' -PassThru
    Start-Sleep -Seconds 2
    $port = Get-Random -Minimum 18000 -Maximum 42000
    # Limit the WebView test connection to this single process and CI desktop.
    $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-address=127.0.0.1 --remote-debugging-port=$port"
    $app = Start-Process $exe -ArgumentList '--only strider-testwin.exe --settings --page windows' -PassThru
    Remove-Item Env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS
    $node = Join-Path $Build 'node.exe'
    $test = Join-Path $Build 'desktop-e2e.cjs'
    $runner = Start-Process $node -ArgumentList @(('"' + $test + '"'), "$port", ('"' + $exe + '"')) -PassThru -Wait -RedirectStandardOutput "$log.out" -RedirectStandardError "$log.err"
    Get-Content "$log.out","$log.err" | Add-Content $log
    if ($runner.ExitCode -ne 0) { throw 'Installed desktop test failed. See the step log.' }
    $status = 'PASS'
} catch { $status = $_.Exception.Message + ' at ' + $_.InvocationInfo.ScriptLineNumber }
finally {
    foreach ($proc in @($app, $sample)) {
        if ($proc -and !$proc.HasExited) { Stop-Process -Id $proc.Id -ErrorAction SilentlyContinue }
    }
    $status | Set-Content $marker
}
