# Only on an ephemeral hosted Windows runner. The test certificate and package
# stay here, and the release workflow never signs the submission artifact.
param([Parameter(Mandatory)][string]$Build,[switch]$Interactive,[switch]$StandardUser,[switch]$Certification)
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
    $level = 'Limited'
    if ($Certification) { $arguments += ' -Certification'; $level = 'Highest' }
    $action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument $arguments -WorkingDirectory $root
    $principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel $level
    try {
        & $sign.FullName sign /fd SHA256 /sha1 $thumb $msix
        if ($LASTEXITCODE -ne 0) { throw 'MSIX test signing failed.' }
        Export-Certificate -Cert $cert -FilePath "$dir\validation.cer" | Out-Null
        Import-Certificate -FilePath "$dir\validation.cer" -CertStoreLocation 'Cert:\LocalMachine\TrustedPeople' | Out-Null
        Register-ScheduledTask -TaskName $task -Action $action -Principal $principal | Out-Null
        Start-ScheduledTask -TaskName $task
        $limit = (Get-Date).AddMinutes($(if ($Certification) { 9 } else { 8 }))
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
    if (!$Certification -and $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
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
            $child = Start-Process "$PSHOME\powershell.exe" -ArgumentList $argsQA -Credential $cred -LoadUserProfile -WorkingDirectory $qa -PassThru
            if (!$child.WaitForExit(450000)) {
                if (!$child.HasExited) { $child.Kill() }
                if (!$child.WaitForExit(5000)) { throw 'Timed-out standard-user runner did not exit.' }
                throw 'The standard Windows test process did not finish.'
            }
            if (Test-Path "$qa\test-package\test-out.txt") { Copy-Item "$qa\test-package\test-out.txt" $dir }
            if (Test-Path "$qa\test-package\screens") { Copy-Item "$qa\test-package\screens" $dir -Recurse }
            if (Test-Path "$qa\test-package\test-output.txt") { Copy-Item "$qa\test-package\test-output.txt" $log }
            if (!(Test-Path "$qa\test-package\test-result.txt")) { throw "Standard user session did not finish ($($child.ExitCode))." }
            $childResult = (Get-Content "$qa\test-package\test-result.txt" -Raw).Trim()
            if ($childResult -ne 'PASS') { throw "Standard-user test failed. $childResult" }
            $status = 'PASS'
            return
        } finally { Remove-LocalUser -Name $user }
    }
    Start-Transcript -Path $log -Force
    $transcribing = $true
    if (!$Certification) { Write-Host 'PASS standard Windows user' }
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
    if ($Certification) {
        if (!(Test-Path $kit)) { throw 'Windows App Certification Kit is missing.' }
        if ((Get-Process -Id $PID).SessionId -eq 0) { throw 'Kit needs an interactive desktop.' }
        Push-Location (Split-Path $kit -Parent)
        try {
            $report = Join-Path $dir 'certification-report.xml'
            & $kit reset
            if ($LASTEXITCODE -ne 0) { throw "Kit reset failed ($LASTEXITCODE)" }
            # Let WACK unpack the archive itself. The installed-package API on
            # Windows Server can yield an empty install path for desktop apps.
            & $kit test -appxpackagepath $msix -reportoutputpath $report
            $code = $LASTEXITCODE
            Write-Host "Kit exit code $code"
            if (!(Test-Path $report)) { throw 'No certification report was produced.' }
            [xml]$result = Get-Content $report -Raw
            $failed = $result.SelectNodes("//TEST[RESULT='FAIL']")
            $overall = $result.DocumentElement.GetAttribute('OVERALL_RESULT')
            Write-Host "Certification result $overall"
            foreach ($item in $failed) { Write-Host "Failed check $($item.LocalName) $($item.GetAttribute('NAME'))" }
            # Gate the overall result here. check-certification.py also checks
            # every required result and each individual optional finding.
            if ($code -ne 0 -or $failed.Where({$_.GetAttribute('OPTIONAL') -ne 'TRUE'}).Count -or $overall -ne 'PASS') { throw 'Review the certification report.' }
            Write-Host 'Completed Windows App Certification Kit. Next, check the full XML report.'
            $status = 'PASS'
            return
        } finally { Pop-Location }
    }
    Add-AppxPackage -Path $msix
    $pkg = Get-AppxPackage -Name $identity
    if (!$pkg -or "$($pkg.Version)" -ne '1.0.0.0') { throw 'Unexpected package identity or version.' }
    Write-Host "PASS clean MSIX install $($pkg.PackageFullName)"
    $exe = Join-Path $pkg.InstallLocation 'strider-app.exe'
    $sample = Start-Process "$dir\strider-testwin.exe" -ArgumentList '3' -PassThru
    Start-Sleep 2
    # Use an available loopback port for the disposable WebView test session.
    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0)
    $listener.Start()
    try { $port = $listener.LocalEndpoint.Port } finally { $listener.Stop() }
    $targets = '--only strider-testwin.exe'
    if (Test-Path "$dir\check-compat.cjs") {
        $targets += ' --only notepad.exe --only mspaint.exe --only chrome.exe --only firefox.exe --only msedge.exe --only Code.exe --only powershell_ise.exe'
    }
    $launch = @"
@echo off
set WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-address=127.0.0.1 --remote-debugging-port=$port
echo launched > "$dir\launch.txt"
"$exe" $targets --settings --page windows >> "$dir\launch.txt" 2>&1
echo exit %errorlevel% >> "$dir\launch.txt"
"@
    $launch | Set-Content -Encoding ASCII "$dir\open.cmd"
    Invoke-CommandInDesktopPackage -PackageFamilyName $pkg.PackageFamilyName -AppId Strider -Command "$env:SystemRoot\System32\cmd.exe" -Args "/d /c $dir\open.cmd" -PreventBreakaway
    Start-Sleep 4
    if (Test-Path "$dir\launch.txt") { Get-Content "$dir\launch.txt" }
    Get-Process -Name strider-app,strider-testwin,msedgewebview2 -ErrorAction SilentlyContinue | Select-Object Name,Id,SessionId | Out-Host
    $webviews = Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" -ErrorAction SilentlyContinue
    if ($webviews) { Write-Host 'WebView with requested test port' ([bool]($webviews.CommandLine -match "--remote-debugging-port=$port")) }
    $readyBy = [DateTime]::UtcNow.AddSeconds(50)
    do {
        try {
            $response = Invoke-RestMethod "http://127.0.0.1:$port/json/version" -TimeoutSec 2
            if ($response.webSocketDebuggerUrl) { Write-Host $response.Browser; break }
        } catch { Start-Sleep -Milliseconds 550 }
    } while ([DateTime]::UtcNow -lt $readyBy)
    if (!$response.webSocketDebuggerUrl) { throw 'WebView2 did not expose its test session in time.' }
    $test = if (Test-Path "$dir\check-compat.cjs") { 'check-compat.cjs' } else { 'desktop-e2e.cjs' }
    # Own the node process handle and collect both streams asynchronously.
    # Do not wait on unrelated helpers started by first-run browser windows.
    $node = New-Object System.Diagnostics.Process
    $node.StartInfo.FileName = "$dir\node.exe"
    $node.StartInfo.WorkingDirectory = $dir
    $node.StartInfo.Arguments = "$test $port ""$exe"""
    $node.StartInfo.UseShellExecute = $false
    $node.StartInfo.RedirectStandardOutput = $true
    $node.StartInfo.RedirectStandardError = $true
    if (!$node.Start()) { throw 'Could not start the test runner.' }
    $stdout = $node.StandardOutput.ReadToEndAsync()
    $stderr = $node.StandardError.ReadToEndAsync()
    try {
        if (!$node.WaitForExit(370000)) {
            if (!$node.HasExited) { $node.Kill() }
            if (!$node.WaitForExit(5000)) { throw 'Timed-out WebView runner did not exit.' }
            throw 'Desktop tests exceeded the time budget.'
        }
        $webViewExit = $node.ExitCode
        $stdout.Result | Set-Content "$dir\test-out.txt"
        Write-Host $stdout.Result
        Write-Host $stderr.Result
        Write-Host "WebView suite exit code $webViewExit"
    } finally { $node.Dispose() }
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
    # Windows can still be cleaning up virtualized WebView2 data just after
    # the tray exits. Never delete files or touch the user's registry.
    for ($attempt = 0; $attempt -lt 4; $attempt++) {
        Start-Sleep -Seconds 4
        try { Add-AppxPackage -Path $msix; break }
        catch {
            Write-Host "Reinstall $($attempt + 1): $($_.Exception.Message)"
            if ($_.Exception.Message -match '0x80073D05|0x80073D19|0x80073D02' -and $attempt -lt 3) { continue }
            throw
        }
    }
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
