param(
    [Parameter(Mandatory)][string]$Build,
    [switch]$Interactive,
    [switch]$StandardUser
)
# Test one archived installer with an ordinary user. Restrict it to an ephemeral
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
            New-Item -ItemType Directory -Path "$qa\scripts" -Force | Out-Null
            Copy-Item $PSCommandPath "$qa\scripts\test-legacy-removal.ps1"
            Copy-Item $Build "$qa\test-package" -Recurse
            $argsQA = '-NoProfile -NonInteractive -File "' + $qa + '\scripts\test-legacy-removal.ps1" -Build "' + $qa + '\test-package" -Interactive -StandardUser'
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
    $install = Start-Process "$Build\Strider_2.0.9_x64-setup.exe" -ArgumentList '/S' -Wait -PassThru
    if ($install.ExitCode -ne 0 -or !(Test-Path -LiteralPath $exe)) { throw 'Legacy install failed.' }
    $folder = Split-Path $exe -Parent
    $uninstaller = Join-Path $folder 'uninstall.exe'
    if (!(Test-Path -LiteralPath $uninstaller)) { throw 'Missing legacy uninstaller.' }
    $backup = "$exe.previous"
    if (Test-Path -LiteralPath $backup) { throw 'Unexpected file at backup path.' }
    if (Get-Process -Name strider-app -ErrorAction SilentlyContinue) { throw 'Quit Strider before attempting removal.' }
    $hash = (Get-FileHash $exe).Hash
    Move-Item -LiteralPath $exe -Destination $backup
    try {
        $proc = Start-Process $uninstaller -ArgumentList '/S' -Wait -PassThru
        for ($i = 0; $i -lt 30 -and (Test-Path -LiteralPath $uninstaller); $i++) { Start-Sleep 1 }
        $key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Strider'
        if ($proc.ExitCode -ne 0 -or (Test-Path -LiteralPath $uninstaller) -or (Test-Path $key)) {
            throw "Uninstall failed or incomplete ($($proc.ExitCode))"
        }
        if (Test-Path -LiteralPath $backup) {
            if ((Get-FileHash $backup).Hash -ne $hash) { throw 'Backup changed during removal.' }
            Remove-Item -LiteralPath $backup
        }
        'PASS older 2.0.9 uninstall with a temporarily renamed executable, no reboot' | Add-Content $log
        $status = 'PASS'
    } finally {
        if ((Test-Path -LiteralPath $backup) -and !(Test-Path -LiteralPath $exe)) {
            Move-Item -LiteralPath $backup -Destination $exe
        }
    }
} catch { $status = $_.Exception.Message + ' at ' + $_.InvocationInfo.ScriptLineNumber }
finally { $status | Set-Content $marker }
