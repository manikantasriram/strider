# Windows PowerShell. Produce a signed release folder without publishing or exporting key material.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Installer,
    [ValidateSet('stable','beta')][string]$Channel = 'stable',
    [string]$OutputRoot,
    [switch]$SelfTest
)
$ErrorActionPreference = 'Stop'
# Windows PowerShell 5.1 can bind parameters before -File sets PSScriptRoot.
if (!$OutputRoot) { $OutputRoot = Join-Path $PSScriptRoot '../target/update-feed' }
$Channel = $Channel.ToLowerInvariant()
$build = [uint32](Get-Content (Join-Path $PSScriptRoot '../config/update-build.txt') -Raw).Trim()
$owner = (Get-Content (Join-Path $PSScriptRoot '../config/update-key.txt') -Raw).Trim()
$inputFile = Get-Item -LiteralPath $Installer
if ($inputFile.Length -lt 1024 -or $inputFile.Length -gt 64MB -or $inputFile.Extension -ne '.exe' -or !$build) {
    throw 'Expected the Windows release installer and a positive build number.'
}
$params = [System.Security.Cryptography.CspParameters]::new(24)
if ($SelfTest) {
    $params.Flags = [System.Security.Cryptography.CspProviderFlags]::CreateEphemeralKey
} else {
    $params.KeyContainerName = 'StriderUpdates1'
    $params.Flags = [System.Security.Cryptography.CspProviderFlags]::UseExistingKey
}
$rsa = [System.Security.Cryptography.RSACryptoServiceProvider]::new(3072,$params)
try {
    $public = $rsa.ExportParameters($false)
    if ($rsa.KeySize -ne 3072 -or [Convert]::ToBase64String($public.Exponent) -ne 'AQAB') {
        throw 'Expected RSA-3072 with exponent 65537.'
    }
    if (!$SelfTest -and [Convert]::ToBase64String($public.Modulus) -cne $owner) {
        throw 'This Windows account does not hold the signing key registered in Strider.'
    }
    $size = $inputFile.Length
    $digest = (Get-FileHash -LiteralPath $inputFile.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $data = [Text.Encoding]::UTF8.GetBytes("strider-windows-x64-v1|$Channel|$build|$size|$digest")
    $oid = [System.Security.Cryptography.CryptoConfig]::MapNameToOID('SHA256')
    $signature = $rsa.SignData($data,$oid)
    if (!$rsa.VerifyData($data,$oid,$signature)) { throw 'Signature verification failed.' }
    if ($SelfTest) {
        $data[0] = $data[0] -bxor 1
        if ($rsa.VerifyData($data,$oid,$signature)) { throw 'Changed release accepted.' }
        Write-Host "PASS $Channel publisher signed the installer and rejected modified metadata with an ephemeral key."
        return
    }
    $manifest = [ordered]@{build=$build;channel=$Channel;size=$size;sha256=$digest;signature=[Convert]::ToBase64String($signature)}
    $dir = Join-Path $OutputRoot "updates/$Channel"
    $null = New-Item -ItemType Directory -Force -Path $dir
    $target = Join-Path $dir "$build.exe"
    [System.IO.File]::Copy($inputFile.FullName,$target,$false)
    if ((Get-FileHash $target -Algorithm SHA256).Hash -ne $digest) { throw 'Copied installer changed.' }
    $json = Join-Path $OutputRoot "updates/$Channel.json"
    [System.IO.File]::WriteAllText($json,($manifest | ConvertTo-Json -Compress),[Text.UTF8Encoding]::new($false))
    Write-Host "Ready for review in $OutputRoot. No files were published."
} finally {
    $rsa.Dispose()
}
