# Build Strider's MSIX package for the Microsoft Store.
#
#   pwsh packaging/build-msix.ps1            # uses the version in tauri.conf.json
#
# Needs: a release build (cd app; npx tauri build) and the Windows 10/11 SDK
# (makeappx.exe). The package is unsigned: the Store signs it on submission.
param([string]$Version = "")
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
if (-not $Version) {
  $Version = (Get-Content "$root\app\src-tauri\tauri.conf.json" -Raw | ConvertFrom-Json).version
}
# MSIX versions have four numeric parts.
$msixVersion = (($Version -split '[.-]')[0..2] -join '.') + ".0"
$exe = "$root\target\release\strider-app.exe"
if (-not (Test-Path $exe)) { throw "No release build at $exe. Run: cd app; npx tauri build" }
$makeappx = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin" -Recurse -Filter makeappx.exe |
  Where-Object { $_.FullName -match '\\x64\\' } | Sort-Object FullName -Descending | Select-Object -First 1
if (-not $makeappx) { throw "makeappx.exe not found: install the Windows SDK." }

$stage = "$root\target\msix\stage"
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory "$stage\Assets" | Out-Null
Copy-Item $exe $stage
$icons = "$root\app\src-tauri\icons"
foreach ($n in "StoreLogo.png", "Square44x44Logo.png", "Square150x150Logo.png", "Square310x310Logo.png") {
  Copy-Item "$icons\$n" "$stage\Assets\$n"
}
# The wide tile: the 150 px logo centred on a transparent 310x150 canvas.
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Image]::FromFile("$icons\Square150x150Logo.png")
$wide = New-Object System.Drawing.Bitmap 310, 150
$g = [System.Drawing.Graphics]::FromImage($wide)
$g.Clear([System.Drawing.Color]::Transparent)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.DrawImage($src, 80, 0, 150, 150)
$wide.Save("$stage\Assets\Wide310x150Logo.png", [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $wide.Dispose(); $src.Dispose()

(Get-Content "$PSScriptRoot\msix\AppxManifest.xml" -Raw).Replace("{{VERSION}}", $msixVersion) |
  Set-Content "$stage\AppxManifest.xml" -Encoding utf8

$out = "$root\target\msix\Strider_${Version}_x64.msix"
if (Test-Path $out) { Remove-Item $out }
& $makeappx.FullName pack /o /d $stage /p $out | Out-Host
if ($LASTEXITCODE -ne 0) { throw "makeappx failed" }
"Built $out (MSIX version $msixVersion). Before submitting, replace YourPublisher.Strider, the CN=0000... publisher and 'Your Publisher Name' in packaging/msix/AppxManifest.xml with your Partner Center identity."
