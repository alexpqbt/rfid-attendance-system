#Requires -Version 5.1
# Builds and runs firmware host tests (src/core + test/firmware) with g++.
# ArduinoJson is taken from the Arduino user dir: $env:ARDUINO_USER_DIR or D:\Arduino\user.

$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location -LiteralPath $root

if (-not (Get-Command g++ -ErrorAction SilentlyContinue)) {
    Write-Host 'g++ not found on PATH. Install: winget install BrechtSanders.WinLibs.POSIX.UCRT, then reopen the terminal.' -ForegroundColor Red
    exit 1
}

$arduinoUser = if ($env:ARDUINO_USER_DIR) { $env:ARDUINO_USER_DIR } else { 'D:\Arduino\user' }
$arduinoJson = Join-Path $arduinoUser 'libraries\ArduinoJson\src'
if (-not (Test-Path -LiteralPath (Join-Path $arduinoJson 'ArduinoJson.h'))) {
    Write-Host "ArduinoJson not found at $arduinoJson. Install: arduino-cli lib install ArduinoJson (or set ARDUINO_USER_DIR)." -ForegroundColor Red
    exit 1
}

New-Item -ItemType Directory -Force 'build' | Out-Null
$exe = Join-Path 'build' 'fw_tests.exe'

$sources = @(Get-ChildItem 'test\firmware\*.cpp') + @(Get-ChildItem 'src\core\*.cpp') | ForEach-Object { $_.FullName }

$buildDir = (Resolve-Path 'build').Path
$gxx = (Get-Command g++).Source

# MinGW collect2 passes unquoted paths to ld, so a toolchain or temp dir path containing a space
# (e.g. a user profile "C:\Users\First Last") breaks linking. Use a space-free junction and temp dir.
if ($gxx -match ' ') {
    if ($buildDir -match ' ') {
        Write-Host "Project path contains a space ($buildDir); cannot work around g++ path issue." -ForegroundColor Red
        exit 1
    }
    $mingwRoot = Split-Path (Split-Path $gxx)
    $link = Join-Path $buildDir 'mingw64'
    if (-not (Test-Path -LiteralPath $link)) {
        New-Item -ItemType Junction -Path $link -Target $mingwRoot | Out-Null
    }
    $gxx = Join-Path $link 'bin\g++.exe'
    $env:GCC_EXEC_PREFIX = ((Join-Path $link 'lib\gcc') -replace '\\', '/') + '/'
    $env:TMP = $buildDir
    $env:TEMP = $buildDir
}

& $gxx -std=c++17 -Wall -Wextra -Werror -static -I src -I $arduinoJson @sources -o $exe
if ($LASTEXITCODE -ne 0) {
    Write-Host 'Build failed.' -ForegroundColor Red
    exit $LASTEXITCODE
}

& $exe
exit $LASTEXITCODE
