param(
    [Parameter(Mandatory = $true)]
    [string]$Path,
    [switch]$RequireSignature
)

$ErrorActionPreference = "Stop"
$certificate = $env:WINDOWS_SIGNING_PFX_BASE64
$password = $env:WINDOWS_SIGNING_PFX_PASSWORD

if ([string]::IsNullOrWhiteSpace($certificate) -or [string]::IsNullOrWhiteSpace($password)) {
    if ($RequireSignature) {
        throw "A tagged Windows release requires WINDOWS_SIGNING_PFX_BASE64 and WINDOWS_SIGNING_PFX_PASSWORD."
    }
    Write-Host "AUTHENTICODE: SKIPPED (manual test build; signing secrets are not configured)"
    exit 0
}

$signTool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\signtool.exe" |
    Sort-Object FullName -Descending |
    Select-Object -First 1
if (-not $signTool) {
    throw "signtool.exe was not found in the Windows SDK."
}

$certificatePath = Join-Path $env:RUNNER_TEMP "maestro-signing.pfx"
try {
    [IO.File]::WriteAllBytes($certificatePath, [Convert]::FromBase64String($certificate))
    & $signTool.FullName sign /fd SHA256 /td SHA256 /tr http://timestamp.digicert.com /f $certificatePath /p $password $Path
    if ($LASTEXITCODE -ne 0) { throw "signtool sign failed with exit code $LASTEXITCODE" }
    & $signTool.FullName verify /pa /v $Path
    if ($LASTEXITCODE -ne 0) { throw "signtool verify failed with exit code $LASTEXITCODE" }
    Write-Host "AUTHENTICODE: GREEN ($Path)"
}
finally {
    Remove-Item $certificatePath -Force -ErrorAction SilentlyContinue
}
