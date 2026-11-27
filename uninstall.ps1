$InstallDir = Join-Path $HOME '.antigravity-quota-hud'
$StartupLnk = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup\Antigravity-Quota-HUD.lnk"
Remove-Item $StartupLnk -Force -ErrorAction SilentlyContinue
$pidFile = Join-Path $InstallDir 'daemon.pid'
if (Test-Path $pidFile) {
  $oldPid = Get-Content $pidFile -ErrorAction SilentlyContinue
  if ($oldPid) { Stop-Process -Id ([int]$oldPid) -Force -ErrorAction SilentlyContinue }
}
Write-Host '제거 완료! (Antigravity 재시작 시 UI에서 완전히 사라집니다)'
