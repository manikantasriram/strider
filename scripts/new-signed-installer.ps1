# Run under the publisher's Windows account. Never exports a private key or publishes files.
[CmdletBinding(DefaultParameterSetName='Publisher')]
param(
    [Parameter(Mandatory)][string]$Executable,
    [Parameter(Mandatory)][ValidatePattern('^[A-Fa-f0-9]{64}$')][string]$ExpectedSHA256,
    [Parameter(Mandatory,ParameterSetName='Publisher')][ValidatePattern('^[A-Fa-f0-9]{40}$')][string]$Thumbprint,
    [Parameter(Mandatory,ParameterSetName='Test')][switch]$SelfTest
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$source = Get-Item -LiteralPath $Executable
if ($source.Name -ne 'strider-app.exe' -or (Get-FileHash -LiteralPath $source.FullName).Hash -ne $ExpectedSHA256) {
    throw 'Expected the exact strider-app.exe verified by the Windows build.'
}
if ($SelfTest -and ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_ACTIONS -ne 'true')) {
    throw 'Disposable signing tests are limited to hosted CI.'
}
$signTool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\signtool.exe" -File |
    Sort-Object { [version]$_.Directory.Parent.Name } -Descending | Select-Object -First 1
$iscc = Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6/ISCC.exe'
if (!$signTool -or !(Test-Path $iscc)) { throw 'Install Windows SDK signing tools and Inno Setup 6.' }
function Confirm-Signature([string]$file) {
    $signature = Get-AuthenticodeSignature -LiteralPath $file
    if ($signature.SignerCertificate.Thumbprint -ne $Thumbprint) { throw "Wrong signer for $file." }
    if (!$SelfTest) {
        if ($signature.Status -ne 'Valid' -or !$signature.TimeStamperCertificate) { throw "Missing trusted timestamp or signature for $file." }
        & $signTool.FullName verify /pa /all /tw $file
        if ($LASTEXITCODE -ne 0) { throw 'Authenticode verification failed.' }
    } elseif ($signature.Status -notin @('UnknownError','NotTrusted','Valid')) {
        throw "Unexpected test signature status $($signature.Status)"
    }
}
$work = Join-Path $env:TEMP ("strider-sign-" + [guid]::NewGuid().ToString('N'))
$testCert = $null
try {
    if ($SelfTest) {
        $testCert = New-SelfSignedCertificate -Type CodeSigningCert -Subject 'CN=Strider disposable CI test only' -CertStoreLocation Cert:\CurrentUser\My -KeyExportPolicy NonExportable
        $Thumbprint = $testCert.Thumbprint
    }
    $cert = Get-Item "Cert:\CurrentUser\My\$Thumbprint"
    $usage = $cert.Extensions | Where-Object { $_.Oid.Value -eq "2.5.29.37" }
    if (!$cert.HasPrivateKey -or $cert.NotAfter -le (Get-Date) -or $cert.NotBefore -gt (Get-Date) -or
        $usage.EnhancedKeyUsages.Value -notcontains '1.3.6.1.5.5.7.3.3') {
        throw 'A current code signing identity with a private key is required.'
    }
    if (!$SelfTest -and !$cert.Verify()) { throw 'The publisher certificate chain did not validate.' }
    foreach ($sub in 'app/src-tauri/icons','packaging/windows','target/release') {
        New-Item -ItemType Directory -Path (Join-Path $work $sub) -Force | Out-Null
    }
    Copy-Item "$root/app/src-tauri/icons/icon.ico" "$work/app/src-tauri/icons/"
    $binary = Join-Path $work 'target/release/strider-app.exe'
    Copy-Item -LiteralPath $source.FullName -Destination $binary
    if ((Get-FileHash $binary).Hash -ne $ExpectedSHA256) { throw 'Staged executable changed.' }
    $options = @('sign','/sha1',$Thumbprint,'/fd','SHA256')
    if (!$SelfTest) { $options += @('/tr','http://timestamp.digicert.com','/td','SHA256') }
    & $signTool.FullName @options $binary
    if ($LASTEXITCODE -ne 0) { throw 'Signing the app failed.' }
    Confirm-Signature $binary
    # Stage a copy of the release recipe. Inno signs both Setup and its embedded uninstaller.
    $recipe = Get-Content "$root/packaging/windows/Strider.iss" -Raw -Encoding utf8
    if (!$recipe.Contains('[Setup]')) { throw 'Missing installer setup section.' }
    $recipe = $recipe.Replace('[Setup]',"[Setup]`r`nSignTool=strider`r`nSignedUninstaller=yes")
    $iss = Join-Path $work 'packaging/windows/Strider.iss'
    Set-Content -Path $iss -Value $recipe -Encoding utf8
    $tool = '/Sstrider=$q' + $signTool.FullName + '$q ' + ($options -join ' ') + ' $f'
    & $iscc $tool $iss
    if ($LASTEXITCODE -ne 0) { throw 'Building the signed installer failed.' }
    $setup = Join-Path $work 'target/installer/Strider_1.0.0_x64-setup.exe'
    Confirm-Signature $setup
    if ($SelfTest) {
        Write-Host 'PASS disposable app and installer signature pipeline. No root was trusted and nothing was released.'
        return
    }
    $out = Join-Path $root 'target/signed'
    New-Item -ItemType Directory -Path $out -Force | Out-Null
    $final = Join-Path $out (Split-Path $setup -Leaf)
    [IO.File]::Copy($setup,$final,$false)
    Confirm-Signature $final
    Get-FileHash $final -Algorithm SHA256
} finally {
    if ($testCert) { Remove-Item "Cert:\CurrentUser\My\$($testCert.Thumbprint)" -DeleteKey }
    if (Test-Path $work) { Remove-Item -LiteralPath $work -Recurse -Force }
}
