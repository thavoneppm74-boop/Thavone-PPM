import React, { useMemo, useState } from 'react';
import { Bell, CheckCircle2, Edit3, Home, Phone, Plus, Printer, Search, Trash2, Wrench } from 'lucide-react';
import { OTHER_EQUIPMENT_LABEL, ROOM_EQUIPMENT } from '../constants/laos';
import { useRental } from '../context/RentalContext';
import type { RoomRecord } from '../types/rental';
import {
  classifyTenantTenure,
  findRoomContract,
  formatDateLao,
  formatKip,
  formatPhoneLao,
  getContractPaymentStatusInfo,
  getContractRoundProgress,
  makeSafeId,
  normalizeRoomKey,
  resolveContractPricing,
  todayIso,
} from '../utils/rentalMath';
import { DraggableModal } from './DraggableModal';
import { FormattedNumberInput } from './FormattedNumberInput';

const ALL_ROOM_CHECKLIST = [...ROOM_EQUIPMENT, OTHER_EQUIPMENT_LABEL];

export function RoomsView() {
  const {
    firebaseUser,
    rooms,
    tenants,
    equipment,
    contracts,
    bills,
    repairs,
    tariffs,
    hasPerm,
    upsertDoc,
    softDeleteDoc,
    confirmDialog,
    toast,
    setPrintDoc,
    openNotificationComposer,
  } = useRental();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'occupied' | 'vacant' | 'problem'>('all');
  const [editingRoom, setEditingRoom] = useState<RoomRecord | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [roomName, setRoomName] = useState('');
  const [roomType, setRoomType] = useState('Standard');
  const [floor, setFloor] = useState('ຊັ້ນ 1');
  const [useCustomRent, setUseCustomRent] = useState(false);
  const [customRent, setCustomRent] = useState('');
  const [notes, setNotes] = useState('');
  const [eqStates, setEqStates] = useState<Record<string, 'normal' | 'problem'>>({});
  const [eqNotes, setEqNotes] = useState<Record<string, string>>({});

  const today = todayIso();
  const activeRooms = useMemo(() => rooms.filter((r) => !r.deleted), [rooms]);

  const tenantMap = useMemo(() => {
    const m = new Map<string, (typeof tenants)[number]>();
    tenants.filter((t) => !t.deleted).forEach((t) => m.set(t.id, t));
    return m;
  }, [tenants]);

  const enrichedRooms = useMemo(() => {
    return activeRooms
      .map((r) => {
        const key = normalizeRoomKey(r.room);
        const activeContract = findRoomContract(contracts, r.room, today);
        const latestContract = contracts
          .filter((c) => !c.deleted && normalizeRoomKey(c.room) === key)
          .sort(
            (a, b) =>
              String(b.moveIn || '').localeCompare(String(a.moveIn || '')) ||
              (b.roundNo || 0) - (a.roundNo || 0),
          )[0];
        const displayContract = activeContract || latestContract;
        const displayTenant = displayContract ? tenantMap.get(displayContract.tenantId) : undefined;
        const tenantPhone = displayContract
          ? formatPhoneLao(displayContract.phone || displayTenant?.phone || '')
          : '';
        const roomBalance = bills
          .filter((b) => !b.deleted && normalizeRoomKey(b.room) === key && b.billStatus === 'issued')
          .reduce((acc, b) => acc + (b.balance || 0), 0);
        const pricing = displayContract ? resolveContractPricing(displayContract, 0) : null;
        const payInfo = getContractPaymentStatusInfo(displayContract, roomBalance);
        const roundProg = displayContract ? getContractRoundProgress(displayContract, today) : null;
        const tenure = displayContract
          ? classifyTenantTenure({
              tenant: displayTenant,
              allContracts: contracts,
              focusContract: displayContract,
              bills,
              today,
            })
          : null;

        const roomEq = equipment.filter((e) => !e.deleted && (e.roomId === r.id || normalizeRoomKey(e.room) === key));
        const openReps = repairs.filter((rep) => !rep.deleted && rep.status !== 'completed' && normalizeRoomKey(rep.room) === key);

        // Deduplicated numbered list of problem descriptions
        const problemItems: string[] = [];
        const seen = new Set<string>();
        for (const rep of openReps) {
          const base = rep.equipment || OTHER_EQUIPMENT_LABEL;
          const desc = rep.issue && rep.issue !== 'ແຈ້ງບັນຫາອຸປະກອນຈາກໜ້າຂໍ້ມູນຫ້ອງ'
            ? `${base} — ${rep.issue}`
            : base;
          const k = base.toLowerCase();
          if (!seen.has(k)) {
            seen.add(k);
            problemItems.push(desc);
          }
        }
        for (const eq of roomEq) {
          if (eq.status === 'problem') {
            const desc = eq.notes ? `${eq.equipment} (${eq.notes})` : eq.equipment;
            const k = eq.equipment.toLowerCase();
            if (!seen.has(k)) {
              seen.add(k);
              problemItems.push(desc);
            }
          }
        }

        const hasProblem = problemItems.length > 0;
        return {
          roomObj: r,
          activeContract,
          latestContract,
          displayContract,
          tenantPhone,
          roomBalance,
          pricing,
          payInfo,
          roundProg,
          tenure,
          roomEq,
          openReps,
          problemItems,
          hasProblem,
        };
      })
      .filter(({ roomObj, activeContract, latestContract, hasProblem }) => {
        if (statusFilter === 'occupied' && !activeContract) return false;
        if (statusFilter === 'vacant' && activeContract) return false;
        if (statusFilter === 'problem' && !hasProblem) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            roomObj.room.toLowerCase().includes(q) ||
            (roomObj.roomType || '').toLowerCase().includes(q) ||
            (activeContract?.tenantName || '').toLowerCase().includes(q) ||
            (latestContract?.tenantName || '').toLowerCase().includes(q)
          );
        }
        return true;
      });
  }, [activeRooms, contracts, tenantMap, bills, equipment, repairs, today, statusFilter, search]);

  const openModal = (r: RoomRecord | null) => {
    setEditingRoom(r);
    if (r) {
      setRoomName(r.room);
      setRoomType(r.roomType || 'Standard');
      setFloor(r.floor || 'ຊັ້ນ 1');
      const hasOverride = Number(r.defaultRent || 0) > 0 && Number(r.defaultRent) !== tariffs.rentRate;
      setUseCustomRent(hasOverride);
      setCustomRent(hasOverride ? String(r.defaultRent) : String(tariffs.rentRate));
      setNotes(r.notes || '');

      const stateMap: Record<string, 'normal' | 'problem'> = {};
      const noteMap: Record<string, string> = {};
      ALL_ROOM_CHECKLIST.forEach((label) => {
        const found = equipment.find(
          (e) => !e.deleted && (e.roomId === r.id || normalizeRoomKey(e.room) === normalizeRoomKey(r.room)) && e.equipment === label,
        );
        const hasActiveRep = repairs.some(
          (rep) =>
            !rep.deleted &&
            normalizeRoomKey(rep.room) === normalizeRoomKey(r.room) &&
            rep.equipment === label &&
            rep.status !== 'completed',
        );
        stateMap[label] = found?.status === 'problem' || hasActiveRep ? 'problem' : 'normal';
        noteMap[label] = found?.notes || '';
      });
      setEqStates(stateMap);
      setEqNotes(noteMap);
    } else {
      setRoomName('');
      setRoomType('Standard');
      setFloor('ຊັ້ນ 1');
      setUseCustomRent(false);
      setCustomRent(String(tariffs.rentRate));
      setNotes('');
      const stateMap: Record<string, 'normal' | 'problem'> = {};
      const noteMap: Record<string, string> = {};
      ALL_ROOM_CHECKLIST.forEach((label) => {
        stateMap[label] = 'normal';
        noteMap[label] = '';
      });
      setEqStates(stateMap);
      setEqNotes(noteMap);
    }
    setModalOpen(true);
  };

  const handlePrintRoom = (
    rObj: RoomRecord,
    contractOverride?: (typeof contracts)[number] | null,
    phoneOverride?: string,
    openRepsOverride?: (typeof repairs),
    overrideEq?: { equipment: string; status: 'normal' | 'problem'; notes?: string }[],
  ) => {
    const key = normalizeRoomKey(rObj.room);
    const activeC = contractOverride !== undefined ? contractOverride : findRoomContract(contracts, rObj.room, today) || null;
    const tPhone =
      phoneOverride !== undefined
        ? phoneOverride
        : activeC
          ? formatPhoneLao(activeC.phone || tenantMap.get(activeC.tenantId)?.phone || '')
          : '';
    const reps =
      openRepsOverride !== undefined
        ? openRepsOverride
        : repairs.filter((rep) => !rep.deleted && rep.status !== 'completed' && normalizeRoomKey(rep.room) === key);

    const eqList =
      overrideEq ||
      ALL_ROOM_CHECKLIST.map((label) => {
        const found = equipment.find(
          (e) => !e.deleted && (e.roomId === rObj.id || normalizeRoomKey(e.room) === key) && e.equipment === label,
        );
        const activeRep = reps.find((rep) => rep.equipment === label);
        return {
          equipment: label,
          status: (found?.status === 'problem' || activeRep ? 'problem' : 'normal') as 'normal' | 'problem',
          notes: found?.notes || activeRep?.issue || '',
        };
      });

    setPrintDoc({
      title: `ໃບຂໍ້ມູນ & ກວດສອບຫ້ອງ ${rObj.room}`,
      subtitle: `${rObj.roomType || 'Standard'} · ${rObj.floor || 'ຊັ້ນ 1'}`,
      kind: 'room',
      payload: {
        room: rObj,
        contract: activeC,
        tenantPhone: tPhone,
        equipmentList: eqList,
        openRepairs: reps,
        tariffs,
      },
    });
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    const cleaned = normalizeRoomKey(roomName);
    if (!cleaned) {
      toast('ກະລຸນາປ້ອນເລກຫ້ອງ', 'error');
      return;
    }

    const dup = activeRooms.find(
      (r) => normalizeRoomKey(r.room).toLowerCase() === cleaned.toLowerCase() && r.id !== editingRoom?.id,
    );
    if (dup) {
      toast(`ມີຫ້ອງ ${cleaned} ໃນລະບົບແລ້ວ`, 'error');
      return;
    }

    const roomId = editingRoom ? editingRoom.id : `room_${cleaned.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    const resolvedRent = useCustomRent ? Math.max(0, Number(customRent) || 0) : 0;

    await upsertDoc(
      'rooms',
      roomId,
      {
        room: cleaned,
        roomType: roomType.trim() || 'Standard',
        floor: floor.trim(),
        defaultRent: resolvedRent,
        notes: notes.trim(),
        deleted: false,
        createdByUid: editingRoom?.createdByUid || firebaseUser.uid,
      },
      !editingRoom,
      { module: 'rooms', action: editingRoom ? 'update' : 'create', summary: `${editingRoom ? 'ແກ້ໄຂ' : 'ເພີ່ມ'}ຫ້ອງ ${cleaned}` },
    );

    // Sync 7 standard equipment items + "ອື່ນໆ / Other" & auto-create repair ticket on new 'problem'
    for (let i = 0; i < ALL_ROOM_CHECKLIST.length; i++) {
      const label = ALL_ROOM_CHECKLIST[i];
      const existingEq = equipment.find(
        (x) => !x.deleted && (x.roomId === roomId || normalizeRoomKey(x.room) === cleaned) && x.equipment === label,
      );
      const activeRep = repairs.find(
        (rep) => !rep.deleted && normalizeRoomKey(rep.room) === cleaned && rep.equipment === label && rep.status !== 'completed',
      );
      const requested = activeRep ? 'problem' : eqStates[label] || 'normal';
      const noteText = (eqNotes[label] ?? existingEq?.notes ?? '').trim().slice(0, 1000);
      const eqId = existingEq ? existingEq.id : `${roomId}_eq_${i}`;
      await upsertDoc(
        'equipment',
        eqId,
        {
          roomId,
          room: cleaned,
          equipment: label,
          status: requested,
          notes: noteText,
          deleted: false,
          createdByUid: existingEq?.createdByUid || firebaseUser.uid,
        },
        !existingEq,
      );

      if (requested === 'problem' && !activeRep) {
        const repId = makeSafeId('repair');
        await upsertDoc(
          'repairs',
          repId,
          {
            roomId,
            room: cleaned,
            equipment: label,
            issue: noteText || 'ແຈ້ງບັນຫາອຸປະກອນຈາກໜ້າຂໍ້ມູນຫ້ອງ',
            status: 'reported',
            assignedTo: '',
            reportedAt: todayIso(),
            quantity: 1,
            unit: 'ລາຍການ',
            laborCost: 0,
            partsCost: 0,
            totalCost: 0,
            tenantChargeAmount: 0,
            ownerPayments: [],
            tenantReceipts: [],
            deleted: false,
            createdByUid: firebaseUser.uid,
          },
          true,
          { module: 'repairs', action: 'create', summary: `ສ້າງໃບສ້ອມແປງອັດຕະໂນມັດ ຫ້ອງ ${cleaned}: ${label}` },
        );
      }
    }

    setModalOpen(false);
    toast('ບັນທຶກຂໍ້ມູນຫ້ອງ ແລະ ອຸປະກອນແລ້ວ', 'success');
  };

  const handleDeleteRoom = async (r: RoomRecord) => {
    const occupied = Boolean(findRoomContract(contracts, r.room, today));
    if (occupied) {
      toast(`ບໍ່ສາມາດລຶບຫ້ອງ ${r.room} ໄດ້ ເພາະຍັງມີສັນຍາເຊົ່າທີ່ກຳລັງເຊົ່າຢູ່`, 'error');
      return;
    }
    const ok = await confirmDialog({
      title: `ຢືນຢັນການລຶບຫ້ອງ ${r.room}`,
      message: 'ຂໍ້ມູນຫ້ອງຈະຖືກຍ້າຍອອກຈາກລາຍການຫຼັກ. ຕ້ອງການດຳເນີນການຕໍ່ບໍ?',
      confirmLabel: 'ລຶບຫ້ອງ',
      danger: true,
    });
    if (!ok) return;
    await softDeleteDoc('rooms', r.id, { module: 'rooms', action: 'delete', summary: `ລຶບຫ້ອງ ${r.room}` });
    toast(`ລຶບຫ້ອງ ${r.room} ແລ້ວ`, 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">ຈັດການຫ້ອງ & ອຸປະກອນພາຍໃນຫ້ອງ</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            ອັດຕາຄ່າເຊົ່າ-ນ້ຳ-ໄຟ-ຂີ້ເຫຍື້ອໃຊ້ອັດຕາກາງຈາກໜ້າຕັ້ງຄ່າ · ກວດສອບອຸປະກອນ 7 ລາຍການ + ອື່ນໆ ຕໍ່ຫ້ອງ
          </p>
        </div>
        {hasPerm('rooms', 'create') && (
          <button
            type="button"
            onClick={() => openModal(null)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            ເພີ່ມຫ້ອງໃໝ່
          </button>
        )}
      </div>

      {/* Central Tariff Reference Strip */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-700">ອັດຕາກາງປັດຈຸບັນ (ຈາກໜ້າຕັ້ງຄ່າ):</span>
        <div className="flex flex-wrap items-center gap-3 font-mono-num text-slate-800">
          <span>
            ຄ່າເຊົ່າ: <strong className="text-teal-800">{formatKip(tariffs.rentRate)}</strong>
          </span>
          <span className="text-slate-300">·</span>
          <span>
            ຄ່ານ້ຳ: <strong>{formatKip(tariffs.waterPrice)}/ໜ່ວຍ</strong>
          </span>
          <span className="text-slate-300">·</span>
          <span>
            ຄ່າໄຟ: <strong>{formatKip(tariffs.electricityPrice)}/ໜ່ວຍ</strong>
          </span>
          <span className="text-slate-300">·</span>
          <span>
            ຄ່າຂີ້ເຫຍື້ອ: <strong>{formatKip(tariffs.garbageFee)}</strong>
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ຄົ້ນຫາເລກຫ້ອງ, ປະເພດ, ຊື່ຜູ້ເຊົ່າ..."
            className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { k: 'all', label: 'ທັງໝົດ' },
            { k: 'occupied', label: 'ມີຜູ້ເຊົ່າ' },
            { k: 'vacant', label: 'ຫ້ອງວ່າງ' },
            { k: 'problem', label: 'ອຸປະກອນມີບັນຫາ' },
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

      {/* Room Cards */}
      {enrichedRooms.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Home className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">ບໍ່ພົບຂໍ້ມູນຫ້ອງ</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {enrichedRooms.map(
            ({
              roomObj,
              activeContract,
              displayContract,
              tenantPhone,
              roomBalance,
              pricing,
              payInfo,
              roundProg,
              tenure,
              openReps,
              problemItems,
              hasProblem,
            }) => {
              return (
                <div
                  key={roomObj.id}
                  className={`border rounded-xl p-5 flex flex-col justify-between transition-colors ${
                    activeContract
                      ? 'bg-emerald-50/45 border-emerald-300'
                      : 'bg-sky-50/40 border-sky-200'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-base font-extrabold text-slate-900 whitespace-nowrap">ຫ້ອງ {roomObj.room}</h3>
                          <span className="text-xs text-slate-600 font-medium">
                            · {roomObj.floor || 'ຊັ້ນ 1'} · {roomObj.roomType || 'Standard'}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded text-xs font-bold ${
                          activeContract ? 'bg-emerald-700 text-white' : 'bg-sky-700 text-white'
                        }`}
                      >
                        {activeContract ? 'ມີຜູ້ເຊົ່າ' : 'ຫ້ອງວ່າງ'}
                      </span>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 text-xs space-y-2">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">
                          {activeContract ? 'ຜູ້ເຊົ່າປັດຈຸບັນ:' : 'ສັນຍາລ່າສຸດ:'}
                        </span>
                        <span className="font-semibold text-slate-900 text-right">
                          {displayContract ? (
                            <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <span>{displayContract.tenantName}</span>
                              {tenantPhone && (
                                <a
                                  href={`tel:${tenantPhone.replace(/\s+/g, '')}`}
                                  className="inline-flex items-center gap-1 text-[11px] text-teal-700 font-mono-num hover:underline"
                                >
                                  <Phone className="w-3 h-3 shrink-0" />
                                  {tenantPhone}
                                </a>
                              )}
                            </span>
                          ) : (
                            '—'
                          )}
                        </span>
                      </div>

                      {tenure && tenure.kind !== 'none' && (
                        <div className="flex justify-end">
                          <span
                            className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded border ${
                              tenure.kind === 'returning'
                                ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                : tenure.kind === 'continuous_veteran'
                                  ? 'bg-teal-50 text-teal-800 border-teal-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {tenure.fullLabel}
                          </span>
                        </div>
                      )}

                      {displayContract && pricing && roundProg ? (
                        <div className="rounded-lg bg-white/85 border border-slate-200/80 p-2.5 space-y-1.5">
                          <div className="flex justify-between items-center gap-2">
                            <span className="text-slate-500">ລາຄາສຸດທິ / ຮອບ:</span>
                            <span className="font-mono-num font-bold text-slate-900">
                              {formatKip(pricing.netRent)}
                            </span>
                          </div>
                          <div className="flex justify-between items-center gap-2">
                            <span className="text-slate-500">ລາຄາລວມສັນຍາ:</span>
                            <span className="font-mono-num font-bold text-teal-800">
                              {formatKip(
                                Number(displayContract.totalContractRent || 0) > 0
                                  ? Number(displayContract.totalContractRent)
                                  : pricing.netRent * roundProg.totalRounds,
                              )}
                            </span>
                          </div>
                          <div className="flex justify-between items-center gap-2">
                            <span className="text-slate-500">ການຊຳລະຄ່າເຊົ່າ:</span>
                            <span className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  payInfo.advance
                                    ? 'bg-sky-100 text-sky-800'
                                    : payInfo.paid
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {payInfo.label}
                              </span>
                              {roomBalance > 0 && (
                                <span className="text-[10px] font-mono-num font-bold text-red-600">
                                  (ຄ້າງບິນ {formatKip(roomBalance)})
                                </span>
                              )}
                            </span>
                          </div>
                          <div className="flex justify-between items-center gap-2 text-[11px] pt-1 border-t border-slate-100">
                            <span className="text-slate-500">ວັນເຂົ້າ – ວັນອອກ:</span>
                            <span className="font-mono-num font-medium text-slate-800">
                              {formatDateLao(displayContract.moveIn)} – {formatDateLao(displayContract.moveOut)}
                            </span>
                          </div>
                          <div className="flex justify-between items-center gap-2 text-[11px]">
                            <span className="text-slate-500">ຈຳນວນຮອບສັນຍາ:</span>
                            <span className="font-mono-num font-semibold text-slate-800">
                              ຮອບທີ {roundProg.currentRound}/{roundProg.totalRounds}
                              {activeContract && (
                                <span className={`ml-1.5 ${roundProg.daysLeft < 0 ? 'text-red-600' : 'text-teal-700'}`}>
                                  ({roundProg.daysLeft >= 0
                                    ? `ເຫຼືອ ${roundProg.daysLeft} ວັນ`
                                    : `ກາຍກຳນົດ ${Math.abs(roundProg.daysLeft)} ວັນ`})
                                </span>
                              )}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-400">ຍັງບໍ່ມີສັນຍາສຳລັບຫ້ອງນີ້</p>
                      )}

                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">ສະຖານະອຸປະກອນ:</span>
                        {hasProblem ? (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                            <Wrench className="w-3.5 h-3.5" /> ມີບັນຫາ {problemItems.length} ຈຸດ
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> ປົກກະຕິທັງໝົດ
                          </span>
                        )}
                      </div>

                      {hasProblem && (
                        <div className="mt-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 space-y-0.5">
                          {problemItems.map((item, idx) => (
                            <p key={item} className="leading-snug">
                              <span className="font-bold">{idx + 1} ຈຸດ:</span> {item}
                            </p>
                          ))}
                        </div>
                      )}

                      {roomObj.notes && (
                        <p className="text-[11px] text-slate-500 pt-1 line-clamp-2">
                          ໝາຍເຫດ: {roomObj.notes}
                        </p>
                      )}
                    </div>
                  </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {hasPerm('rooms', 'edit') && (
                      <button
                        type="button"
                        onClick={() => openModal(roomObj)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        ແກ້ໄຂ / ອຸປະກອນ
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handlePrintRoom(roomObj, activeContract, tenantPhone, openReps)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      title="ພິມຟອມຫ້ອງ"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      ພິມ
                    </button>
                    {hasPerm('notifications', 'create') && (
                      <button
                        type="button"
                        onClick={() =>
                          openNotificationComposer({
                            rooms: [roomObj.room],
                            category: 'general_notice',
                            priority: 'normal',
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-teal-200 bg-teal-50/60 text-xs font-semibold text-teal-800 hover:bg-teal-50 cursor-pointer"
                      >
                        <Bell className="w-3.5 h-3.5" />
                        ແຈ້ງເຕືອນ
                      </button>
                    )}
                  </div>
                  {hasPerm('rooms', 'delete') && (
                    <button
                      type="button"
                      onClick={() => handleDeleteRoom(roomObj)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      title="ລຶບຫ້ອງ"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Room + Equipment Modal */}
      {modalOpen && (
        <DraggableModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          maxWidthClass="max-w-xl"
          title={editingRoom ? `ແກ້ໄຂຂໍ້ມູນຫ້ອງ ${editingRoom.room}` : 'ເພີ່ມຫ້ອງໃໝ່'}
          headerActions={
            <button
              type="button"
              onClick={() => {
                const previewRoom: RoomRecord = editingRoom || {
                  id: 'preview_room',
                  room: normalizeRoomKey(roomName) || '—',
                  roomType: roomType.trim() || 'Standard',
                  floor: floor.trim(),
                  defaultRent: useCustomRent ? Number(customRent) || 0 : 0,
                  notes: notes.trim(),
                  deleted: false,
                  createdByUid: firebaseUser?.uid || '',
                };
                handlePrintRoom(
                  {
                    ...previewRoom,
                    room: normalizeRoomKey(roomName) || previewRoom.room,
                    roomType: roomType.trim() || 'Standard',
                    floor: floor.trim(),
                    notes: notes.trim(),
                  },
                  undefined,
                  undefined,
                  undefined,
                  ALL_ROOM_CHECKLIST.map((label) => ({
                    equipment: label,
                    status: eqStates[label] || 'normal',
                    notes: eqNotes[label] || '',
                  })),
                );
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              ພິມຟອມຫ້ອງ
            </button>
          }
        >
            <form onSubmit={handleSaveRoom} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເລກຫ້ອງ *</label>
                  <input
                    required
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder="ເຊັ່ນ: A-0001"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ປະເພດຫ້ອງ</label>
                  <input
                    value={roomType}
                    onChange={(e) => setRoomType(e.target.value)}
                    placeholder="Standard / VIP ແອ"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຊັ້ນ / ໂຊນ</label>
                  <input
                    value={floor}
                    onChange={(e) => setFloor(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              {/* Global Tariff Info + Optional Room Override */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700">ອັດຕາຄ່າບໍລິການກາງ (ຕັ້ງຢູ່ໜ້າຕັ້ງຄ່າ):</span>
                  <span className="font-mono-num text-slate-800">
                    ຄ່າເຊົ່າ <strong>{formatKip(tariffs.rentRate)}</strong> · ນ້ຳ {formatKip(tariffs.waterPrice)} · ໄຟ{' '}
                    {formatKip(tariffs.electricityPrice)} · ຂີ້ເຫຍື້ອ {formatKip(tariffs.garbageFee)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useCustomRent}
                      onChange={(e) => {
                        setUseCustomRent(e.target.checked);
                        if (e.target.checked && (!customRent || Number(customRent) === 0)) {
                          setCustomRent(String(tariffs.rentRate));
                        }
                      }}
                    />
                    ກຳນົດຄ່າເຊົ່າພິເສດສະເພາະຫ້ອງນີ້ (ຖ້າບໍ່ຕິກ ຈະໃຊ້ອັດຕາກາງອັດຕະໂນມັດ)
                  </label>
                  {useCustomRent && (
                    <div className="w-40">
                      <FormattedNumberInput
                        min={0}
                        value={customRent}
                        onValueChange={setCustomRent}
                        placeholder="ຄ່າເຊົ່າ (₭)"
                        className="w-full px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-mono-num focus:outline-none focus:border-teal-600"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ໝາຍເຫດຫ້ອງ / ລາຍການອື່ນໆ</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="ເຊັ່ນ: ຕຽງນອນ, ໂຕະ, ແອ, ໝາຍເຫດສະເພາະຫ້ອງ..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="border-t border-slate-200 pt-4">
                <p className="text-xs font-bold text-slate-900 mb-2">ກວດສອບອຸປະກອນພາຍໃນຫ້ອງ (7 ລາຍການ + ອື່ນໆ)</p>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {ALL_ROOM_CHECKLIST.map((label) => {
                    const isOther = label === OTHER_EQUIPMENT_LABEL;
                    const activeRep = editingRoom
                      ? repairs.find(
                          (rep) =>
                            !rep.deleted &&
                            normalizeRoomKey(rep.room) === normalizeRoomKey(editingRoom.room) &&
                            rep.equipment === label &&
                            rep.status !== 'completed',
                        )
                      : undefined;
                    const showNoteInput = isOther || eqStates[label] === 'problem' || Boolean(eqNotes[label]);
                    return (
                      <div key={label} className="py-2 px-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-800">{label}</span>
                          <div className="flex items-center gap-2">
                            {activeRep && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                ກຳລັງຕິດຕາມສ້ອມ
                              </span>
                            )}
                            <select
                              disabled={Boolean(activeRep)}
                              value={eqStates[label] || 'normal'}
                              onChange={(e) =>
                                setEqStates((prev) => ({
                                  ...prev,
                                  [label]: e.target.value as 'normal' | 'problem',
                                }))
                              }
                              className="px-2 py-1 rounded border border-slate-300 text-xs bg-white"
                            >
                              <option value="normal">ປົກກະຕິ</option>
                              <option value="problem">ມີບັນຫາ</option>
                            </select>
                          </div>
                        </div>
                        {showNoteInput && (
                          <input
                            type="text"
                            value={eqNotes[label] || ''}
                            onChange={(e) =>
                              setEqNotes((prev) => ({
                                ...prev,
                                [label]: e.target.value,
                              }))
                            }
                            placeholder={
                              isOther
                                ? 'ລະບຸອຸປະກອນ/ລາຍລະອຽດອື່ນໆ (ເຊັ່ນ: ແອ, ຕຽງນອນ, ທໍ່ນ້ຳ...)'
                                : 'ລະບຸອາການ / ໝາຍເຫດອຸປະກອນ...'
                            }
                            className="w-full px-2.5 py-1 rounded border border-slate-200 bg-white text-xs focus:outline-none focus:border-teal-600"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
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
                  ບັນທຶກຂໍ້ມູນຫ້ອງ
                </button>
              </div>
            </form>
        </DraggableModal>
      )}
    </div>
  );
}
