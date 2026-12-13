# Only on an ephemeral hosted Windows runner. The test certificate and package
# stay here, and the release workflow never signs the submission artifact.
param([Parameter(Mandatory)][string]$Build)
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_ACTIONS -ne 'true') {
    throw 'Requires a disposable GitHub-hosted runner.'
}
$dir = (Resolve-Path $Build).Path
$msix = (Get-ChildItem "$dir\*VALIDATION-ONLY.msix" | Select-Object -First 1).FullName
if (!$msix) { throw 'Missing validation package' }
$identity = 'Strider.Desktop.Validation'
if (Get-AppxPackage -Name $identity) { throw 'Expected a clean Windows account.' }
$cert = New-SelfSignedCertificate -Type Custom -Subject "CN=$identity" -KeyUsage DigitalSignature -KeyExportPolicy NonExportable -CertStoreLocation 'Cert:\CurrentUser\My' -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.3","2.5.29.19={text}") -NotAfter (Get-Date).AddDays(1)
$thumb = $cert.Thumbprint
$kits = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Windows Kits\10'
$sign = Get-ChildItem "$kits\bin\*\x64\signtool.exe" | Sort-Object FullName -Descending | Select-Object -First 1
function Remove-TestPackage {
    $pkg = Get-AppxPackage -Name $identity
    if ($pkg) { Remove-AppxPackage -Package $pkg.PackageFullName }
    if (Get-AppxPackage -Name $identity) { throw 'Package registration remained after removal.' }
}
try {
    & $sign.FullName sign /fd SHA256 /sha1 $thumb $msix
    if ($LASTEXITCODE -ne 0) { throw 'MSIX test signing failed.' }
    Export-Certificate -Cert $cert -FilePath "$dir\validation.cer" | Out-Null
    Import-Certificate -FilePath "$dir\validation.cer" -CertStoreLocation 'Cert:\LocalMachine\TrustedPeople' | Out-Null
    Add-AppxPackage -Path $msix
    $pkg = Get-AppxPackage -Name $identity
    if (!$pkg -or "$($pkg.Version)" -ne '1.0.0.0') { throw 'Unexpected package identity or version.' }
    Write-Host "PASS clean MSIX install $($pkg.PackageFullName)"
    $exe = Join-Path $pkg.InstallLocation 'strider-app.exe'
    $sample = Start-Process "$dir\strider-testwin.exe" -ArgumentList '3' -PassThru
    Start-Sleep 2
    $port = Get-Random -Minimum 18000 -Maximum 42000
    $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-address=127.0.0.1 --remote-debugging-port=$port"
    Invoke-CommandInDesktopPackage -PackageFamilyName $pkg.PackageFamilyName -AppId Strider -Command $exe -Args '--only strider-testwin.exe --settings --page windows' -PreventBreakaway
    Remove-Item Env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS -ErrorAction SilentlyContinue
    node "$dir\desktop-e2e.cjs" $port $exe
    if ($LASTEXITCODE -ne 0) { throw 'WebView checks failed.' }
    Remove-TestPackage
    Write-Host 'PASS MSIX removal with tray process running'
    Add-AppxPackage -Path $msix
    if (!(Get-AppxPackage -Name $identity)) { throw 'Reinstall failed.' }
    Remove-TestPackage
    Write-Host 'PASS MSIX reinstall and removal while closed without reboot'
} finally {
    if ($sample -and !$sample.HasExited) { Stop-Process -Id $sample.Id -ErrorAction SilentlyContinue }
    try { Remove-TestPackage } finally {
        Remove-Item "Cert:\LocalMachine\TrustedPeople\$thumb" -ErrorAction SilentlyContinue
        Remove-Item "Cert:\CurrentUser\My\$thumb" -ErrorAction SilentlyContinue
    }
}
