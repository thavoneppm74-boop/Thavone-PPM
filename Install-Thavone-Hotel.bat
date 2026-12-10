@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul
cd /d "%~dp0"

set "APP_NAME=Thavone Grand Hotel"
set "APP_URL=https://reverberant-footing-lbpf3.web.app"
set "PROJECT_ID=reverberant-footing-lbpf3"

echo ============================================================
echo   %APP_NAME% - Auto Installer ^& Firebase Hosting Deploy
echo   URL: %APP_URL%
echo ============================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js is not installed on this computer.
  echo Please install Node.js LTS from https://nodejs.org and run this file again.
  echo.
  pause
  exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
  echo [ERROR] npm was not found in PATH.
  echo Please reinstall Node.js LTS from https://nodejs.org and run this file again.
  echo.
  pause
  exit /b 1
)

echo [1/4] Installing dependencies (npm install)...
call npm install
if errorlevel 1 (
  echo [ERROR] npm install failed. Check your internet connection and try again.
  pause
  exit /b 1
)
echo.

echo [2/4] Building web app for production (npm run build)...
call npm run build
if errorlevel 1 (
  echo [ERROR] npm run build failed.
  pause
  exit /b 1
)
echo.

echo [3/4] Logging into Firebase (Browser will open - please sign in with Google)...
call npx --yes firebase-tools login
if errorlevel 1 (
  echo [ERROR] Firebase login failed or was cancelled.
  pause
  exit /b 1
)
echo.

echo [4/4] Deploying to Firebase Hosting (%PROJECT_ID%)...
call npx --yes firebase-tools deploy --only hosting --project %PROJECT_ID%
if errorlevel 1 (
  echo [ERROR] Firebase Hosting deploy failed.
  echo Please verify your Google account has Firebase Editor/Owner permission on %PROJECT_ID%.
  pause
  exit /b 1
)
echo.

echo Creating Desktop Shortcut "%APP_NAME%"...
set "ICON_DIR=%LOCALAPPDATA%\ThavoneGrandHotel"
if not exist "%ICON_DIR%" mkdir "%ICON_DIR%" >nul 2>&1
if exist "%~dp0public\favicon.ico" copy /Y "%~dp0public\favicon.ico" "%ICON_DIR%\thavone.ico" >nul 2>&1

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$desktop = [Environment]::GetFolderPath('Desktop');" ^
  "$urlFile = Join-Path $desktop 'Thavone Grand Hotel.url';" ^
  "$ico = '%ICON_DIR%\thavone.ico';" ^
  "$lines = @('[InternetShortcut]', 'URL=%APP_URL%');" ^
  "if (Test-Path $ico) { $lines += ('IconFile=' + $ico); $lines += 'IconIndex=0'; }" ^
  "Set-Content -Path $urlFile -Value $lines -Encoding UTF8;"

echo Opening %APP_URL% in your browser...
start "" "%APP_URL%"

echo.
echo ============================================================
echo   Complete! Desktop icon "Thavone Grand Hotel" created.
echo   You can double-click the Desktop icon anytime to open the app,
echo   or click "Install App" inside Chrome/Edge for standalone mode.
echo ============================================================
pause
