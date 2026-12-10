import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  CreditCard,
  Droplets,
  ExternalLink,
  FileText,
  Gauge,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Phone,
  Receipt,
  Settings,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { ROLE_LABELS, THAVONE_HOTEL_INFO } from '../constants/laos';
import { useRental } from '../context/RentalContext';
import type { BillRecord, ModuleKey } from '../types/rental';
import {
  buildContractBillPayload,
  computeAnchoredBillingPeriod,
  computeBillTotals,
  findNextUnbilledRoundForContract,
  findRoomContract,
  formatDateLao,
  formatKip,
  formatNum,
  formatPhoneLao,
  getEffectiveRoomRent,
  makeSafeId,
  monthNow,
  normalizeRoomKey,
  resolveContractPricing,
  resolveStartingMetersForBill,
  todayIso,
} from '../utils/rentalMath';
import { DraggableModal } from './DraggableModal';
import { FormattedNumberInput } from './FormattedNumberInput';
import { PWAInstallButton } from './PWAInstallButton';

const NAV_ITEMS: { key: ModuleKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'dashboard', label: 'ພາບລວມ & ລາຍງານ', icon: LayoutDashboard },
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
    firebaseUser,
    currentUser,
    activeView,
    setActiveView,
    hasPerm,
    logout,
    systemAlerts,
    bookings,
    hotelProfile,
    setAppSurface,
    openNotificationComposer,
    rooms,
    tenants,
    contracts,
    bills,
    tariffs,
    upsertDoc,
    patchDoc,
    toast,
  } = useRental();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alertPopoverOpen, setAlertPopoverOpen] = useState(false);

  // Quick Meter Entry widget state
  const [selectedMeterRoom, setSelectedMeterRoom] = useState('');
  const [meterModalOpen, setMeterModalOpen] = useState(false);
  const [selectedDraftBillId, setSelectedDraftBillId] = useState('');
  const [meterPeriodFrom, setMeterPeriodFrom] = useState(todayIso());
  const [meterPeriodTo, setMeterPeriodTo] = useState(todayIso());
  const [waterAfterInput, setWaterAfterInput] = useState('0');
  const [elecAfterInput, setElecAfterInput] = useState('0');
  const [savingMeters, setSavingMeters] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => hasPerm(item.key, 'view'));
  const currentNav = NAV_ITEMS.find((n) => n.key === activeView);
  const urgentCount = systemAlerts.filter((a) => a.priority !== 'normal').length;
  const pendingBookingsCount = bookings.filter((b) => !b.deleted && b.status === 'pending').length;
  const brandTitle =
    (hotelProfile.brandName || THAVONE_HOTEL_INFO.managementBrand).trim() || THAVONE_HOTEL_INFO.managementBrand;
  const brandLogo = (hotelProfile.logoUrl || '').trim() || '/pwa-192x192.png';

  const today = todayIso();
  const sortedRooms = useMemo(
    () =>
      rooms
        .filter((r) => !r.deleted)
        .sort((a, b) => a.room.localeCompare(b.room, undefined, { numeric: true })),
    [rooms],
  );

  const draftBillsByRoomKey = useMemo(() => {
    const map = new Map<string, BillRecord[]>();
    for (const b of bills) {
      if (b.deleted || b.billStatus !== 'draft') continue;
      const key = normalizeRoomKey(b.room);
      const arr = map.get(key) || [];
      arr.push(b);
      map.set(key, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => (b.periodFrom || '').localeCompare(a.periodFrom || ''));
    }
    return map;
  }, [bills]);

  useEffect(() => {
    if (sortedRooms.length === 0) {
      setSelectedMeterRoom('');
      return;
    }
    const stillValid = sortedRooms.some(
      (r) => normalizeRoomKey(r.room) === normalizeRoomKey(selectedMeterRoom),
    );
    if (stillValid) return;

    const roomWithDraft = sortedRooms.find(
      (r) => (draftBillsByRoomKey.get(normalizeRoomKey(r.room))?.length || 0) > 0,
    );
    const occupiedRoom = sortedRooms.find((r) => Boolean(findRoomContract(contracts, r.room, today)));
    setSelectedMeterRoom(roomWithDraft?.room || occupiedRoom?.room || sortedRooms[0].room);
  }, [sortedRooms, selectedMeterRoom, draftBillsByRoomKey, contracts, today]);

  const selectedRoomKey = normalizeRoomKey(selectedMeterRoom);
  const selectedRoomObj = useMemo(
    () => sortedRooms.find((r) => normalizeRoomKey(r.room) === selectedRoomKey),
    [sortedRooms, selectedRoomKey],
  );

  const roomDraftBills = useMemo(
    () => (selectedRoomKey ? draftBillsByRoomKey.get(selectedRoomKey) || [] : []),
    [draftBillsByRoomKey, selectedRoomKey],
  );

  const activeDraftBill = useMemo(
    () => roomDraftBills.find((b) => b.id === selectedDraftBillId) || roomDraftBills[0] || null,
    [roomDraftBills, selectedDraftBillId],
  );

  const activeContract = useMemo(() => {
    if (!selectedMeterRoom) return undefined;
    return (
      findRoomContract(contracts, selectedMeterRoom, activeDraftBill?.periodFrom || today) ||
      findRoomContract(contracts, selectedMeterRoom, today)
    );
  }, [contracts, selectedMeterRoom, activeDraftBill?.periodFrom, today]);

  const linkedTenant = useMemo(() => {
    const activeTenants = tenants.filter((t) => !t.deleted);
    const tid = activeDraftBill?.tenantId || activeContract?.tenantId;
    if (tid) {
      const byId = activeTenants.find((t) => t.id === tid);
      if (byId) return byId;
    }
    const tName = (activeDraftBill?.tenantName || activeContract?.tenantName || '').trim().toLowerCase();
    if (tName) {
      return activeTenants.find((t) => t.name.trim().toLowerCase() === tName);
    }
    return undefined;
  }, [tenants, activeDraftBill, activeContract]);

  const fallbackPeriod = useMemo(() => {
    if (!selectedMeterRoom) {
      return { from: today, to: today };
    }
    if (activeContract) {
      const nextRd = findNextUnbilledRoundForContract(activeContract, bills);
      if (nextRd) {
        return { from: nextRd.from, to: nextRd.to };
      }
    }
    const roomBills = bills
      .filter((b) => !b.deleted && normalizeRoomKey(b.room) === selectedRoomKey)
      .sort((a, b) => (b.periodTo || '').localeCompare(a.periodTo || ''));
    const anchored = computeAnchoredBillingPeriod({
      moveIn: activeContract?.moveIn,
      targetMonth: monthNow(),
      prevBillsForRoom: roomBills,
    });
    return { from: anchored.periodFrom, to: anchored.periodTo };
  }, [selectedMeterRoom, selectedRoomKey, activeContract, bills, today]);

  const displayTenantName =
    activeDraftBill?.tenantName || linkedTenant?.name || activeContract?.tenantName || 'ຫ້ອງວ່າງ';
  const displayPhone = formatPhoneLao(linkedTenant?.phone || activeContract?.phone || '');
  const displayPeriodFrom = activeDraftBill?.periodFrom || fallbackPeriod.from;
  const displayPeriodTo = activeDraftBill?.periodTo || fallbackPeriod.to;

  const populateModalFromDraftOrRoom = (draft: BillRecord | null) => {
    if (draft) {
      setSelectedDraftBillId(draft.id);
      setMeterPeriodFrom(draft.periodFrom);
      setMeterPeriodTo(draft.periodTo);
      setWaterAfterInput(String(draft.waterAfter ?? draft.waterBefore ?? 0));
      setElecAfterInput(String(draft.electricityAfter ?? draft.electricityBefore ?? 0));
      return;
    }
    setSelectedDraftBillId('');
    setMeterPeriodFrom(fallbackPeriod.from);
    setMeterPeriodTo(fallbackPeriod.to);
    const startMeters = selectedMeterRoom
      ? resolveStartingMetersForBill({
          bills,
          room: selectedMeterRoom,
          periodFrom: fallbackPeriod.from,
          contract: activeContract,
        })
      : { waterBefore: 0, electricityBefore: 0 };
    setWaterAfterInput(String(startMeters.waterBefore));
    setElecAfterInput(String(startMeters.electricityBefore));
  };

  const openMeterModal = () => {
    if (!selectedMeterRoom) {
      toast('ກະລຸນາເພີ່ມຫ້ອງກ່ອນປ້ອນກົງເຕີ', 'error');
      return;
    }
    populateModalFromDraftOrRoom(activeDraftBill);
    setMeterModalOpen(true);
  };

  const startingMeters = useMemo(() => {
    if (activeDraftBill) {
      return {
        waterBefore: Number(activeDraftBill.waterBefore) || 0,
        electricityBefore: Number(activeDraftBill.electricityBefore) || 0,
      };
    }
    if (!selectedMeterRoom) {
      return { waterBefore: 0, electricityBefore: 0 };
    }
    return resolveStartingMetersForBill({
      bills,
      room: selectedMeterRoom,
      periodFrom: meterPeriodFrom || fallbackPeriod.from,
      contract: activeContract,
    });
  }, [activeDraftBill, selectedMeterRoom, bills, meterPeriodFrom, fallbackPeriod.from, activeContract]);

  const waterRate = activeDraftBill?.waterRate ?? tariffs.waterPrice;
  const elecRate = activeDraftBill?.electricityRate ?? tariffs.electricityPrice;

  const meterPreview = useMemo(() => {
    const wAfter = Math.max(0, Number(waterAfterInput) || 0);
    const eAfter = Math.max(0, Number(elecAfterInput) || 0);
    if (activeDraftBill) {
      return computeBillTotals({
        ...activeDraftBill,
        periodFrom: meterPeriodFrom || activeDraftBill.periodFrom,
        periodTo: meterPeriodTo || activeDraftBill.periodTo,
        waterBefore: startingMeters.waterBefore,
        waterAfter: wAfter,
        electricityBefore: startingMeters.electricityBefore,
        electricityAfter: eAfter,
      });
    }
    const pricing = resolveContractPricing(
      activeContract,
      getEffectiveRoomRent(selectedRoomObj, tariffs.rentRate),
    );
    const isAdv =
      activeContract?.rentPaymentArrangement === 'advance' &&
      activeContract?.rentPaidStatus === 'paid';
    return computeBillTotals({
      rentRate: pricing.grossRent,
      discountAmount: pricing.discount,
      rentExcluded: isAdv,
      waterBefore: startingMeters.waterBefore,
      waterAfter: wAfter,
      waterRate,
      electricityBefore: startingMeters.electricityBefore,
      electricityAfter: eAfter,
      electricityRate: elecRate,
      garbageDue: activeContract?.garbageFee ?? tariffs.garbageFee,
    });
  }, [
    waterAfterInput,
    elecAfterInput,
    activeDraftBill,
    meterPeriodFrom,
    meterPeriodTo,
    startingMeters,
    activeContract,
    selectedRoomObj,
    tariffs,
    waterRate,
    elecRate,
  ]);

  const canSaveQuickMeter = activeDraftBill ? hasPerm('bills', 'edit') : hasPerm('bills', 'create');

  const handleSaveQuickMeters = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedMeterRoom) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(meterPeriodFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(meterPeriodTo)) {
      toast('ກະລຸນາເລືອກວັນທີເລີ່ມ ແລະ ທ້າຍຮອບໃຫ້ຖືກຕ້ອງ', 'error');
      return;
    }
    if (meterPeriodTo < meterPeriodFrom) {
      toast('ວັນທີທ້າຍຮອບຕ້ອງບໍ່ກ່ອນວັນທີເລີ່ມຮອບ', 'error');
      return;
    }
    const wAfter = Number(waterAfterInput);
    const eAfter = Number(elecAfterInput);
    if (!Number.isFinite(wAfter) || wAfter < startingMeters.waterBefore) {
      toast(`ເລກກົງເຕີນ້ຳລ້າສຸດຕ້ອງ ≥ ${formatNum(startingMeters.waterBefore)}`, 'error');
      return;
    }
    if (!Number.isFinite(eAfter) || eAfter < startingMeters.electricityBefore) {
      toast(`ເລກກົງເຕີໄຟລ້າສຸດຕ້ອງ ≥ ${formatNum(startingMeters.electricityBefore)}`, 'error');
      return;
    }

    setSavingMeters(true);
    try {
      const nextMonth = meterPeriodFrom.slice(0, 7);
      if (activeDraftBill) {
        if (!hasPerm('bills', 'edit')) {
          toast('ບັນຊີຂອງທ່ານບໍ່ມີສິດແກ້ໄຂບິນ', 'error');
          return;
        }
        const revEntry = {
          at: new Date().toISOString(),
          by: currentUser?.displayName || firebaseUser.email || 'Staff',
          summary: `ອັບເດດກົງເຕີ (ນ້ຳ ${formatNum(startingMeters.waterBefore)}→${formatNum(wAfter)}, ໄຟ ${formatNum(startingMeters.electricityBefore)}→${formatNum(eAfter)})`,
        };
        const nextRevisions = [...(activeDraftBill.revisionHistory || []).slice(-25), revEntry];
        await patchDoc(
          'bills',
          activeDraftBill.id,
          {
            month: nextMonth,
            periodFrom: meterPeriodFrom,
            periodTo: meterPeriodTo,
            waterAfter: wAfter,
            waterUsage: meterPreview.waterUsage,
            waterDue: meterPreview.waterDue,
            electricityAfter: eAfter,
            electricityUsage: meterPreview.electricityUsage,
            electricityDue: meterPreview.electricityDue,
            utilityDue: meterPreview.utilityDue,
            totalDue: meterPreview.totalDue,
            balance: meterPreview.balance,
            revisionHistory: nextRevisions,
          },
          {
            module: 'bills',
            action: 'quick_meter_update',
            summary: `ປ້ອນກົງເຕີຫ້ອງ ${activeDraftBill.room}: ນ້ຳ ${wAfter}, ໄຟ ${eAfter}`,
          },
        );
        toast(
          `ບັນທຶກເລກກົງເຕີຫ້ອງ ${activeDraftBill.room} ເຂົ້າບິນສະບັບຮ່າງ (${formatDateLao(meterPeriodFrom)} – ${formatDateLao(meterPeriodTo)}) ແລ້ວ`,
          'success',
        );
      } else {
        if (!hasPerm('bills', 'create')) {
          toast('ບັນຊີຂອງທ່ານບໍ່ມີສິດສ້າງບິນໃໝ່', 'error');
          return;
        }
        const safeRoom = selectedRoomObj?.room || selectedMeterRoom;
        const safeRoomId =
          selectedRoomObj?.id || activeContract?.roomId || `room_${normalizeRoomKey(safeRoom)}`;
        const basePayload: Omit<BillRecord, 'id' | 'createdAt' | 'updatedAt'> = activeContract
          ? buildContractBillPayload({
              contract: activeContract,
              roomObj: selectedRoomObj,
              round: { round: 1, from: meterPeriodFrom, to: meterPeriodTo },
              bills,
              tariffs,
              createdByUid: firebaseUser.uid,
            })
          : {
              roomId: safeRoomId,
              room: safeRoom,
              month: nextMonth,
              tenantId: linkedTenant?.id || '',
              tenantName: linkedTenant?.name || '—',
              contractId: '',
              periodFrom: meterPeriodFrom,
              periodTo: meterPeriodTo,
              periodMonths: 1,
              rentRate: getEffectiveRoomRent(selectedRoomObj, tariffs.rentRate),
              discountAmount: 0,
              rentDue: getEffectiveRoomRent(selectedRoomObj, tariffs.rentRate),
              rentPaid: 0,
              rentPaidAt: '',
              rentExcluded: false,
              rentExclusionReason: '',
              waterBefore: startingMeters.waterBefore,
              waterAfter: wAfter,
              waterRate: tariffs.waterPrice,
              waterUsage: meterPreview.waterUsage,
              waterExtra: 0,
              waterDue: meterPreview.waterDue,
              waterPaid: 0,
              electricityBefore: startingMeters.electricityBefore,
              electricityAfter: eAfter,
              electricityRate: tariffs.electricityPrice,
              electricityUsage: meterPreview.electricityUsage,
              electricityExtra: 0,
              electricityDue: meterPreview.electricityDue,
              electricityPaid: 0,
              garbageDue: tariffs.garbageFee,
              garbagePaid: 0,
              utilityDue: meterPreview.utilityDue,
              utilityPaid: 0,
              otherEnabled: false,
              otherNote: '',
              otherDue: 0,
              otherPaid: 0,
              totalDue: meterPreview.totalDue,
              totalPaid: 0,
              balance: meterPreview.balance,
              paymentReceipts: [],
              revisionHistory: [],
              billStatus: 'draft',
              issuedAt: '',
              closedAt: '',
              finalBill: false,
              notes: 'ສ້າງຈາກຊ່ອງປ້ອນກົງເຕີດ່ວນ',
              deleted: false,
              createdByUid: firebaseUser.uid,
            };

        const payload: Omit<BillRecord, 'id' | 'createdAt' | 'updatedAt'> = {
          ...basePayload,
          month: nextMonth,
          periodFrom: meterPeriodFrom,
          periodTo: meterPeriodTo,
          waterBefore: startingMeters.waterBefore,
          waterAfter: wAfter,
          waterUsage: meterPreview.waterUsage,
          waterDue: meterPreview.waterDue,
          electricityBefore: startingMeters.electricityBefore,
          electricityAfter: eAfter,
          electricityUsage: meterPreview.electricityUsage,
          electricityDue: meterPreview.electricityDue,
          utilityDue: meterPreview.utilityDue,
          totalDue: meterPreview.totalDue,
          balance: meterPreview.balance,
          billStatus: 'draft',
        };
        await upsertDoc('bills', makeSafeId('bill'), payload, true, {
          module: 'bills',
          action: 'quick_meter_create_draft',
          summary: `ສ້າງບິນສະບັບຮ່າງຫ້ອງ ${safeRoom} ພ້ອມເລກກົງເຕີ ນ້ຳ ${wAfter}, ໄຟ ${eAfter}`,
        });
        toast(
          `ສ້າງບິນສະບັບຮ່າງຫ້ອງ ${safeRoom} (${formatDateLao(meterPeriodFrom)} – ${formatDateLao(meterPeriodTo)}) ສຳເລັດ`,
          'success',
        );
      }
      setMeterModalOpen(false);
    } catch (err) {
      toast(`ບັນທຶກກົງເຕີບໍ່ສຳເລັດ: ${err instanceof Error ? err.message : ''}`, 'error');
    } finally {
      setSavingMeters(false);
    }
  };

  const renderQuickMeterBar = (compactMobile = false) => {
    if (!hasPerm('bills', 'view') || sortedRooms.length === 0) return null;
    return (
      <div
        className={`flex flex-wrap items-center gap-2 ${
          compactMobile ? 'w-full justify-between' : 'min-w-0'
        }`}
      >
        {/* Box 1: Room Picker + Tenant Name + Phone + Period */}
        <div
          className={`flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 ${
            compactMobile ? 'flex-1 min-w-0' : ''
          }`}
        >
          <select
            value={selectedMeterRoom}
            onChange={(e) => {
              setSelectedMeterRoom(e.target.value);
              setSelectedDraftBillId('');
            }}
            aria-label="ເລືອກຫ້ອງປ້ອນກົງເຕີ"
            className="bg-white border border-slate-300 rounded-md px-2 py-1 text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 cursor-pointer shrink-0"
          >
            {sortedRooms.map((r) => {
              const hasDraft = (draftBillsByRoomKey.get(normalizeRoomKey(r.room))?.length || 0) > 0;
              return (
                <option key={r.id} value={r.room}>
                  ຫ້ອງ {r.room}
                  {hasDraft ? ' (ຮ່າງ)' : ''}
                </option>
              );
            })}
          </select>
          <div className="min-w-0 text-[11px] leading-tight">
            <div className="flex items-center gap-2 text-slate-800 font-semibold truncate">
              <span className="truncate max-w-[140px]">{displayTenantName}</span>
              {displayPhone && (
                <span className="inline-flex items-center gap-0.5 text-teal-700 font-mono-num shrink-0">
                  <Phone className="w-3 h-3" />
                  {displayPhone}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-slate-500 font-mono-num mt-0.5 truncate">
              <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
              <span>
                {formatDateLao(displayPeriodFrom)} – {formatDateLao(displayPeriodTo)}
              </span>
            </div>
          </div>
        </div>

        {/* Box 2: Meter Entry Trigger */}
        <button
          type="button"
          onClick={openMeterModal}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
          title="ປ້ອນເລກກົງເຕີນ້ຳ-ໄຟລ້າສຸດເຂົ້າບິນສະບັບຮ່າງ"
        >
          <Gauge className="w-4 h-4 shrink-0" />
          <span>ປ້ອນກົງເຕີນ້ຳໄຟ</span>
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-slate-50 flex print:h-auto print:overflow-visible">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:h-screen bg-white border-r border-slate-200 no-print">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-3">
          <img
            src={brandLogo}
            alt={brandTitle}
            className="w-9 h-9 rounded-lg border border-slate-200 object-cover shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-slate-900 truncate">{brandTitle}</p>
            {hotelProfile.hotelName && (
              <p className="text-[11px] text-slate-500 truncate">{hotelProfile.hotelName}</p>
            )}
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
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={brandLogo}
                  alt={brandTitle}
                  className="w-7 h-7 rounded-md border border-slate-200 object-cover shrink-0"
                />
                <span className="font-bold text-slate-900 text-sm truncate">{brandTitle}</span>
              </div>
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
        <header className="bg-white border-b border-slate-200 px-4 lg:px-6 py-2.5 flex items-center justify-between gap-3 shrink-0 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">{currentNav?.label}</h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center">{renderQuickMeterBar(false)}</div>

            {hasPerm('notifications', 'view') && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAlertPopoverOpen((v) => !v)}
                  className="relative inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <Bell className={`w-4 h-4 ${urgentCount > 0 ? 'text-red-600' : 'text-slate-500'}`} />
                  <span className="hidden xl:inline">ແຈ້ງເຕືອນ</span>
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
          {hasPerm('bills', 'view') && sortedRooms.length > 0 && (
            <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2 no-print">
              {renderQuickMeterBar(true)}
            </div>
          )}
          <div className="p-4 lg:p-6 max-w-[1440px] w-full mx-auto">{children}</div>
        </main>
      </div>

      {/* Quick Meter Entry Modal */}
      <DraggableModal
        open={meterModalOpen}
        onClose={() => setMeterModalOpen(false)}
        maxWidthClass="max-w-lg"
        title={`ປ້ອນເລກກົງເຕີນ້ຳ-ໄຟ ລ້າສຸດ (ຫ້ອງ ${selectedMeterRoom})`}
        subtitle="ບັນທຶກເຂົ້າບິນສະບັບຮ່າງຂອງຫ້ອງທີ່ເລືອກໂດຍອັດຕະໂນມັດ"
      >
        <form onSubmit={handleSaveQuickMeters} className="p-5 space-y-4">
          {/* Room & Draft Status Summary */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold text-slate-900">
                  ຫ້ອງ {selectedMeterRoom} · {displayTenantName}
                </p>
                <p className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                  ເບີໂທ: {displayPhone || '—'}
                </p>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                  activeDraftBill
                    ? 'bg-teal-100 text-teal-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {activeDraftBill ? 'ອັບເດດບິນສະບັບຮ່າງ' : 'ສ້າງບິນສະບັບຮ່າງໃໝ່'}
              </span>
            </div>

            {roomDraftBills.length > 1 && (
              <div className="pt-2 border-t border-slate-200">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  ເລືອກບິນສະບັບຮ່າງຂອງຫ້ອງ {selectedMeterRoom}
                </label>
                <select
                  value={activeDraftBill?.id || ''}
                  onChange={(e) => {
                    const picked = roomDraftBills.find((b) => b.id === e.target.value) || null;
                    populateModalFromDraftOrRoom(picked);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
                >
                  {roomDraftBills.map((b) => (
                    <option key={b.id} value={b.id}>
                      ຮອບ {formatDateLao(b.periodFrom)} – {formatDateLao(b.periodTo)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Billing Cycle Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ວັນທີເລີ່ມຮອບບິນ
              </label>
              <input
                type="date"
                required
                value={meterPeriodFrom}
                onChange={(e) => setMeterPeriodFrom(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ວັນທີທ້າຍຮອບບິນ
              </label>
              <input
                type="date"
                required
                value={meterPeriodTo}
                onChange={(e) => setMeterPeriodTo(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          {/* Water & Electricity Meter Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-sky-900">
                <span className="inline-flex items-center gap-1.5">
                  <Droplets className="w-4 h-4 text-sky-600" />
                  ກົງເຕີນ້ຳປະປາ
                </span>
                <span className="text-[11px] font-mono-num text-sky-700">
                  ເລກເກົ່າ: {formatNum(startingMeters.waterBefore)}
                </span>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  ເລກກົງເຕີນ້ຳລ້າສຸດ (ທ້າຍຮອບ)
                </label>
                <FormattedNumberInput
                  value={waterAfterInput}
                  onValueChange={setWaterAfterInput}
                  allowDecimal
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono-num font-bold text-slate-900 focus:outline-none focus:border-teal-600"
                />
              </div>
              <p className="text-[11px] text-slate-600 font-mono-num">
                ໃຊ້ {formatNum(meterPreview.waterUsage)} ໜ່ວຍ × {formatKip(waterRate)} ={' '}
                <strong className="text-sky-900">{formatKip(meterPreview.waterDue)}</strong>
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-amber-900">
                <span className="inline-flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-amber-600" />
                  ກົງເຕີໄຟຟ້າ
                </span>
                <span className="text-[11px] font-mono-num text-amber-700">
                  ເລກເກົ່າ: {formatNum(startingMeters.electricityBefore)}
                </span>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  ເລກກົງເຕີໄຟລ້າສຸດ (ທ້າຍຮອບ)
                </label>
                <FormattedNumberInput
                  value={elecAfterInput}
                  onValueChange={setElecAfterInput}
                  allowDecimal
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono-num font-bold text-slate-900 focus:outline-none focus:border-teal-600"
                />
              </div>
              <p className="text-[11px] text-slate-600 font-mono-num">
                ໃຊ້ {formatNum(meterPreview.electricityUsage)} ໜ່ວຍ × {formatKip(elecRate)} ={' '}
                <strong className="text-amber-900">{formatKip(meterPreview.electricityDue)}</strong>
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-slate-900 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-300">
              ລວມນ້ຳ-ໄຟ: <strong className="text-white font-mono-num">{formatKip(meterPreview.waterDue + meterPreview.electricityDue)}</strong>
            </span>
            <span>
              ຍອດລວມບິນສະບັບຮ່າງ: <strong className="text-emerald-300 text-sm font-mono-num">{formatKip(meterPreview.totalDue)}</strong>
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setMeterModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              ຍົກເລີກ
            </button>
            <button
              type="submit"
              disabled={savingMeters || !canSaveQuickMeter}
              className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {savingMeters
                ? 'ກຳລັງບັນທຶກ...'
                : activeDraftBill
                  ? 'ບັນທຶກເຂົ້າບິນສະບັບຮ່າງ'
                  : 'ສ້າງບິນສະບັບຮ່າງ'}
            </button>
          </div>
        </form>
      </DraggableModal>
    </div>
  );
}
