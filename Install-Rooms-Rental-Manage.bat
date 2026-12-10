@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul
cd /d "%~dp0"

set "APP_NAME=Rooms Rental Manage"
set "APP_URL=%~1"
if "%APP_URL%"=="" set "APP_URL=https://ais-pre-qrsq27ohw4tl54sjrgfmnx-868818927479.asia-east1.run.app"
set "INSTALL_DIR=%LOCALAPPDATA%\RoomsRentalManage"
set "ICON_FILE=%INSTALL_DIR%\rooms-rental-manage.ico"

echo ============================================================
echo   %APP_NAME% - Desktop ^& Taskbar Installer (Windows)
echo   URL: %APP_URL%
echo ============================================================
echo.

if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%" >nul 2>&1

if exist "%~dp0public\favicon.ico" (
  copy /Y "%~dp0public\favicon.ico" "%ICON_FILE%" >nul 2>&1
) else (
  echo Downloading Room Rental icon...
  powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "try { Invoke-WebRequest -Uri '%APP_URL%/favicon.ico' -OutFile '%ICON_FILE%' -UseBasicParsing } catch {}" >nul 2>&1
)

echo Creating Desktop, Start Menu, and Taskbar shortcuts...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$appName = '%APP_NAME%';" ^
  "$appUrl = '%APP_URL%';" ^
  "$ico = '%ICON_FILE%';" ^
  "$desktop = [Environment]::GetFolderPath('Desktop');" ^
  "$startMenu = Join-Path ([Environment]::GetFolderPath('Programs')) ($appName + '.lnk');" ^
  "$desktopLnk = Join-Path $desktop ($appName + '.lnk');" ^
  "$browser = @(" ^
  "  (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe')," ^
  "  (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe')," ^
  "  (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe')," ^
  "  (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe')," ^
  "  (Join-Path $env:LocalAppData 'Google\Chrome\Application\chrome.exe')" ^
  ") | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1;" ^
  "$wsh = New-Object -ComObject WScript.Shell;" ^
  "foreach ($lnkPath in @($desktopLnk, $startMenu)) {" ^
  "  $sc = $wsh.CreateShortcut($lnkPath);" ^
  "  if ($browser) {" ^
  "    $sc.TargetPath = $browser;" ^
  "    $sc.Arguments = '--app=' + $appUrl;" ^
  "  } else {" ^
  "    $sc.TargetPath = $appUrl;" ^
  "  }" ^
  "  $sc.Description = $appName;" ^
  "  if (Test-Path $ico) { $sc.IconLocation = $ico + ',0'; }" ^
  "  $sc.Save();" ^
  "}" ^
  "$pinnedDir = Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar';" ^
  "if (Test-Path $pinnedDir) {" ^
  "  try {" ^
  "    $shell = New-Object -ComObject Shell.Application;" ^
  "    $folder = $shell.Namespace((Split-Path $desktopLnk));" ^
  "    $item = $folder.ParseName((Split-Path $desktopLnk -Leaf));" ^
  "    foreach ($verb in $item.Verbs()) {" ^
  "      if ($verb.Name -match 'Taskbar|taskbar') { $verb.DoIt(); break; }" ^
  "    }" ^
  "  } catch {}" ^
  "}"

echo.
echo Launching %APP_NAME%...
set "BROWSER_EXE="
for %%B in (
  "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
  "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
) do (
  if not defined BROWSER_EXE if exist %%B set "BROWSER_EXE=%%~B"
)

if defined BROWSER_EXE (
  start "" "%BROWSER_EXE%" --app="%APP_URL%"
) else (
  start "" "%APP_URL%"
)

echo.
echo ============================================================
echo   Complete! "%APP_NAME%" installed on Desktop ^& Start Menu.
echo   Tip: Right-click the running icon on the Taskbar and select
echo   "Pin to taskbar" to keep it permanently on your Taskbar.
echo ============================================================
pause
