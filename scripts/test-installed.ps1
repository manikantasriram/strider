# Only on an ephemeral hosted Windows runner. The test certificate and package
# stay here, and the release workflow never signs the submission artifact.
param([Parameter(Mandatory)][string]$Build,[switch]$Interactive,[switch]$StandardUser)
$ErrorActionPreference = 'Stop'
if (!$Interactive -and ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_ACTIONS -ne 'true')) {
    throw 'Requires a disposable GitHub-hosted runner.'
}
$dir = (Resolve-Path $Build).Path
$Build = $dir
$marker = Join-Path $Build 'test-result.txt'
$log = Join-Path $Build 'test-output.txt'
$root = Split-Path $PSScriptRoot -Parent
if (!$Interactive) {
    $msix = (Get-ChildItem "$dir\*VALIDATION-ONLY.msix" | Select-Object -First 1).FullName
    if (!$msix) { throw 'Missing validation package' }
    $identity = 'Strider.Desktop.Validation'
    $cert = New-SelfSignedCertificate -Type Custom -Subject "CN=$identity" -KeyUsage DigitalSignature -KeyExportPolicy NonExportable -CertStoreLocation 'Cert:\CurrentUser\My' -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.3","2.5.29.19={text}") -NotAfter (Get-Date).AddDays(1)
    $thumb = $cert.Thumbprint
    $kits = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Windows Kits\10'
    $sign = Get-ChildItem "$kits\bin\*\x64\signtool.exe" | Sort-Object FullName -Descending | Select-Object -First 1
    'hosted' | Set-Content (Join-Path $Build 'hosted-test.txt')
    $task = "StriderDesktopTest-$PID"
    $arguments = '-NoProfile -NonInteractive -File "' + $PSCommandPath + '" -Build "' + $Build + '" -Interactive'
    $action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument $arguments -WorkingDirectory $root
    $principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
    try {
        & $sign.FullName sign /fd SHA256 /sha1 $thumb $msix
        if ($LASTEXITCODE -ne 0) { throw 'MSIX test signing failed.' }
        Export-Certificate -Cert $cert -FilePath "$dir\validation.cer" | Out-Null
        Import-Certificate -FilePath "$dir\validation.cer" -CertStoreLocation 'Cert:\LocalMachine\TrustedPeople' | Out-Null
        Register-ScheduledTask -TaskName $task -Action $action -Principal $principal | Out-Null
        Start-ScheduledTask -TaskName $task
        $limit = (Get-Date).AddMinutes(5)
        while (!(Test-Path $marker) -and (Get-Date) -lt $limit) { Start-Sleep -Seconds 2 }
        if (Test-Path $log) { Get-Content $log }
        if (!(Test-Path $marker)) {
            Get-ScheduledTaskInfo -TaskName $task | Format-List
            throw 'The interactive test did not report completion.'
        }
        $status = Get-Content $marker -Raw
        if ($status.Trim() -ne 'PASS') { throw $status }
    } finally {
        Remove-Item "Cert:\LocalMachine\TrustedPeople\$thumb" -ErrorAction SilentlyContinue
        Remove-Item "Cert:\CurrentUser\My\$thumb" -ErrorAction SilentlyContinue
        Unregister-ScheduledTask -TaskName $task -Confirm:$false -ErrorAction SilentlyContinue
    }
    return
}
if (!(Test-Path "$dir\hosted-test.txt")) { throw 'Requires hosted CI' }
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
            Copy-Item $PSCommandPath "$qa\scripts\test-installed.ps1"
            Copy-Item $Build "$qa\test-package" -Recurse
            $argsQA = '-NoProfile -NonInteractive -File "' + $qa + '\scripts\test-installed.ps1" -Build "' + $qa + '\test-package" -Interactive -StandardUser'
            $child = Start-Process "$PSHOME\powershell.exe" -ArgumentList $argsQA -Credential $cred -LoadUserProfile -WorkingDirectory $qa -PassThru -Wait
            if (Test-Path "$qa\test-package\screens") { Copy-Item "$qa\test-package\screens" $dir -Recurse }
            if (Test-Path "$qa\test-package\test-output.txt") { Copy-Item "$qa\test-package\test-output.txt" $log }
            if (!(Test-Path "$qa\test-package\test-result.txt")) { throw "Standard user session did not finish ($($child.ExitCode))." }
            $status = (Get-Content "$qa\test-package\test-result.txt" -Raw).Trim()
            return
        } finally { Remove-LocalUser -Name $user }
    }
    Start-Transcript -Path $log -Force
    $transcribing = $true
    Write-Host 'PASS standard Windows user'
    $kit = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Windows Kits\10\App Certification Kit\appcert.exe'
    Write-Host "App Certification Kit present on CI server:" (Test-Path $kit)
$msix = (Get-ChildItem "$dir\*VALIDATION-ONLY.msix" | Select-Object -First 1).FullName
if (!$msix) { throw 'Missing validation package' }
$identity = 'Strider.Desktop.Validation'
if (Get-AppxPackage -Name $identity) { throw 'Expected a clean Windows account.' }
function Remove-TestPackage {
    $pkg = Get-AppxPackage -Name $identity
    if ($pkg) { Remove-AppxPackage -Package $pkg.PackageFullName }
    if (Get-AppxPackage -Name $identity) { throw 'Package registration remained after removal.' }
}
try {
    Add-AppxPackage -Path $msix
    $pkg = Get-AppxPackage -Name $identity
    if (!$pkg -or "$($pkg.Version)" -ne '1.0.0.0') { throw 'Unexpected package identity or version.' }
    Write-Host "PASS clean MSIX install $($pkg.PackageFullName)"
    $exe = Join-Path $pkg.InstallLocation 'strider-app.exe'
    $sample = Start-Process "$dir\strider-testwin.exe" -ArgumentList '3' -PassThru
    Start-Sleep 2
    $port = Get-Random -Minimum 18000 -Maximum 42000
    $launch = @"
@echo off
set WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-address=127.0.0.1 --remote-debugging-port=$port
echo launched > "$dir\launch.txt"
"$exe" --only strider-testwin.exe --settings --page windows >> "$dir\launch.txt" 2>&1
echo exit %errorlevel% >> "$dir\launch.txt"
"@
    $launch | Set-Content -Encoding ASCII "$dir\open.cmd"
    Invoke-CommandInDesktopPackage -PackageFamilyName $pkg.PackageFamilyName -AppId Strider -Command "$env:SystemRoot\System32\cmd.exe" -Args "/d /c $dir\open.cmd" -PreventBreakaway
    Start-Sleep 4
    if (Test-Path "$dir\launch.txt") { Get-Content "$dir\launch.txt" }
    Get-Process -Name strider-app,strider-testwin,msedgewebview2 -ErrorAction SilentlyContinue | Select-Object Name,Id,SessionId | Out-Host
    $webviews = Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" -ErrorAction SilentlyContinue
    if ($webviews) { Write-Host 'WebView with requested test port' ([bool]($webviews.CommandLine -match "--remote-debugging-port=$port")) }
    try { $response = Invoke-RestMethod "http://127.0.0.1:$port/json/version" -TimeoutSec 3; Write-Host $response.Browser } catch { Write-Host $_.Exception.Message }
    $node = Start-Process "$dir\node.exe" -ArgumentList @('desktop-e2e.cjs', "$port", ('"' + $exe + '"')) -WorkingDirectory $dir -Wait -PassThru -RedirectStandardOutput "$dir\test-out.txt" -RedirectStandardError "$dir\test-err.txt"
    Get-Content "$dir\test-out.txt","$dir\test-err.txt" | ForEach-Object { Write-Host $_ }
    $webViewExit = $node.ExitCode
    $running = Get-Process -Name strider-app -ErrorAction Stop | Where-Object { $_.Path -eq $exe } | Select-Object -First 1
    if (!$running -or $running.HasExited) { throw 'App exited before the removal test.' }
    Write-Host "Uninstalling with tray process $($running.Id) running"
    Remove-TestPackage
    if (!$running.WaitForExit(18000)) {
        Get-Process -Name strider-app -ErrorAction SilentlyContinue | Select-Object Id,Path,Responding | Out-Host
        throw 'Tray process is still active 18 seconds after removal.'
    }
    if (Get-Process -Name strider-app -ErrorAction SilentlyContinue | Where-Object { !$_.HasExited }) { throw 'The removed app started again.' }
    Write-Host 'PASS MSIX removal with tray process running'
    Add-AppxPackage -Path $msix
    if (!(Get-AppxPackage -Name $identity)) { throw 'Reinstall failed.' }
    Remove-TestPackage
    Write-Host 'PASS MSIX reinstall and removal while closed without reboot'
    if ($webViewExit -ne 0) { throw 'WebView checks failed.' }
} finally {
    if ($sample -and !$sample.HasExited) { Stop-Process -Id $sample.Id -ErrorAction SilentlyContinue }
    Remove-TestPackage
}
$status = 'PASS'
} catch {
    $status = "$_ at $($_.ScriptStackTrace)"
} finally {
    if ($transcribing) { Stop-Transcript }
    $status | Set-Content $marker
}
