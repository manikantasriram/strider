param(
    [int]$Window = -1,
    [switch]$Interactive
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

function Show-DemoForm($windowForm) {
    # A hidden console also hides the first WinForms ShowWindow call.
    $timer = New-Object Windows.Forms.Timer
    $timer.Add_Tick({ $timer.Stop(); $windowForm.Hide(); $windowForm.Show() })
    $timer.Start()
    [Windows.Forms.Application]::Run($windowForm)
    $timer.Dispose()
}

if ($Window -eq -2) {
    $backdrop = [Windows.Forms.Form]::new()
    $backdrop.Text = 'Strider demo background'
    $backdrop.StartPosition = 'Manual'
    $backdrop.FormBorderStyle = 'None'
    $backdrop.ShowInTaskbar = $false
    $backdrop.Bounds = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
    $backdrop.BackColor = [Drawing.ColorTranslator]::FromHtml('#101c27')
    Show-DemoForm $backdrop
    exit
}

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
    Show-DemoForm $form
    exit
}

# Only record on the throwaway test desktop, never on a contributor's PC.
$root = Split-Path $PSScriptRoot -Parent
$outDir = Join-Path $root 'qa/results'
if (!$Interactive -or !(Test-Path "$outDir/hosted.txt")) { throw 'Use the hosted media job.' }
$Installer = "$root/site/public/windows/Strider_1.0.0_x64-setup.exe"
$FFmpegPath = (Get-Content "$root/qa/ffmpeg.txt" -Raw).Trim()
$env:STRIDER_HOME = Join-Path $env:TEMP "StriderCapture-$PID"
New-Item -ItemType Directory $env:STRIDER_HOME | Out-Null
'{"tourDone":true,"hintShown":true}' | Set-Content "$env:STRIDER_HOME/settings.json" -Encoding ascii
$marker = Join-Path $outDir 'recording-status.txt'
try {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = [Security.Principal.WindowsPrincipal]::new($identity)
    if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'The capture task is elevated. Strider only manages ordinary app windows.'
    }
    Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class DemoDesktop {
    [StructLayout(LayoutKind.Sequential)]
    public struct Rect {
        public int Left, Top, Right, Bottom;
    }
    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hwnd, out Rect rect);
}
'@
    $installerPath = (Resolve-Path $Installer).Path
    $expected = ((Get-Content "$root/site/public/windows/SHA256SUMS.txt" -Raw) -split '\s+')[0]
    if ((Get-FileHash $installerPath).Hash -ne $expected) { throw 'Installer mismatch' }
    $install = Start-Process -FilePath $installerPath -ArgumentList '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART' -Wait -PassThru
    if ($install.ExitCode -ne 0) { throw "Strider install failed: $($install.ExitCode)" }
    $exe = Join-Path $env:LOCALAPPDATA 'Programs\Strider\strider-app.exe'
    if (!(Test-Path $exe)) { throw 'Strider was not installed at its expected path.' }
    $ffmpeg = (Resolve-Path $FFmpegPath).Path
    $area = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
    if ($area.Width -lt 800 -or $area.Height -lt 480) { throw 'Windows did not expose a recording-sized desktop.' }
    $video = Join-Path $outDir 'strider-workspace.mp4'

    $children = [Collections.Generic.List[Diagnostics.Process]]::new()
    function Show-Sample([int]$Index) {
        $script = '"' + $PSCommandPath + '"'
        $process = Start-Process "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -ArgumentList @(
            '-NoProfile', '-WindowStyle', 'Hidden', '-File', $script, '-Window', $Index
        ) -PassThru
        $children.Add($process)
        return $process
    }
    function Invoke-Strider([string]$Action) {
        $null = Start-Process -FilePath $exe -ArgumentList @('--cmd', $Action) -PassThru
    }

    function Get-SampleRect([Diagnostics.Process]$Process) {
        $until = (Get-Date).AddSeconds(5)
        do {
            $Process.Refresh()
            if ($Process.MainWindowHandle -ne 0) {
                $rect = [DemoDesktop+Rect]::new()
                if ([DemoDesktop]::GetWindowRect($Process.MainWindowHandle, [ref]$rect)) { return $rect }
            }
            Start-Sleep -Milliseconds 250
        } while ((Get-Date) -lt $until)
        throw 'A sample window did not become visible.'
    }

    try {
        $null = Show-Sample -2
        Start-Sleep -Seconds 1
        $editor = Show-Sample 0
        $reference = Show-Sample 1
        $before = Get-SampleRect $editor
        $null = Get-SampleRect $reference
        $app = Start-Process -FilePath $exe -ArgumentList '--only powershell.exe' -PassThru
        $children.Add($app)
        Start-Sleep -Seconds 9
        if ($app.HasExited) { throw 'Strider did not stay running.' }
        Invoke-Strider 'focus-first'
        Start-Sleep -Seconds 1
        $first = Get-SampleRect $editor
        if ($first.Left -eq $before.Left -and $first.Right -eq $before.Right) {
            throw 'Strider did not arrange the editor before recording.'
        }
        $record = New-Object Diagnostics.Process
        $record.StartInfo.FileName = $ffmpeg
        $record.StartInfo.UseShellExecute = $false
        $record.StartInfo.CreateNoWindow = $true
        $record.StartInfo.RedirectStandardError = $true
        $record.StartInfo.Arguments = @(
            '-hide_banner','-loglevel','error','-y','-f','gdigrab','-draw_mouse','0','-framerate','24',
            '-offset_x', $area.X, '-offset_y', $area.Y, '-video_size', "$($area.Width)x$($area.Height)",
            '-i','desktop','-t','18','-vf','scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2:color=0x101c27',
            '-an','-c:v','libx264','-crf','23','-preset','fast','-pix_fmt','yuv420p','-movflags','+faststart', ('"' + $video + '"')
        ) -join ' '
        if (!$record.Start()) { throw 'Could not start the video encoder' }
        $diagnostics = $record.StandardError.ReadToEndAsync()
        $children.Add($record)
        Start-Sleep -Seconds 4
        $terminal = Show-Sample 2
        $null = Get-SampleRect $terminal
        Start-Sleep -Seconds 4
        $strip = Get-SampleRect $editor
        if ([Math]::Abs(($first.Right - $first.Left) - ($strip.Right - $strip.Left)) -gt 8) {
            throw 'The editor width changed when the terminal opened.'
        }
        Invoke-Strider 'focus-last'
        Start-Sleep -Seconds 2
        Invoke-Strider 'focus-first'
        Start-Sleep -Seconds 3
        Invoke-Strider 'bento'
        Start-Sleep -Milliseconds 650
        $grid = Get-SampleRect $editor
        if (($grid.Bottom - $grid.Top) -ge ($strip.Bottom - $strip.Top)) {
            throw 'The editor did not resize into the Bento Grid.'
        }
        if (!$record.WaitForExit(45000)) { throw 'Video encoder timed out' }
        if ($record.ExitCode -ne 0) { throw "Encoder exit $($record.ExitCode). $($diagnostics.Result)" }
        if ((Get-Item $video).Length -lt 100000) { throw 'The recording was unexpectedly small.' }
        & $ffmpeg -hide_banner -loglevel error -y -ss 2 -i $video -frames:v 1 -quality 88 (Join-Path $outDir 'strider-workspace.webp')
        if ($LASTEXITCODE -ne 0) { throw 'Could not extract the strip preview.' }
        & $ffmpeg -hide_banner -loglevel error -y -ss 15 -i $video -frames:v 1 (Join-Path $outDir 'bento-proof.png')
        if ($LASTEXITCODE -ne 0) { throw 'Could not extract preview frames.' }
    } finally {
        foreach ($process in $children) {
            if (!$process.HasExited) { Stop-Process -Id $process.Id -ErrorAction SilentlyContinue }
        }
    }
    Set-Content -Path $marker -Value 'OK'
} catch {
    Set-Content -Path $marker -Value ("Windows recording failed: " + $_.Exception.Message)
    throw
}
