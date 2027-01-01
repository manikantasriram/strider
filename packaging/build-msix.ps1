# Build only with all Partner Center values, or opt in to a local test identity.
param(
  [switch]$Validation,
  [string]$Name = $env:STORE_IDENTITY_NAME,
  [string]$Publisher = $env:STORE_PUBLISHER,
  [string]$PublisherDisplayName = $env:STORE_PUBLISHER_DISPLAY_NAME,
  [string]$ReservedName = "Strider"
)
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$Version = ""
if ($Validation) {
  $Name = 'Strider.Desktop.Validation'
  $Publisher = 'CN=Strider.Desktop.Validation'
  $PublisherDisplayName = 'Strider Local Validation'
} elseif (!$Name -or !$Publisher -or !$PublisherDisplayName -or $Name -like '*.Validation' -or $Publisher -notlike 'CN=*' -or $Name -notmatch '^[A-Za-z0-9.-]{3,50}$') {
  throw 'Supply the reserved Partner Center name, publisher and display name. To test locally, use -Validation.'
}
if (!$ReservedName.Trim()) { throw 'A reserved display name is required.' }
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

[xml]$manifest = Get-Content "$PSScriptRoot\msix\AppxManifest.xml" -Raw
($manifest.DocumentElement.SelectSingleNode("*[local-name()='Identity']")).SetAttribute("Name", $Name)
($manifest.DocumentElement.SelectSingleNode("*[local-name()='Identity']")).SetAttribute("Publisher", $Publisher)
($manifest.DocumentElement.SelectSingleNode("*[local-name()='Identity']")).SetAttribute("Version", $msixVersion)
($manifest.SelectSingleNode("//*[local-name()='PublisherDisplayName']")).InnerText = $PublisherDisplayName
($manifest.SelectSingleNode("//*[local-name()='Properties']/*[local-name()='DisplayName']")).InnerText = $ReservedName
($manifest.SelectSingleNode("//*[local-name()='VisualElements']")).SetAttribute("DisplayName", $ReservedName)
$manifest.Save("$stage\AppxManifest.xml")
if (Select-String -LiteralPath "$stage\AppxManifest.xml" -SimpleMatch '{{' -Quiet) { throw 'Unresolved manifest field' }
$kind = if ($Validation) { "VALIDATION-ONLY" } else { "Store" }
$out = "$root\target\msix\Strider_${Version}_x64_$kind.msix"
if (Test-Path $out) { Remove-Item $out }
& $makeappx.FullName pack /o /d $stage /p $out | Out-Host
if ($LASTEXITCODE -ne 0) { throw "makeappx failed" }
"Built $out ($msixVersion). $kind"
Get-FileHash $out -Algorithm SHA256
