@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
echo 사용량 HUD 패치를 해제하고 원본 app.asar로 되돌립니다.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0apply.ps1" restore
if errorlevel 1 (
  echo 복구에 실패했습니다.
  pause
  exit /b 1
)
echo 원본으로 되돌렸습니다. Antigravity를 다시 실행합니다.
if exist "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Antigravity.lnk" (
  start "" "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Antigravity.lnk"
) else if defined ANTIGRAVITY_INSTALL_DIR if exist "%ANTIGRAVITY_INSTALL_DIR%\Antigravity.exe" (
  start "" "%ANTIGRAVITY_INSTALL_DIR%\Antigravity.exe"
) else if exist "%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe" (
  start "" "%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe"
)
exit /b 0
