#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

APP_NAME="Thavone Grand Hotel"
APP_URL="https://reverberant-footing-lbpf3.web.app"
PROJECT_ID="reverberant-footing-lbpf3"

echo "============================================================"
echo "  $APP_NAME - Auto Installer & Firebase Hosting Deploy"
echo "  URL: $APP_URL"
echo "============================================================"
echo ""

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "[ERROR] Node.js / npm is not installed."
  echo "Please install Node.js LTS from https://nodejs.org and run this file again."
  read -r -p "Press Enter to exit..."
  exit 1
fi

echo "[1/4] Installing dependencies (npm install)..."
npm install
echo ""

echo "[2/4] Building web app for production (npm run build)..."
npm run build
echo ""

echo "[3/4] Logging into Firebase (Browser will open - please sign in with Google)..."
npx --yes firebase-tools login
echo ""

echo "[4/4] Deploying to Firebase Hosting ($PROJECT_ID)..."
npx --yes firebase-tools deploy --only hosting --project "$PROJECT_ID"
echo ""

SHORTCUT_PATH="$HOME/Desktop/$APP_NAME.webloc"
cat > "$SHORTCUT_PATH" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>URL</key>
  <string>$APP_URL</string>
</dict>
</plist>
EOF

echo "Created Desktop shortcut: $SHORTCUT_PATH"
echo "Opening $APP_URL..."
open "$APP_URL"

echo ""
echo "============================================================"
echo "  Complete! Desktop icon '$APP_NAME' has been created."
echo "  Double-click it anytime to launch the online web app."
echo "============================================================"
read -r -p "Press Enter to close..."
