# Hosted images can run a "Limited" task as administrator. Elevated windows
# cannot participate in the normal Strider workspace. Mirror test-installed.ps1.
function Invoke-StandardDesktop([string]$Root, [string]$Script, [string]$Suite) {
    $results = Join-Path $Root 'qa/results'
    if (!(Test-Path "$results/hosted.txt")) { throw 'Missing hosted test marker' }
    $admin = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    if (!$admin.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { return $false }
    $user = 'StriderQA' + $PID
    $secret = ConvertTo-SecureString ('Qa!9' + [guid]::NewGuid().ToString('N')) -AsPlainText -Force
    $cred = [PSCredential]::new("$env:COMPUTERNAME\$user",$secret)
    $dir = Join-Path $env:PUBLIC "Documents\$user"
    New-LocalUser -Name $user -Password $secret | Out-Null
    try {
        if (!(Get-LocalGroupMember -SID 'S-1-5-32-545' | Where-Object Name -eq $cred.UserName)) {
            Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $user
        }
        $relative = $Script.Substring($Root.Length).TrimStart('\','/')
        $copy = Join-Path $dir $relative
        New-Item -Type Directory "$dir/scripts/qa" -Force | Out-Null
        Copy-Item $Script $copy
        Copy-Item "$Root/scripts/qa/standard-user.ps1" "$dir/scripts/qa/standard-user.ps1"
        Copy-Item "$Root/qa" "$dir/qa" -Recurse
        if ($Suite -eq 'local') { Copy-Item "$Root/scripts/test-local-windows.ps1" "$dir/scripts/" }
        if ($Suite -eq 'media') { Copy-Item "$Root/scripts/record-workspace.ps1" "$dir/scripts/" }
        if ($relative -like '*journeys.ps1' -or $Suite -in 'local','media') {
            New-Item -Type Directory "$dir/site/public" -Force | Out-Null
            Copy-Item "$Root/site/public/windows" "$dir/site/public/windows" -Recurse
        }
        $opts = '-NoProfile -NonInteractive -File "' + $copy + '" -Suite ' + $Suite + ' -Interactive'
        $child = Start-Process "$PSHOME/powershell.exe" -WindowStyle Hidden -ArgumentList $opts -Credential $cred -LoadUserProfile -WorkingDirectory $dir -PassThru
        if (!$child.WaitForExit(430000)) { throw 'Standard desktop timed out' }
        Get-ChildItem "$dir/qa/results" | Where-Object Name -ne 'result.txt' | Copy-Item -Destination $results -Force
        if (!(Test-Path "$dir/qa/results/result.txt")) { throw 'Missing result from standard desktop' }
        Copy-Item "$dir/qa/results/result.txt" $results
        return $true
    } finally { Remove-LocalUser -Name $user }
}
