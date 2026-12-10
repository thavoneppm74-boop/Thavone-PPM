import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Laptop,
  Share,
  Smartphone,
  Tablet,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'compact';
  className?: string;
}

function downloadInstallerScript(filename: string, content: string, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function buildWindowsBatchInstaller(appUrl: string): string {
  return [
    '@echo off',
    'setlocal enabledelayedexpansion',
    'chcp 65001 >nul',
    'set "APP_NAME=Rooms Rental Manage"',
    `set "APP_URL=${appUrl}"`,
    'set "INSTALL_DIR=%LOCALAPPDATA%\\RoomsRentalManage"',
    'set "ICON_FILE=%INSTALL_DIR%\\rooms-rental-manage.ico"',
    'if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%" >nul 2>&1',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-WebRequest -Uri \'%APP_URL%/favicon.ico\' -OutFile \'%ICON_FILE%\' -UseBasicParsing } catch {}" >nul 2>&1',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command ^',
    '  "$appName = \'%APP_NAME%\';" ^',
    '  "$appUrl = \'%APP_URL%\';" ^',
    '  "$ico = \'%ICON_FILE%\';" ^',
    '  "$desktop = [Environment]::GetFolderPath(\'Desktop\');" ^',
    '  "$startMenu = Join-Path ([Environment]::GetFolderPath(\'Programs\')) ($appName + \'.lnk\');" ^',
    '  "$desktopLnk = Join-Path $desktop ($appName + \'.lnk\');" ^',
    '  "$browser = @((Join-Path $env:ProgramFiles \'Microsoft\\Edge\\Application\\msedge.exe\'),(Join-Path ${env:ProgramFiles(x86)} \'Microsoft\\Edge\\Application\\msedge.exe\'),(Join-Path $env:ProgramFiles \'Google\\Chrome\\Application\\chrome.exe\'),(Join-Path ${env:ProgramFiles(x86)} \'Google\\Chrome\\Application\\chrome.exe\'),(Join-Path $env:LocalAppData \'Google\\Chrome\\Application\\chrome.exe\')) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1;" ^',
    '  "$wsh = New-Object -ComObject WScript.Shell;" ^',
    '  "foreach ($lnkPath in @($desktopLnk, $startMenu)) { $sc = $wsh.CreateShortcut($lnkPath); if ($browser) { $sc.TargetPath = $browser; $sc.Arguments = \'--app=\' + $appUrl; } else { $sc.TargetPath = $appUrl; } $sc.Description = $appName; if (Test-Path $ico) { $sc.IconLocation = $ico + \',0\'; } $sc.Save(); }"',
    'set "BROWSER_EXE="',
    'for %%B in ("%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" "%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe") do (if not defined BROWSER_EXE if exist %%B set "BROWSER_EXE=%%~B")',
    'if defined BROWSER_EXE (start "" "%BROWSER_EXE%" --app="%APP_URL%") else (start "" "%APP_URL%")',
    'echo Installed %APP_NAME% on Desktop and Start Menu! Right-click its taskbar icon to Pin to taskbar.',
    'pause',
    '',
  ].join('\r\n');
}

function buildMacCommandInstaller(appUrl: string): string {
  return `#!/usr/bin/env bash
set -euo pipefail
APP_NAME="Rooms Rental Manage"
APP_URL="${appUrl}"
APP_BUNDLE="/Applications/\${APP_NAME}.app"
DESKTOP_LINK="$HOME/Desktop/\${APP_NAME}.app"
TMP_ICON_PNG="/tmp/rooms_rental_manage_icon.png"
ICONSET_DIR="/tmp/RoomsRentalManage.iconset"

mkdir -p "\${APP_BUNDLE}/Contents/MacOS" "\${APP_BUNDLE}/Contents/Resources"
curl -fsSL "\${APP_URL}/pwa-512x512.png" -o "\${TMP_ICON_PNG}" || true

if [ -f "\${TMP_ICON_PNG}" ] && command -v sips >/dev/null 2>&1 && command -v iconutil >/dev/null 2>&1; then
  rm -rf "\${ICONSET_DIR}" && mkdir -p "\${ICONSET_DIR}"
  for sz in 16 32 128 256 512; do
    sips -z "$sz" "$sz" "\${TMP_ICON_PNG}" --out "\${ICONSET_DIR}/icon_\${sz}x\${sz}.png" >/dev/null 2>&1 || true
    dbl=$((sz * 2))
    if [ "$dbl" -le 512 ]; then
      sips -z "$dbl" "$dbl" "\${TMP_ICON_PNG}" --out "\${ICONSET_DIR}/icon_\${sz}x\${sz}@2x.png" >/dev/null 2>&1 || true
    fi
  done
  iconutil -c icns "\${ICONSET_DIR}" -o "\${APP_BUNDLE}/Contents/Resources/app.icns" >/dev/null 2>&1 || true
  rm -rf "\${ICONSET_DIR}"
fi
rm -f "\${TMP_ICON_PNG}"

cat > "\${APP_BUNDLE}/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>\${APP_NAME}</string>
  <key>CFBundleDisplayName</key><string>\${APP_NAME}</string>
  <key>CFBundleIdentifier</key><string>com.roomsrental.manage</string>
  <key>CFBundleVersion</key><string>1.0</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>launch</string>
  <key>CFBundleIconFile</key><string>app</string>
</dict>
</plist>
EOF

cat > "\${APP_BUNDLE}/Contents/MacOS/launch" <<EOF
#!/usr/bin/env bash
if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="\${APP_URL}"
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  open -na "Microsoft Edge" --args --app="\${APP_URL}"
else
  open "\${APP_URL}"
fi
EOF
chmod +x "\${APP_BUNDLE}/Contents/MacOS/launch"
ln -sfn "\${APP_BUNDLE}" "\${DESKTOP_LINK}"
open "\${APP_BUNDLE}"
echo "Installed \${APP_NAME} to Desktop & Applications. Drag it to your Dock for 1-click access."
`;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showInstallModal, setShowInstallModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowInstallModal(true);
  };

  const liveOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <>
      <button
        type="button"
        onClick={() => void handlePrimaryClick()}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
          isInstallable
            ? 'bg-teal-700 text-white hover:bg-teal-800'
            : 'border border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100'
        } ${
          variant === 'sidebar'
            ? 'w-full px-3 py-1.5 text-xs'
            : variant === 'compact'
              ? 'px-2.5 py-1.5 text-xs'
              : 'px-3 py-1.5 text-xs'
        } ${className}`}
        title="ຕິດຕັ້ງ Rooms Rental Manage ລົງໜ້າຈໍ, ທັດສບາ, ມືຖື ແລະ ແທັບເລັດ"
      >
        {isIOS ? <Share className="w-3.5 h-3.5 shrink-0" /> : <Download className="w-3.5 h-3.5 shrink-0" />}
        <span>ຕິດຕັ້ງແອັບ</span>
      </button>

      {showInstallModal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/55 p-4 no-print">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="Rooms Rental Manage"
                  className="w-12 h-12 rounded-xl border border-slate-200 shadow-sm shrink-0"
                />
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">ຕິດຕັ້ງ Rooms Rental Manage</h3>
                  <p className="text-xs text-slate-500">ສ້າງໄອຄ້ອນຫ້ອງເຊົ່າໃສ່ໜ້າຈໍ, ທັດສບາ, ມືຖື ແລະ ແທັບເລັດ</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInstallModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInstallable && (
              <button
                type="button"
                onClick={async () => {
                  const accepted = await install();
                  if (accepted) setShowInstallModal(false);
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 text-white py-2.5 text-sm font-bold hover:bg-teal-800 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                ຕິດຕັ້ງອັດຕະໂນມັດດຽວນີ້ (PWA)
              </button>
            )}

            {/* Desktop Windows / Mac Installers */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                <Laptop className="w-4 h-4 text-teal-700" />
                <span>ຄອມພິວເຕີ (Windows / macOS) — ໃສ່ໜ້າຈໍ Desktop &amp; Taskbar</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadInstallerScript(
                      'Install-Rooms-Rental-Manage.bat',
                      buildWindowsBatchInstaller(liveOrigin),
                    )
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 text-white px-3 py-2 text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  ດາວໂຫຼດຕົວຕິດຕັ້ງ Windows (.bat)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadInstallerScript(
                      'Install-Rooms-Rental-Manage.command',
                      buildMacCommandInstaller(liveOrigin),
                    )
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white text-slate-800 px-3 py-2 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  ດາວໂຫຼດຕົວຕິດຕັ້ງ Mac (.command)
                </button>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                ຫຼື ໃນ Chrome / Edge ກົດໄອຄ້ອນ <strong>Install</strong> ຢູ່ແຖບ URL ດ້ານຂວາເທິງ ແລ້ວເລືອກ{' '}
                <strong>Pin to taskbar / Dock</strong> ເພື່ອປັກໝຸດໄວ້ທັດສບາ.
              </p>
            </div>

            {/* Android & Tablet */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                <Smartphone className="w-4 h-4 text-teal-700" />
                <span>ມືຖື &amp; ແທັບເລັດ Android (Chrome)</span>
              </div>
              <ol className="space-y-1 text-xs text-slate-600 list-decimal pl-5">
                <li>ເປີດເວັບໃນ Chrome ແລ້ວກົດປຸ່ມເມນູ <strong>⋮</strong> (ດ້ານຂວາເທິງ).</li>
                <li>ເລືອກ <strong>Add to Home screen</strong> ຫຼື <strong>Install app</strong>.</li>
                <li>ກົດ <strong>Install</strong> ເພື່ອເພີ່ມໄອຄ້ອນຫ້ອງເຊົ່າລົງໜ້າຈໍຫຼັກ.</li>
              </ol>
            </div>

            {/* iOS / iPadOS */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                <Tablet className="w-4 h-4 text-teal-700" />
                <span>iPhone / iPad (Safari)</span>
              </div>
              <ol className="space-y-1 text-xs text-slate-600 list-decimal pl-5">
                <li>
                  ກົດປຸ່ມ <strong>Share (ແບ່ງປັນ)</strong> ຢູ່ແຖບເຄື່ອງມືຂອງ Safari.
                </li>
                <li>
                  ເລື່ອນລົງ ແລ້ວເລືອກ <strong>Add to Home Screen (ເພີ່ມໃສ່ໜ້າຈໍຫຼັກ)</strong>.
                </li>
                <li>
                  ກົດ <strong>Add (ເພີ່ມ)</strong> ເພື່ອສ້າງໄອຄ້ອນ <strong>Rooms Rental Manage</strong>.
                </li>
              </ol>
            </div>

            <button
              type="button"
              onClick={() => setShowInstallModal(false)}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              ປິດໜ້າຕ່າງ
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg no-print">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>ໂໝດອອບໄລນ໌ — ກຳລັງໃຊ້ຂໍ້ມູນທີ່ບັນທຶກໄວ້ຊົ່ວຄາວ</span>
    </div>
  );
};
