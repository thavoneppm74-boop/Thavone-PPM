import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Building2, CheckCircle2, Edit3, Phone, Plus, Printer, Search, Trash2, Wrench } from 'lucide-react';
import {
  BUILDING_COMMON_ROOM_ID,
  BUILDING_COMMON_ROOM_LABEL,
  OTHER_EQUIPMENT_LABEL,
  ROOM_EQUIPMENT,
} from '../constants/laos';
import { useRental } from '../context/RentalContext';
import type { RepairOwnerPayment, RepairRecord, RepairTenantReceipt, TenantRecord } from '../types/rental';
import {
  daysBetween,
  findRoomContract,
  formatDateLao,
  formatKip,
  formatPhoneLao,
  makeSafeId,
  normalizeRoomKey,
  todayIso,
} from '../utils/rentalMath';
import { DraggableModal } from './DraggableModal';
import { FormattedNumberInput } from './FormattedNumberInput';

export function RepairsView() {
  const {
    firebaseUser,
    rooms,
    tenants,
    contracts,
    equipment,
    repairs,
    hasPerm,
    upsertDoc,
    patchDoc,
    softDeleteDoc,
    confirmDialog,
    toast,
    setPrintDoc,
    openNotificationComposer,
    repairPreset,
    setRepairPreset,
  } = useRental();

  const [search, setSearch] = useState('');
  const [roomFilter, setRoomFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'reported' | 'in_progress' | 'completed'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRepair, setEditingRepair] = useState<RepairRecord | null>(null);

  const [room, setRoom] = useState('');
  const [eqName, setEqName] = useState(ROOM_EQUIPMENT[0]);
  const [issue, setIssue] = useState('');
  const [status, setStatus] = useState<'reported' | 'in_progress' | 'completed'>('reported');
  const [assignedTo, setAssignedTo] = useState('');
  const [reportedAt, setReportedAt] = useState(todayIso());
  const [repairedAt, setRepairedAt] = useState('');
  const [laborCost, setLaborCost] = useState('0');
  const [partsCost, setPartsCost] = useState('0');
  const [solution, setSolution] = useState('');
  const [tenantChargeAmount, setTenantChargeAmount] = useState('0');
  const [tenantChargeNote, setTenantChargeNote] = useState('');
  const [draftOwnerPayments, setDraftOwnerPayments] = useState<RepairOwnerPayment[]>([]);
  const [draftTenantReceipts, setDraftTenantReceipts] = useState<RepairTenantReceipt[]>([]);
  const [recordOwnerPay, setRecordOwnerPay] = useState(false);
  const [recordTenantReceipt, setRecordTenantReceipt] = useState(false);
  const [lightboxImg, setLightboxImg] = useState<{ title: string; src?: string; tenant?: TenantRecord; roomLabel?: string } | null>(null);

  const activeRooms = useMemo(
    () =>
      rooms
        .filter((r) => !r.deleted)
        .sort((a, b) => a.room.localeCompare(b.room, undefined, { numeric: true })),
    [rooms],
  );
  const tenantMap = useMemo(() => {
    const m = new Map<string, TenantRecord>();
    tenants.filter((t) => !t.deleted).forEach((t) => m.set(t.id, t));
    return m;
  }, [tenants]);

  const filteredRepairs = useMemo(() => {
    return repairs
      .filter((r) => !r.deleted)
      .filter((r) => {
        if (roomFilter === BUILDING_COMMON_ROOM_ID) {
          if (r.roomId !== BUILDING_COMMON_ROOM_ID && r.room !== BUILDING_COMMON_ROOM_LABEL) return false;
        } else if (roomFilter !== 'all') {
          if (normalizeRoomKey(r.room) !== normalizeRoomKey(roomFilter)) return false;
        }
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            r.room.toLowerCase().includes(q) ||
            r.equipment.toLowerCase().includes(q) ||
            r.issue.toLowerCase().includes(q) ||
            (r.assignedTo || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
  }, [repairs, roomFilter, statusFilter, search]);

  useEffect(() => {
    if (!repairPreset) return;
    setEditingRepair(null);
    setRoom(repairPreset.room || activeRooms[0]?.room || BUILDING_COMMON_ROOM_ID);
    setEqName(repairPreset.equipment || ROOM_EQUIPMENT[0]);
    setIssue(repairPreset.issue || '');
    setStatus('reported');
    setAssignedTo('');
    setReportedAt(todayIso());
    setRepairedAt('');
    setLaborCost('0');
    setPartsCost('0');
    setSolution('');
    setTenantChargeAmount('0');
    setTenantChargeNote('');
    setDraftOwnerPayments([]);
    setDraftTenantReceipts([]);
    setRecordOwnerPay(false);
    setRecordTenantReceipt(false);
    setModalOpen(true);
    setRepairPreset(null);
  }, [repairPreset, setRepairPreset, activeRooms]);

  const openModal = (r: RepairRecord | null) => {
    setEditingRepair(r);
    setRoom(
      r
        ? r.roomId === BUILDING_COMMON_ROOM_ID || r.room === BUILDING_COMMON_ROOM_LABEL
          ? BUILDING_COMMON_ROOM_ID
          : r.room
        : activeRooms[0]?.room || BUILDING_COMMON_ROOM_ID,
    );
    setEqName(r?.equipment || ROOM_EQUIPMENT[0]);
    setIssue(r?.issue || '');
    setStatus(r?.status || 'reported');
    setAssignedTo(r?.assignedTo || '');
    setReportedAt(r?.reportedAt || todayIso());
    setRepairedAt(r?.repairedAt || '');
    setLaborCost(String(r?.laborCost ?? 0));
    setPartsCost(String(r?.partsCost ?? 0));
    setSolution(r?.solution || '');
    setTenantChargeAmount(String(r?.tenantChargeAmount ?? 0));
    setTenantChargeNote(r?.tenantChargeNote || '');
    setDraftOwnerPayments(r?.ownerPayments || []);
    setDraftTenantReceipts(r?.tenantReceipts || []);
    setRecordOwnerPay(false);
    setRecordTenantReceipt(false);
    setModalOpen(true);
  };

  const modalIsCommon = room === BUILDING_COMMON_ROOM_ID;
  const modalTotalCost = (Number(laborCost) || 0) + (Number(partsCost) || 0);
  const recordedOwnerPaid = draftOwnerPayments
    .filter((p) => !p.voided)
    .reduce((s, p) => s + (p.amount || 0), 0);
  const recordedTenantReceived = draftTenantReceipts
    .filter((t) => !t.voided)
    .reduce((s, t) => s + (t.amount || 0), 0);
  const remainingOwnerToPay = Math.max(0, modalTotalCost - recordedOwnerPaid);
  const remainingTenantToReceive = modalIsCommon
    ? 0
    : Math.max(0, (Number(tenantChargeAmount) || 0) - recordedTenantReceived);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    const isCommon = room === BUILDING_COMMON_ROOM_ID;
    const rObj = isCommon ? undefined : activeRooms.find((r) => normalizeRoomKey(r.room) === normalizeRoomKey(room));
    if (!isCommon && !rObj) {
      toast('ກະລຸນາເລືອກຫ້ອງ', 'error');
      return;
    }
    const targetRoomId = isCommon ? BUILDING_COMMON_ROOM_ID : rObj!.id;
    const targetRoomLabel = isCommon ? BUILDING_COMMON_ROOM_LABEL : rObj!.room;

    const totalCost = (Number(laborCost) || 0) + (Number(partsCost) || 0);
    const ownerPayments = [...draftOwnerPayments];
    const currentOwnerPaid = ownerPayments.filter((p) => !p.voided).reduce((s, p) => s + (p.amount || 0), 0);
    const ownerPayDelta = Math.max(0, totalCost - currentOwnerPaid);
    if (recordOwnerPay && ownerPayDelta > 0) {
      ownerPayments.push({
        id: makeSafeId('opay'),
        date: repairedAt || todayIso(),
        amount: ownerPayDelta,
        method: 'cash',
        payee: assignedTo || 'ຊ່າງ/ຮ້ານອະໄຫຼ່',
        note: `ຄ່າສ້ອມ ${eqName}`,
      });
    }

    const tCharge = isCommon ? 0 : Number(tenantChargeAmount) || 0;
    const tenantReceipts = [...draftTenantReceipts];
    const currentTenantRecv = tenantReceipts.filter((t) => !t.voided).reduce((s, t) => s + (t.amount || 0), 0);
    const tenantRecvDelta = Math.max(0, tCharge - currentTenantRecv);
    if (!isCommon && recordTenantReceipt && tenantRecvDelta > 0) {
      tenantReceipts.push({
        id: makeSafeId('treceipt'),
        date: repairedAt || todayIso(),
        amount: tenantRecvDelta,
        method: 'cash',
        note: tenantChargeNote || `ເກັບຄ່າສ້ອມ ${eqName}`,
      });
    }

    const finalOwnerPaid = ownerPayments.filter((p) => !p.voided).reduce((s, p) => s + (p.amount || 0), 0);
    const nextApprovalStatus =
      totalCost <= 0
        ? editingRepair?.approvalStatus || 'approved'
        : finalOwnerPaid >= totalCost
          ? 'paid'
          : editingRepair?.approvalStatus === 'approved'
            ? 'approved'
            : 'pending_approval';

    const id = editingRepair ? editingRepair.id : makeSafeId('repair');
    await upsertDoc(
      'repairs',
      id,
      {
        roomId: targetRoomId,
        room: targetRoomLabel,
        equipment: eqName,
        issue: issue.trim() || 'ແຈ້ງສ້ອມແປງ',
        status,
        assignedTo: assignedTo.trim(),
        reportedAt,
        repairedAt: status === 'completed' ? repairedAt || todayIso() : repairedAt,
        quantity: editingRepair?.quantity || 1,
        unit: editingRepair?.unit || 'ລາຍການ',
        laborCost: Number(laborCost) || 0,
        partsCost: Number(partsCost) || 0,
        totalCost,
        solution: solution.trim(),
        notes: editingRepair?.notes || '',
        tenantChargeAmount: tCharge,
        tenantChargeNote: isCommon ? '' : tenantChargeNote.trim(),
        approvalStatus: nextApprovalStatus,
        ownerPayments,
        tenantReceipts,
        deleted: false,
        createdByUid: editingRepair?.createdByUid || firebaseUser.uid,
      },
      !editingRepair,
      {
        module: 'repairs',
        action: editingRepair ? 'update' : 'create',
        summary: `${status === 'completed' ? 'ປິດງານສ້ອມ' : 'ບັນທຶກສ້ອມແປງ'} ${isCommon ? targetRoomLabel : `ຫ້ອງ ${targetRoomLabel}`} (${eqName})`,
      },
    );

    // Sync equipment status automatically for room-specific repairs
    if (!isCommon) {
      const eqItem = equipment.find(
        (x) => !x.deleted && normalizeRoomKey(x.room) === normalizeRoomKey(targetRoomLabel) && x.equipment === eqName,
      );
      if (eqItem) {
        await patchDoc('equipment', eqItem.id, { status: status === 'completed' ? 'normal' : 'problem' });
      }
    }

    setModalOpen(false);
    toast('ບັນທຶກລາຍການສ້ອມແປງແລ້ວ', 'success');
  };

  const handleDelete = async (r: RepairRecord) => {
    const ok = await confirmDialog({
      title: `ລຶບລາຍການສ້ອມແປງຫ້ອງ ${r.room}`,
      message: `ຕ້ອງການລຶບລາຍການສ້ອມ "${r.equipment}" ບໍ?`,
      confirmLabel: 'ລຶບລາຍການ',
      danger: true,
    });
    if (!ok) return;
    await softDeleteDoc('repairs', r.id, { module: 'repairs', action: 'delete', summary: `ລຶບລາຍການສ້ອມຫ້ອງ ${r.room}` });
    toast('ລຶບລາຍການສ້ອມແປງແລ້ວ', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">ຕິດຕາມການສ້ອມແປງ & ບຳລຸງຮັກສາ</h1>
          <p className="text-xs text-slate-500 mt-0.5">ເຊື່ອມໂຍງສະຖານະອຸປະກອນໃນຫ້ອງ ແລະ ຄ່າໃຊ້ຈ່າຍໃນບັນຊີການເງິນອັດຕະໂນມັດ</p>
        </div>
        {hasPerm('repairs', 'create') && (
          <button
            type="button"
            onClick={() => openModal(null)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            ແຈ້ງສ້ອມແປງໃໝ່
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ຄົ້ນຫາຫ້ອງ, ອຸປະກອນ, ຊ່າງ..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
            />
          </div>
          <select
            value={roomFilter}
            onChange={(e) => setRoomFilter(e.target.value)}
            aria-label="ເລືອກຫ້ອງ"
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-700 focus:outline-none focus:border-teal-600 cursor-pointer"
          >
            <option value="all">ທຸກຫ້ອງ</option>
            <option value={BUILDING_COMMON_ROOM_ID}>{BUILDING_COMMON_ROOM_LABEL}</option>
            {activeRooms.map((r) => (
              <option key={r.id} value={r.room}>
                ຫ້ອງ {r.room}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { k: 'all', label: 'ທັງໝົດ' },
            { k: 'reported', label: 'ລໍຖ້າສ້ອມ' },
            { k: 'in_progress', label: 'ກຳລັງສ້ອມ' },
            { k: 'completed', label: 'ສຳເລັດແລ້ວ' },
          ].map((f) => (
            <button
              key={f.k}
              type="button"
              onClick={() => setStatusFilter(f.k as typeof statusFilter)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                statusFilter === f.k ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredRepairs.length === 0 ? (
          <div className="p-10 text-center">
            <Wrench className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">ບໍ່ພົບລາຍການສ້ອມແປງ</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="py-3 px-4">ຫ້ອງ / ອຸປະກອນ</th>
                  <th className="py-3 px-4">ບັນຫາ / ການແກ້ໄຂ</th>
                  <th className="py-3 px-4">ວັນທີ / ຊ່າງ</th>
                  <th className="py-3 px-4 text-right">ຄ່າໃຊ້ຈ່າຍ</th>
                  <th className="py-3 px-4">ສະຖານະ</th>
                  <th className="py-3 px-4 text-right">ຈັດການ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRepairs.map((rep) => {
                  const isCommon = rep.roomId === BUILDING_COMMON_ROOM_ID || rep.room === BUILDING_COMMON_ROOM_LABEL;
                  const linkedC = isCommon ? undefined : findRoomContract(contracts, rep.room, rep.reportedAt || todayIso());
                  const linkedT = linkedC?.tenantId ? tenantMap.get(linkedC.tenantId) : undefined;
                  const tenantDisplay = linkedT?.name || linkedC?.tenantName || '';
                  const initial = (tenantDisplay || rep.room || '?').trim().charAt(0).toUpperCase();
                  const elapsed = Math.max(
                    0,
                    daysBetween(rep.reportedAt, rep.status === 'completed' && rep.repairedAt ? rep.repairedAt : todayIso()),
                  );
                  return (
                  <tr key={rep.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        {isCommon ? (
                          <span className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 shrink-0">
                            <Building2 className="w-4 h-4" />
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxImg({
                                title: tenantDisplay ? `${tenantDisplay} (ຫ້ອງ ${rep.room})` : `ຫ້ອງ ${rep.room}`,
                                src: linkedT?.profileImage,
                                tenant: linkedT,
                                roomLabel: `ຫ້ອງ ${rep.room}`,
                              })
                            }
                            title="ກົດເບິ່ງຮູບ ແລະ ຂໍ້ມູນຜູ້ເຊົ່າ"
                            className="w-8 h-8 rounded-full border border-slate-200 bg-teal-50 text-teal-800 font-bold text-xs flex items-center justify-center overflow-hidden shrink-0 hover:ring-2 hover:ring-teal-400 cursor-pointer"
                          >
                            {linkedT?.profileImage ? (
                              <img src={linkedT.profileImage} alt={tenantDisplay || rep.room} className="w-full h-full object-cover" />
                            ) : (
                              <span>{initial}</span>
                            )}
                          </button>
                        )}
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900">{isCommon ? rep.room : `ຫ້ອງ ${rep.room}`}</p>
                          <p className="text-[11px] text-slate-600">
                            {rep.equipment}
                            {tenantDisplay ? ` · ${tenantDisplay}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <p className="text-slate-900 font-medium">{rep.issue}</p>
                      {rep.solution && <p className="text-[11px] text-emerald-700 mt-0.5">✓ {rep.solution}</p>}
                    </td>
                    <td className="py-3 px-4 font-mono-num">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-slate-800">{formatDateLao(rep.reportedAt)}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            rep.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-700'
                              : elapsed >= 3
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {rep.status === 'completed' ? `ໃຊ້ເວລາ ${elapsed} ມື້` : `ຜ່ານມາ ${elapsed} ມື້`}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{rep.assignedTo || 'ຍັງບໍ່ລະບຸຊ່າງ'}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num">
                      <p className="font-bold text-slate-900">{formatKip(rep.totalCost)}</p>
                      {isCommon ? (
                        <p className="text-[11px] text-sky-700">ລາຍຈ່າຍສ່ວນລວມເຈົ້າຂອງ</p>
                      ) : (
                        (rep.tenantChargeAmount || 0) > 0 && (
                          <p className="text-[11px] text-teal-700">ເກັບຄືນ/ລວມ {formatKip(rep.tenantChargeAmount)}</p>
                        )
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {(() => {
                        const rowOwnerPaid = (rep.ownerPayments || [])
                          .filter((p) => !p.voided)
                          .reduce((s, p) => s + (p.amount || 0), 0);
                        const isPaidOut = (rep.totalCost || 0) > 0 && rowOwnerPaid >= (rep.totalCost || 0);
                        return (
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                rep.status === 'completed'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : rep.status === 'in_progress'
                                    ? 'bg-amber-50 text-amber-800'
                                    : 'bg-red-50 text-red-700'
                              }`}
                            >
                              {rep.status === 'completed' ? 'ສຳເລັດແລ້ວ' : rep.status === 'in_progress' ? 'ກຳລັງສ້ອມ' : 'ລໍຖ້າສ້ອມ'}
                            </span>
                            {(rep.totalCost || 0) > 0 && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                  isPaidOut
                                    ? 'bg-teal-50 text-teal-800 border border-teal-200'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                                }`}
                              >
                                {isPaidOut ? 'ອະນຸມັດ & ຈ່າຍແລ້ວ' : 'ລໍຖ້າເຈົ້າຂອງອະນຸມັດຈ່າຍ'}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setPrintDoc({
                              title: isCommon ? `ໃບສ້ອມແປງ ${rep.room}` : `ໃບສ້ອມແປງຫ້ອງ ${rep.room}`,
                              subtitle: rep.equipment,
                              kind: 'repair',
                              payload: rep as unknown as Record<string, unknown>,
                            })
                          }
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                          title="ພິມໃບສ້ອມແປງ"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {hasPerm('notifications', 'create') && !isCommon && (
                          <button
                            type="button"
                            onClick={() =>
                              openNotificationComposer({
                                rooms: [rep.room],
                                category: 'repair_update',
                                priority: 'normal',
                                title: `ແຈ້ງການສ້ອມແປງຫ້ອງ ${rep.room}`,
                                message: `ສະບາຍດີທ່ານຜູ້ເຊົ່າຫ້ອງ ${rep.room}, ຊ່າງຈະເຂົ້າກວດສອບ/ສ້ອມແປງ "${rep.equipment}" (${rep.issue}). ກະລຸນາສະດວກຕິດຕໍ່.`,
                                relatedEntityType: 'repair',
                                relatedEntityId: rep.id,
                              })
                            }
                            className="p-1.5 rounded-lg border border-teal-200 text-teal-700 hover:bg-teal-50 cursor-pointer"
                            title="ແຈ້ງຜູ້ເຊົ່າໃນຫ້ອງ"
                          >
                            <Bell className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {hasPerm('repairs', 'edit') && (
                          <button
                            type="button"
                            onClick={() => openModal(rep)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                            title="ແກ້ໄຂ / ປິດງານ"
                          >
                            {rep.status === 'completed' ? <Edit3 className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5 text-teal-700" />}
                          </button>
                        )}
                        {hasPerm('repairs', 'delete') && (
                          <button
                            type="button"
                            onClick={() => handleDelete(rep)}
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

      {/* Repair Modal */}
      <DraggableModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingRepair
            ? editingRepair.roomId === BUILDING_COMMON_ROOM_ID
              ? `ແກ້ໄຂລາຍການສ້ອມ (${editingRepair.room})`
              : `ແກ້ໄຂລາຍການສ້ອມຫ້ອງ ${editingRepair.room}`
            : 'ແຈ້ງສ້ອມແປງໃໝ່'
        }
        maxWidthClass="max-w-xl"
        contentClassName="p-6"
      >
            <form onSubmit={handleSave} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຫ້ອງ / ບໍລິເວນ *</label>
                  <select
                    required
                    disabled={Boolean(editingRepair)}
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {activeRooms.map((r) => (
                      <option key={r.id} value={r.room}>
                        ຫ້ອງ {r.room}
                      </option>
                    ))}
                    <option value={BUILDING_COMMON_ROOM_ID}>{BUILDING_COMMON_ROOM_LABEL}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ອຸປະກອນ *</label>
                  <input
                    list="eq-suggestions"
                    required
                    value={eqName}
                    onChange={(e) => setEqName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                  <datalist id="eq-suggestions">
                    {ROOM_EQUIPMENT.map((item) => (
                      <option key={item} value={item} />
                    ))}
                    <option value={OTHER_EQUIPMENT_LABEL} />
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ສະຖານະ</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'reported' | 'in_progress' | 'completed')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="reported">ລໍຖ້າສ້ອມ</option>
                    <option value="in_progress">ກຳລັງສ້ອມ</option>
                    <option value="completed">ສຳເລັດແລ້ວ (ຄືນສະຖານະປົກກະຕິ)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຊ່າງຜູ້ຮັບຜິດຊອບ</label>
                  <input
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ວັນທີແຈ້ງ</label>
                  <input
                    type="date"
                    required
                    value={reportedAt}
                    onChange={(e) => setReportedAt(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ວັນທີສຳເລັດ</label>
                  <input
                    type="date"
                    value={repairedAt}
                    onChange={(e) => setRepairedAt(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຄ່າແຮງງານ (₭)</label>
                  <FormattedNumberInput
                    min={0}
                    value={laborCost}
                    onValueChange={setLaborCost}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຄ່າອະໄຫຼ່ (₭)</label>
                  <FormattedNumberInput
                    min={0}
                    value={partsCost}
                    onValueChange={setPartsCost}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ອາການ / ບັນຫາ *</label>
                <textarea
                  rows={2}
                  required
                  value={issue}
                  onChange={(e) => setIssue(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ວິທີແກ້ໄຂ</label>
                <input
                  value={solution}
                  onChange={(e) => setSolution(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              {modalIsCommon ? (
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs text-sky-900">
                  <strong>ກໍລະນີ 2 (ສ່ວນລວມອາຄານ):</strong> ຄ່າສ້ອມແປງນີ້ຖືເປັນລາຍຈ່າຍຂອງເຈົ້າຂອງກິດຈະການລ້ວນໆ (ບໍ່ຮຽກເກັບຄືນຈາກຜູ້ເຊົ່າ).
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-200 pt-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ຄ່າສ້ອມທີ່ຮຽກເກັບຄືນຈາກຜູ້ເຊົ່າ/ສ້ອມແປງລວມ (₭)
                    </label>
                    <FormattedNumberInput
                      min={0}
                      value={tenantChargeAmount}
                      onValueChange={setTenantChargeAmount}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ເຫດຜົນການເກັບຄ່າສ້ອມ</label>
                    <input
                      value={tenantChargeNote}
                      onChange={(e) => setTenantChargeNote(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                </div>
              )}

              {/* Persisted payment / reimbursement ledger */}
              {(recordedOwnerPaid > 0 || recordedTenantReceived > 0) && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                  {recordedOwnerPaid > 0 && (
                    <div>
                      <p className="font-bold text-slate-800">
                        ✓ ເຈົ້າຂອງຈ່າຍແລ້ວ: <span className="font-mono-num text-red-700">{formatKip(recordedOwnerPaid)}</span>
                      </p>
                      <div className="mt-1 space-y-1">
                        {draftOwnerPayments
                          .filter((p) => !p.voided)
                          .map((p) => (
                            <div key={p.id} className="flex items-center justify-between text-[11px] text-slate-600 bg-white px-2.5 py-1 rounded border border-slate-200">
                              <span className="font-mono-num">
                                {formatDateLao(p.date)} · {formatKip(p.amount)} ({p.note || p.payee})
                              </span>
                              {hasPerm('finance', 'approve') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftOwnerPayments((prev) =>
                                      prev.map((x) => (x.id === p.id ? { ...x, voided: true } : x)),
                                    )
                                  }
                                  className="text-red-600 hover:underline cursor-pointer"
                                >
                                  ຍົກເລີກ
                                </button>
                              )}
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                  {!modalIsCommon && recordedTenantReceived > 0 && (
                    <div>
                      <p className="font-bold text-slate-800">
                        ✓ ຮັບຊົດເຊີຍຈາກຜູ້ເຊົ່າແລ້ວ:{' '}
                        <span className="font-mono-num text-emerald-700">{formatKip(recordedTenantReceived)}</span>
                      </p>
                      <div className="mt-1 space-y-1">
                        {draftTenantReceipts
                          .filter((t) => !t.voided)
                          .map((t) => (
                            <div key={t.id} className="flex items-center justify-between text-[11px] text-slate-600 bg-white px-2.5 py-1 rounded border border-slate-200">
                              <span className="font-mono-num">
                                {formatDateLao(t.date)} · {formatKip(t.amount)} ({t.note || 'ຮັບຊົດເຊີຍ'})
                              </span>
                              {hasPerm('finance', 'approve') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftTenantReceipts((prev) =>
                                      prev.map((x) => (x.id === t.id ? { ...x, voided: true } : x)),
                                    )
                                  }
                                  className="text-red-600 hover:underline cursor-pointer"
                                >
                                  ຍົກເລີກ
                                </button>
                              )}
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5 text-xs text-slate-700">
                {remainingOwnerToPay > 0 && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={recordOwnerPay}
                      onChange={(e) => setRecordOwnerPay(e.target.checked)}
                    />
                    {recordedOwnerPaid > 0
                      ? `ບັນທຶກການຈ່າຍສ່ວນທີ່ເຫຼືອເຂົ້າບັນຊີ (${formatKip(remainingOwnerToPay)})`
                      : `ບັນທຶກລາຍຈ່າຍສ້ອມແປງນີ້ເຂົ້າບັນຊີເຈົ້າຂອງທັນທີ (${formatKip(remainingOwnerToPay)})`}
                  </label>
                )}
                {!modalIsCommon && remainingTenantToReceive > 0 && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={recordTenantReceipt}
                      onChange={(e) => setRecordTenantReceipt(e.target.checked)}
                    />
                    {recordedTenantReceived > 0
                      ? `ບັນທຶກຮັບເງິນຊົດເຊີຍສ່ວນທີ່ເຫຼືອ (${formatKip(remainingTenantToReceive)})`
                      : `ບັນທຶກການຮັບເງິນຊົດເຊີຍຈາກຜູ້ເຊົ່າທັນທີ (${formatKip(remainingTenantToReceive)})`}
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  ຍົກເລີກ
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                >
                  ບັນທຶກລາຍການສ້ອມ
                </button>
              </div>
            </form>
      </DraggableModal>

      {/* Tenant Photo Lightbox */}
      <DraggableModal
        open={Boolean(lightboxImg)}
        onClose={() => setLightboxImg(null)}
        title={lightboxImg?.title || ''}
        subtitle={lightboxImg?.roomLabel}
        maxWidthClass="max-w-sm"
        zIndexClass="z-[60]"
        backdropDismiss
        contentClassName="p-5"
      >
        {lightboxImg && (
          <div className="space-y-3">
            {lightboxImg.src ? (
              <img src={lightboxImg.src} alt={lightboxImg.title} className="w-full max-h-[55vh] object-contain rounded-xl bg-slate-50 border border-slate-200" />
            ) : (
              <div className="py-10 text-center bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500">
                ບໍ່ມີຮູບປະຈຳຕົວຜູ້ເຊົ່າ
              </div>
            )}
            {lightboxImg.tenant?.phone && (
              <div className="flex items-center justify-between text-xs bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                <span className="text-slate-600">ເບີໂທຕິດຕໍ່:</span>
                <a
                  href={`tel:${formatPhoneLao(lightboxImg.tenant.phone).replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-1 font-mono-num font-bold text-teal-700 hover:underline"
                >
                  <Phone className="w-3.5 h-3.5" />
                  {formatPhoneLao(lightboxImg.tenant.phone)}
                </a>
              </div>
            )}
          </div>
        )}
      </DraggableModal>
    </div>
  );
}
