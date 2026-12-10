import React, { useEffect, useState } from 'react';
import {
  Database,
  Download,
  Edit3,
  History,
  Plus,
  Shield,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import {
  ACTION_LABELS,
  BOOTSTRAPPED_OWNER_EMAIL,
  buildDefaultPermissions,
  MODULE_LABELS,
  ROLE_LABELS,
  THAVONE_HOTEL_INFO,
} from '../constants/laos';
import { useRental } from '../context/RentalContext';
import type { ActionKey, ModuleKey, PermissionMatrix, RoleName, StaffInvite, UserProfile } from '../types/rental';
import { emailToInviteId, compressImageToDataUrl } from '../utils/rentalMath';
import { DraggableModal } from './DraggableModal';
import { FormattedNumberInput } from './FormattedNumberInput';

export function SettingsView() {
  const {
    firebaseUser,
    tariffs,
    rentalRules,
    alertConfig,
    hotelProfile,
    loadedSettingIds,
    rooms,
    equipment,
    tenants,
    contracts,
    bills,
    repairs,
    transactions,
    notifications,
    usersList,
    invitesList,
    auditLogs,
    hasPerm,
    isOwner,
    upsertDoc,
    patchDoc,
    hardDeleteDoc,
    confirmDialog,
    toast,
    seedSampleData,
    importLegacyJsonBackup,
    setActiveView,
  } = useRental();

  const [tab, setTab] = useState<'general' | 'users' | 'data' | 'audit'>('general');

  // General settings state
  const [rentRate, setRentRate] = useState(String(tariffs.rentRate));
  const [waterPrice, setWaterPrice] = useState(String(tariffs.waterPrice));
  const [electricityPrice, setElectricityPrice] = useState(String(tariffs.electricityPrice));
  const [garbageFee, setGarbageFee] = useState(String(tariffs.garbageFee));
  const [rulesText, setRulesText] = useState(rentalRules.text);
  const [expiryWarnDays, setExpiryWarnDays] = useState(String(alertConfig.contractExpiryWarnDays));
  const [overdueWarnDays, setOverdueWarnDays] = useState(String(alertConfig.overdueWarnDays));
  const [repairWarnDays, setRepairWarnDays] = useState(String(alertConfig.repairWarnDays));

  // Hotel / Property profile & custom brand state
  const [brandName, setBrandName] = useState(hotelProfile.brandName || THAVONE_HOTEL_INFO.managementBrand);
  const [logoUrl, setLogoUrl] = useState(hotelProfile.logoUrl || '');
  const [hotelName, setHotelName] = useState(hotelProfile.hotelName);
  const [hotelTagline, setHotelTagline] = useState(hotelProfile.tagline);
  const [hotelPhones, setHotelPhones] = useState(hotelProfile.phones);
  const [hotelLocation, setHotelLocation] = useState(hotelProfile.location);
  const [hotelEmail, setHotelEmail] = useState(hotelProfile.email);
  const [checkInTime, setCheckInTime] = useState(hotelProfile.checkInTime);
  const [checkOutTime, setCheckOutTime] = useState(hotelProfile.checkOutTime);

  useEffect(() => {
    setRentRate(String(tariffs.rentRate));
    setWaterPrice(String(tariffs.waterPrice));
    setElectricityPrice(String(tariffs.electricityPrice));
    setGarbageFee(String(tariffs.garbageFee));
  }, [tariffs]);

  useEffect(() => {
    setRulesText(rentalRules.text);
  }, [rentalRules]);

  useEffect(() => {
    setExpiryWarnDays(String(alertConfig.contractExpiryWarnDays));
    setOverdueWarnDays(String(alertConfig.overdueWarnDays));
    setRepairWarnDays(String(alertConfig.repairWarnDays));
  }, [alertConfig]);

  useEffect(() => {
    setBrandName(hotelProfile.brandName || THAVONE_HOTEL_INFO.managementBrand);
    setLogoUrl(hotelProfile.logoUrl || '');
    setHotelName(hotelProfile.hotelName);
    setHotelTagline(hotelProfile.tagline);
    setHotelPhones(hotelProfile.phones);
    setHotelLocation(hotelProfile.location);
    setHotelEmail(hotelProfile.email);
    setCheckInTime(hotelProfile.checkInTime);
    setCheckOutTime(hotelProfile.checkOutTime);
  }, [hotelProfile]);

  // User / Invite Modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editingInvite, setEditingInvite] = useState<StaffInvite | null>(null);
  const [uEmail, setUEmail] = useState('');
  const [uName, setUName] = useState('');
  const [uPhotoUrl, setUPhotoUrl] = useState('');
  const [uRole, setURole] = useState<RoleName>('Staff');
  const [uActive, setUActive] = useState(true);
  const [uPerms, setUPerms] = useState<PermissionMatrix>(buildDefaultPermissions('Staff'));

  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<{
    ok: boolean;
    text: string;
    counts?: Record<string, number>;
    billMonthSpan?: string;
  } | null>(null);
  const [syncAllRooms, setSyncAllRooms] = useState(true);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !hasPerm('settings', 'edit')) return;
    await upsertDoc(
      'settings',
      'tariffs',
      {
        kind: 'tariffs',
        rentRate: Number(rentRate) || 0,
        waterPrice: Number(waterPrice) || 0,
        electricityPrice: Number(electricityPrice) || 0,
        garbageFee: Number(garbageFee) || 0,
        updatedByUid: firebaseUser.uid,
      },
      !loadedSettingIds.includes('tariffs'),
      { module: 'settings', action: 'update', summary: 'ອັບເດດອັດຕາຄ່າເຊົ່າ-ນ້ຳ-ໄຟ' },
    );

    const lines = rulesText
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    await upsertDoc(
      'settings',
      'rentalRules',
      {
        kind: 'rentalRules',
        text: rulesText.trim(),
        lines,
        updatedByUid: firebaseUser.uid,
      },
      !loadedSettingIds.includes('rentalRules'),
    );

    await upsertDoc(
      'settings',
      'alertConfig',
      {
        kind: 'alertConfig',
        contractExpiryWarnDays: Math.max(1, Number(expiryWarnDays) || 15),
        overdueWarnDays: Math.max(1, Number(overdueWarnDays) || 3),
        repairWarnDays: Math.max(1, Number(repairWarnDays) || 3),
        updatedByUid: firebaseUser.uid,
      },
      !loadedSettingIds.includes('alertConfig'),
    );

    const safeBrandName = brandName.trim().slice(0, 120) || THAVONE_HOTEL_INFO.managementBrand;
    const safeLogoUrl = logoUrl.trim().slice(0, 90000);
    const safeHotelName = hotelName.trim().slice(0, 150) || THAVONE_HOTEL_INFO.hotelName;
    await upsertDoc(
      'settings',
      'hotelProfile',
      {
        kind: 'hotelProfile',
        brandName: safeBrandName,
        logoUrl: safeLogoUrl,
        hotelName: safeHotelName,
        tagline: hotelTagline.trim().slice(0, 500),
        location: hotelLocation.trim().slice(0, 300),
        phones: hotelPhones.trim().slice(0, 120),
        email: hotelEmail.trim().slice(0, 200),
        checkInTime: checkInTime.trim().slice(0, 40) || THAVONE_HOTEL_INFO.checkInTime,
        checkOutTime: checkOutTime.trim().slice(0, 40) || THAVONE_HOTEL_INFO.checkOutTime,
        updatedByUid: firebaseUser.uid,
      },
      !loadedSettingIds.includes('hotelProfile'),
      { module: 'settings', action: 'update_hotel_profile', summary: `ອັບເດດຂໍ້ມູນແບຣນ & ທີ່ພັກ: ${safeBrandName} / ${safeHotelName}` },
    );

    if (syncAllRooms) {
      const roomsWithCustom = rooms.filter((r) => !r.deleted && Number(r.defaultRent || 0) > 0);
      for (const r of roomsWithCustom) {
        await patchDoc('rooms', r.id, { defaultRent: 0 });
      }
    }

    toast('ບັນທຶກການຕັ້ງຄ່າລະບົບແລ້ວ', 'success');
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.type === 'image/svg+xml' && file.size <= 35000) {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string' && reader.result.length <= 85000) {
            setLogoUrl(reader.result);
          } else {
            toast('ຂະໜາດໄຟລ໌ໂລໂກ້ໃຫຍ່ເກີນໄປ', 'error');
          }
        };
        reader.readAsDataURL(file);
        return;
      }
      const compressed = await compressImageToDataUrl(file, 256, 40000);
      setLogoUrl(compressed);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'ອັບໂຫຼດໂລໂກ້ບໍ່ສຳເລັດ', 'error');
    }
  };

  const handleStaffPhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 240, 28000);
      setUPhotoUrl(compressed);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'ອັບໂຫຼດຮູບພະນັກງານບໍ່ສຳເລັດ', 'error');
    }
  };

  const openNewInvite = () => {
    setEditingUser(null);
    setEditingInvite(null);
    setUEmail('');
    setUName('');
    setUPhotoUrl('');
    setURole('Staff');
    setUActive(true);
    setUPerms(buildDefaultPermissions('Staff'));
    setUserModalOpen(true);
  };

  const openEditUser = (u: UserProfile) => {
    setEditingUser(u);
    setEditingInvite(null);
    setUEmail(u.email);
    setUName(u.displayName);
    setUPhotoUrl(u.photoUrl || '');
    setURole(u.role);
    setUActive(u.active);
    setUPerms(u.permissions || buildDefaultPermissions(u.role));
    setUserModalOpen(true);
  };

  const openEditInvite = (inv: StaffInvite) => {
    setEditingUser(null);
    setEditingInvite(inv);
    setUEmail(inv.email);
    setUName(inv.displayName);
    setUPhotoUrl(inv.photoUrl || '');
    setURole(inv.role);
    setUActive(inv.active);
    setUPerms(inv.permissions || buildDefaultPermissions(inv.role));
    setUserModalOpen(true);
  };

  const togglePermCell = (mod: ModuleKey, act: ActionKey) => {
    setUPerms((prev) => ({
      ...prev,
      [mod]: {
        ...prev[mod],
        [act]: !prev[mod][act],
      },
    }));
  };

  const handleSaveUserOrInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !isOwner) return;
    const cleanedEmail = uEmail.trim().toLowerCase();
    if (!cleanedEmail || !uName.trim()) {
      toast('ກະລຸນາປ້ອນອີເມວ ແລະ ຊື່ຜູ້ໃຊ້', 'error');
      return;
    }
    const safePhoto = uPhotoUrl.trim().slice(0, 90000);

    if (editingUser) {
      await patchDoc(
        'users',
        editingUser.id,
        {
          displayName: uName.trim(),
          photoUrl: safePhoto,
          role: uRole,
          active: uActive,
          permissions: uPerms,
        },
        { module: 'settings', action: 'update_user', summary: `ອັບເດດສິດຜູ້ໃຊ້ ${cleanedEmail} (${uRole})` },
      );
      // Sync matching invite if exists
      const invId = emailToInviteId(cleanedEmail);
      const matchingInv = invitesList.find((i) => i.id === invId);
      if (matchingInv) {
        await patchDoc('invites', invId, {
          displayName: uName.trim(),
          photoUrl: safePhoto,
          role: uRole,
          active: uActive,
          permissions: uPerms,
        });
      }
      toast('ອັບເດດສິດຜູ້ໃຊ້ສຳເລັດ', 'success');
    } else {
      const invId = editingInvite ? editingInvite.id : emailToInviteId(cleanedEmail);
      await upsertDoc(
        'invites',
        invId,
        {
          email: cleanedEmail,
          displayName: uName.trim(),
          photoUrl: safePhoto,
          role: uRole,
          active: uActive,
          permissions: uPerms,
          createdByUid: editingInvite?.createdByUid || firebaseUser.uid,
        },
        !editingInvite,
        { module: 'settings', action: 'invite_user', summary: `ກຳນົດສິດອີເມວ ${cleanedEmail} (${uRole})` },
      );
      toast('ບັນທຶກຄຳເຊີນ ແລະ ສິດຜູ້ໃຊ້ແລ້ວ', 'success');
    }
    setUserModalOpen(false);
  };

  const handleDeleteInvite = async (inv: StaffInvite) => {
    const ok = await confirmDialog({
      title: 'ລຶບຄຳເຊີນຜູ້ໃຊ້',
      message: `ຕ້ອງການລຶບສິດການເຂົ້າເຖິງຂອງ ${inv.email} ບໍ?`,
      confirmLabel: 'ລຶບ',
      danger: true,
    });
    if (!ok) return;
    await hardDeleteDoc('invites', inv.id);
    toast('ລຶບຄຳເຊີນແລ້ວ', 'success');
  };

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      tariffs,
      rentalRules,
      alertConfig,
      hotelProfile,
      rooms: rooms.filter((r) => !r.deleted),
      equipment: equipment.filter((e) => !e.deleted),
      tenants: tenants.filter((t) => !t.deleted),
      contracts: contracts.filter((c) => !c.deleted),
      bills: bills.filter((b) => !b.deleted),
      repairs: repairs.filter((r) => !r.deleted),
      transactions: transactions.filter((t) => !t.deleted),
      notifications: notifications.filter((n) => !n.deleted),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `room-rental-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLegacyFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    setImportSummary(null);
    try {
      const text = await file.text();
      const res = await importLegacyJsonBackup(text);
      const billMonthSpan =
        res.minBillMonth && res.maxBillMonth
          ? res.minBillMonth === res.maxBillMonth
            ? res.minBillMonth
            : `${res.minBillMonth} – ${res.maxBillMonth}`
          : undefined;
      const summaryText = `ນຳເຂົ້າສຳເລັດ: ${res.counts.rooms || 0} ຫ້ອງ, ${res.counts.tenants || 0} ຜູ້ເຊົ່າ, ${res.counts.contracts || 0} ສັນຍາ, ${res.counts.bills || 0} ບິນ, ${res.counts.repairs || 0} ແຈ້ງສ້ອມ, ${res.counts.transactions || 0} ລາຍການເງິນ`;
      setImportSummary({
        ok: true,
        text: summaryText,
        counts: res.counts,
        billMonthSpan,
      });
      toast(summaryText, 'success');
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'ຮູບແບບໄຟລ໌ JSON ບໍ່ຖືກຕ້ອງ';
      try {
        const parsedErr = JSON.parse(msg);
        if (parsedErr?.error) {
          msg = `ນຳເຂົ້າບໍ່ສຳເລັດ (${parsedErr.path || ''}): ${parsedErr.error}`;
        }
      } catch {
        // keep original error message
      }
      setImportSummary({
        ok: false,
        text: msg,
      });
      toast(msg, 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">ຕັ້ງຄ່າລະບົບ & ການກຳນົດສິດຜູ້ໃຊ້</h1>
          <p className="text-xs text-slate-500 mt-0.5">ກຳນົດອັດຕາຄ່າບໍລິການ, ລະບຽບຫ້ອງເຊົ່າ, ເງື່ອນໄຂການແຈ້ງເຕືອນ ແລະ ສິດພະນັກງານແຕ່ລະຄົນ</p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab('general')}
            className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
              tab === 'general' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            ຂໍ້ມູນທີ່ພັກ, ອັດຕາ &amp; ລະບຽບ
          </button>
          {isOwner && (
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                tab === 'users' ? 'bg-teal-700 text-white' : 'text-slate-600'
              }`}
            >
              ສິດຜູ້ໃຊ້ ({usersList.length + invitesList.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('data')}
            className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
              tab === 'data' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            ສຳຮອງ / ນຳເຂົ້າ JSON
          </button>
          {isOwner && (
            <button
              type="button"
              onClick={() => setTab('audit')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                tab === 'audit' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              ບັນທຶກການໃຊ້ງານ
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: General Settings */}
      {tab === 'general' && (
        <form onSubmit={handleSaveGeneral} className="space-y-5">
          {/* Hotel / Property Identity Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">ຂໍ້ມູນໂຮງແຮມ / ຫົວຂໍ້ໜ້າເວັບ &amp; ເອກະສານ</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  ເມື່ອແກ້ໄຂ ແລະ ບັນທຶກຢູ່ບ່ອນນີ້ ຂໍ້ມູນໃນໜ້າເວັບຫຼັກ, ໜ້າເຂົ້າສູ່ລະບົບ, ແຖບຂ້າງ ແລະ ໃບພິມຈະອັບເດດຕາມອັດຕະໂນມັດ
                </p>
              </div>
              {hasPerm('settings', 'edit') && (
                <button
                  type="button"
                  onClick={() => {
                    setBrandName(THAVONE_HOTEL_INFO.managementBrand);
                    setLogoUrl('');
                    setHotelName(THAVONE_HOTEL_INFO.hotelName);
                    setHotelTagline(THAVONE_HOTEL_INFO.tagline);
                    setHotelPhones(THAVONE_HOTEL_INFO.phones);
                    setHotelLocation(THAVONE_HOTEL_INFO.location);
                    setHotelEmail(THAVONE_HOTEL_INFO.email);
                    setCheckInTime(THAVONE_HOTEL_INFO.checkInTime);
                    setCheckOutTime(THAVONE_HOTEL_INFO.checkOutTime);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  ຄືນຄ່າເລີ່ມຕົ້ນ
                </button>
              )}
            </div>

            {/* Custom Brand Header & Logo Picker */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex items-center gap-3.5 shrink-0">
                <img
                  src={logoUrl.trim() || '/pwa-192x192.png'}
                  alt={brandName || 'Logo'}
                  className="w-16 h-16 rounded-xl border border-slate-200 bg-white object-cover shrink-0"
                />
                {hasPerm('settings', 'edit') && (
                  <div className="space-y-1.5">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      ປ່ຽນໂລໂກ້ເອງ
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          handleLogoUpload(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {logoUrl && (
                      <div>
                        <button
                          type="button"
                          onClick={() => setLogoUrl('')}
                          className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                        >
                          ໃຊ້ໂລໂກ້ເລີ່ມຕົ້ນ
                        </button>
                      </div>
                    )}
                    <p className="text-[11px] text-slate-500">ຮອງຮັບ PNG, JPG, SVG (ສະແດງໃນແຖບຂ້າງ, ເວັບ ແລະ ໃບບິນ)</p>
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ຊື່ຫົວຂໍ້ລະບົບ / ແບຣນ (ປ່ຽນຊື່ Rooms Rental Manage) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  disabled={!hasPerm('settings', 'edit')}
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="Rooms Rental Manage"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-900 disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ຊື່ໂຮງແຮມ / ຫໍພັກ *</label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  disabled={!hasPerm('settings', 'edit')}
                  value={hotelName}
                  onChange={(e) => setHotelName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ເບີໂທຕິດຕໍ່</label>
                <input
                  type="text"
                  maxLength={120}
                  disabled={!hasPerm('settings', 'edit')}
                  value={hotelPhones}
                  onChange={(e) => setHotelPhones(e.target.value)}
                  placeholder="+856 20 22248543-020 55676443"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num disabled:bg-slate-50"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">ທີ່ຢູ່ໂຮງແຮມ</label>
                <input
                  type="text"
                  maxLength={300}
                  disabled={!hasPerm('settings', 'edit')}
                  value={hotelLocation}
                  onChange={(e) => setHotelLocation(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm disabled:bg-slate-50"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">ຄຳອະທິບາຍ / ຫົວຂໍ້ແນະນຳໜ້າເວັບ</label>
                <textarea
                  rows={2}
                  maxLength={500}
                  disabled={!hasPerm('settings', 'edit')}
                  value={hotelTagline}
                  onChange={(e) => setHotelTagline(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm leading-relaxed disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ອີເມວຕິດຕໍ່</label>
                <input
                  type="email"
                  maxLength={200}
                  disabled={!hasPerm('settings', 'edit')}
                  value={hotelEmail}
                  onChange={(e) => setHotelEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm disabled:bg-slate-50"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເວລາເຊັກອິນ</label>
                  <input
                    type="text"
                    maxLength={40}
                    disabled={!hasPerm('settings', 'edit')}
                    value={checkInTime}
                    onChange={(e) => setCheckInTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເວລາເຊັກເອົາ</label>
                  <input
                    type="text"
                    maxLength={40}
                    disabled={!hasPerm('settings', 'edit')}
                    value={checkOutTime}
                    onChange={(e) => setCheckOutTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm disabled:bg-slate-50"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">ອັດຕາຄ່າເຊົ່າ-ນ້ຳ-ໄຟ-ຂີ້ເຫຍື້ອກາງ (ໃຊ້ລວມທຸກຫ້ອງ)</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  ກຳນົດເທື່ອດຽວຢູ່ບ່ອນນີ້ ເພື່ອນຳໃຊ້ຮ່ວມກັນທຸກຫ້ອງ ໂດຍບໍ່ຕ້ອງປ້ອນໃໝ່ເທື່ອລະຫ້ອງ
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຄ່າເຊົ່າຫ້ອງມາດຕະຖານ (₭)</label>
                  <FormattedNumberInput
                    min={0}
                    disabled={!hasPerm('settings', 'edit')}
                    value={rentRate}
                    onValueChange={setRentRate}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຄ່ານ້ຳ / ໜ່ວຍ (₭)</label>
                  <FormattedNumberInput
                    min={0}
                    disabled={!hasPerm('settings', 'edit')}
                    value={waterPrice}
                    onValueChange={setWaterPrice}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຄ່າໄຟ / ໜ່ວຍ (₭)</label>
                  <FormattedNumberInput
                    min={0}
                    disabled={!hasPerm('settings', 'edit')}
                    value={electricityPrice}
                    onValueChange={setElectricityPrice}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຄ່າຂີ້ເຫຍື້ອ / ເດືອນ (₭)</label>
                  <FormattedNumberInput
                    min={0}
                    disabled={!hasPerm('settings', 'edit')}
                    value={garbageFee}
                    onValueChange={setGarbageFee}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
              </div>
              {hasPerm('settings', 'edit') && (
                <label className="flex items-center gap-2 text-xs text-slate-700 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncAllRooms}
                    onChange={(e) => setSyncAllRooms(e.target.checked)}
                  />
                  ໃຊ້ຄ່າເຊົ່າກາງນີ້ກັບທຸກຫ້ອງອັດຕະໂນມັດເມື່ອບັນທຶກ
                </label>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">ເງື່ອນໄຂການແຈ້ງເຕືອນອັດຕະໂນມັດ</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເຕືອນກ່ອນໝົດສັນຍາ (ວັນ)</label>
                  <input
                    type="number"
                    min={1}
                    disabled={!hasPerm('settings', 'edit')}
                    value={expiryWarnDays}
                    onChange={(e) => setExpiryWarnDays(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເຕືອນບິນຄ້າງເກີນ (ວັນ)</label>
                  <input
                    type="number"
                    min={1}
                    disabled={!hasPerm('settings', 'edit')}
                    value={overdueWarnDays}
                    onChange={(e) => setOverdueWarnDays(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເຕືອນງານສ້ອມຄ້າງ (ວັນ)</label>
                  <input
                    type="number"
                    min={1}
                    disabled={!hasPerm('settings', 'edit')}
                    value={repairWarnDays}
                    onChange={(e) => setRepairWarnDays(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">ລະບຽບການເຊົ່າຫ້ອງ (ຈະບັນທຶກແນບກັບສັນຍາໃໝ່)</h2>
            <textarea
              rows={6}
              disabled={!hasPerm('settings', 'edit')}
              value={rulesText}
              onChange={(e) => setRulesText(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm leading-relaxed"
            />
            {hasPerm('settings', 'edit') && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                >
                  ບັນທຶກການຕັ້ງຄ່າທັງໝົດ
                </button>
              </div>
            )}
          </div>
        </form>
      )}

      {/* TAB 2: User & Role Permission Management (Owner Only) */}
      {tab === 'users' && isOwner && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-teal-700" />
                  ຜູ້ໃຊ້ງານ & ການກຳນົດສິດລະອຽດ (RBAC)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  ເພີ່ມອີເມວ Google ຂອງພະນັກງານ ແລະ ກຳນົດສິດແຕ່ລະໜ້າຈໍໄດ້ທັງ 5 ລະດັບ (ເບິ່ງ, ເພີ່ມ, ແກ້ໄຂ, ລຶບ, ອະນຸມັດ)
                </p>
              </div>
              <button
                type="button"
                onClick={openNewInvite}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                ເພີ່ມຜູ້ໃຊ້ / ກຳນົດສິດໃໝ່
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">ຊື່ຜູ້ໃຊ້</th>
                    <th className="py-2.5 px-3">ອີເມວ Google</th>
                    <th className="py-2.5 px-3">ບົດບາດ</th>
                    <th className="py-2.5 px-3">ສະຖານະ</th>
                    <th className="py-2.5 px-3 text-right">ຈັດການ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usersList.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-[11px] font-bold shrink-0 overflow-hidden border border-slate-200">
                            {u.photoUrl ? (
                              <img src={u.photoUrl} alt={u.displayName} className="w-full h-full object-cover" />
                            ) : (
                              (u.displayName || 'U').slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <span>{u.displayName}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-slate-600">{u.email}</td>
                      <td className="py-2.5 px-3 font-semibold text-teal-800">{ROLE_LABELS[u.role]}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            u.active ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {u.active ? 'ເປີດໃຊ້ງານ' : 'ລະງັບ'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {u.email.toLowerCase() !== BOOTSTRAPPED_OWNER_EMAIL && (
                          <button
                            type="button"
                            onClick={() => openEditUser(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" /> ແກ້ໄຂສິດ
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {invitesList
                    .filter((inv) => !usersList.some((u) => u.email.toLowerCase() === inv.email.toLowerCase()))
                    .map((inv) => (
                      <tr key={inv.id} className="bg-amber-50/30">
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-[11px] font-bold shrink-0 overflow-hidden border border-amber-200">
                              {inv.photoUrl ? (
                                <img src={inv.photoUrl} alt={inv.displayName} className="w-full h-full object-cover" />
                              ) : (
                                (inv.displayName || 'U').slice(0, 2).toUpperCase()
                              )}
                            </div>
                            <span>{inv.displayName}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-slate-600">{inv.email}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-700">{ROLE_LABELS[inv.role]}</td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-800">
                            ລໍຖ້າເຂົ້າສູ່ລະບົບຄັ້ງທຳອິດ
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditInvite(inv)}
                              className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteInvite(inv)}
                              className="p-1.5 rounded border border-slate-200 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Backup & Legacy Import */}
      {tab === 'data' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">ສຳຮອງຂໍ້ມູນເປັນ JSON</h3>
                <p className="text-xs text-slate-500 mt-1">ດາວໂຫຼດຂໍ້ມູນທັງໝົດໃນຖານຂໍ້ມູນໃໝ່ເກັບໄວ້ໃນເຄື່ອງ</p>
              </div>
              <button
                type="button"
                onClick={handleExportBackup}
                className="mt-4 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                ສົ່ງອອກ JSON Backup
              </button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">ນຳເຂົ້າຂໍ້ມູນສຳຮອງ (JSON)</h3>
                <p className="text-xs text-slate-500 mt-1">
                  ນຳເຂົ້າໄຟລ໌ Backup JSON ຈາກແອັບນີ້ ຫຼື ຈາກລະບົບ Google Sheets ເກົ່າ (rental12-backup) ໄດ້ທັງສອງແບບ
                </p>
              </div>
              <label className="mt-4 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer">
                <Upload className="w-4 h-4" />
                {importing ? 'ກຳລັງນຳເຂົ້າ...' : 'ເລືອກໄຟລ໌ JSON ສຳຮອງ'}
                <input
                  type="file"
                  accept=".json,application/json"
                  disabled={importing}
                  className="hidden"
                  onChange={handleLegacyFileImport}
                />
              </label>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">ໂຫຼດຂໍ້ມູນຕົວຢ່າງທົດລອງ</h3>
                <p className="text-xs text-slate-500 mt-1">ສ້າງຫ້ອງ 01–06, ຜູ້ເຊົ່າ, ສັນຍາ, ບິນ ແລະ ລາຍການແຈ້ງເຕືອນຕົວຢ່າງ</p>
              </div>
              <button
                type="button"
                onClick={seedSampleData}
                className="mt-4 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-teal-300 bg-teal-50 text-teal-900 text-xs font-semibold hover:bg-teal-100 cursor-pointer"
              >
                <Database className="w-4 h-4" />
                ໂຫຼດຂໍ້ມູນຕົວຢ່າງ
              </button>
            </div>
          </div>

          {importSummary && (
            <div
              className={`rounded-xl border p-4 text-xs space-y-2 ${
                importSummary.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold">
                  {importSummary.ok ? 'ຜົນການນຳເຂົ້າຂໍ້ມູນ JSON' : 'ການນຳເຂົ້າຂໍ້ມູນ JSON ມີຂໍ້ຜິດພາດ'}
                </p>
                {importSummary.ok && (
                  <button
                    type="button"
                    onClick={() => setActiveView('bills')}
                    className="px-3 py-1.5 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800 cursor-pointer"
                  >
                    ໄປໜ້າບິນ & ຮັບເງິນ
                  </button>
                )}
              </div>
              <p className="break-words">{importSummary.text}</p>
              {importSummary.ok && importSummary.counts && (
                <div className="flex flex-wrap gap-3 text-[11px] font-semibold pt-1">
                  <span>ຫ້ອງ: {importSummary.counts.rooms || 0}</span>
                  <span>ຜູ້ເຊົ່າ: {importSummary.counts.tenants || 0}</span>
                  <span>ສັນຍາ: {importSummary.counts.contracts || 0}</span>
                  <span>ບິນ: {importSummary.counts.bills || 0}</span>
                  <span>ແຈ້ງສ້ອມ: {importSummary.counts.repairs || 0}</span>
                  <span>ການເງິນ: {importSummary.counts.transactions || 0}</span>
                  {importSummary.billMonthSpan && (
                    <span className="text-teal-800">ຊ່ວງເດືອນບິນທີ່ນຳເຂົ້າ: {importSummary.billMonthSpan}</span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Audit Log */}
      {tab === 'audit' && isOwner && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-500" />
            <h2 className="text-sm font-bold text-slate-900">ປະຫວັດການດຳເນີນງານໃນລະບົບ (Audit Trail)</h2>
          </div>
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">ຍັງບໍ່ມີບັນທຶກ</div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900">{log.actorName || log.actorEmail}</span>{' '}
                    <span className="text-slate-500">[{log.module} / {log.action}]</span> —{' '}
                    <span className="text-slate-700">{log.summary}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* User Permission Modal */}
      {userModalOpen && (
        <DraggableModal
          open={userModalOpen}
          onClose={() => setUserModalOpen(false)}
          maxWidthClass="max-w-2xl"
          title={editingUser ? `ແກ້ໄຂສິດ: ${editingUser.email}` : 'ກຳນົດສິດຜູ້ໃຊ້ງານໃໝ່'}
        >
            <form onSubmit={handleSaveUserOrInvite} className="space-y-4">
              {/* Staff Profile Photo */}
              <div className="flex items-center gap-4 p-3 rounded-xl border border-slate-200 bg-slate-50/60">
                <div className="w-14 h-14 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-sm font-bold shrink-0 overflow-hidden border border-slate-300">
                  {uPhotoUrl ? (
                    <img src={uPhotoUrl} alt={uName || 'Staff'} className="w-full h-full object-cover" />
                  ) : (
                    (uName || uEmail || 'U').slice(0, 2).toUpperCase()
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <p className="text-xs font-bold text-slate-800">ຮູບພະນັກງານ / ຜູ້ນຳໃຊ້ສິດ</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      {uPhotoUrl ? 'ປ່ຽນຮູບພະນັກງານ' : 'ອັບໂຫຼດຮູບພະນັກງານ'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          handleStaffPhotoUpload(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {uPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setUPhotoUrl('')}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        ລຶບຮູບ
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ອີເມວ Google *</label>
                  <input
                    type="email"
                    required
                    disabled={Boolean(editingUser || editingInvite)}
                    value={uEmail}
                    onChange={(e) => setUEmail(e.target.value)}
                    placeholder="staff@gmail.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຊື່ສະແດງ *</label>
                  <input
                    required
                    value={uName}
                    onChange={(e) => setUName(e.target.value)}
                    placeholder="ທ້າວ ກ..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ບົດບາດ (Role Preset)</label>
                  <select
                    value={uRole}
                    onChange={(e) => {
                      const nextRole = e.target.value as RoleName;
                      setURole(nextRole);
                      setUPerms(buildDefaultPermissions(nextRole));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {(Object.keys(ROLE_LABELS) as RoleName[]).map((rKey) => (
                      <option key={rKey} value={rKey}>
                        {ROLE_LABELS[rKey]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <input type="checkbox" checked={uActive} onChange={(e) => setUActive(e.target.checked)} />
                    ເປີດໃຊ້ງານບັນຊີນີ້
                  </label>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-2 px-3">ໂມດູນ / ໜ້າຈໍ</th>
                      {ACTION_LABELS.map((a) => (
                        <th key={a.key} className="py-2 px-2 text-center">
                          {a.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {MODULE_LABELS.map((m) => (
                      <tr key={m.key}>
                        <td className="py-2 px-3 font-medium text-slate-800">{m.label}</td>
                        {ACTION_LABELS.map((a) => (
                          <td key={a.key} className="py-2 px-2 text-center">
                            <input
                              type="checkbox"
                              checked={Boolean(uPerms[m.key]?.[a.key])}
                              onChange={() => togglePermCell(m.key, a.key)}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  ຍົກເລີກ
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  ບັນທຶກສິດຜູ້ໃຊ້
                </button>
              </div>
            </form>
        </DraggableModal>
      )}
    </div>
  );
}
