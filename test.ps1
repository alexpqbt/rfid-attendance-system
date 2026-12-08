#Requires -Version 5.1
# Runs firmware host tests, dashboard Vitest tests and Supabase pgTAP tests.
# Exit code is non-zero if any suite fails.

$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath $PSScriptRoot

$results = [ordered]@{}

function Invoke-Suite {
    param([string]$Name, [scriptblock]$Body)
    Write-Host "`n=== $Name ===" -ForegroundColor Cyan
    $global:LASTEXITCODE = 0
    try {
        & $Body
        if ($LASTEXITCODE -ne 0) { $script:results[$Name] = 'FAIL' } else { $script:results[$Name] = 'PASS' }
    } catch {
        Write-Host $_ -ForegroundColor Red
        $script:results[$Name] = 'FAIL'
    }
}

# 1. Firmware host tests
Invoke-Suite 'firmware' {
    $runner = Join-Path $PSScriptRoot 'test\firmware\run.ps1'
    if (-not (Test-Path -LiteralPath $runner)) { throw "Missing $runner" }
    & powershell -NoProfile -ExecutionPolicy Bypass -File $runner
}

# 2. Dashboard tests
Invoke-Suite 'dashboard' {
    if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'dashboard\package.json'))) { throw 'Missing dashboard\package.json' }
    if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) { throw 'pnpm not found on PATH' }
    pnpm --dir dashboard test
}

# 3. Database tests (skipped if Docker or the local Supabase stack is unavailable)
$skipReason = $null
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    $skipReason = 'docker not found on PATH'
} else {
    docker info *> $null
    if ($LASTEXITCODE -ne 0) {
        $skipReason = 'Docker daemon not running'
    } else {
        pnpm dlx supabase status *> $null
        if ($LASTEXITCODE -ne 0) { $skipReason = 'local Supabase stack not running (pnpm dlx supabase start)' }
    }
}

if ($skipReason) {
    Write-Host "`n=== database ===" -ForegroundColor Cyan
    Write-Host "SKIPPED: $skipReason" -ForegroundColor Yellow
    $results['database'] = 'SKIP'
} else {
    Invoke-Suite 'database' { pnpm dlx supabase test db }
}

Write-Host "`n=== Summary ===" -ForegroundColor Cyan
foreach ($k in $results.Keys) {
    $color = switch ($results[$k]) { 'PASS' { 'Green' } 'SKIP' { 'Yellow' } default { 'Red' } }
    Write-Host ("{0,-10} {1}" -f $k, $results[$k]) -ForegroundColor $color
}

if ($results.Values -contains 'FAIL') { exit 1 }
exit 0
