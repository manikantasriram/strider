# The optional key must be an unused Dodo TEST-mode licence dedicated to this check.
# No key is logged. No requests are sent to a live merchant or checkout endpoint.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
function Invoke-License([string]$operation, [hashtable]$payload) {
    $body = $payload | ConvertTo-Json -Compress
    try {
        $response = Invoke-WebRequest -UseBasicParsing -Uri "https://test.dodopayments.com/licenses/$operation" -Method Post -ContentType application/json -Body $body -TimeoutSec 15 -MaximumRedirection 0 -SkipHttpErrorCheck
    } catch {
        throw "Test-mode $operation endpoint unavailable."
    }
    $data = $null
    if ($response.Content) {
        try { $data = $response.Content | ConvertFrom-Json } catch { throw "Test-mode $operation returned unreadable data." }
    }
    return @{status=[int]$response.StatusCode;data=$data}
}
function Test-Instance([string]$id, [bool]$expected) {
    $answer = Invoke-License validate @{license_key=$key;license_key_instance_id=$id}
    if (!$expected -and $answer.status -in @(403,404)) { return }
    if ($answer.status -ne 200 -or $answer.data.valid -isnot [bool] -or $answer.data.valid -ne $expected) {
        throw "Unexpected instance validation result, status $($answer.status)."
    }
}
function Remove-Instance([string]$id) {
    $answer = Invoke-License deactivate @{license_key=$key;license_key_instance_id=$id}
    if ($answer.status -notin @(200,204)) { throw "Sandbox cleanup failed, HTTP $($answer.status). Check the test grant." }
}
$key = 'STRIDER-QA-INVALID-' + [guid]::NewGuid().ToString('N')
Test-Instance 'lki_nonexistent' $false
Write-Host 'PASS Dodo test service rejected an unknown licence.'
if (!$env:STRIDER_DODO_TEST_LICENSE -and !$env:STRIDER_DODO_TEST_PRODUCT) {
    Write-Host 'SKIP positive activation. No dedicated sandbox licence configured.'
    return
}
$key = $env:STRIDER_DODO_TEST_LICENSE
$product = $env:STRIDER_DODO_TEST_PRODUCT
if ($key -cnotmatch '^[a-zA-Z0-9_-]{8,128}$' -or $product -cnotmatch '^pdt_[a-zA-Z0-9]+$') { throw 'Supply a test licence and matching test product.' }
$activated = Invoke-License activate @{license_key=$key;name='Strider QA'}
$id = $activated.data.id
if ($activated.status -notin @(200,201) -or $id -cnotmatch '^lki_[A-Za-z0-9_]+$') { throw "Sandbox activation failed, HTTP $($activated.status)." }
try {
    if ($activated.data.product.product_id -cne $product) { throw 'Sandbox licence belongs to a different product.' }
    Test-Instance $id $true
    $second = Invoke-License activate @{license_key=$key;name='Strider QA second device'}
    if ($second.status -in @(200,201) -and $second.data.id -and $second.data.id -cne $id) { Remove-Instance $second.data.id }
    if ($second.status -ne 422) { throw "One-device limit not confirmed, HTTP $($second.status)." }
} finally { Remove-Instance $id }
Test-Instance $id $false
Write-Host 'PASS sandbox activation, product binding, one-device limit, deactivation and invalidation.'
