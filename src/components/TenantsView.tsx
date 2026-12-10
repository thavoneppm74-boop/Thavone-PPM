import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  Edit3,
  FileText,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import { LAOS_DISTRICTS, LAOS_PROVINCES, OTHER_LOCATION_OPTION, resolveProvinceKey } from '../constants/laos';
import { useRental } from '../context/RentalContext';
import type { ContractRecord, TenantRecord } from '../types/rental';
import {
  buildWhatsAppHref,
  classifyTenantTenure,
  compressImageToDataUrl,
  findRoomContract,
  formatDateLao,
  formatPhoneLao,
  makeSafeId,
  normalizeRoomKey,
  todayIso,
} from '../utils/rentalMath';
import { DraggableModal } from './DraggableModal';

export function TenantsView() {
  const {
    firebaseUser,
    rooms,
    tenants,
    contracts,
    bills,
    hasPerm,
    upsertDoc,
    softDeleteDoc,
    confirmDialog,
    toast,
    openContractComposer,
  } = useRental();

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'past'>('all');
  const [cardFilter, setCardFilter] = useState<'all' | 'has_card' | 'no_card'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState<TenantRecord | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{
    title: string;
    src?: string;
    tenant?: TenantRecord;
  } | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [secondaryPhone, setSecondaryPhone] = useState('');
  const [identityNo, setIdentityNo] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [village, setVillage] = useState('');
  const [address, setAddress] = useState('');
  const [profileImage, setProfileImage] = useState('');
  const [idCardImage, setIdCardImage] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const [returningTenant, setReturningTenant] = useState(false);
  const [previousTenantId, setPreviousTenantId] = useState('');
  const [customProvinceMode, setCustomProvinceMode] = useState(false);
  const [customDistrictMode, setCustomDistrictMode] = useState(false);
  const [notes, setNotes] = useState('');

  const today = todayIso();
  const activeTenants = useMemo(() => tenants.filter((t) => !t.deleted), [tenants]);

  const canonicalActiveContractIds = useMemo(() => {
    const roomKeys = new Set<string>();
    rooms.filter((r) => !r.deleted).forEach((r) => roomKeys.add(normalizeRoomKey(r.room)));
    contracts.filter((c) => !c.deleted && c.status === 'active').forEach((c) => roomKeys.add(normalizeRoomKey(c.room)));
    const ids = new Set<string>();
    for (const rKey of roomKeys) {
      const c = findRoomContract(contracts, rKey, today);
      if (c) ids.add(c.id);
    }
    return ids;
  }, [rooms, contracts, today]);

  const enrichedTenants = useMemo(() => {
    return activeTenants
      .map((t) => {
        const tenantContracts = contracts
          .filter((c) => !c.deleted && c.tenantId === t.id)
          .sort((a, b) => b.moveIn.localeCompare(a.moveIn));
        const activeContract: ContractRecord | undefined = tenantContracts.find((c) => canonicalActiveContractIds.has(c.id));
        const hasIdCard = Boolean((t.idCardImage || '').trim() || (t.identityNo || '').trim());
        return { tenant: t, tenantContracts, activeContract, hasIdCard };
      })
      .filter(({ tenant, activeContract, hasIdCard }) => {
        if (filterMode === 'active' && !activeContract) return false;
        if (filterMode === 'past' && activeContract) return false;
        if (cardFilter === 'has_card' && !hasIdCard) return false;
        if (cardFilter === 'no_card' && hasIdCard) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            tenant.name.toLowerCase().includes(q) ||
            (tenant.phone || '').toLowerCase().includes(q) ||
            (tenant.identityNo || '').toLowerCase().includes(q) ||
            (tenant.emergencyName || '').toLowerCase().includes(q) ||
            (tenant.emergencyPhone || '').toLowerCase().includes(q) ||
            (activeContract?.room || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        const aRoom = a.activeContract?.room || '';
        const bRoom = b.activeContract?.room || '';
        if (aRoom && !bRoom) return -1;
        if (!aRoom && bRoom) return 1;
        if (aRoom && bRoom) {
          const cmp = aRoom.localeCompare(bRoom, undefined, { numeric: true });
          if (cmp !== 0) return cmp;
        }
        return a.tenant.name.localeCompare(b.tenant.name, 'lo');
      });
  }, [activeTenants, contracts, canonicalActiveContractIds, filterMode, cardFilter, search]);

  const applyTenantPrefill = (source: TenantRecord) => {
    setName(source.name || '');
    setPhone(source.phone || '');
    setSecondaryPhone(source.secondaryPhone || '');
    setIdentityNo(source.identityNo || '');
    setEmergencyName(source.emergencyName || '');
    setEmergencyPhone(source.emergencyPhone || '');
    const rawProv = (source.province || '').trim();
    const matchedProv = resolveProvinceKey(rawProv);
    const srcProv = matchedProv || rawProv;
    const srcDist = (source.district || '').trim();
    setProvince(srcProv);
    setDistrict(srcDist);
    setCustomProvinceMode(Boolean(rawProv && !matchedProv));
    const provDistricts = matchedProv ? LAOS_DISTRICTS[matchedProv] || [] : [];
    setCustomDistrictMode(Boolean(srcDist && (provDistricts.length === 0 || !provDistricts.includes(srcDist))));
    setVillage(source.village || '');
    setAddress(source.address || '');
    setProfileImage(source.profileImage || '');
    setIdCardImage(source.idCardImage || '');
    setWhatsappOptIn(source.whatsappOptIn ?? true);
    setNotes(source.notes || '');
  };

  const openModal = (t: TenantRecord | null) => {
    setEditingTenant(t);
    const rawProv = (t?.province || '').trim();
    const matchedProv = resolveProvinceKey(rawProv);
    const prov = matchedProv || rawProv;
    const dist = (t?.district || '').trim();
    const provList = matchedProv ? LAOS_DISTRICTS[matchedProv] || [] : [];
    setName(t?.name || '');
    setPhone(t?.phone || '');
    setSecondaryPhone(t?.secondaryPhone || '');
    setIdentityNo(t?.identityNo || '');
    setEmergencyName(t?.emergencyName || '');
    setEmergencyPhone(t?.emergencyPhone || '');
    setProvince(prov);
    setDistrict(dist);
    setCustomProvinceMode(Boolean(rawProv && !matchedProv));
    setCustomDistrictMode(Boolean(dist && (provList.length === 0 || !provList.includes(dist))));
    setVillage(t?.village || '');
    setAddress(t?.address || '');
    setProfileImage(t?.profileImage || '');
    setIdCardImage(t?.idCardImage || '');
    setWhatsappOptIn(t?.whatsappOptIn ?? true);
    setReturningTenant(Boolean(t?.returningTenant || t?.previousTenantId));
    setPreviousTenantId(t?.previousTenantId || '');
    setNotes(t?.notes || '');
    setModalOpen(true);
  };

  const handleImageUpload = async (file: File | undefined, target: 'profile' | 'idCard') => {
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      if (target === 'profile') setProfileImage(compressed);
      else setIdCardImage(compressed);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'ອັບໂຫຼດຮູບບໍ່ສຳເລັດ', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!name.trim()) {
      toast('ກະລຸນາປ້ອນຊື່ຜູ້ເຊົ່າ', 'error');
      return;
    }

    const id = editingTenant ? editingTenant.id : makeSafeId('tenant');
    await upsertDoc(
      'tenants',
      id,
      {
        name: name.trim(),
        phone: phone.trim(),
        secondaryPhone: secondaryPhone.trim(),
        identityNo: identityNo.trim(),
        emergencyName: emergencyName.trim(),
        emergencyPhone: emergencyPhone.trim(),
        province: province.trim(),
        district: district.trim(),
        village: village.trim(),
        address: address.trim(),
        profileImage,
        idCardImage,
        whatsappOptIn,
        previousTenantId: returningTenant ? previousTenantId : '',
        returningTenant,
        notes: notes.trim(),
        deleted: false,
        createdByUid: editingTenant?.createdByUid || firebaseUser.uid,
      },
      !editingTenant,
      { module: 'tenants', action: editingTenant ? 'update' : 'create', summary: `${editingTenant ? 'ແກ້ໄຂ' : 'ເພີ່ມ'}ຂໍ້ມູນຜູ້ເຊົ່າ ${name.trim()}` },
    );

    setModalOpen(false);
    toast('ບັນທຶກຂໍ້ມູນຜູ້ເຊົ່າແລ້ວ', 'success');
  };

  const handleDelete = async (t: TenantRecord) => {
    const active = contracts.some((c) => canonicalActiveContractIds.has(c.id) && c.tenantId === t.id);
    if (active) {
      toast('ບໍ່ສາມາດລຶບຜູ້ເຊົ່າທີ່ຍັງມີສັນຍາເຊົ່າກຳລັງເຊົ່າຢູ່ໄດ້', 'error');
      return;
    }
    const ok = await confirmDialog({
      title: `ຢືນຢັນການລຶບຜູ້ເຊົ່າ ${t.name}`,
      message: 'ຂໍ້ມູນປະຫວັດຜູ້ເຊົ່າຈະຖືກປິດສະແດງຜົນ. ຕ້ອງການລຶບບໍ?',
      confirmLabel: 'ລຶບຂໍ້ມູນ',
      danger: true,
    });
    if (!ok) return;
    await softDeleteDoc('tenants', t.id, { module: 'tenants', action: 'delete', summary: `ລຶບຜູ້ເຊົ່າ ${t.name}` });
    toast('ລຶບຂໍ້ມູນຜູ້ເຊົ່າແລ້ວ', 'success');
  };

  const matchedProvinceKey = !customProvinceMode ? resolveProvinceKey(province) : '';
  const districtOptions = matchedProvinceKey ? LAOS_DISTRICTS[matchedProvinceKey] || [] : [];
  const returningCandidates = useMemo(
    () =>
      activeTenants
        .filter((x) => !editingTenant || x.id !== editingTenant.id)
        .sort((a, b) => a.name.localeCompare(b.name, 'lo')),
    [activeTenants, editingTenant],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">ຂໍ້ມູນຜູ້ເຊົ່າ & ປະຫວັດການພັກອາໄສ</h1>
          <p className="text-xs text-slate-500 mt-0.5">ຈັດເກັບຂໍ້ມູນຕົວຕົນ, ບັດປະຈຳຕົວ, ຜູ້ຕິດຕໍ່ສຸກເສີນ, ທີ່ຢູ່ 18 ແຂວງ ແລະ ປະຫວັດສັນຍາທຸກຮອບ</p>
        </div>
        {hasPerm('tenants', 'create') && (
          <button
            type="button"
            onClick={() => openModal(null)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            ເພີ່ມຜູ້ເຊົ່າໃໝ່
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ຄົ້ນຫາຊື່, ເບີໂທ, ເລກບັດ, ຫ້ອງ..."
            className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            {[
              { k: 'all', label: 'ທັງໝົດ' },
              { k: 'active', label: 'ກຳລັງເຊົ່າຢູ່' },
              { k: 'past', label: 'ຍ້າຍອອກແລ້ວ' },
            ].map((f) => (
              <button
                key={f.k}
                type="button"
                onClick={() => setFilterMode(f.k as typeof filterMode)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  filterMode === f.k ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="h-5 w-px bg-slate-200 hidden sm:block" />
          <div className="flex items-center gap-1.5">
            {[
              { k: 'all', label: 'ບັດທັງໝົດ' },
              { k: 'has_card', label: 'ມີບັດ' },
              { k: 'no_card', label: 'ບໍ່ມີບັດ' },
            ].map((c) => (
              <button
                key={c.k}
                type="button"
                onClick={() => setCardFilter(c.k as typeof cardFilter)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  cardFilter === c.k
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {c.k === 'has_card' && <CreditCard className="w-3 h-3" />}
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {enrichedTenants.length === 0 ? (
          <div className="p-10 text-center">
            <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">ບໍ່ພົບຂໍ້ມູນຜູ້ເຊົ່າ</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="py-3 px-4">ຂໍ້ມູນຜູ້ເຊົ່າ</th>
                  <th className="py-3 px-4">ເບີໂທ / WhatsApp</th>
                  <th className="py-3 px-4">ທີ່ຢູ່</th>
                  <th className="py-3 px-4">ຫ້ອງປັດຈຸບັນ / ປະຫວັດ</th>
                  <th className="py-3 px-4">ຜູ້ຕິດຕໍ່ສຸກເສີນ</th>
                  <th className="py-3 px-4 text-right">ຈັດການ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {enrichedTenants.map(({ tenant, tenantContracts, activeContract, hasIdCard }) => {
                  const waHref = buildWhatsAppHref(tenant.phone, `ສະບາຍດີທ່ານ ${tenant.name}`);
                  const phoneFormatted = formatPhoneLao(tenant.phone);
                  const emergencyFormatted = formatPhoneLao(tenant.emergencyPhone);
                  const tenure = classifyTenantTenure({
                    tenant,
                    allContracts: contracts,
                    focusContract: activeContract || tenantContracts[0],
                    bills,
                    today,
                  });
                  return (
                    <tr key={tenant.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              tenant.profileImage &&
                              setLightboxImg({ title: tenant.name, src: tenant.profileImage, tenant })
                            }
                            className="w-9 h-9 rounded-full bg-slate-200 text-slate-700 font-bold flex items-center justify-center overflow-hidden shrink-0 cursor-pointer"
                          >
                            {tenant.profileImage ? (
                              <img src={tenant.profileImage} alt={tenant.name} className="w-full h-full object-cover" />
                            ) : (
                              tenant.name.slice(0, 2).toUpperCase()
                            )}
                          </button>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-bold text-slate-900">{tenant.name}</p>
                              {tenure.kind !== 'none' && (
                                <span
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                                    tenure.kind === 'returning'
                                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                      : tenure.kind === 'continuous_veteran'
                                        ? 'bg-teal-50 text-teal-800 border-teal-200'
                                        : 'bg-sky-50 text-sky-700 border-sky-200'
                                  }`}
                                >
                                  {tenure.fullLabel}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  if (hasIdCard) {
                                    setLightboxImg({
                                      title: `ບັດປະຈຳຕົວ - ${tenant.name}`,
                                      src: tenant.idCardImage || undefined,
                                      tenant,
                                    });
                                  } else if (hasPerm('tenants', 'edit')) {
                                    openModal(tenant);
                                  }
                                }}
                                title={hasIdCard ? 'ກົດເພື່ອເບິ່ງບັດປະຈຳຕົວ' : 'ກົດເພື່ອເພີ່ມບັດປະຈຳຕົວ'}
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold transition-colors cursor-pointer ${
                                  tenant.idCardImage
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                    : tenant.identityNo
                                      ? 'bg-teal-50 text-teal-700 border border-teal-200 hover:bg-teal-100'
                                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                                }`}
                              >
                                <CreditCard className="w-2.5 h-2.5" />
                                {tenant.idCardImage ? 'ມີບັດ' : tenant.identityNo ? 'ມີເລກບັດ' : 'ບໍ່ມີບັດ'}
                              </button>
                            </div>
                            <p className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                              ເລກບັດ: {tenant.identityNo || '—'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono-num">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 text-slate-900">
                            <Phone className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                            {phoneFormatted ? (
                              <a
                                href={`tel:${phoneFormatted.replace(/\s+/g, '')}`}
                                className="hover:text-teal-700 hover:underline font-semibold"
                              >
                                {phoneFormatted}
                              </a>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </span>
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[10px] font-semibold"
                            >
                              <MessageCircle className="w-3 h-3" /> WA
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-[200px]">
                        <p className="truncate">
                          {[tenant.village, tenant.district, tenant.province].filter(Boolean).join(', ') ||
                            tenant.address ||
                            '—'}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        {activeContract ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-bold">
                              <UserCheck className="w-3 h-3" /> ຫ້ອງ {activeContract.room}
                            </span>
                            <p className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
                              ຮອບທີ {tenantContracts.length} · ໝົດ {formatDateLao(activeContract.moveOut)}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-500 font-mono-num">
                            {tenantContracts.length > 0 ? `ເຄີຍເຊົ່າ ${tenantContracts.length} ຮອບ` : 'ຍັງບໍ່ມີສັນຍາ'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {tenant.emergencyName || emergencyFormatted ? (
                          <div>
                            <p className="font-semibold text-slate-900">{tenant.emergencyName || '—'}</p>
                            {emergencyFormatted ? (
                              <p className="text-[11px] text-slate-600 font-mono-num inline-flex items-center gap-1 mt-0.5">
                                <Phone className="w-3 h-3 text-teal-700 shrink-0" />
                                <a
                                  href={`tel:${emergencyFormatted.replace(/\s+/g, '')}`}
                                  className="hover:text-teal-700 hover:underline"
                                >
                                  {emergencyFormatted}
                                </a>
                              </p>
                            ) : (
                              <p className="text-[11px] text-slate-400 mt-0.5">—</p>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          {hasPerm('contracts', 'create') && (
                            <button
                              type="button"
                              onClick={() => openContractComposer({ tenantId: tenant.id })}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                activeContract
                                  ? 'border-slate-200 text-slate-700 hover:bg-slate-50'
                                  : 'border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100'
                              }`}
                              title="ສ້າງສັນຍາເຊົ່າໃຫ້ຜູ້ເຊົ່ານີ້"
                            >
                              <FileText className="w-3 h-3" />
                              ສ້າງສັນຍາ
                            </button>
                          )}
                          {hasPerm('tenants', 'edit') && (
                            <button
                              type="button"
                              onClick={() => openModal(tenant)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                              title="ແກ້ໄຂ"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {hasPerm('tenants', 'delete') && (
                            <button
                              type="button"
                              onClick={() => handleDelete(tenant)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              title="ລຶບ"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Tenant Form Modal */}
      {modalOpen && (
        <DraggableModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          maxWidthClass="max-w-2xl"
          title={editingTenant ? `ແກ້ໄຂຂໍ້ມູນຜູ້ເຊົ່າ: ${editingTenant.name}` : 'ເພີ່ມຜູ້ເຊົ່າໃໝ່'}
        >
            <form onSubmit={handleSave} className="space-y-4">
              {/* Returning Tenant Selector & Auto-fill */}
              <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-3 space-y-2.5">
                <label className="flex items-center gap-2 text-xs font-bold text-indigo-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={returningTenant}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setReturningTenant(checked);
                      if (!checked) setPreviousTenantId('');
                    }}
                  />
                  ເປັນຜູ້ເຊົ່າເກົ່າກັບມາເຊົ່າຕື່ມ? (ດຶງຂໍ້ມູນປະຫວັດເກົ່າມາແກ້ໄຂຕໍ່ໄດ້ທັນທີ)
                </label>

                {returningTenant && returningCandidates.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                    <select
                      value={previousTenantId}
                      onChange={(e) => {
                        const selId = e.target.value;
                        setPreviousTenantId(selId);
                        const match = returningCandidates.find((x) => x.id === selId);
                        if (match) applyTenantPrefill(match);
                      }}
                      className="w-full px-3 py-1.5 rounded-lg border border-indigo-300 bg-white text-xs"
                    >
                      <option value="">-- ເລືອກຊື່ຜູ້ເຊົ່າເກົ່າເພື່ອດຶງຂໍ້ມູນ --</option>
                      {returningCandidates.map((cand) => (
                        <option key={cand.id} value={cand.id}>
                          {cand.name} {cand.phone ? `(${formatPhoneLao(cand.phone)})` : ''}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-indigo-800">
                      ເລືອກຊື່ແລ້ວຂໍ້ມູນເບີໂທ, ບັດ, ທີ່ຢູ່ ແລະ ຮູບເກົ່າຈະສະແດງຂຶ້ນທັນທີ (ສາມາດແກ້ໄຂໄດ້)
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຊື່ ແລະ ນາມສະກຸນ *</label>
                  <input
                    required
                    list={returningTenant ? 'returning-tenant-names' : undefined}
                    value={name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setName(val);
                      if (returningTenant && !editingTenant) {
                        const exact = returningCandidates.find(
                          (x) => x.name.trim().toLowerCase() === val.trim().toLowerCase(),
                        );
                        if (exact && exact.id !== previousTenantId) {
                          setPreviousTenantId(exact.id);
                          applyTenantPrefill(exact);
                        }
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-teal-600"
                  />
                  {returningTenant && (
                    <datalist id="returning-tenant-names">
                      {returningCandidates.map((cand) => (
                        <option key={cand.id} value={cand.name} />
                      ))}
                    </datalist>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເລກບັດປະຈຳຕົວ / ໜັງສືຜ່ານແດນ</label>
                  <input
                    value={identityNo}
                    onChange={(e) => setIdentityNo(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເບີໂທຫຼັກ (WhatsApp)</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="020..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເບີໂທສຳຮອງ</label>
                  <input
                    value={secondaryPhone}
                    onChange={(e) => setSecondaryPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຊື່ຜູ້ຕິດຕໍ່ສຸກເສີນ</label>
                  <input
                    value={emergencyName}
                    onChange={(e) => setEmergencyName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເບີຕິດຕໍ່ສຸກເສີນ</label>
                  <input
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num focus:outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ແຂວງ</label>
                  <select
                    value={customProvinceMode ? OTHER_LOCATION_OPTION : province}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === OTHER_LOCATION_OPTION) {
                        setCustomProvinceMode(true);
                        setProvince('');
                        setCustomDistrictMode(true);
                        setDistrict('');
                      } else {
                        setCustomProvinceMode(false);
                        setProvince(val);
                        setCustomDistrictMode(false);
                        setDistrict('');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="">-- ເລືອກແຂວງ --</option>
                    {LAOS_PROVINCES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                    <option value={OTHER_LOCATION_OPTION}>ອື່ນໆ (ປ້ອນຊື່ແຂວງເອງ)</option>
                  </select>
                  {customProvinceMode && (
                    <input
                      value={province}
                      onChange={(e) => setProvince(e.target.value)}
                      placeholder="ລະບຸຊື່ແຂວງ / ຕ່າງປະເທດ..."
                      className="mt-1.5 w-full px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50/30 text-sm"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເມືອງ</label>
                  <select
                    disabled={!customProvinceMode && !matchedProvinceKey}
                    value={
                      !customProvinceMode && !matchedProvinceKey
                        ? ''
                        : customProvinceMode || customDistrictMode
                          ? OTHER_LOCATION_OPTION
                          : district
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === OTHER_LOCATION_OPTION) {
                        setCustomDistrictMode(true);
                        setDistrict('');
                      } else {
                        setCustomDistrictMode(false);
                        setDistrict(val);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    {!customProvinceMode && !matchedProvinceKey ? (
                      <option value="">-- ເລືອກແຂວງກ່ອນ --</option>
                    ) : (
                      <>
                        {districtOptions.length > 0 && <option value="">-- ເລືອກເມືອງ --</option>}
                        {districtOptions.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                        <option value={OTHER_LOCATION_OPTION}>ອື່ນໆ (ປ້ອນຊື່ເມືອງເອງ)</option>
                      </>
                    )}
                  </select>
                  {(customProvinceMode || customDistrictMode) && (
                    <input
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      placeholder="ລະບຸຊື່ເມືອງເອງ..."
                      className="mt-1.5 w-full px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50/30 text-sm"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ບ້ານ</label>
                  <input
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ທີ່ຢູ່ເພີ່ມເຕີມ</label>
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">ຮູບຜູ້ເຊົ່າ</label>
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> ເລືອກຮູບ
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageUpload(e.target.files?.[0], 'profile')}
                    />
                  </label>
                  {profileImage && (
                    <img src={profileImage} alt="Preview" className="mt-2 h-20 w-20 object-cover rounded-lg border border-slate-200" />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">ຮູບບັດປະຈຳຕົວ</label>
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> ເລືອກຮູບບັດ
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageUpload(e.target.files?.[0], 'idCard')}
                    />
                  </label>
                  {idCardImage && (
                    <button
                      type="button"
                      onClick={() => setLightboxImg({ title: `ບັດປະຈຳຕົວ - ${name || 'ຜູ້ເຊົ່າ'}`, src: idCardImage })}
                      className="block mt-2 cursor-pointer"
                      title="ກົດເພື່ອຂະຫຍາຍເບິ່ງຮູບບັດ"
                    >
                      <img src={idCardImage} alt="ID Card" className="h-20 w-32 object-cover rounded-lg border border-slate-200 hover:opacity-90" />
                    </button>
                  )}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={whatsappOptIn}
                  onChange={(e) => setWhatsappOptIn(e.target.checked)}
                />
                ຍິນຍອມຮັບການແຈ້ງເຕືອນບິນ ແລະ ຂ່າວສານຜ່ານ WhatsApp
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ໝາຍເຫດ</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  ຍົກເລີກ
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                >
                  ບັນທຶກຂໍ້ມູນຜູ້ເຊົ່າ
                </button>
              </div>
            </form>
        </DraggableModal>
      )}

      {/* ID Card & Document Lightbox */}
      {lightboxImg && (
        <DraggableModal
          open={Boolean(lightboxImg)}
          onClose={() => setLightboxImg(null)}
          maxWidthClass="max-w-lg"
          zIndexClass="z-[70]"
          backdropDismiss
          contentClassName="p-5 space-y-3"
          title={
            <span className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <CreditCard className="w-4 h-4 text-teal-700" />
              {lightboxImg.title}
            </span>
          }
        >
            {lightboxImg.src ? (
              <img
                src={lightboxImg.src}
                alt={lightboxImg.title}
                className="w-full max-h-[60vh] object-contain rounded-lg border border-slate-200 bg-slate-50"
              />
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                <CreditCard className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="font-semibold text-slate-700">ຍັງບໍ່ໄດ້ອັບໂຫຼດຮູບບັດປະຈຳຕົວ</p>
                <p className="mt-1">ທ່ານສາມາດກົດແກ້ໄຂເພື່ອອັບໂຫຼດຮູບບັດໄດ້</p>
              </div>
            )}
            {lightboxImg.tenant && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">ຊື່ຜູ້ເຊົ່າ:</span>
                  <span className="font-bold text-slate-900">{lightboxImg.tenant.name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">ເລກບັດປະຈຳຕົວ:</span>
                  <span className="font-mono-num font-bold text-teal-800">{lightboxImg.tenant.identityNo || '—'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">ເບີໂທ:</span>
                  <span className="font-mono-num font-semibold text-slate-900 inline-flex items-center gap-1">
                    <Phone className="w-3 h-3 text-teal-700" />
                    {formatPhoneLao(lightboxImg.tenant.phone) || '—'}
                  </span>
                </div>
                {(lightboxImg.tenant.village || lightboxImg.tenant.district || lightboxImg.tenant.province || lightboxImg.tenant.address) && (
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-slate-500 shrink-0">ທີ່ຢູ່:</span>
                    <span className="text-right text-slate-700">
                      {[lightboxImg.tenant.village, lightboxImg.tenant.district, lightboxImg.tenant.province]
                        .filter(Boolean)
                        .join(', ') || lightboxImg.tenant.address}
                    </span>
                  </div>
                )}
              </div>
            )}
            {lightboxImg.tenant && hasPerm('tenants', 'edit') && (
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const t = lightboxImg.tenant!;
                    setLightboxImg(null);
                    openModal(t);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  ແກ້ໄຂ / ອັບໂຫຼດຮູບບັດ
                </button>
              </div>
            )}
        </DraggableModal>
      )}
    </div>
  );
}
