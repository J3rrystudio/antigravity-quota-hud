@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
echo Antigravity Quota HUD를 적용합니다. 실행 중인 Antigravity는 종료됩니다.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0apply.ps1" apply
if errorlevel 1 (
  echo 적용에 실패했습니다.
  pause
  exit /b 1
)
echo 완료. Antigravity를 다시 실행합니다.
if exist "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Antigravity.lnk" (
  start "" "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Antigravity.lnk"
) else if defined ANTIGRAVITY_INSTALL_DIR if exist "%ANTIGRAVITY_INSTALL_DIR%\Antigravity.exe" (
  start "" "%ANTIGRAVITY_INSTALL_DIR%\Antigravity.exe"
) else if exist "%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe" (
  start "" "%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe"
)
exit /b 0
