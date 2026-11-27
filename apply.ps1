$ErrorActionPreference = 'Stop'
$Action = $args[0]
if ($Action -notin @('apply','restore')) { throw 'usage: apply.ps1 apply|restore' }

function Get-InstallDir {
  if ($env:ANTIGRAVITY_INSTALL_DIR -and (Test-Path -LiteralPath $env:ANTIGRAVITY_INSTALL_DIR)) {
    return (Resolve-Path -LiteralPath $env:ANTIGRAVITY_INSTALL_DIR).Path
  }
  foreach ($name in @('antigravity','Antigravity')) {
    $p = Join-Path $env:LOCALAPPDATA ("Programs\" + $name)
    if (Test-Path -LiteralPath (Join-Path $p 'Antigravity.exe')) { return $p }
  }
  throw 'Antigravity install not found. Set ANTIGRAVITY_INSTALL_DIR to the folder that contains Antigravity.exe.'
}

function Stop-Antigravity {
  $mains = Get-CimInstance Win32_Process | Where-Object {
    $_.Name -eq 'Antigravity.exe' -and ($_.CommandLine -eq $null -or $_.CommandLine -notmatch '--type=')
  }
  foreach ($p in $mains) {
    try { (Get-Process -Id $p.ProcessId -ErrorAction Stop).CloseMainWindow() | Out-Null } catch {}
  }
  $deadline = (Get-Date).AddSeconds(15)
  do {
    Start-Sleep -Milliseconds 400
    if (-not (Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue)) { break }
  } while ((Get-Date) -lt $deadline)
  Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'language_server.exe' } | ForEach-Object {
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
  }
  Start-Sleep -Milliseconds 500
}

function Rename-CodeCache {
  $cc = Join-Path $env:APPDATA 'Antigravity\Code Cache'
  if (Test-Path -LiteralPath $cc) {
    $name = 'Code Cache.bak-usagehud-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
    Rename-Item -LiteralPath $cc -NewName $name
    Write-Output ('renamed Code Cache -> ' + $name)
  }
}

function Get-Node {
  $install = Get-InstallDir
  $agy = Join-Path $install 'Antigravity.exe'
  if (Test-Path -LiteralPath $agy) { return @{ Kind = 'electron'; Path = $agy } }
  $sys = Get-Command node -ErrorAction SilentlyContinue
  if ($sys) { return @{ Kind = 'node'; Path = $sys.Source } }
  $pf = Join-Path ${env:ProgramFiles} 'nodejs\node.exe'
  if (Test-Path -LiteralPath $pf) { return @{ Kind = 'node'; Path = $pf } }
  throw 'Node.js not found and Antigravity.exe is missing. Install Antigravity first.'
}

function Invoke-Repatch([string]$InAsar, [string]$OutAsar) {
  $here = $PSScriptRoot
  $runner = Get-Node
  $script = Join-Path $here 'repatch.js'
  if ($runner.Kind -eq 'electron') {
    $prev = $env:ELECTRON_RUN_AS_NODE
    $env:ELECTRON_RUN_AS_NODE = '1'
    try {
      & $runner.Path $script $InAsar $OutAsar
      if ($LASTEXITCODE -ne 0) { throw 'repatch failed' }
    } finally {
      if ($null -eq $prev) { Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue } else { $env:ELECTRON_RUN_AS_NODE = $prev }
    }
  } else {
    & $runner.Path $script $InAsar $OutAsar
    if ($LASTEXITCODE -ne 0) { throw 'repatch failed' }
  }
}

function Get-RestoreBak([string]$Resources) {
  $pointer = Join-Path $Resources 'app.asar.usagehud.bak'
  if (Test-Path -LiteralPath $pointer) { return $pointer }
  $official = Get-ChildItem -LiteralPath $Resources -Filter 'app.asar.official-*.bak' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending
  if ($official) { return $official[0].FullName }
  $plain = Join-Path $Resources 'app.asar.bak'
  if (Test-Path -LiteralPath $plain) { return $plain }
  return $null
}

$install = Get-InstallDir
$resources = Join-Path $install 'resources'
$asar = Join-Path $resources 'app.asar'
Write-Output ('install=' + $install)

Stop-Antigravity

if ($Action -eq 'restore') {
  $bak = Get-RestoreBak $resources
  if (-not $bak) { throw 'backup not found next to app.asar' }
  Copy-Item -LiteralPath $bak -Destination $asar -Force
  Rename-CodeCache
  Write-Output ('restored from ' + $bak)
  exit 0
}

if (-not (Test-Path -LiteralPath $asar)) { throw 'app.asar not found in resources' }
$tmpIn = Join-Path $env:TEMP 'agy-quota-hud-in.asar'
$tmpOut = Join-Path $env:TEMP 'agy-quota-hud-out.asar'
Copy-Item -LiteralPath $asar -Destination $tmpIn -Force

# Backup official asar before replacing, versioned, never overwrite an existing bak
$ver = 'unknown'
try {
  $verFile = Join-Path $install 'version'
  # product version is inside asar package.json; repatch prints it. Use file version as fallback later.
} catch {}
$pointer = Join-Path $resources 'app.asar.usagehud.bak'
# If current asar is not yet hooked, keep a restore copy
$here = $PSScriptRoot
# peek marker via repatch already/apply: backup first if pointer missing or current looks official
$needBak = -not (Test-Path -LiteralPath $pointer)
Invoke-Repatch $tmpIn $tmpOut

# After a successful pack, if this was a first patch of this official file, save bak
# We saved tmpIn (pre-patch copy). If output is different, tmpIn is the official snapshot.
$inHash = (Get-FileHash -LiteralPath $tmpIn -Algorithm SHA256).Hash
$outHash = (Get-FileHash -LiteralPath $tmpOut -Algorithm SHA256).Hash
if ($inHash -ne $outHash) {
  if (-not (Test-Path -LiteralPath $pointer)) {
    Copy-Item -LiteralPath $tmpIn -Destination $pointer
  }
  # also keep a version-named bak if we can read version from exe
  $exe = Join-Path $install 'Antigravity.exe'
  $verName = 'unknown'
  if (Test-Path -LiteralPath $exe) {
    $verName = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($exe).FileVersion
    if (-not $verName) { $verName = 'unknown' }
  }
  $safeVer = ($verName -replace '[^\d\.]', '')
  if (-not $safeVer) { $safeVer = 'unknown' }
  $named = Join-Path $resources ("app.asar.official-" + $safeVer + ".bak")
  if (-not (Test-Path -LiteralPath $named)) {
    Copy-Item -LiteralPath $tmpIn -Destination $named
  }
}

Copy-Item -LiteralPath $tmpOut -Destination $asar -Force
Rename-CodeCache
Write-Output 'patched app.asar'
