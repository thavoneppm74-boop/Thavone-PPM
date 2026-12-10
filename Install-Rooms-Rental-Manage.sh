#!/usr/bin/env bash
set -euo pipefail

APP_NAME="Rooms Rental Manage"
APP_URL="${1:-https://ais-pre-qrsq27ohw4tl54sjrgfmnx-868818927479.asia-east1.run.app}"
ICON_DIR="$HOME/.local/share/icons/hicolor/512x512/apps"
ICON_PATH="${ICON_DIR}/rooms-rental-manage.png"
DESKTOP_ENTRY="$HOME/.local/share/applications/rooms-rental-manage.desktop"
DESKTOP_SHORTCUT="$HOME/Desktop/${APP_NAME}.desktop"

mkdir -p "${ICON_DIR}" "$HOME/.local/share/applications" "$HOME/Desktop"

if [ -f "./public/pwa-512x512.png" ]; then
  cp "./public/pwa-512x512.png" "${ICON_PATH}"
else
  curl -fsSL "${APP_URL}/pwa-512x512.png" -o "${ICON_PATH}" || true
fi

EXEC_CMD="xdg-open ${APP_URL}"
for b in google-chrome chromium chromium-browser microsoft-edge; do
  if command -v "$b" >/dev/null 2>&1; then
    EXEC_CMD="${b} --app=${APP_URL}"
    break
  fi
done

cat > "${DESKTOP_ENTRY}" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=${APP_NAME}
Comment=Rooms Rental Manage - Room Rental Management System
Exec=${EXEC_CMD}
Icon=${ICON_PATH}
Terminal=false
Categories=Office;Utility;
StartupNotify=true
EOF

chmod +x "${DESKTOP_ENTRY}"
cp "${DESKTOP_ENTRY}" "${DESKTOP_SHORTCUT}"
chmod +x "${DESKTOP_SHORTCUT}"

echo "Installed ${APP_NAME} on Desktop and Applications menu."
