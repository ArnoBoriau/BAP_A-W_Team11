# What runs when "Agora (Windows).cmd" is opened: the Windows twin of app/Agora.
# Only the part that can't be done in Node.js: making sure Node.js is there.
# The rest (checking, installing, building, starting) is starter/starter.mjs,
# with a page in the browser that shows every step.
#
# Node.js comes from nodejs.org, the latest of version $NodeMajor, checked
# against its published checksum, into %LOCALAPPDATA%\Agora\node. No
# administrator, nothing installed system-wide.
#
# Windows PowerShell 5.1 (in every Windows 10 and 11) reads this file in the
# computer's own code page: keep it plain ASCII.

$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue' # downloads are many times slower with a progress bar
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$NodeMajor = 24
$StatusUrl = 'http://localhost:4170'

$Res = Split-Path -Parent $PSScriptRoot # ...\Agora.app\Contents\Resources
$Support = Join-Path $env:LOCALAPPDATA 'Agora'
New-Item -ItemType Directory -Force -Path (Join-Path $Support 'logs') | Out-Null
$LogFile = Join-Path $Support 'logs\launcher.log'

function Log([string]$line) { Add-Content -Path $LogFile -Value $line }
function Say([string]$line) { Write-Host $line; Log $line }
function Fail([string]$message) {
  Log "failed: $message"
  Add-Type -AssemblyName PresentationFramework
  [System.Windows.MessageBox]::Show($message, "Agora can't start", 'OK', 'Error') | Out-Null
  exit 1
}

Log "=== $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') opened from $Res"
$Host.UI.RawUI.WindowTitle = 'Agora'

# Already running: just show it.
$running = $false
try {
  Invoke-WebRequest "$StatusUrl/status" -UseBasicParsing -TimeoutSec 1 -ErrorAction Stop | Out-Null
  $running = $true
} catch {}
if ($running) {
  Start-Process $StatusUrl
  exit 0
}

# Node.js new enough for Vite: 20.19+ or 22.12+.
function Test-Node([string]$exe) {
  if (-not (Test-Path $exe)) { return $false }
  & $exe -e "const [a, b] = process.versions.node.split('.').map(Number); process.exit(a >= 23 || (a === 22 && b >= 12) || (a === 20 && b >= 19) ? 0 : 1)" 2>$null | Out-Null
  return $LASTEXITCODE -eq 0
}

$Node = Join-Path $Support 'node\node.exe'
if (-not (Test-Node $Node)) {
  $arch = 'x64'
  if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') { $arch = 'arm64' }
  Say 'First start: downloading Node.js (about 35 MB). A page opens in the browser when it is done.'
  $base = "https://nodejs.org/dist/latest-v$NodeMajor.x"
  try {
    $sums = (Invoke-WebRequest "$base/SHASUMS256.txt" -UseBasicParsing -TimeoutSec 30 -ErrorAction Stop).Content
  } catch {
    Fail 'Agora needs the internet the first time it starts, to download what it runs on. Connect to the internet and open Agora again.'
  }
  if ($sums -is [byte[]]) { $sums = [Text.Encoding]::ASCII.GetString($sums) }
  $file = $null
  $sum = $null
  foreach ($line in ($sums -split "`r?`n")) {
    if ($line -match "^([0-9a-f]{64})\s+(node-v[0-9.]+-win-$arch\.zip)$") {
      $sum = $Matches[1]
      $file = $Matches[2]
      break
    }
  }
  if (-not $file) { Fail "Couldn't find Node.js for this PC ($arch) on nodejs.org. Try again later." }

  $tmp = Join-Path $env:TEMP ('agora-' + [guid]::NewGuid())
  New-Item -ItemType Directory -Path $tmp | Out-Null
  $zip = Join-Path $tmp 'node.zip'
  Say "Downloading $file ..."
  try {
    Invoke-WebRequest "$base/$file" -OutFile $zip -UseBasicParsing -ErrorAction Stop
  } catch {
    Fail 'Downloading Node.js stopped halfway. Check the internet connection and open Agora again.'
  }
  if ((Get-FileHash -Path $zip -Algorithm SHA256).Hash -ne $sum) {
    Fail 'The Node.js download was damaged. Open Agora again to download it once more.'
  }
  Say 'Unpacking Node.js ...'
  # tar (in Windows since 10) is much faster than Expand-Archive.
  & (Join-Path $env:SystemRoot 'System32\tar.exe') -xf $zip -C $tmp 2>$null
  if ($LASTEXITCODE -ne 0) {
    try { Expand-Archive -Path $zip -DestinationPath $tmp -Force -ErrorAction Stop } catch { Fail "Couldn't unpack Node.js. Is the disk full?" }
  }
  $target = Join-Path $Support 'node'
  if (Test-Path $target) { Remove-Item -Recurse -Force $target }
  Move-Item -Path (Join-Path $tmp ($file -replace '\.zip$', '')) -Destination $target
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
  if (-not (Test-Node $Node)) { Fail "Node.js was downloaded but doesn't run on this PC." }
}

Log "node $(& $Node -v), handing over to the starter"
Say 'Starting Agora. A page opens in the browser.'
# Without a window of its own: the page in the browser is Agora's window, with
# Stop at the bottom. Arguments are quoted by hand (Start-Process doesn't).
$starter = Join-Path $Res 'starter\starter.mjs'
Start-Process -FilePath $Node -ArgumentList "`"$starter`" `"$Res`" `"$Support`"" -WindowStyle Hidden -WorkingDirectory $Support
