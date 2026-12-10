#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

APP_NAME="Rooms Rental Manage"
APP_URL="${1:-https://ais-pre-qrsq27ohw4tl54sjrgfmnx-868818927479.asia-east1.run.app}"
APP_BUNDLE="/Applications/${APP_NAME}.app"
DESKTOP_LINK="$HOME/Desktop/${APP_NAME}.app"
TMP_ICON_PNG="/tmp/rooms_rental_manage_icon.png"
ICONSET_DIR="/tmp/RoomsRentalManage.iconset"

echo "============================================================"
echo "  ${APP_NAME} - macOS App, Desktop & Dock Installer"
echo "  URL: ${APP_URL}"
echo "============================================================"
echo ""

mkdir -p "${APP_BUNDLE}/Contents/MacOS" "${APP_BUNDLE}/Contents/Resources"

if [ -f "./public/pwa-512x512.png" ]; then
  cp "./public/pwa-512x512.png" "${TMP_ICON_PNG}"
else
  curl -fsSL "${APP_URL}/pwa-512x512.png" -o "${TMP_ICON_PNG}" || true
fi

if [ -f "${TMP_ICON_PNG}" ] && command -v sips >/dev/null 2>&1 && command -v iconutil >/dev/null 2>&1; then
  rm -rf "${ICONSET_DIR}"
  mkdir -p "${ICONSET_DIR}"
  for sz in 16 32 128 256 512; do
    sips -z "$sz" "$sz" "${TMP_ICON_PNG}" --out "${ICONSET_DIR}/icon_${sz}x${sz}.png" >/dev/null 2>&1 || true
    double=$((sz * 2))
    if [ "$double" -le 512 ]; then
      sips -z "$double" "$double" "${TMP_ICON_PNG}" --out "${ICONSET_DIR}/icon_${sz}x${sz}@2x.png" >/dev/null 2>&1 || true
    fi
  done
  iconutil -c icns "${ICONSET_DIR}" -o "${APP_BUNDLE}/Contents/Resources/app.icns" >/dev/null 2>&1 || true
  rm -rf "${ICONSET_DIR}"
fi
rm -f "${TMP_ICON_PNG}"

cat > "${APP_BUNDLE}/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>${APP_NAME}</string>
  <key>CFBundleDisplayName</key>
  <string>${APP_NAME}</string>
  <key>CFBundleIdentifier</key>
  <string>com.roomsrental.manage</string>
  <key>CFBundleVersion</key>
  <string>1.0</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleExecutable</key>
  <string>launch</string>
  <key>CFBundleIconFile</key>
  <string>app</string>
</dict>
</plist>
EOF

cat > "${APP_BUNDLE}/Contents/MacOS/launch" <<EOF
#!/usr/bin/env bash
URL="${APP_URL}"
if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="\${URL}"
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  open -na "Microsoft Edge" --args --app="\${URL}"
else
  open "\${URL}"
fi
EOF
chmod +x "${APP_BUNDLE}/Contents/MacOS/launch"

ln -sfn "${APP_BUNDLE}" "${DESKTOP_LINK}"

echo "Created Application: ${APP_BUNDLE}"
echo "Created Desktop Icon: ${DESKTOP_LINK}"
echo "Launching ${APP_NAME}..."
open "${APP_BUNDLE}"

echo ""
echo "============================================================"
echo "  Complete! Drag '${APP_NAME}' from Desktop or Applications"
echo "  onto your Dock (Taskbar) for 1-click access anytime."
echo "============================================================"
read -r -p "Press Enter to close..."
