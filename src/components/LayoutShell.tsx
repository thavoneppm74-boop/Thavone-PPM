import React, { useState } from 'react';
import {
  Bell,
  Building2,
  CreditCard,
  ExternalLink,
  FileText,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Settings,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { ROLE_LABELS } from '../constants/laos';
import { useRental } from '../context/RentalContext';
import type { ModuleKey } from '../types/rental';
import { PWAInstallButton } from './PWAInstallButton';

import { monthEndDate, monthNow } from '../utils/rentalMath';

const NAV_ITEMS: { key: ModuleKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'dashboard', label: 'ພາບລວມ (Dashboard)', icon: LayoutDashboard },
  { key: 'rooms', label: 'ຫ້ອງ & ອຸປະກອນ', icon: Home },
  { key: 'tenants', label: 'ຂໍ້ມູນຜູ້ເຊົ່າ', icon: Users },
  { key: 'contracts', label: 'ສັນຍາເຊົ່າ', icon: FileText },
  { key: 'bills', label: 'ບິນ & ຮັບເງິນ', icon: Receipt },
  { key: 'repairs', label: 'ສ້ອມແປງ', icon: Wrench },
  { key: 'finance', label: 'ບັນຊີການເງິນ', icon: CreditCard },
  { key: 'notifications', label: 'ແຈ້ງເຕືອນຫ້ອງ', icon: Bell },
  { key: 'settings', label: 'ຕັ້ງຄ່າ & ສິດຜູ້ໃຊ້', icon: Settings },
];

export function LayoutShell({ children }: { children: React.ReactNode }) {
  const {
    currentUser,
    activeView,
    setActiveView,
    hasPerm,
    logout,
    rangeFromDate,
    rangeToDate,
    setDateRange,
    systemAlerts,
    bookings,
    hotelProfile,
    setAppSurface,
    openNotificationComposer,
  } = useRental();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alertPopoverOpen, setAlertPopoverOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => hasPerm(item.key, 'view'));
  const currentNav = NAV_ITEMS.find((n) => n.key === activeView);
  const urgentCount = systemAlerts.filter((a) => a.priority !== 'normal').length;
  const pendingBookingsCount = bookings.filter((b) => !b.deleted && b.status === 'pending').length;

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-slate-50 flex print:h-auto print:overflow-visible">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:h-screen bg-white border-r border-slate-200 no-print">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-slate-900 truncate">Rooms Rental Management</p>
            <p className="text-[11px] text-slate-500 truncate">{hotelProfile.hotelName}</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveView(item.key)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-teal-50 text-teal-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-teal-700' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.key === 'notifications' && urgentCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-xs font-bold tabular-nums">
                    {urgentCount}
                  </span>
                )}
                {item.key === 'contracts' && pendingBookingsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-bold tabular-nums">
                    {pendingBookingsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-2">
          <div className="flex items-center gap-2.5 mb-2">
            <div className="w-9 h-9 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden">
              {currentUser?.photoUrl ? (
                <img src={currentUser.photoUrl} alt={currentUser.displayName} className="w-full h-full object-cover" />
              ) : (
                (currentUser?.displayName || 'U').slice(0, 2).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 truncate">{currentUser?.displayName}</p>
              <p className="text-[11px] text-slate-500 truncate">
                {currentUser ? ROLE_LABELS[currentUser.role] : ''}
              </p>
            </div>
          </div>
          <PWAInstallButton variant="sidebar" />
          <button
            type="button"
            onClick={() => setAppSurface('public')}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50 text-xs font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            ເບິ່ງໜ້າເວັບໄຊທ໌ໂຮງແຮມ
          </button>
          <button
            type="button"
            onClick={logout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            ອອກຈາກລະບົບ
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-full bg-white h-full flex flex-col border-r border-slate-200">
            <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-slate-900 text-sm">ເມນູຫຼັກ</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActiveView(item.key);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      isActive ? 'bg-teal-50 text-teal-800 font-semibold' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </span>
                    {item.key === 'notifications' && urgentCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-xs font-bold">
                        {urgentCount}
                      </span>
                    )}
                    {item.key === 'contracts' && pendingBookingsCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-bold">
                        {pendingBookingsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 space-y-2">
              <PWAInstallButton variant="sidebar" />
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setAppSurface('public');
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-teal-200 bg-teal-50 text-xs font-semibold text-teal-800"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                ເບິ່ງໜ້າເວັບໄຊທ໌ໂຮງແຮມ
              </button>
              <button
                type="button"
                onClick={logout}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700"
              >
                <LogOut className="w-3.5 h-3.5" />
                ອອກຈາກລະບົບ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:h-screen lg:overflow-hidden print:h-auto print:overflow-visible">
        {/* Top Header */}
        <header className="bg-white border-b border-slate-200 px-4 lg:px-6 py-3 flex items-center justify-between gap-3 shrink-0 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>Rooms Rental Management</span>
                <span>/</span>
                <span className="text-slate-700 font-semibold truncate">{currentNav?.label}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="compact" className="hidden md:inline-flex" />
            <div className="hidden sm:flex items-center gap-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
              <span className="text-slate-500 font-medium">ຊ່ວງວັນທີ:</span>
              <input
                type="date"
                value={rangeFromDate}
                onChange={(e) => e.target.value && setDateRange(e.target.value, rangeToDate)}
                className="bg-transparent font-mono-num text-slate-800 focus:outline-none text-xs"
                title="ວັນທີເລີ່ມຕົ້ນ"
              />
              <span className="text-slate-400">–</span>
              <input
                type="date"
                value={rangeToDate}
                onChange={(e) => e.target.value && setDateRange(rangeFromDate, e.target.value)}
                className="bg-transparent font-mono-num text-slate-800 focus:outline-none text-xs"
                title="ວັນທີສິ້ນສຸດ"
              />
              <button
                type="button"
                onClick={() => {
                  const m = monthNow();
                  setDateRange(`${m}-01`, monthEndDate(m));
                }}
                className="ml-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                title="ຕັ້ງເປັນເດືອນປັດຈຸບັນ"
              >
                ເດືອນນີ້
              </button>
            </div>

            {hasPerm('notifications', 'view') && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAlertPopoverOpen((v) => !v)}
                  className="relative inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <Bell className={`w-4 h-4 ${urgentCount > 0 ? 'text-red-600' : 'text-slate-500'}`} />
                  <span className="hidden md:inline">ແຈ້ງເຕືອນ</span>
                  {systemAlerts.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[11px] font-bold tabular-nums">
                      {systemAlerts.length}
                    </span>
                  )}
                </button>

                {alertPopoverOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">
                        ແຈ້ງເຕືອນລະບົບ ({systemAlerts.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAlertPopoverOpen(false);
                          setActiveView('notifications');
                        }}
                        className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                      >
                        ເປີດສູນແຈ້ງເຕືອນ →
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {systemAlerts.length === 0 ? (
                        <div className="p-4 text-xs text-slate-500 text-center">ບໍ່ມີລາຍການແຈ້ງເຕືອນຄ້າງ</div>
                      ) : (
                        systemAlerts.slice(0, 8).map((al) => (
                          <div key={al.id} className="p-3 hover:bg-slate-50">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-900">{al.title}</p>
                              <span
                                className={`text-[10px] font-bold shrink-0 px-1.5 py-0.5 rounded ${
                                  al.priority === 'urgent'
                                    ? 'bg-red-100 text-red-700'
                                    : al.priority === 'warning'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {al.priority === 'urgent' ? 'ດ່ວນ' : al.priority === 'warning' ? 'ເຕືອນ' : 'ແຈ້ງ'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">{al.description}</p>
                            {hasPerm('notifications', 'create') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAlertPopoverOpen(false);
                                  openNotificationComposer({
                                    rooms: [al.room],
                                    category: al.category,
                                    priority: al.priority,
                                    title: al.title,
                                    message: al.suggestedMessage,
                                    relatedEntityType: al.relatedEntityType,
                                    relatedEntityId: al.relatedEntityId,
                                  });
                                }}
                                className="mt-1.5 text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                              >
                                ສົ່ງແຈ້ງເຕືອນຫາຫ້ອງ {al.room} →
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto print:overflow-visible">
          <div className="sm:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between gap-2 text-xs no-print">
            <span className="text-slate-500 font-medium shrink-0">ຊ່ວງວັນທີ:</span>
            <div className="flex items-center gap-1 min-w-0">
              <input
                type="date"
                value={rangeFromDate}
                onChange={(e) => e.target.value && setDateRange(e.target.value, rangeToDate)}
                className="bg-slate-50 border border-slate-200 rounded px-1.5 py-1 font-mono-num text-[11px] text-slate-800"
              />
              <span className="text-slate-400">–</span>
              <input
                type="date"
                value={rangeToDate}
                onChange={(e) => e.target.value && setDateRange(rangeFromDate, e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded px-1.5 py-1 font-mono-num text-[11px] text-slate-800"
              />
            </div>
          </div>
          <div className="p-4 lg:p-6 max-w-[1440px] w-full mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
