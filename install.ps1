$ErrorActionPreference = 'Stop'
$InstallDir = Join-Path $HOME '.antigravity-quota-hud'
$NodeExe = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $NodeExe) {
  throw 'Node.js (>= 22)가 필요합니다. https://nodejs.org 에서 설치 후 다시 실행하세요.'
}

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null

if ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot 'quota-hud.js'))) {
  Copy-Item (Join-Path $PSScriptRoot 'quota-hud.js'), (Join-Path $PSScriptRoot 'daemon.mjs'), (Join-Path $PSScriptRoot 'uninstall.ps1') -Destination $InstallDir -Force
} else {
  $BaseUrl = $env:AGY_QUOTA_HUD_REPO_RAW
  if (-not $BaseUrl) { $BaseUrl = 'https://raw.githubusercontent.com/J3rrystudio/antigravity-quota-hud/main' }
  Invoke-WebRequest "$BaseUrl/quota-hud.js" -OutFile (Join-Path $InstallDir 'quota-hud.js') -UseBasicParsing
  Invoke-WebRequest "$BaseUrl/daemon.mjs" -OutFile (Join-Path $InstallDir 'daemon.mjs') -UseBasicParsing
  Invoke-WebRequest "$BaseUrl/uninstall.ps1" -OutFile (Join-Path $InstallDir 'uninstall.ps1') -UseBasicParsing
}

# 바로가기(.lnk)에 --remote-debugging-port=0 추가
$Wsh = New-Object -ComObject WScript.Shell
$ShortcutDirs = @(
  [Environment]::GetFolderPath('Desktop'),
  "$env:APPDATA\Microsoft\Windows\Start Menu\Programs",
  "$env:APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar"
)
foreach ($dir in $ShortcutDirs) {
  if (-not (Test-Path $dir)) { continue }
  Get-ChildItem $dir -Filter '*.lnk' -Recurse -ErrorAction SilentlyContinue | ForEach-Object {
    $sc = $Wsh.CreateShortcut($_.FullName)
    if ($sc.TargetPath -match 'Antigravity\.exe$' -and $sc.Arguments -notmatch 'remote-debugging-port') {
      $sc.Arguments = ($sc.Arguments + ' --remote-debugging-port=0').Trim()
      $sc.Save()
    }
  }
}

# 시작프로그램 등록
$StartupLnk = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup\Antigravity-Quota-HUD.lnk"
$sc = $Wsh.CreateShortcut($StartupLnk)
$sc.TargetPath = $NodeExe
$sc.Arguments = "`"$(Join-Path $InstallDir 'daemon.mjs')`""
$sc.WindowStyle = 7
$sc.Save()

# 기존 데몬 종료 후 백그라운드 실행
$pidFile = Join-Path $InstallDir 'daemon.pid'
if (Test-Path $pidFile) {
  $oldPid = Get-Content $pidFile -ErrorAction SilentlyContinue
  if ($oldPid) { Stop-Process -Id ([int]$oldPid) -Force -ErrorAction SilentlyContinue }
}
Start-Process -FilePath $NodeExe -ArgumentList "`"$(Join-Path $InstallDir 'daemon.mjs')`"" -WindowStyle Hidden
Write-Host '설치 완료! Antigravity를 완전히 종료 후 다시 실행하면 적용됩니다.'
