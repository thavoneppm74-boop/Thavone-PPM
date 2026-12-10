import { ArrowLeft, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useRental } from '../context/RentalContext';
import { PWAInstallButton } from './PWAInstallButton';

export function AuthGate() {
  const {
    accessStatus,
    firebaseUser,
    authError,
    signInWithGoogle,
    logout,
    setAppSurface,
    hotelProfile,
    publicCatalog,
    brandHydrated,
  } = useRental();
  const brandTitle =
    (hotelProfile.brandName || publicCatalog?.brandName || 'Rooms Rental Manage').trim() || 'Rooms Rental Manage';
  const brandLogo = (hotelProfile.logoUrl || publicCatalog?.logoUrl || '').trim() || '/pwa-192x192.png';
  const rawHotelName = (publicCatalog?.hotelName || hotelProfile.hotelName || '').trim();
  const displayHotelName = brandHydrated && rawHotelName && rawHotelName !== brandTitle ? rawHotelName : '';

  if (accessStatus === 'loading') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-sm w-full text-center">
          <div className="w-10 h-10 rounded-full border-2 border-teal-700 border-t-transparent animate-spin mx-auto mb-4" />
          <p className="text-sm font-semibold text-slate-800">ກຳລັງກວດສອບສິດການເຂົ້າໃຊ້...</p>
          <p className="text-xs text-slate-500 mt-1">
            {brandTitle}
            {displayHotelName ? ` · ${displayHotelName}` : ''}
          </p>
        </div>
      </div>
    );
  }

  if (accessStatus === 'uninvited' || accessStatus === 'inactive') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-md w-full">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mb-4">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            {accessStatus === 'inactive' ? 'ບັນຊີຖືກລະງັບການນຳໃຊ້' : 'ລໍຖ້າການກຳນົດສິດເຂົ້າໃຊ້'}
          </h1>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            {accessStatus === 'inactive'
              ? 'ບັນຊີຂອງທ່ານຖືກປິດການນຳໃຊ້ຊົ່ວຄາວໂດຍເຈົ້າຂອງລະບົບ.'
              : 'ອີເມວຂອງທ່ານຍັງບໍ່ໄດ້ຮັບການອະນຸຍາດໃນລະບົບ. ກະລຸນາແຈ້ງເຈົ້າຂອງຫ້ອງເຊົ່າໃຫ້ເພີ່ມອີເມວນີ້ໃນໜ້າ "ຕັ້ງຄ່າ & ຜູ້ໃຊ້" ກ່ອນ.'}
          </p>
          <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-sm font-mono-num text-slate-800">
            {firebaseUser?.email}
          </div>
          <div className="mt-6 flex flex-col gap-2">
            <button
              type="button"
              onClick={logout}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              ອອກຈາກລະບົບ / ປ່ຽນບັນຊີ
            </button>
            <button
              type="button"
              onClick={() => setAppSurface('public')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-teal-800 hover:bg-teal-50 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              ກັບໄປໜ້າເວັບໄຊທ໌ {displayHotelName || brandTitle}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8">
        <div className="flex items-center gap-3 mb-6">
          <img
            src={brandLogo}
            alt={brandTitle}
            className="w-11 h-11 rounded-xl border border-slate-200 object-cover shrink-0"
          />
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold text-slate-900 truncate">{brandTitle}</h1>
            <p className="text-xs text-slate-500 truncate">
              {displayHotelName ? `${displayHotelName} · ` : ''}ລະບົບບໍລິຫານພະນັກງານ
            </p>
          </div>
        </div>

        <div className="space-y-3 text-sm text-slate-600 mb-6">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <span>ບໍລິຫານຫ້ອງພັກ, ສັນຍາເຊົ່າ, ບິນຄ່າເຊົ່າ-ນ້ຳ-ໄຟ ແລະ ການຈອງອອນລາຍ</span>
          </div>
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <span>ກຳນົດສິດຜູ້ໃຊ້ຕາມບົດບາດ (Owner / Manager / Staff / ບັນຊີ / ຊ່າງ)</span>
          </div>
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <span>ແຈ້ງເຕືອນອັດຕະໂນມັດ ແລະ ສົ່ງໃບແຈ້ງເຕືອນຫາຫ້ອງໄດ້ທັນທີ</span>
          </div>
        </div>

        {authError && (
          <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {authError}
          </div>
        )}

        <button
          type="button"
          onClick={signInWithGoogle}
          className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 5c1.6 0 3.1.6 4.2 1.6l3.1-3.1C17.4 1.7 14.9 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
            />
            <path
              fill="#4285F4"
              d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
            />
            <path
              fill="#FBBC05"
              d="M5.3 14.8c-.2-.8-.4-1.8-.4-2.8s.2-2 .4-2.8L1.6 6.4C.6 8.4 0 10.6 0 12.9s.6 4.5 1.6 6.5l3.7-2.8v-1.8z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 21.4 7.4 24 12 24z"
            />
          </svg>
          ເຂົ້າສູ່ລະບົບດ້ວຍ Google
        </button>

        <button
          type="button"
          onClick={() => setAppSurface('public')}
          className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          ກັບໄປໜ້າເວັບໄຊທ໌ໂຮງແຮມ
        </button>

        <div className="mt-3 flex justify-center">
          <PWAInstallButton variant="compact" />
        </div>
      </div>
    </div>
  );
}
