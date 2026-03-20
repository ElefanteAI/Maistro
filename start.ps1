# ─────────────────────────────────────────────────────────────────────────────
#  MAESTRO  ·  Launcher  ·  Windows
#
#  Run via: start.bat  (double-click)
# ─────────────────────────────────────────────────────────────────────────────

$ErrorActionPreference = 'Continue'
$Host.UI.RawUI.WindowTitle = 'MAESTRO — Math Tutor'

$DIR = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $DIR

function Ok   { param($t) Write-Host "  ✓  $t" -ForegroundColor Green }
function Info { param($t) Write-Host "  •  $t" }
function Warn { param($t) Write-Host "  !  $t" -ForegroundColor Yellow }

# ─────────────────────────────────────────────────────────────────────────────
#  Banner
# ─────────────────────────────────────────────────────────────────────────────
Clear-Host
Write-Host
Write-Host "  MAESTRO  ·  Socratic Math Tutor  ·  v6.3.0" -ForegroundColor Cyan
Write-Host

# ─────────────────────────────────────────────────────────────────────────────
#  Pre-flight checks
# ─────────────────────────────────────────────────────────────────────────────
$envPath = Join-Path $DIR ".env"
if (-not (Test-Path $envPath)) {
  Warn "Setup hasn't been run yet."
  $run = Read-Host "     Run the installer now? [Y/n]"
  if ($run -ne "n" -and $run -ne "N") {
    & "$DIR\install.bat"
  } else {
    Write-Host "  Please double-click install.bat first." -ForegroundColor Yellow
  }
  exit
}

try { node --version 2>&1 | Out-Null }
catch { Warn "Node.js not found. Please run install.bat first."; Read-Host; exit }

# Read config
$port = 3001
$envLines = Get-Content $envPath -ErrorAction SilentlyContinue
foreach ($line in $envLines) {
  if ($line -match '^PORT=(\d+)') { $port = [int]$Matches[1] }
}

# ─────────────────────────────────────────────────────────────────────────────
#  Start Ollama  (if installed)
# ─────────────────────────────────────────────────────────────────────────────
$ollamaRunning = $false
try {
  Invoke-RestMethod "http://localhost:11434/api/version" -TimeoutSec 2 | Out-Null
  Ok "Ollama service is running"
  $ollamaRunning = $true
} catch { }

if (-not $ollamaRunning -and (Get-Command ollama -ErrorAction SilentlyContinue)) {
  Info "Starting Ollama service…"
  Start-Process "ollama" -ArgumentList "serve" -WindowStyle Hidden
  Start-Sleep 4
  try {
    Invoke-RestMethod "http://localhost:11434/api/version" -TimeoutSec 2 | Out-Null
    Ok "Ollama service started"
  } catch {
    Warn "Ollama didn't respond yet — it may still be starting up. This is usually fine."
  }
}

# ─────────────────────────────────────────────────────────────────────────────
#  Stop any previous MAESTRO server
# ─────────────────────────────────────────────────────────────────────────────
$existing = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($existing) {
  $pid = $existing.OwningProcess | Select-Object -First 1
  if ($pid) {
    Info "Stopping previous server (PID $pid) on port $port…"
    Stop-Process -Id $pid -Force -ErrorAction SilentlyContinue
    Start-Sleep 1
  }
}

# ─────────────────────────────────────────────────────────────────────────────
#  Start MAESTRO
# ─────────────────────────────────────────────────────────────────────────────
Info "Starting MAESTRO server…"
$serverProcess = Start-Process node -ArgumentList "server.js" `
  -WorkingDirectory $DIR -PassThru -WindowStyle Hidden

# Wait for server to be ready, then open browser
$ready = $false
for ($i = 0; $i -lt 15; $i++) {
  Start-Sleep 1
  try {
    Invoke-RestMethod "http://localhost:$port/api/health" -TimeoutSec 2 | Out-Null
    $ready = $true
    break
  } catch { }
}

if ($ready) {
  Start-Process "http://localhost:$port"
  Write-Host
  Ok "MAESTRO is running at http://localhost:$port"
  Write-Host
  Write-Host "  Your browser should open automatically." -ForegroundColor White
  Write-Host "  Keep this window open while using MAESTRO." -ForegroundColor Yellow
  Write-Host "  Close this window to stop the server." -ForegroundColor Yellow
} else {
  Warn "Server took too long to start. Try opening http://localhost:$port manually."
  Write-Host "  If MAESTRO doesn't load, check that no firewall is blocking port $port." -ForegroundColor White
}

Write-Host
Write-Host "  ─────────────────────────────────────────────────────"
Write-Host

# Keep window open and wait for server to exit
$serverProcess.WaitForExit()
