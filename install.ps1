# ─────────────────────────────────────────────────────────────────────────────
#  MAESTRO  ·  Automatic Installer  ·  Windows
#
#  Run via: install.bat  (double-click)
#
#  What this does:
#    1. Asks for your xAI API key  → writes .env immediately
#    2. Installs Node.js  (if needed)
#    3. Installs npm dependencies
#    4. Installs Ollama  (local AI engine — runs on your computer)
#    5. Downloads the AI model  (~5.4 GB, one-time download)
# ─────────────────────────────────────────────────────────────────────────────

$ErrorActionPreference = 'Continue'
$Host.UI.RawUI.WindowTitle = 'MAESTRO Installer'

# ── Helpers ───────────────────────────────────────────────────────────────────
function Step  { param($n, $t) Write-Host; Write-Host "  ▶  Step $n  —  $t" -ForegroundColor Cyan }
function Ok    { param($t)    Write-Host "     ✓  $t" -ForegroundColor Green }
function Warn  { param($t)    Write-Host "     !  $t" -ForegroundColor Yellow }
function Info  { param($t)    Write-Host "     •  $t" }
function Hr    {              Write-Host "  ─────────────────────────────────────────────────────" }
function Fail  {
  param($t)
  Write-Host
  Write-Host "     ✗  ERROR: $t" -ForegroundColor Red
  Write-Host
  Write-Host "  Press Enter to exit." -ForegroundColor Yellow
  Read-Host | Out-Null
  exit 1
}

function Ask {
  param($Question, $Default = "")
  Write-Host "     ?  $Question" -ForegroundColor Yellow -NoNewline
  $ans = Read-Host " "
  if ([string]::IsNullOrWhiteSpace($ans)) { return $Default }
  return $ans.Trim()
}

# Refresh PATH from registry (needed after installs)
function Refresh-Path {
  $machinePath = [System.Environment]::GetEnvironmentVariable("Path", "Machine")
  $userPath    = [System.Environment]::GetEnvironmentVariable("Path", "User")
  $env:Path    = "$machinePath;$userPath"
}

# Download a file with progress
function Download {
  param($Url, $Dest, $Label)
  Info "Downloading $Label…"
  try {
    $wc = New-Object System.Net.WebClient
    $wc.DownloadFile($Url, $Dest)
    Ok "$Label downloaded"
  } catch {
    Fail "Could not download $Label. Check your internet connection and try again."
  }
}

# ── Script directory ──────────────────────────────────────────────────────────
$DIR = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $DIR

# ─────────────────────────────────────────────────────────────────────────────
#  BANNER
# ─────────────────────────────────────────────────────────────────────────────
Clear-Host
Write-Host
Write-Host "  ╔══════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "  ║     M A E S T R O  ·  Socratic Math Tutor           ║" -ForegroundColor Cyan
Write-Host "  ║     Quebec CST  ·  Secondary 3 & 4  ·  v6.3.0       ║" -ForegroundColor Cyan
Write-Host "  ╚══════════════════════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host
Write-Host "  Welcome! This installer sets up everything you need."
Write-Host "  Estimated time: 10–20 min  (most of that is the AI download)"
Write-Host
Write-Host "  What will be installed:"
Write-Host "    • Node.js            — runs the MAESTRO server"
Write-Host "    • Ollama             — runs AI locally on your computer  (~1.6 GB)"
Write-Host "    • AI model qwen3.5   — the brain  (~5.4 GB, one-time download)"
Write-Host "    • Your xAI API key   — optional cloud AI (faster responses)"
Write-Host
Write-Host "  ⚠  DISK SPACE WARNING" -ForegroundColor Yellow
Write-Host "     This installer will download approximately 7 GB total:" -ForegroundColor Yellow
Write-Host "       • Ollama runtime  ~1.6 GB" -ForegroundColor Yellow
Write-Host "       • AI model        ~5.4 GB  (stored permanently)" -ForegroundColor Yellow
Write-Host "     Make sure your drive has at least 8 GB of free space" -ForegroundColor Yellow
Write-Host "     before continuing.  The model download is skippable if" -ForegroundColor Yellow
Write-Host "     you plan to use xAI Grok (cloud) instead." -ForegroundColor Yellow
Write-Host
Read-Host "  Press Enter to begin or close this window to cancel"
Write-Host

# ─────────────────────────────────────────────────────────────────────────────
#  STEP 1 — xAI API Key  (collected first so the rest is fully automatic)
# ─────────────────────────────────────────────────────────────────────────────
Step "1 of 5" "xAI API Key  (required for cloud AI)"

$envPath = Join-Path $DIR ".env"

if (Test-Path $envPath) {
  Warn "A .env configuration file already exists."
  $reconfig = Ask "Re-enter your API key to overwrite it? [y/N]" "N"
  if ($reconfig -ne "y" -and $reconfig -ne "Y") {
    Ok "Keeping existing .env — skipping key setup"
    $skipEnv = $true
  }
}

if (-not $skipEnv) {
  Write-Host
  Write-Host "  MAESTRO uses two AI systems:" -ForegroundColor White
  Write-Host "    1.  xAI Grok  — cloud AI, smartest,  requires an API key  (recommended)" -ForegroundColor White
  Write-Host "    2.  Ollama    — local AI, free,       no internet needed after setup" -ForegroundColor White
  Write-Host
  Write-Host "  Get a free xAI API key in 2 minutes:" -ForegroundColor White
  Write-Host "    1. Open  https://console.x.ai  in your browser" -ForegroundColor Cyan
  Write-Host "    2. Sign in  →  click 'API Keys'  →  'Create API Key'"
  Write-Host "    3. Copy the key that starts with  xai-  and paste it below"
  Write-Host
  Warn "Characters won't appear as you type — that's normal (security)."
  Write-Host
  Write-Host "     ?  Paste your xAI API key (or press Enter to use Ollama only): " -ForegroundColor Yellow -NoNewline

  $secureKey = Read-Host -AsSecureString
  $bstr      = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
  $xaiKey    = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
  [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  Write-Host

  if ([string]::IsNullOrWhiteSpace($xaiKey) -or $xaiKey -notmatch '^xai-') {
    if (-not [string]::IsNullOrWhiteSpace($xaiKey)) {
      Warn "Key doesn't start with 'xai-' — saving anyway. Double-check it at console.x.ai"
    }
    $xaiKey          = if ([string]::IsNullOrWhiteSpace($xaiKey)) { "placeholder" } else { $xaiKey }
    $defaultProvider = "ollama"
    Ok "No valid xAI key — will use local Ollama AI for tutoring"
  } else {
    $defaultProvider = "xai"
    Ok "xAI API key saved  $(($xaiKey.Substring(0,[Math]::Min(12,$xaiKey.Length))) + '…')  — will use Grok for tutoring"
  }

  $timestamp  = Get-Date -Format "yyyy-MM-dd HH:mm"
  $envContent = @"
# ─────────────────────────────────────────
#  MAESTRO  ·  Configuration
#  Generated by installer on $timestamp
# ─────────────────────────────────────────

# ── xAI / Grok  (cloud AI)
#    Get your key at: https://console.x.ai
XAI_API_KEY=`$xaiKey
XAI_MODEL=grok-4-1-fast-reasoning
XAI_BASE_URL=https://api.x.ai/v1

# ── Ollama  (local AI — no internet needed)
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen3.5:9b

# ── Active AI provider: 'xai' or 'ollama'
#    You can switch this in the app's settings panel
DEFAULT_PROVIDER=`$defaultProvider

# ── Server port
PORT=3001
"@

  [System.IO.File]::WriteAllText($envPath, $envContent, [System.Text.UTF8Encoding]::new($false))
  Ok ".env written — configuration saved"
}

# ─────────────────────────────────────────────────────────────────────────────
#  STEP 2 — Node.js
# ─────────────────────────────────────────────────────────────────────────────
Step "2 of 5" "Node.js"

$nodeOk = $false
try {
  $nodeVer = (node --version 2>&1).TrimStart('v')
  $nodeMajor = [int]($nodeVer.Split('.')[0])
  if ($nodeMajor -ge 18) {
    Ok "Node.js v$nodeVer is already installed"
    $nodeOk = $true
  } else {
    Warn "Node.js v$nodeVer is too old (need v18+). Installing a newer version…"
  }
} catch { }

if (-not $nodeOk) {
  # Try winget first (available on Windows 10+)
  $wingetOk = $false
  try {
    $wgVersion = winget --version 2>&1
    if ($LASTEXITCODE -eq 0) {
      Info "Installing Node.js LTS via winget…"
      winget install --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements --silent -e 2>&1 | Out-Null
      Refresh-Path
      $nodeVer = (node --version 2>&1).TrimStart('v')
      Ok "Node.js v$nodeVer installed"
      $wingetOk = $true
    }
  } catch { }

  if (-not $wingetOk) {
    # Direct MSI download
    $msiUrl  = "https://nodejs.org/dist/lts/win-x64/node-v20.11.1-x64.msi"
    $msiPath = "$env:TEMP\nodejs_setup.msi"
    Download $msiUrl $msiPath "Node.js installer"
    Info "Installing Node.js (a window may appear — click Next, then Install)…"
    Start-Process msiexec.exe -ArgumentList "/i `"$msiPath`" /qb REBOOT=ReallySuppress" -Wait
    Remove-Item $msiPath -ErrorAction SilentlyContinue
    Refresh-Path
  }

  try {
    $nodeVer = (node --version 2>&1).TrimStart('v')
    $nodeMajor = [int]($nodeVer.Split('.')[0])
    if ($nodeMajor -ge 18) { Ok "Node.js v$nodeVer installed" }
    else { Fail "Node.js installation succeeded but version is still too old. Restart the installer." }
  } catch {
    Fail "Node.js installation failed. Please install it manually from https://nodejs.org then run this again."
  }
}

# ─────────────────────────────────────────────────────────────────────────────
#  STEP 2 — npm dependencies
# ─────────────────────────────────────────────────────────────────────────────
Step "3 of 5" "Project dependencies"
Info "Running npm install…"
npm install --silent
if ($LASTEXITCODE -eq 0) { Ok "All dependencies installed" }
else { Fail "npm install failed. Make sure Node.js is working and try again." }

# ─────────────────────────────────────────────────────────────────────────────
#  STEP 3 — Ollama
# ─────────────────────────────────────────────────────────────────────────────
Step "4 of 5" "Ollama  (local AI engine)"

$ollamaOk = $false
try {
  $ollamaVer = (ollama --version 2>&1)
  if ($LASTEXITCODE -eq 0) { Ok "Ollama is already installed"; $ollamaOk = $true }
} catch { }

if (-not $ollamaOk) {
  # Try winget first
  try {
    $wgVersion = winget --version 2>&1
    if ($LASTEXITCODE -eq 0) {
      Info "Installing Ollama via winget…"
      winget install --id Ollama.Ollama --accept-source-agreements --accept-package-agreements --silent -e 2>&1 | Out-Null
      Refresh-Path
      $ollamaOk = $true
      Ok "Ollama installed"
    }
  } catch { }

  if (-not $ollamaOk) {
    $ollamaInstaller = "$env:TEMP\OllamaSetup.exe"
    Download "https://ollama.com/download/OllamaSetup.exe" $ollamaInstaller "Ollama setup"
    Info "Installing Ollama (click through the prompts if any appear)…"
    Start-Process $ollamaInstaller -ArgumentList "/S" -Wait
    Remove-Item $ollamaInstaller -ErrorAction SilentlyContinue
    Refresh-Path
    Ok "Ollama installed"
  }
}

# Start Ollama service
$ollamaRunning = $false
try {
  $resp = Invoke-RestMethod "http://localhost:11434/api/version" -TimeoutSec 3
  Ok "Ollama service is running"
  $ollamaRunning = $true
} catch { }

if (-not $ollamaRunning) {
  Info "Starting Ollama service…"
  Start-Process "ollama" -ArgumentList "serve" -WindowStyle Hidden
  Start-Sleep 5
  try {
    Invoke-RestMethod "http://localhost:11434/api/version" -TimeoutSec 3 | Out-Null
    Ok "Ollama service started"
    $ollamaRunning = $true
  } catch {
    Warn "Ollama service didn't respond yet. It may still be starting."
    Warn "If the model download fails below, try restarting this installer."
  }
}

# ─────────────────────────────────────────────────────────────────────────────
#  STEP 4 — AI Model
# ─────────────────────────────────────────────────────────────────────────────
Step "5 of 5" "AI Model download"

$OLLAMA_MODEL = "qwen3.5:9b"
$modelExists = $false

try {
  $showOut = ollama show $OLLAMA_MODEL 2>&1
  if ($LASTEXITCODE -eq 0) { $modelExists = $true }
} catch { }

if ($modelExists) {
  Ok "Model '$OLLAMA_MODEL' is already on your computer"
} else {
  Write-Host
  Write-Host
  Write-Host "  ⚠  DISK SPACE REQUIRED FOR MODEL DOWNLOAD" -ForegroundColor Yellow
  Write-Host "  ──────────────────────────────────────────" -ForegroundColor Yellow
  Write-Host "  Model :  qwen3.5:9b" -ForegroundColor White
  Write-Host "  Size  :  approximately 5.4 GB" -ForegroundColor White
  Write-Host "  Time  :  10–30 minutes (depends on your internet speed)" -ForegroundColor White
  Write-Host "  Stored:  permanently in Ollama's model cache" -ForegroundColor White
  Write-Host
  Warn "You need at least 6 GB of free disk space before downloading."
  Warn "If you plan to use xAI Grok (cloud) only, choose N below — you"
  Warn "can always download the model later with:  ollama pull $OLLAMA_MODEL"
  Write-Host

  # Show available free space on the system drive
  try {
    $drive = (Get-Item $env:SystemDrive) | Get-PSDrive -ErrorAction SilentlyContinue
    if (-not $drive) { $drive = Get-PSDrive C -ErrorAction SilentlyContinue }
    if ($drive) {
      $freeGB = [math]::Round($drive.Free / 1GB, 1)
      if ($freeGB -lt 6) {
        Warn "Available space on $($env:SystemDrive): ${freeGB} GB — this may not be enough!"
      } else {
        Info "Available space on $($env:SystemDrive): ${freeGB} GB — OK"
      }
    }
  } catch { }
  Write-Host

  Warn "Make sure you have a stable internet connection."
  Write-Host
  $dl = Ask "Download now? [Y/n]" "Y"
  if ($dl -ne "n" -and $dl -ne "N") {
    Write-Host
    Info "Starting download. A progress bar will appear below…"
    Write-Host
    ollama pull $OLLAMA_MODEL
    if ($LASTEXITCODE -eq 0) {
      Write-Host
      Ok "Model downloaded and ready"
    } else {
      Write-Host
      Warn "Model download failed. Common causes:"
      Warn "  • Ollama service isn't running yet (try restarting + waiting 30 sec)"
      Warn "  • No internet connection"
      Warn "  • Disk is full"
      Warn "You can download it later by running in a terminal:  ollama pull $OLLAMA_MODEL"
    }
  } else {
    Warn "Skipped. To download later, open a terminal and run:  ollama pull $OLLAMA_MODEL"
    Warn "Until then, MAESTRO needs your xAI API key to work."
  }
}

# ─────────────────────────────────────────────────────────────────────────────
#  DONE
# ─────────────────────────────────────────────────────────────────────────────
Write-Host
Write-Host "  ╔══════════════════════════════════════════════════════╗" -ForegroundColor Green
Write-Host "  ║   ✓  MAESTRO is installed and ready to use!         ║" -ForegroundColor Green
Write-Host "  ╚══════════════════════════════════════════════════════╝" -ForegroundColor Green
Write-Host
Write-Host "  To start MAESTRO anytime, double-click:  " -NoNewline
Write-Host "start.bat" -ForegroundColor Cyan
Write-Host

$startNow = Ask "Start MAESTRO now? [Y/n]" "Y"
if ($startNow -ne "n" -and $startNow -ne "N") {
  Write-Host
  & "$DIR\start.ps1"
}
