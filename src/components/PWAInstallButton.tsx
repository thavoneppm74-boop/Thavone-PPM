import React, { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'compact';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap ${
          variant === 'sidebar'
            ? 'w-full px-3 py-1.5 text-xs'
            : variant === 'compact'
              ? 'px-2.5 py-1.5 text-xs'
              : 'px-3 py-1.5 text-xs'
        } ${className}`}
        title="ຕິດຕັ້ງແອັບລົງໜ້າຈໍ (PWA)"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>ຕິດຕັ້ງແອັບ</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 text-teal-800 font-semibold hover:bg-teal-100 transition-colors cursor-pointer whitespace-nowrap ${
            variant === 'sidebar'
              ? 'w-full px-3 py-1.5 text-xs'
              : 'px-3 py-1.5 text-xs'
          } ${className}`}
        >
          <Share className="w-3.5 h-3.5 shrink-0" />
          <span>ຕິດຕັ້ງໃສ່ໜ້າຈໍ</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 no-print">
            <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-6 shadow-xl">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-base font-bold text-slate-900">ຕິດຕັ້ງແອັບເທິງ iPhone / iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-slate-600 list-decimal pl-5">
                <li>
                  ກົດປຸ່ມ <strong className="text-slate-900">Share (ແບ່ງປັນ)</strong> ຢູ່ແຖບດ້ານລຸ່ມຂອງ Safari.
                </li>
                <li>
                  ເລື່ອນລົງ ແລ້ວເລືອກ <strong className="text-slate-900">Add to Home Screen (ເພີ່ມໃສ່ໜ້າຈໍຫຼັກ)</strong>.
                </li>
                <li>
                  ກົດ <strong className="text-slate-900">Add (ເພີ່ມ)</strong> ເພື່ອສ້າງໄອຄ້ອນແອັບ.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                ປິດໜ້າຕ່າງ
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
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
