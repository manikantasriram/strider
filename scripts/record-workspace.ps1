param(
    [int]$Window = -1,
    [string]$Installer,
    [string]$Output = "workspace-recording"
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

if ($Window -ge 0) {
    $titles = @('Editor - theme.ts', 'Reference - Design notes', 'Terminal - Project build')
    $sample = @(
        "// Design tokens`r`nexport const theme = {`r`n    ink: '#101827',`r`n    paper: '#F6F4ED',`r`n    accent: '#A9EFDC',`r`n    radius: 16`r`n}",
        "DESIGN NOTES`r`n`r`nWorking with colour`r`n`r`nKeep Ink for readable text.`r`nUse Paper as the surface.`r`nUse Accent for the next action.",
        "> npm run build`r`n`r`nCompiling the design system...`r`nStyles and fonts bundled.`r`nBuild finished.`r`n`r`n> _"
    )
    $form = [Windows.Forms.Form]::new()
    $form.Text = $titles[$Window]
    $form.StartPosition = 'Manual'
    $form.SetBounds((40 + $Window * 75), (55 + $Window * 35), 675, 480)
    $form.BackColor = [Drawing.ColorTranslator]::FromHtml(@('#172437','#f7f3ec','#172a29')[$Window])
    $form.ForeColor = [Drawing.ColorTranslator]::FromHtml(@('#e9f3ff','#203044','#b5f5df')[$Window])
    $label = [Windows.Forms.Label]::new()
    $label.Text = $sample[$Window]
    $label.Dock = 'Fill'
    $label.Padding = [Windows.Forms.Padding]::new(28)
    $label.Font = [Drawing.Font]::new('Consolas', 18)
    $form.Controls.Add($label)
    [Windows.Forms.Application]::Run($form)
    exit
}

$installerPath = (Resolve-Path $Installer).Path
$install = Start-Process -FilePath $installerPath -ArgumentList '/S' -Wait -PassThru
if ($install.ExitCode -ne 0) { throw "NSIS install failed: $($install.ExitCode)" }
$exe = Join-Path $env:LOCALAPPDATA 'Strider\strider-app.exe'
if (!(Test-Path $exe)) { throw 'Strider was not installed at its expected path.' }
$ffmpeg = (Get-Command ffmpeg -ErrorAction Stop).Source
$area = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
if ($area.Width -lt 800 -or $area.Height -lt 480) { throw 'Windows did not expose a recording-sized desktop.' }
New-Item -ItemType Directory -Path $Output -Force | Out-Null
$outDir = (Resolve-Path $Output).Path
$video = Join-Path $outDir 'strider-workspace.mp4'

$children = [Collections.Generic.List[Diagnostics.Process]]::new()
function Show-Sample([int]$Index) {
    $script = '"' + $PSCommandPath + '"'
    $process = Start-Process "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -ArgumentList @(
        '-NoProfile', '-WindowStyle', 'Hidden', '-File', $script, '-Window', $Index
    ) -PassThru
    $children.Add($process)
}
function Invoke-Strider([string]$Action) {
    $null = Start-Process -FilePath $exe -ArgumentList @('--cmd', $Action) -PassThru
}

try {
    Show-Sample 0
    Show-Sample 1
    Start-Sleep -Seconds 2
    $app = Start-Process -FilePath $exe -ArgumentList '--only powershell.exe' -PassThru
    $children.Add($app)
    Start-Sleep -Seconds 9
    if ($app.HasExited) { throw 'Strider did not stay running.' }
    Invoke-Strider 'focus-first'
    Start-Sleep -Seconds 1
    $record = Start-Process -FilePath $ffmpeg -NoNewWindow -PassThru -ArgumentList @(
        '-hide_banner','-loglevel','error','-y','-f','gdigrab','-draw_mouse','0','-framerate','24',
        '-offset_x', $area.X, '-offset_y', $area.Y, '-video_size', "$($area.Width)x$($area.Height)",
        '-i','desktop','-t','18','-vf','scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2:color=0x101c27',
        '-an','-c:v','libx264','-crf','23','-preset','fast','-pix_fmt','yuv420p','-movflags','+faststart', ('"' + $video + '"')
    )
    $children.Add($record)
    Start-Sleep -Seconds 4
    Show-Sample 2
    Start-Sleep -Seconds 4
    Invoke-Strider 'focus-last'
    Start-Sleep -Seconds 2
    Invoke-Strider 'focus-first'
    Start-Sleep -Seconds 3
    Invoke-Strider 'bento'
    if (!$record.WaitForExit(30000) -or $record.ExitCode -ne 0) { throw 'Windows desktop recording failed.' }
    if ((Get-Item $video).Length -lt 100000) { throw 'The recording was unexpectedly small.' }
    & $ffmpeg -hide_banner -loglevel error -y -ss 2 -i $video -frames:v 1 -quality 88 (Join-Path $outDir 'strider-workspace.webp')
    & $ffmpeg -hide_banner -loglevel error -y -ss 15 -i $video -frames:v 1 (Join-Path $outDir 'bento-proof.png')
    if ($LASTEXITCODE -ne 0) { throw 'Could not extract preview frames.' }
} finally {
    foreach ($process in $children) {
        if (!$process.HasExited) { Stop-Process -Id $process.Id -ErrorAction SilentlyContinue }
    }
}
