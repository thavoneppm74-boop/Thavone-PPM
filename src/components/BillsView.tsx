import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  FilePlus2,
  Layers,
  Phone,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useRental } from '../context/RentalContext';
import type { BillRecord, PaymentReceipt } from '../types/rental';
import { DraggableModal } from './DraggableModal';
import { FormattedNumberInput } from './FormattedNumberInput';
import {
  addMonthsAnchored,
  buildContractBillPayload,
  computeAnchoredBillingPeriod,
  computeBillTotals,
  findFollowupContractRound,
  findRoomContract,
  formatDateLao,
  formatKip,
  formatNum,
  formatPhoneLao,
  getBillOverdueDays,
  getEffectiveRoomRent,
  makeSafeId,
  monthNow,
  normalizeRoomKey,
  resolveContractPricing,
  resolveContractRoundNumber,
  resolveStartingMetersForBill,
  todayIso,
} from '../utils/rentalMath';

function allocateSingleBillPayment(
  bill: BillRecord,
  paymentAmount: number,
  date: string,
  method: 'cash' | 'bank',
  receivedBy: string,
  recordedBy: string,
  note: string,
): { updatedBill: BillRecord; applied: number; receipt: PaymentReceipt | null } {
  const totals = computeBillTotals(bill);
  const rentRem = Math.max(0, totals.rentDue - totals.rentPaid);
  const waterRem = Math.max(0, totals.waterDue + totals.waterExtra - totals.waterPaid);
  const elecRem = Math.max(0, totals.electricityDue + totals.electricityExtra - totals.electricityPaid);
  const garbRem = Math.max(0, totals.garbageDue - totals.garbagePaid);
  const otherRem = Math.max(0, totals.otherDue - totals.otherPaid);

  let remaining = Math.max(0, Number(paymentAmount) || 0);
  const take = (need: number) => {
    const used = Math.min(need, remaining);
    remaining -= used;
    return used;
  };

  const alloc = {
    rent: take(rentRem),
    water: take(waterRem),
    electricity: take(elecRem),
    garbage: take(garbRem),
    other: take(otherRem),
  };

  const applied = alloc.rent + alloc.water + alloc.electricity + alloc.garbage + alloc.other;
  if (applied <= 0) {
    return { updatedBill: bill, applied: 0, receipt: null };
  }

  const receipt: PaymentReceipt = {
    id: makeSafeId('rcpt'),
    date,
    amount: applied,
    method,
    receivedBy,
    recordedBy,
    note,
    voided: false,
    allocations: alloc,
  };

  const nextReceipts = [...(bill.paymentReceipts || []), receipt];
  const nextRentPaid = totals.rentPaid + alloc.rent;
  const nextWaterPaid = totals.waterPaid + alloc.water;
  const nextElecPaid = totals.electricityPaid + alloc.electricity;
  const nextGarbPaid = totals.garbagePaid + alloc.garbage;
  const nextOtherPaid = totals.otherPaid + alloc.other;
  const nextUtilityPaid = nextWaterPaid + nextElecPaid + nextGarbPaid;
  const nextTotalPaid = Math.min(totals.totalDue, nextRentPaid + nextUtilityPaid + nextOtherPaid);
  const nextBalance = Math.max(0, totals.totalDue - nextTotalPaid);
  const nextStatus = nextBalance <= 0.01 ? ('closed' as const) : ('issued' as const);

  return {
    applied,
    receipt,
    updatedBill: {
      ...bill,
      rentPaid: nextRentPaid,
      rentPaidAt: alloc.rent > 0 ? date : bill.rentPaidAt || '',
      waterPaid: nextWaterPaid,
      electricityPaid: nextElecPaid,
      garbagePaid: nextGarbPaid,
      utilityPaid: nextUtilityPaid,
      otherPaid: nextOtherPaid,
      totalPaid: nextTotalPaid,
      balance: nextBalance,
      paymentReceipts: nextReceipts,
      billStatus: nextStatus,
      issuedAt: bill.issuedAt || todayIso(),
      closedAt: nextStatus === 'closed' ? date : bill.closedAt || '',
    },
  };
}

export function BillsView() {
  const {
    firebaseUser,
    currentUser,
    rooms,
    tenants,
    contracts,
    bills,
    tariffs,
    rangeFromDate,
    rangeToDate,
    hasPerm,
    isOwner,
    upsertDoc,
    patchDoc,
    softDeleteDoc,
    confirmDialog,
    toast,
    setPrintDoc,
    openNotificationComposer,
    billPreset,
    setBillPreset,
  } = useRental();

  const [search, setSearch] = useState('');
  const [roomFilter, setRoomFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all_time' | 'in_range' | 'unpaid' | 'draft' | 'issued' | 'closed'>('all_time');

  const formRef = useRef<HTMLFormElement>(null);
  const [billModalOpen, setBillModalOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<BillRecord | null>(null);
  const [savingBill, setSavingBill] = useState(false);

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  // Bill editor fields
  const [room, setRoom] = useState('');
  const [month, setMonth] = useState(monthNow());
  const [periodFrom, setPeriodFrom] = useState(todayIso());
  const [periodTo, setPeriodTo] = useState(addMonthsAnchored(todayIso(), 1));
  const [rentRate, setRentRate] = useState(String(tariffs.rentRate));
  const [discountAmount, setDiscountAmount] = useState('0');
  const [rentExcluded, setRentExcluded] = useState(false);
  const [rentExclusionReason, setRentExclusionReason] = useState('');
  const [waterBefore, setWaterBefore] = useState('0');
  const [waterAfter, setWaterAfter] = useState('0');
  const [waterRate, setWaterRate] = useState(String(tariffs.waterPrice));
  const [waterExtra, setWaterExtra] = useState('0');
  const [elecBefore, setElecBefore] = useState('0');
  const [elecAfter, setElecAfter] = useState('0');
  const [elecRate, setElecRate] = useState(String(tariffs.electricityPrice));
  const [elecExtra, setElecExtra] = useState('0');
  const [garbageDue, setGarbageDue] = useState(String(tariffs.garbageFee));
  const [otherEnabled, setOtherEnabled] = useState(false);
  const [otherNote, setOtherNote] = useState('');
  const [otherDue, setOtherDue] = useState('0');
  const [billNotes, setBillNotes] = useState('');
  const [startingMeterSource, setStartingMeterSource] = useState('');
  // Repairs-style inline payment fields inside Bill Editor modal
  const [draftPaymentReceipts, setDraftPaymentReceipts] = useState<PaymentReceipt[]>([]);
  const [recordPaymentNow, setRecordPaymentNow] = useState(false);
  const [editorPayAmount, setEditorPayAmount] = useState('');
  const [editorPayDate, setEditorPayDate] = useState(todayIso());
  const [editorPayMethod, setEditorPayMethod] = useState<'cash' | 'bank'>('bank');
  const [editorPayNote, setEditorPayNote] = useState('');

  // Simple direct receipt modal fields
  const [payRoom, setPayRoom] = useState('');
  const [payBillId, setPayBillId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayIso());
  const [payDateTouched, setPayDateTouched] = useState(false);
  const [payMethod, setPayMethod] = useState<'cash' | 'bank'>('bank');
  const [payNote, setPayNote] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<{ title: string; src: string } | null>(null);

  // Bulk generator fields
  const [bulkMonth, setBulkMonth] = useState(monthNow());
  const [bulkSelectedRooms, setBulkSelectedRooms] = useState<string[]>([]);

  const activeRooms = useMemo(
    () =>
      rooms
        .filter((r) => !r.deleted)
        .sort((a, b) => a.room.localeCompare(b.room, undefined, { numeric: true })),
    [rooms],
  );
  const tenantMap = useMemo(() => {
    const m = new Map<string, (typeof tenants)[number]>();
    tenants.filter((t) => !t.deleted).forEach((t) => m.set(t.id, t));
    return m;
  }, [tenants]);
  const tenantByNameMap = useMemo(() => {
    const m = new Map<string, (typeof tenants)[number]>();
    tenants
      .filter((t) => !t.deleted && t.name.trim())
      .forEach((t) => m.set(t.name.trim().toLowerCase(), t));
    return m;
  }, [tenants]);
  const today = todayIso();

  const linkedRoomObj = useMemo(
    () => activeRooms.find((r) => normalizeRoomKey(r.room) === normalizeRoomKey(room)),
    [activeRooms, room],
  );
  const linkedContract = useMemo(
    () => findRoomContract(contracts, room, periodFrom || today),
    [contracts, room, periodFrom, today],
  );
  const linkedPricing = useMemo(
    () => resolveContractPricing(linkedContract, getEffectiveRoomRent(linkedRoomObj, tariffs.rentRate)),
    [linkedContract, linkedRoomObj, tariffs.rentRate],
  );
  const resolvedStartingMeters = useMemo(
    () =>
      room
        ? resolveStartingMetersForBill({
            bills,
            room,
            periodFrom: periodFrom || today,
            contract: linkedContract,
            excludeBillId: editingBill?.id,
          })
        : null,
    [bills, room, periodFrom, today, linkedContract, editingBill?.id],
  );

  const billCounts = useMemo(() => {
    const active = bills.filter((b) => !b.deleted);
    let inRange = 0;
    let unpaid = 0;
    let draft = 0;
    let issued = 0;
    let closed = 0;
    for (const b of active) {
      const bd = (b.periodFrom || (b.month ? `${b.month}-01` : '')).slice(0, 10);
      if (bd >= rangeFromDate && bd <= rangeToDate) inRange++;
      if (b.billStatus === 'issued' && b.balance > 0) unpaid++;
      if (b.billStatus === 'draft') draft++;
      if (b.billStatus === 'issued') issued++;
      if (b.billStatus === 'closed') closed++;
    }
    return {
      allTime: active.length,
      inRange,
      outsideRange: Math.max(0, active.length - inRange),
      unpaid,
      draft,
      issued,
      closed,
    };
  }, [bills, rangeFromDate, rangeToDate]);

  const filteredBills = useMemo(() => {
    return bills
      .filter((b) => !b.deleted)
      .filter((b) => {
        if (roomFilter !== 'all' && normalizeRoomKey(b.room) !== normalizeRoomKey(roomFilter)) return false;
        const bd = (b.periodFrom || (b.month ? `${b.month}-01` : '')).slice(0, 10);
        if (statusFilter === 'in_range' && (bd < rangeFromDate || bd > rangeToDate)) return false;
        if (statusFilter === 'draft' && b.billStatus !== 'draft') return false;
        if (statusFilter === 'issued' && b.billStatus !== 'issued') return false;
        if (statusFilter === 'closed' && b.billStatus !== 'closed') return false;
        if (statusFilter === 'unpaid' && !(b.billStatus === 'issued' && b.balance > 0)) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            b.room.toLowerCase().includes(q) ||
            (b.tenantName || '').toLowerCase().includes(q) ||
            b.id.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort(
        (a, b) =>
          (b.periodFrom || b.month || '').localeCompare(a.periodFrom || a.month || '') ||
          a.room.localeCompare(b.room, undefined, { numeric: true }),
      );
  }, [bills, rangeFromDate, rangeToDate, roomFilter, statusFilter, search]);

  const previewTotals = useMemo(
    () =>
      computeBillTotals({
        rentRate: Number(rentRate),
        discountAmount: Number(discountAmount),
        rentExcluded,
        waterBefore: Number(waterBefore),
        waterAfter: Number(waterAfter),
        waterRate: Number(waterRate),
        waterExtra: Number(waterExtra),
        electricityBefore: Number(elecBefore),
        electricityAfter: Number(elecAfter),
        electricityRate: Number(elecRate),
        electricityExtra: Number(elecExtra),
        garbageDue: Number(garbageDue),
        otherEnabled,
        otherDue: Number(otherDue),
        paymentReceipts: draftPaymentReceipts,
        rentPaid: draftPaymentReceipts.length === 0 ? editingBill?.rentPaid || 0 : 0,
        waterPaid: draftPaymentReceipts.length === 0 ? editingBill?.waterPaid || 0 : 0,
        electricityPaid: draftPaymentReceipts.length === 0 ? editingBill?.electricityPaid || 0 : 0,
        garbagePaid: draftPaymentReceipts.length === 0 ? editingBill?.garbagePaid || 0 : 0,
        otherPaid: draftPaymentReceipts.length === 0 ? editingBill?.otherPaid || 0 : 0,
      }),
    [
      rentRate,
      discountAmount,
      rentExcluded,
      waterBefore,
      waterAfter,
      waterRate,
      waterExtra,
      elecBefore,
      elecAfter,
      elecRate,
      elecExtra,
      garbageDue,
      otherEnabled,
      otherDue,
      draftPaymentReceipts,
      editingBill,
    ],
  );

  const prefillRoomDefaults = (targetRoom: string, targetMonth: string) => {
    const rKey = normalizeRoomKey(targetRoom);
    const rObj = activeRooms.find((r) => normalizeRoomKey(r.room) === rKey);
    const prelimC =
      findRoomContract(contracts, targetRoom, `${targetMonth}-01`) ||
      findRoomContract(contracts, targetRoom, today);
    const roomBills = bills
      .filter((b) => !b.deleted && normalizeRoomKey(b.room) === rKey)
      .sort((a, b) => b.periodTo.localeCompare(a.periodTo));

    const anchored = computeAnchoredBillingPeriod({
      moveIn: prelimC?.moveIn,
      targetMonth,
      prevBillsForRoom: roomBills,
    });
    setMonth(anchored.month);
    setPeriodFrom(anchored.periodFrom);
    setPeriodTo(anchored.periodTo);

    const activeC = findRoomContract(contracts, targetRoom, anchored.periodFrom || today) || prelimC;
    const pricing = resolveContractPricing(activeC, getEffectiveRoomRent(rObj, tariffs.rentRate));
    setRentRate(String(pricing.grossRent));
    setDiscountAmount(String(pricing.discount));

    const startingMeters = resolveStartingMetersForBill({
      bills,
      room: targetRoom,
      periodFrom: anchored.periodFrom,
      contract: activeC,
    });
    setWaterBefore(String(startingMeters.waterBefore));
    setWaterAfter(String(startingMeters.waterBefore));
    setElecBefore(String(startingMeters.electricityBefore));
    setElecAfter(String(startingMeters.electricityBefore));
    setStartingMeterSource(startingMeters.sourceLabel);

    if (activeC) {
      const isAdv = activeC.rentPaymentArrangement === 'advance' && activeC.rentPaidStatus === 'paid';
      setRentExcluded(isAdv);
      setRentExclusionReason(isAdv ? 'ຄ່າເຊົ່າຈ່າຍລ່ວງໜ້າຕາມສັນຍາ' : '');
      setGarbageDue(String(activeC.garbageFee ?? tariffs.garbageFee));
    } else {
      setRentExcluded(false);
      setRentExclusionReason('');
      setGarbageDue(String(tariffs.garbageFee));
    }
    setWaterRate(String(tariffs.waterPrice));
    setWaterExtra('0');
    setElecRate(String(tariffs.electricityPrice));
    setElecExtra('0');
  };

  const openNewBill = () => {
    setEditingBill(null);
    const occupiedRoom = activeRooms.find((r) => Boolean(findRoomContract(contracts, r.room, today)));
    const defaultRoom = occupiedRoom?.room || activeRooms[0]?.room || '';
    const m = monthNow();
    setRoom(defaultRoom);
    setMonth(m);
    prefillRoomDefaults(defaultRoom, m);
    setOtherEnabled(false);
    setOtherNote('');
    setOtherDue('0');
    setBillNotes('');
    setDraftPaymentReceipts([]);
    setRecordPaymentNow(false);
    setEditorPayAmount('');
    setEditorPayDate(todayIso());
    setEditorPayMethod('bank');
    setEditorPayNote('');
    setBillModalOpen(true);
  };

  useEffect(() => {
    if (!billPreset) return;
    if (billPreset.editBillId) {
      const target = bills.find((b) => !b.deleted && b.id === billPreset.editBillId);
      if (target) {
        openEditBill(target);
        setBillPreset(null);
        return;
      }
    }
    const targetRoom = billPreset.room || activeRooms[0]?.room || '';
    const rObj = activeRooms.find((r) => normalizeRoomKey(r.room) === normalizeRoomKey(targetRoom));
    const targetContract =
      (billPreset.contractId ? contracts.find((c) => !c.deleted && c.id === billPreset.contractId) : undefined) ||
      findRoomContract(contracts, targetRoom, billPreset.periodFrom || today);
    const pFrom = billPreset.periodFrom || targetContract?.moveIn || todayIso();
    const pTo = billPreset.periodTo || addMonthsAnchored(pFrom, 1) || pFrom;
    const pricing = resolveContractPricing(targetContract, getEffectiveRoomRent(rObj, tariffs.rentRate));
    const startingMeters = resolveStartingMetersForBill({
      bills,
      room: targetRoom,
      periodFrom: pFrom,
      contract: targetContract,
    });
    const isAdv = Boolean(targetContract && targetContract.rentPaymentArrangement === 'advance' && targetContract.rentPaidStatus === 'paid');
    setEditingBill(null);
    setRoom(targetRoom);
    setMonth(pFrom.slice(0, 7));
    setPeriodFrom(pFrom);
    setPeriodTo(pTo);
    setRentRate(String(pricing.grossRent));
    setDiscountAmount(String(pricing.discount));
    setRentExcluded(isAdv);
    setRentExclusionReason(isAdv ? 'ຄ່າເຊົ່າຈ່າຍລ່ວງໜ້າຕາມສັນຍາ' : '');
    setWaterBefore(String(startingMeters.waterBefore));
    setWaterAfter(String(startingMeters.waterBefore));
    setWaterRate(String(tariffs.waterPrice));
    setWaterExtra('0');
    setElecBefore(String(startingMeters.electricityBefore));
    setElecAfter(String(startingMeters.electricityBefore));
    setElecRate(String(tariffs.electricityPrice));
    setElecExtra('0');
    setStartingMeterSource(startingMeters.sourceLabel);
    setGarbageDue(String(targetContract?.garbageFee ?? tariffs.garbageFee));
    setOtherEnabled(false);
    setOtherNote('');
    setOtherDue('0');
    setDraftPaymentReceipts([]);
    setRecordPaymentNow(false);
    setEditorPayAmount('');
    setEditorPayDate(pTo || todayIso());
    setEditorPayMethod('bank');
    setEditorPayNote('');
    setBillNotes(
      billPreset.roundNo
        ? `ຮອບທີ ${billPreset.roundNo}/${billPreset.totalRounds || targetContract?.durationMonths || 1} (${targetContract?.contractCode || targetRoom})`
        : '',
    );
    setBillModalOpen(true);
    setBillPreset(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [billPreset]);

  const maybeAutoCreateNextRoundBill = async (
    closedBill: BillRecord,
    freshBillsOverride?: BillRecord[],
  ): Promise<{ from: string; to: string } | null> => {
    if (!firebaseUser || !hasPerm('bills', 'create')) return null;
    const mergedBills = freshBillsOverride || [
      ...bills.filter((b) => b.id !== closedBill.id),
      closedBill,
    ];
    const nextTarget = findFollowupContractRound(closedBill, contracts, mergedBills);
    if (!nextTarget) return null;

    const rObj = activeRooms.find(
      (r) => normalizeRoomKey(r.room) === normalizeRoomKey(nextTarget.contract.room),
    );
    const nextPayload = buildContractBillPayload({
      contract: nextTarget.contract,
      roomObj: rObj,
      round: nextTarget.round,
      bills: mergedBills,
      tariffs,
      createdByUid: firebaseUser.uid,
    });
    const nextBillId = makeSafeId(`bill_${nextTarget.contract.room}_${nextTarget.round.from.slice(0, 7)}`);
    await upsertDoc('bills', nextBillId, nextPayload, true, {
      module: 'bills',
      action: 'auto_create_next',
      summary: `ສ້າງບິນຮອບທີ ${nextTarget.round.round} ອັດຕະໂນມັດ ຫ້ອງ ${nextTarget.contract.room} (${formatDateLao(nextTarget.round.from)} – ${formatDateLao(nextTarget.round.to)})`,
    });
    return { from: nextTarget.round.from, to: nextTarget.round.to };
  };

  const openEditBill = (b: BillRecord) => {
    const rObj = activeRooms.find((r) => normalizeRoomKey(r.room) === normalizeRoomKey(b.room));
    const activeC = findRoomContract(contracts, b.room, b.periodFrom || today);
    const pricing = resolveContractPricing(activeC, getEffectiveRoomRent(rObj, tariffs.rentRate));
    const useLinkedFallback = !b.rentExcluded && !((b.rentRate ?? 0) > 0) && pricing.grossRent > 0;
    const editMeters = resolveStartingMetersForBill({
      bills,
      room: b.room,
      periodFrom: b.periodFrom,
      contract: activeC,
      excludeBillId: b.id,
    });
    setEditingBill(b);
    setRoom(b.room);
    setMonth(b.month);
    setPeriodFrom(b.periodFrom);
    setPeriodTo(b.periodTo);
    setRentRate(String(useLinkedFallback ? pricing.grossRent : (b.rentRate ?? 0)));
    setDiscountAmount(String(useLinkedFallback ? pricing.discount : (b.discountAmount ?? 0)));
    setRentExcluded(Boolean(b.rentExcluded));
    setRentExclusionReason(b.rentExclusionReason || '');
    setWaterBefore(String(b.waterBefore ?? 0));
    setWaterAfter(String(b.waterAfter ?? 0));
    setWaterRate(String(b.waterRate ?? tariffs.waterPrice));
    setWaterExtra(String(b.waterExtra ?? 0));
    setElecBefore(String(b.electricityBefore ?? 0));
    setElecAfter(String(b.electricityAfter ?? 0));
    setElecRate(String(b.electricityRate ?? tariffs.electricityPrice));
    setElecExtra(String(b.electricityExtra ?? 0));
    setStartingMeterSource(editMeters.sourceLabel);
    setGarbageDue(String(b.garbageDue ?? tariffs.garbageFee));
    setOtherEnabled(Boolean(b.otherEnabled));
    setOtherNote(b.otherNote || '');
    setOtherDue(String(b.otherDue ?? 0));
    setBillNotes(b.notes || '');
    setDraftPaymentReceipts([...(b.paymentReceipts || [])]);
    setRecordPaymentNow(false);
    setEditorPayAmount(b.balance > 0 ? String(b.balance) : '');
    setEditorPayDate(/^\d{4}-\d{2}-\d{2}$/.test(b.periodTo || '') ? b.periodTo : todayIso());
    setEditorPayMethod('bank');
    setEditorPayNote('');
    setBillModalOpen(true);
  };

  const handleSaveBill = async (e?: React.FormEvent, targetStatus?: 'draft' | 'issued') => {
    e?.preventDefault();
    if (savingBill) return;
    if (!firebaseUser || !currentUser) {
      toast('ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນບັນທຶກບິນ', 'error');
      return;
    }
    if (formRef.current && !formRef.current.reportValidity()) {
      return;
    }
    const matchedRoom =
      activeRooms.find((r) => normalizeRoomKey(r.room) === normalizeRoomKey(room)) ||
      rooms.find((r) => normalizeRoomKey(r.room) === normalizeRoomKey(room));
    const fallbackRoom = editingBill
      ? {
          id: editingBill.roomId || `room_${normalizeRoomKey(editingBill.room || room) || 'default'}`,
          room: editingBill.room || room,
        }
      : null;
    const rObj = matchedRoom || fallbackRoom;
    if (!rObj) {
      toast('ກະລຸນາເລືອກຫ້ອງ', 'error');
      return;
    }

    const rawFrom = String(periodFrom || '').slice(0, 10);
    const safeFrom = /^\d{4}-\d{2}-\d{2}$/.test(rawFrom) ? rawFrom : todayIso();
    const rawTo = String(periodTo || '').slice(0, 10);
    const safeTo = /^\d{4}-\d{2}-\d{2}$/.test(rawTo) ? rawTo : addMonthsAnchored(safeFrom, 1) || safeFrom;
    if (safeTo < safeFrom) {
      toast('ວັນທີສິ້ນສຸດຮອບບິນຕ້ອງບໍ່ກ່ອນວັນທີເລີ່ມຕົ້ນ', 'error');
      return;
    }

    const activeC = findRoomContract(contracts, rObj.room, safeFrom);
    const id = editingBill ? editingBill.id : makeSafeId(`bill_${rObj.room}_${safeFrom.slice(0, 7)}`);
    const safeRoomName = rObj.room.trim().slice(0, 40) || rObj.id.slice(0, 40);

    const baseDraft: BillRecord = {
      id,
      roomId: editingBill?.roomId || rObj.id,
      room: safeRoomName,
      month: safeFrom.slice(0, 7),
      tenantId: String(editingBill?.tenantId || activeC?.tenantId || '').slice(0, 128),
      tenantName: String(editingBill?.tenantName || activeC?.tenantName || '—').slice(0, 150),
      contractId: String(editingBill?.contractId || activeC?.id || '').slice(0, 128),
      periodFrom: safeFrom,
      periodTo: safeTo,
      periodMonths: 1,
      rentRate: Number(rentRate) || 0,
      discountAmount: Number(discountAmount) || 0,
      rentDue: previewTotals.rentDue,
      rentPaid: previewTotals.rentPaid,
      rentPaidAt: String(editingBill?.rentPaidAt || '').slice(0, 10),
      rentExcluded,
      rentExclusionReason: rentExclusionReason.trim().slice(0, 200),
      waterBefore: Number(waterBefore) || 0,
      waterAfter: Number(waterAfter) || 0,
      waterRate: Number(waterRate) || 0,
      waterUsage: previewTotals.waterUsage,
      waterExtra: previewTotals.waterExtra,
      waterDue: previewTotals.waterDue,
      waterPaid: previewTotals.waterPaid,
      electricityBefore: Number(elecBefore) || 0,
      electricityAfter: Number(elecAfter) || 0,
      electricityRate: Number(elecRate) || 0,
      electricityUsage: previewTotals.electricityUsage,
      electricityExtra: previewTotals.electricityExtra,
      electricityDue: previewTotals.electricityDue,
      electricityPaid: previewTotals.electricityPaid,
      garbageDue: previewTotals.garbageDue,
      garbagePaid: previewTotals.garbagePaid,
      utilityDue: previewTotals.utilityDue,
      utilityPaid: previewTotals.utilityPaid,
      otherEnabled,
      otherNote: otherNote.trim().slice(0, 300),
      otherDue: previewTotals.otherDue,
      otherPaid: previewTotals.otherPaid,
      totalDue: previewTotals.totalDue,
      totalPaid: previewTotals.totalPaid,
      balance: previewTotals.balance,
      paymentReceipts: draftPaymentReceipts.slice(0, 100),
      revisionHistory: editingBill?.revisionHistory || [],
      billStatus: targetStatus || editingBill?.billStatus || 'draft',
      issuedAt: String(editingBill?.issuedAt || '').slice(0, 10),
      closedAt: String(editingBill?.closedAt || '').slice(0, 10),
      finalBill: editingBill?.finalBill || false,
      notes: billNotes.trim().slice(0, 1500),
      deleted: false,
      createdByUid: editingBill?.createdByUid || firebaseUser.uid,
    };

    // If inline Repairs-style payment checkbox is ticked, append receipt cleanly
    let effectiveBill = baseDraft;
    let recordedInlineAmount = 0;
    if (recordPaymentNow && hasPerm('bills', 'approve') && previewTotals.balance > 0) {
      const requestedPay = Number(editorPayAmount) > 0 ? Number(editorPayAmount) : previewTotals.balance;
      const safePayDate = /^\d{4}-\d{2}-\d{2}$/.test(editorPayDate) ? editorPayDate : safeTo;
      const res = allocateSingleBillPayment(
        baseDraft,
        requestedPay,
        safePayDate,
        editorPayMethod,
        currentUser.displayName || '',
        currentUser.displayName || '',
        editorPayNote.trim() || 'ຊຳລະຄ່າຫ້ອງ/ນ້ຳ-ໄຟ',
      );
      effectiveBill = res.updatedBill;
      recordedInlineAmount = res.applied;
    }

    const requestedStatus =
      recordedInlineAmount > 0 ? effectiveBill.billStatus : targetStatus || editingBill?.billStatus || 'draft';
    const finalStatus = effectiveBill.balance <= 0.01 && requestedStatus !== 'draft' ? 'closed' : requestedStatus;
    const needsSplitIssuePatch =
      Boolean(
        editingBill &&
          editingBill.billStatus === 'draft' &&
          (requestedStatus === 'issued' || finalStatus === 'closed') &&
          !isOwner &&
          recordedInlineAmount === 0,
      );

    const nextHistory = editingBill
      ? [
          ...(editingBill.revisionHistory || []),
          {
            at: new Date().toISOString().slice(0, 16),
            by: currentUser.displayName,
            summary:
              recordedInlineAmount > 0
                ? `ແກ້ໄຂບິນ ແລະ ຮັບເງິນ ${formatKip(recordedInlineAmount)}`
                : `ແກ້ໄຂຍອດລວມ ${formatKip(effectiveBill.totalDue)}`,
          },
        ]
      : [];

    const { id: _ignoreId, ...effectiveRest } = effectiveBill;
    void _ignoreId;

    const billPayload = {
      ...effectiveRest,
      revisionHistory: nextHistory.slice(-100),
      billStatus: needsSplitIssuePatch ? ('draft' as const) : finalStatus,
      issuedAt: (needsSplitIssuePatch
        ? editingBill?.issuedAt || ''
        : finalStatus === 'issued' || finalStatus === 'closed'
          ? effectiveBill.issuedAt || todayIso()
          : editingBill?.issuedAt || ''
      ).slice(0, 10),
      closedAt: (needsSplitIssuePatch
        ? editingBill?.closedAt || ''
        : finalStatus === 'closed'
          ? effectiveBill.closedAt || todayIso()
          : ''
      ).slice(0, 10),
    };

    setSavingBill(true);
    try {
      await upsertDoc(
        'bills',
        id,
        billPayload,
        !editingBill,
        {
          module: 'bills',
          action: recordedInlineAmount > 0 ? 'receipt' : editingBill ? 'update' : 'create',
          summary:
            recordedInlineAmount > 0
              ? `ບັນທຶກບິນ & ຮັບເງິນ ${formatKip(recordedInlineAmount)} ຫ້ອງ ${rObj.room}`
              : `ບັນທຶກບິນຫ້ອງ ${rObj.room} (${safeFrom})`,
        },
      );

      if (needsSplitIssuePatch) {
        await patchDoc(
          'bills',
          id,
          {
            billStatus: finalStatus,
            issuedAt: editingBill?.issuedAt || todayIso(),
            closedAt: effectiveBill.balance <= 0 ? todayIso() : '',
          },
          { module: 'bills', action: 'issue', summary: `ອອກບິນຫ້ອງ ${rObj.room} (${safeFrom.slice(0, 7)})` },
        );
      }

      let nextCreated: { from: string; to: string } | null = null;
      if (finalStatus === 'closed') {
        const closedRecord: BillRecord = {
          id,
          ...billPayload,
          billStatus: 'closed',
          issuedAt: billPayload.issuedAt || todayIso(),
          closedAt: billPayload.closedAt || todayIso(),
        };
        try {
          nextCreated = await maybeAutoCreateNextRoundBill(closedRecord);
        } catch (autoErr) {
          console.warn('Auto-create next round bill skipped after close:', autoErr);
        }
      }

      setBillModalOpen(false);
      toast(
        nextCreated
          ? `ບັນທຶກ/ປິດບິນ ແລະ ສ້າງບິນຮອບຕໍ່ໄປ (${formatDateLao(nextCreated.from)} – ${formatDateLao(nextCreated.to)}) ອັດຕະໂນມັດແລ້ວ`
          : recordedInlineAmount > 0
            ? `ບັນທຶກບິນ ແລະ ຮັບເງິນ ${formatKip(recordedInlineAmount)} ສຳເລັດ`
            : requestedStatus === 'issued'
              ? 'ບັນທຶກ ແລະ ອອກບິນສຳເລັດ'
              : editingBill
                ? 'ບັນທຶກການແກ້ໄຂບິນແລ້ວ'
                : 'ບັນທຶກບິນສະບັບຮ່າງແລ້ວ',
        'success',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ບໍ່ສາມາດບັນທຶກບິນໄດ້';
      toast(`ບັນທຶກບິນບໍ່ສຳເລັດ: ${msg}`, 'error');
    } finally {
      setSavingBill(false);
    }
  };

  const handleIssueBill = async (b: BillRecord) => {
    try {
      const nextStatus = b.balance <= 0 ? 'closed' : 'issued';
      const nextClosedAt = b.balance <= 0 ? todayIso() : '';
      const updatedIssued: BillRecord = {
        ...b,
        billStatus: nextStatus,
        issuedAt: b.issuedAt || todayIso(),
        closedAt: nextClosedAt,
      };
      if (isOwner) {
        const { id: _id, ...payload } = updatedIssued;
        void _id;
        await upsertDoc('bills', b.id, payload, false, {
          module: 'bills',
          action: 'issue',
          summary: `ອອກບິນຫ້ອງ ${b.room} (${b.month})`,
        });
      } else {
        await patchDoc(
          'bills',
          b.id,
          {
            billStatus: nextStatus,
            issuedAt: updatedIssued.issuedAt,
            closedAt: nextClosedAt,
          },
          { module: 'bills', action: 'issue', summary: `ອອກບິນຫ້ອງ ${b.room} (${b.month})` },
        );
      }
      let nextCreated: { from: string; to: string } | null = null;
      if (nextStatus === 'closed') {
        try {
          nextCreated = await maybeAutoCreateNextRoundBill(updatedIssued);
        } catch (autoErr) {
          console.warn('Auto-create next round bill skipped after issue-close:', autoErr);
        }
      }
      toast(
        nextCreated
          ? `ປິດບິນ ແລະ ສ້າງບິນຮອບຕໍ່ໄປ (${formatDateLao(nextCreated.from)} – ${formatDateLao(nextCreated.to)}) ອັດຕະໂນມັດແລ້ວ`
          : `ອອກບິນຫ້ອງ ${b.room} ສຳເລັດ`,
        'success',
      );
    } catch (err) {
      toast(`ອອກບິນບໍ່ສຳເລັດ: ${err instanceof Error ? err.message : ''}`, 'error');
    }
  };

  const resolveDefaultPaymentDateForBill = (bill?: BillRecord): string => {
    if (bill && /^\d{4}-\d{2}-\d{2}$/.test(bill.periodTo || '')) {
      return bill.periodTo;
    }
    return todayIso();
  };

  const getRoomOpenBills = (targetRoom: string) => {
    const rKey = normalizeRoomKey(targetRoom);
    return bills
      .filter((b) => !b.deleted && normalizeRoomKey(b.room) === rKey && b.billStatus !== 'closed' && b.balance > 0)
      .sort((a, b) => (a.periodFrom || '').localeCompare(b.periodFrom || ''));
  };

  const openPaymentModal = (presetRoom = '', presetBill?: BillRecord) => {
    const unpaidRooms = [
      ...new Set(bills.filter((b) => !b.deleted && b.billStatus !== 'closed' && b.balance > 0).map((b) => b.room)),
    ];
    const targetRoom = presetBill?.room || presetRoom || unpaidRooms[0] || activeRooms[0]?.room || '';
    const roomOpen = getRoomOpenBills(targetRoom);
    const chosenBill = presetBill || roomOpen.find((b) => b.billStatus === 'issued') || roomOpen[0];
    setPayRoom(targetRoom);
    setPayBillId(chosenBill?.id || '');
    setPayAmount(chosenBill && chosenBill.balance > 0 ? String(chosenBill.balance) : '');
    setPayDate(resolveDefaultPaymentDateForBill(chosenBill));
    setPayDateTouched(false);
    setPayMethod('bank');
    setPayNote('');
    setPaymentModalOpen(true);
  };

  const selectedPayBill = useMemo(
    () => bills.find((b) => !b.deleted && b.id === payBillId) || getRoomOpenBills(payRoom)[0] || null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bills, payBillId, payRoom],
  );

  const safePayDate = /^\d{4}-\d{2}-\d{2}$/.test(payDate) ? payDate : todayIso();

  const handleConfirmSimplePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingPayment) return;
    if (!selectedPayBill) {
      toast('ກະລຸນາເລືອກໃບບິນທີ່ຕ້ອງການຮັບເງິນ', 'error');
      return;
    }
    const amt = Number(payAmount) || 0;
    if (amt <= 0) {
      toast('ກະລຸນາປ້ອນຈຳນວນເງິນຮັບທີ່ຖືກຕ້ອງ', 'error');
      return;
    }
    if (selectedPayBill.balance <= 0) {
      toast('ໃບບິນນີ້ຈ່າຍຄົບແລ້ວ', 'info');
      return;
    }

    const { updatedBill, applied } = allocateSingleBillPayment(
      selectedPayBill,
      amt,
      safePayDate,
      payMethod,
      currentUser?.displayName || '',
      currentUser?.displayName || '',
      payNote.trim() || 'ຊຳລະຄ່າຫ້ອງ/ນ້ຳ-ໄຟ',
    );

    if (applied <= 0) {
      toast('ບໍ່ມີຍອດຄ້າງຊຳລະໃນໃບບິນນີ້', 'error');
      return;
    }

    setSavingPayment(true);
    try {
      const { id: _id, ...fullPayload } = updatedBill;
      void _id;
      if (isOwner) {
        await upsertDoc('bills', updatedBill.id, fullPayload, false, {
          module: 'bills',
          action: 'receipt',
          summary: `ຮັບເງິນຫ້ອງ ${updatedBill.room} (${formatDateLao(updatedBill.periodFrom)}) ຈຳນວນ ${formatKip(applied)}`,
        });
      } else {
        await patchDoc(
          'bills',
          updatedBill.id,
          {
            rentPaid: updatedBill.rentPaid,
            rentPaidAt: updatedBill.rentPaidAt,
            waterPaid: updatedBill.waterPaid,
            electricityPaid: updatedBill.electricityPaid,
            garbagePaid: updatedBill.garbagePaid,
            utilityPaid: updatedBill.utilityPaid,
            otherPaid: updatedBill.otherPaid,
            totalPaid: updatedBill.totalPaid,
            balance: updatedBill.balance,
            paymentReceipts: updatedBill.paymentReceipts,
            billStatus: updatedBill.billStatus,
            issuedAt: updatedBill.issuedAt,
            closedAt: updatedBill.closedAt,
          },
          {
            module: 'bills',
            action: 'receipt',
            summary: `ຮັບເງິນຫ້ອງ ${updatedBill.room} (${formatDateLao(updatedBill.periodFrom)}) ຈຳນວນ ${formatKip(applied)}`,
          },
        );
      }

      let nextCreated: { from: string; to: string } | null = null;
      if (updatedBill.billStatus === 'closed') {
        const freshBillsList = bills.map((b) => (b.id === updatedBill.id ? updatedBill : b));
        try {
          nextCreated = await maybeAutoCreateNextRoundBill(updatedBill, freshBillsList);
        } catch (autoErr) {
          console.warn('Auto-create next round bill skipped after payment close:', autoErr);
        }
      }

      setPaymentModalOpen(false);
      toast(
        nextCreated
          ? `ຮັບເງິນ ${formatKip(applied)} ແລະ ສ້າງບິນຮອບຕໍ່ໄປ (${formatDateLao(nextCreated.from)} – ${formatDateLao(nextCreated.to)}) ອັດຕະໂນມັດແລ້ວ`
          : `ບັນທຶກຮັບເງິນ ${formatKip(applied)} ສຳເລັດ`,
        'success',
      );
    } catch (err) {
      toast(`ບັນທຶກຮັບເງິນບໍ່ສຳເລັດ: ${err instanceof Error ? err.message : ''}`, 'error');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleVoidReceipt = async (b: BillRecord, rcpt: PaymentReceipt) => {
    const ok = await confirmDialog({
      title: 'ຍົກເລີກໃບຮັບເງິນ (Void)',
      message: `ຕ້ອງການຍົກເລີກລາຍການຮັບເງິນ ${formatKip(rcpt.amount)} ວັນທີ ${formatDateLao(rcpt.date)} ບໍ? ຍອດຄ້າງບິນຈະຖືກຄຳນວນຄືນໃໝ່.`,
      confirmLabel: 'ຢືນຢັນຍົກເລີກ',
      danger: true,
    });
    if (!ok) return;

    const updatedReceipts = (b.paymentReceipts || []).map((r) =>
      r.id === rcpt.id ? { ...r, voided: true, voidedAt: new Date().toISOString() } : r,
    );
    const recomputed = computeBillTotals({ ...b, paymentReceipts: updatedReceipts, rentPaid: 0, waterPaid: 0, electricityPaid: 0, garbagePaid: 0, otherPaid: 0 });
    const nextStatus = recomputed.balance > 0 ? ('issued' as const) : ('closed' as const);
    const nextClosedAt = recomputed.balance > 0 ? '' : b.closedAt || todayIso();

    try {
      if (isOwner) {
        const updatedBill: BillRecord = {
          ...b,
          paymentReceipts: updatedReceipts,
          rentPaid: recomputed.rentPaid,
          waterPaid: recomputed.waterPaid,
          electricityPaid: recomputed.electricityPaid,
          garbagePaid: recomputed.garbagePaid,
          utilityPaid: recomputed.utilityPaid,
          otherPaid: recomputed.otherPaid,
          totalPaid: recomputed.totalPaid,
          balance: recomputed.balance,
          billStatus: nextStatus,
          closedAt: nextClosedAt,
        };
        const { id: _id, ...payload } = updatedBill;
        void _id;
        await upsertDoc('bills', b.id, payload, false, {
          module: 'bills',
          action: 'void_receipt',
          summary: `ຍົກເລີກໃບຮັບເງິນ ${formatKip(rcpt.amount)} ຫ້ອງ ${b.room}`,
        });
      } else {
        await patchDoc(
          'bills',
          b.id,
          {
            paymentReceipts: updatedReceipts,
            rentPaid: recomputed.rentPaid,
            waterPaid: recomputed.waterPaid,
            electricityPaid: recomputed.electricityPaid,
            garbagePaid: recomputed.garbagePaid,
            utilityPaid: recomputed.utilityPaid,
            otherPaid: recomputed.otherPaid,
            totalPaid: recomputed.totalPaid,
            balance: recomputed.balance,
            billStatus: nextStatus,
            closedAt: nextClosedAt,
          },
          { module: 'bills', action: 'void_receipt', summary: `ຍົກເລີກໃບຮັບເງິນ ${formatKip(rcpt.amount)} ຫ້ອງ ${b.room}` },
        );
      }
      if (editingBill?.id === b.id) {
        setDraftPaymentReceipts(updatedReceipts);
      }
      toast('ຍົກເລີກໃບຮັບເງິນ ແລະ ຄຳນວນຍອດຄືນແລ້ວ', 'success');
    } catch (err) {
      toast(`ຍົກເລີກໃບຮັບເງິນບໍ່ສຳເລັດ: ${err instanceof Error ? err.message : ''}`, 'error');
    }
  };

  const openBulkGenerator = () => {
    const m = monthNow();
    setBulkMonth(m);
    const occupied = activeRooms
      .filter((r) => Boolean(findRoomContract(contracts, r.room, today)))
      .map((r) => r.room);
    setBulkSelectedRooms(occupied);
    setBulkModalOpen(true);
  };

  const handleBulkCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    const safeBulkMonth = /^\d{4}-\d{2}$/.test(bulkMonth) ? bulkMonth : monthNow();
    let created = 0;
    try {
      for (const rName of bulkSelectedRooms) {
        const rKey = normalizeRoomKey(rName);
        const rObj = activeRooms.find((r) => normalizeRoomKey(r.room) === rKey);
        if (!rObj) continue;
        const prelimC =
          findRoomContract(contracts, rObj.room, `${safeBulkMonth}-01`) ||
          findRoomContract(contracts, rObj.room, today);
        const roomBills = bills
          .filter((b) => !b.deleted && normalizeRoomKey(b.room) === rKey)
          .sort((a, b) => b.periodTo.localeCompare(a.periodTo));

        const anchored = computeAnchoredBillingPeriod({
          moveIn: prelimC?.moveIn,
          targetMonth: safeBulkMonth,
          prevBillsForRoom: roomBills,
        });

        const already = roomBills.some(
          (b) => b.month === anchored.month || b.periodFrom === anchored.periodFrom,
        );
        if (already) continue;

        const activeC = findRoomContract(contracts, rObj.room, anchored.periodFrom || today) || prelimC;
        const isAdv = activeC?.rentPaymentArrangement === 'advance' && activeC.rentPaidStatus === 'paid';
        const pricing = resolveContractPricing(activeC, getEffectiveRoomRent(rObj, tariffs.rentRate));
        const rentRateVal = pricing.grossRent;
        const discVal = pricing.discount;
        const rentDueVal = isAdv ? 0 : pricing.netRent;
        const garbVal = activeC?.garbageFee ?? tariffs.garbageFee;
        const meters = resolveStartingMetersForBill({
          bills,
          room: rObj.room,
          periodFrom: anchored.periodFrom,
          contract: activeC,
        });
        const wStart = meters.waterBefore;
        const eStart = meters.electricityBefore;
        const totalDueVal = rentDueVal + garbVal;

        const id = makeSafeId(`bill_${rObj.room}_${anchored.month}`);
        await upsertDoc(
          'bills',
          id,
          {
            roomId: rObj.id,
            room: rObj.room.slice(0, 40),
            month: anchored.month,
            tenantId: String(activeC?.tenantId || '').slice(0, 128),
            tenantName: String(activeC?.tenantName || '—').slice(0, 150),
            contractId: String(activeC?.id || '').slice(0, 128),
            periodFrom: anchored.periodFrom,
            periodTo: anchored.periodTo,
            periodMonths: 1,
            rentRate: rentRateVal,
            discountAmount: discVal,
            rentDue: rentDueVal,
            rentPaid: 0,
            rentPaidAt: '',
            rentExcluded: isAdv,
            rentExclusionReason: isAdv ? 'ຄ່າເຊົ່າຈ່າຍລ່ວງໜ້າຕາມສັນຍາ' : '',
            waterBefore: wStart,
            waterAfter: wStart,
            waterRate: tariffs.waterPrice,
            waterUsage: 0,
            waterExtra: 0,
            waterDue: 0,
            waterPaid: 0,
            electricityBefore: eStart,
            electricityAfter: eStart,
            electricityRate: tariffs.electricityPrice,
            electricityUsage: 0,
            electricityExtra: 0,
            electricityDue: 0,
            electricityPaid: 0,
            garbageDue: garbVal,
            garbagePaid: 0,
            utilityDue: garbVal,
            utilityPaid: 0,
            otherEnabled: false,
            otherNote: '',
            otherDue: 0,
            otherPaid: 0,
            totalDue: totalDueVal,
            totalPaid: 0,
            balance: totalDueVal,
            paymentReceipts: [],
            revisionHistory: [],
            billStatus: 'draft',
            issuedAt: '',
            closedAt: '',
            finalBill: false,
            notes: '',
            deleted: false,
            createdByUid: firebaseUser.uid,
          },
          true,
        );
        created++;
      }
      setBulkModalOpen(false);
      toast(`ສ້າງບິນສະບັບຮ່າງສຳເລັດ ${created} ຫ້ອງ`, 'success');
    } catch (err) {
      toast(`ສ້າງບິນລວມບໍ່ສຳເລັດ: ${err instanceof Error ? err.message : ''}`, 'error');
    }
  };

  const handleExportCsv = () => {
    const header = ['Room', 'Tenant', 'PeriodFrom', 'PeriodTo', 'TotalDue', 'TotalPaid', 'Balance', 'Status'];
    const rows = filteredBills.map((b) => [
      b.room,
      `"${(b.tenantName || '').replace(/"/g, '""')}"`,
      b.periodFrom,
      b.periodTo,
      b.totalDue,
      b.totalPaid,
      b.balance,
      b.billStatus,
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bills-${rangeFromDate}-${rangeToDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteBill = async (b: BillRecord) => {
    const ok = await confirmDialog({
      title: `ລຶບບິນຫ້ອງ ${b.room}`,
      message: `ຕ້ອງການລຶບໃບບິນຮອບ ${formatDateLao(b.periodFrom)} – ${formatDateLao(b.periodTo)} ບໍ?`,
      confirmLabel: 'ລຶບບິນ',
      danger: true,
    });
    if (!ok) return;
    await softDeleteDoc('bills', b.id, { module: 'bills', action: 'delete', summary: `ລຶບບິນຫ້ອງ ${b.room} (${b.month})` });
    toast('ລຶບບິນແລ້ວ', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">ບິນຮອບສັນຍາ & ການຮັບເງິນ</h1>
          <p className="text-xs text-slate-500 mt-0.5">ຄິດໄລ່ຄ່າເຊົ່າ-ນ້ຳ-ໄຟຕາມຮອບວັນທີເຂົ້າຂອງສັນຍາ ແລະ ບັນທຶກຮັບເງິນລາຍໃບບິນແບບງ່າຍດາຍ</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasPerm('bills', 'approve') && (
            <button
              type="button"
              onClick={() => openPaymentModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              ບັນທຶກຮັບເງິນ
            </button>
          )}
          {hasPerm('bills', 'create') && (
            <>
              <button
                type="button"
                onClick={openBulkGenerator}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                ສ້າງບິນທຸກຫ້ອງ
              </button>
              <button
                type="button"
                onClick={openNewBill}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                ສ້າງບິນໃໝ່
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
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
              placeholder="ຄົ້ນຫາຫ້ອງ, ຜູ້ເຊົ່າ..."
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
            {activeRooms.map((r) => (
              <option key={r.id} value={r.room}>
                ຫ້ອງ {r.room}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { k: 'all_time', label: `ທັງໝົດທຸກຮອບ (${billCounts.allTime})` },
            { k: 'in_range', label: `ໃນຊ່ວງວັນທີ (${formatDateLao(rangeFromDate)}–${formatDateLao(rangeToDate)}: ${billCounts.inRange})` },
            { k: 'unpaid', label: `ຍັງຄ້າງ (${billCounts.unpaid})` },
            { k: 'draft', label: `ສະບັບຮ່າງ (${billCounts.draft})` },
            { k: 'issued', label: `ອອກບິນແລ້ວ (${billCounts.issued})` },
            { k: 'closed', label: `ຈ່າຍຄົບ/ປິດແລ້ວ (${billCounts.closed})` },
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

      {statusFilter === 'in_range' && billCounts.outsideRange > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
          <span>
            ກຳລັງກອງສະເພາະຊ່ວງ {formatDateLao(rangeFromDate)} – {formatDateLao(rangeToDate)} (ມີບິນຮອບອື່ນອີກ {billCounts.outsideRange} ໃບທີ່ເຊື່ອງໄວ້)
          </span>
          <button
            type="button"
            onClick={() => setStatusFilter('all_time')}
            className="px-3 py-1 rounded-lg bg-amber-700 text-white font-semibold hover:bg-amber-800 cursor-pointer"
          >
            ສະແດງບິນທັງໝົດ ({billCounts.allTime})
          </button>
        </div>
      )}

      {/* Bills Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredBills.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Receipt className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">ບໍ່ພົບຂໍ້ມູນບິນໃນຕົວກອງນີ້</p>
            {statusFilter !== 'all_time' && billCounts.allTime > 0 && (
              <button
                type="button"
                onClick={() => setStatusFilter('all_time')}
                className="inline-flex items-center px-3.5 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
              >
                ສະແດງບິນທັງໝົດ ({billCounts.allTime})
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold whitespace-nowrap">
                <tr>
                  <th className="py-2.5 pl-3 pr-2">ຜູ້ເຊົ່າ / ຫ້ອງ</th>
                  <th className="py-2.5 px-2">ຮອບບິນ</th>
                  <th className="py-2.5 px-2 text-right">ຄ່າຫ້ອງສຸດທິ</th>
                  <th className="py-2.5 px-2 text-right">ນ້ຳ-ໄຟ-ຂີ້ເຫຍື້ອ</th>
                  <th className="py-2.5 px-2 text-right">ລວມຕ້ອງຈ່າຍ</th>
                  <th className="py-2.5 px-2 text-right">ຈ່າຍແລ້ວ</th>
                  <th className="py-2.5 px-2 text-right">ຄົງເຫຼືອ</th>
                  <th className="py-2.5 px-2">ສະຖານະ</th>
                  <th className="py-2.5 pl-2 pr-3 text-right">ຈັດການ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {filteredBills.map((b) => {
                  const locked = b.billStatus === 'closed' && !isOwner;
                  const bContract =
                    (b.contractId ? contracts.find((c) => !c.deleted && c.id === b.contractId) : undefined) ||
                    findRoomContract(contracts, b.room, b.periodFrom);
                  const bTenant =
                    (b.tenantId ? tenantMap.get(b.tenantId) : undefined) ||
                    (bContract?.tenantId ? tenantMap.get(bContract.tenantId) : undefined) ||
                    (b.tenantName ? tenantByNameMap.get(b.tenantName.trim().toLowerCase()) : undefined);
                  const displayTenantName =
                    b.tenantName && b.tenantName !== '—' ? b.tenantName : bTenant?.name || bContract?.tenantName || '—';
                  const bPhone = formatPhoneLao(bTenant?.phone || bContract?.phone || '');
                  const roundNo = resolveContractRoundNumber(bContract, b.periodFrom);
                  const netCycleRent = Math.max(0, (b.rentRate || 0) - (b.discountAmount || 0)) || (b.rentDue || 0);
                  const waterMeterOnly = b.waterDue || 0;
                  const elecMeterOnly = b.electricityDue || 0;
                  const waterCombined = waterMeterOnly + (b.waterExtra || 0);
                  const elecCombined = elecMeterOnly + (b.electricityExtra || 0);
                  const waterRemaining = Math.max(0, waterCombined - (b.waterPaid || 0));
                  const elecRemaining = Math.max(0, elecCombined - (b.electricityPaid || 0));
                  const overdueDays = getBillOverdueDays(b, today);
                  return (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pl-3 pr-2 whitespace-nowrap">
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              bTenant?.profileImage &&
                              setPhotoPreview({
                                title: `${displayTenantName} · ຫ້ອງ ${b.room}`,
                                src: bTenant.profileImage,
                              })
                            }
                            title={bTenant?.profileImage ? 'ກົດເພື່ອເບິ່ງຮູບຜູ້ເຊົ່າ' : displayTenantName}
                            className={`w-9 h-9 rounded-full bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center overflow-hidden shrink-0 border border-slate-200 ${
                              bTenant?.profileImage ? 'cursor-pointer hover:ring-2 hover:ring-teal-500' : 'cursor-default'
                            }`}
                          >
                            {bTenant?.profileImage ? (
                              <img src={bTenant.profileImage} alt={displayTenantName} className="w-full h-full object-cover" />
                            ) : (
                              (displayTenantName !== '—' ? displayTenantName : b.room).slice(0, 2).toUpperCase()
                            )}
                          </button>
                          <div className="shrink-0 whitespace-nowrap">
                            <p className="font-bold text-slate-900 whitespace-nowrap leading-tight">ຫ້ອງ {b.room}</p>
                            <p className="text-[11px] text-slate-700 font-medium whitespace-nowrap leading-tight mt-0.5">{displayTenantName}</p>
                            {bPhone && (
                              <p className="text-[11px] text-slate-500 font-mono-num flex items-center gap-1 mt-0.5 whitespace-nowrap leading-tight">
                                <a href={`tel:${bPhone.replace(/\s+/g, '')}`} className="hover:text-teal-700 hover:underline whitespace-nowrap">
                                  {bPhone}
                                </a>
                                <Phone className="w-2.5 h-2.5 text-teal-700 shrink-0" />
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 font-mono-num text-slate-700 whitespace-nowrap">
                        <p className="whitespace-nowrap">{formatDateLao(b.periodFrom)} – {formatDateLao(b.periodTo)}</p>
                        {roundNo && (
                          <p className="text-[10px] font-semibold text-teal-700 mt-0.5 whitespace-nowrap">
                            ຮອບທີ {roundNo}/{bContract?.durationMonths || 1}
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num whitespace-nowrap">
                        {b.rentExcluded ? (
                          <div>
                            <p className="text-[11px] text-teal-700 font-semibold">ຈ່າຍລ່ວງໜ້າ (0 ₭)</p>
                            {netCycleRent > 0 && (
                              <p className="text-[10px] text-slate-400">ອັດຕາ {formatKip(netCycleRent)}</p>
                            )}
                          </div>
                        ) : (
                          <div>
                            <p className="font-semibold text-slate-900">{formatKip(b.rentDue || netCycleRent)}</p>
                            {(b.discountAmount || 0) > 0 && (
                              <p className="text-[10px] text-slate-400">
                                ເຕັມ {formatKip(b.rentRate || 0)} · ຫຼຸດ {formatKip(b.discountAmount || 0)}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{formatKip(b.utilityDue || 0)}</p>
                        <p className="text-[10px] text-slate-500">
                          ກົງເຕີນ້ຳ {formatNum(b.waterBefore)}→{formatNum(b.waterAfter)} ({formatNum(b.waterUsage)}) · ໄຟ {formatNum(b.electricityBefore)}→{formatNum(b.electricityAfter)} ({formatNum(b.electricityUsage)})
                        </p>
                        <p className="text-[10px] font-semibold text-sky-800 mt-0.5">
                          ສະເພາະມິເຕີ: ນ້ຳ {formatKip(waterMeterOnly)} · ໄຟ {formatKip(elecMeterOnly)}
                        </p>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num whitespace-nowrap">
                        <p className="font-bold text-slate-900">{formatKip(b.totalDue)}</p>
                        <p className="text-[10px] text-slate-600 mt-0.5">
                          ນ້ຳ+ເພີ່ມ: <span className="font-semibold text-slate-800">{formatKip(waterCombined)}</span>
                        </p>
                        <p className="text-[10px] text-slate-600">
                          ໄຟ+ເພີ່ມ: <span className="font-semibold text-slate-800">{formatKip(elecCombined)}</span>
                        </p>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-emerald-700 font-semibold whitespace-nowrap">
                        {formatKip(b.totalPaid)}
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono-num whitespace-nowrap ${
                          b.balance > 0 ? 'text-red-600' : 'text-slate-500'
                        }`}
                      >
                        <p className={`font-bold ${b.balance > 0 ? 'text-red-600' : 'text-slate-400'}`}>
                          {formatKip(b.balance)}
                        </p>
                        <div className="mt-0.5 space-y-0.5 text-[10px] font-semibold">
                          <p className={waterRemaining > 0 ? 'text-red-600' : 'text-emerald-700'}>
                            ນ້ຳ+ເພີ່ມ: {waterCombined <= 0 ? '0 ₭' : waterRemaining <= 0 ? 'ຈ່າຍແລ້ວ' : `ຍັງບໍ່ຈ່າຍ (${formatKip(waterRemaining)})`}
                          </p>
                          <p className={elecRemaining > 0 ? 'text-red-600' : 'text-emerald-700'}>
                            ໄຟ+ເພີ່ມ: {elecCombined <= 0 ? '0 ₭' : elecRemaining <= 0 ? 'ຈ່າຍແລ້ວ' : `ຍັງບໍ່ຈ່າຍ (${formatKip(elecRemaining)})`}
                          </p>
                          {b.billStatus === 'issued' && b.balance > 0 && (
                            <p className={overdueDays > 0 ? 'text-red-700 font-bold' : 'text-amber-700'}>
                              {overdueDays > 0 ? `ກາຍ ${overdueDays} ມື້ແລ້ວ` : 'ອອກບິນມື້ນີ້ (0 ມື້)'}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            b.billStatus === 'closed'
                              ? 'bg-emerald-50 text-emerald-700'
                              : b.billStatus === 'issued'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {b.billStatus === 'closed' ? 'ປິດແລ້ວ' : b.billStatus === 'issued' ? 'ອອກບິນແລ້ວ' : 'ສະບັບຮ່າງ'}
                        </span>
                      </td>
                      <td className="py-2.5 pl-2 pr-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {b.billStatus === 'draft' && hasPerm('bills', 'approve') && (
                            <button
                              type="button"
                              onClick={() => handleIssueBill(b)}
                              className="p-1.5 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                              title="ອອກບິນ (Issue)"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {b.billStatus !== 'closed' && b.balance > 0 && hasPerm('bills', 'approve') && (
                            <button
                              type="button"
                              onClick={() => openPaymentModal(b.room, b)}
                              className="p-1.5 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                              title="ຮັບເງິນຊຳລະໃບບິນນີ້"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setPrintDoc({
                                title: `ໃບບິນຫ້ອງ ${b.room}`,
                                subtitle: `${formatDateLao(b.periodFrom)} – ${formatDateLao(b.periodTo)}`,
                                kind: 'invoice',
                                payload: b as unknown as Record<string, unknown>,
                              })
                            }
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                            title="ພິມໃບບິນ"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {hasPerm('notifications', 'create') && (
                            <button
                              type="button"
                              onClick={() =>
                                openNotificationComposer({
                                  rooms: [b.room],
                                  category: b.balance > 0 ? 'overdue_bill' : 'bill_issued',
                                  priority: b.balance > 0 ? 'warning' : 'normal',
                                  title: `ແຈ້ງບິນຫ້ອງ ${b.room} (${formatDateLao(b.periodFrom)} – ${formatDateLao(b.periodTo)})`,
                                  message: `ສະບາຍດີທ່ານ ${b.tenantName || ''} (ຫ້ອງ ${b.room}), ໃບບິນຮອບ ${formatDateLao(b.periodFrom)} – ${formatDateLao(b.periodTo)} ຍອດລວມ ${formatKip(b.totalDue)} (ຄົງເຫຼືອ ${formatKip(b.balance)}). ຂໍຂອບໃຈ.`,
                                  relatedEntityType: 'bill',
                                  relatedEntityId: b.id,
                                })
                              }
                              className="p-1.5 rounded-lg border border-teal-200 text-teal-700 hover:bg-teal-50 cursor-pointer"
                              title="ສົ່ງແຈ້ງບິນຫາຫ້ອງ"
                            >
                              <Bell className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {hasPerm('bills', 'edit') && !locked && (
                            <button
                              type="button"
                              onClick={() => openEditBill(b)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                              title="ແກ້ໄຂບິນ"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {hasPerm('bills', 'delete') && (
                            <button
                              type="button"
                              onClick={() => handleDeleteBill(b)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              title="ລຶບບິນ"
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

      {/* Bill Editor Modal */}
      <DraggableModal
        open={billModalOpen}
        onClose={() => !savingBill && setBillModalOpen(false)}
        title={editingBill ? `ແກ້ໄຂໃບບິນຫ້ອງ ${editingBill.room}` : 'ສ້າງໃບບິນຕາມຮອບສັນຍາ'}
        maxWidthClass="max-w-2xl"
        contentClassName="p-6"
      >
            <form ref={formRef} onSubmit={(e) => handleSaveBill(e)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຫ້ອງ *</label>
                  <select
                    required
                    disabled={Boolean(editingBill)}
                    value={room}
                    onChange={(e) => {
                      setRoom(e.target.value);
                      prefillRoomDefaults(e.target.value, month);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {activeRooms.map((r) => (
                      <option key={r.id} value={r.room}>
                        ຫ້ອງ {r.room}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເລີ່ມວັນທີ</label>
                  <input
                    type="date"
                    required
                    value={periodFrom}
                    onChange={(e) => {
                      const nextFrom = e.target.value;
                      setPeriodFrom(nextFrom);
                      if (!editingBill && room) {
                        if (/^\d{4}-\d{2}-\d{2}$/.test(nextFrom)) {
                          const nextTo = addMonthsAnchored(nextFrom, 1);
                          if (nextTo) setPeriodTo(nextTo);
                          setMonth(nextFrom.slice(0, 7));
                        }
                        const nextContract = findRoomContract(contracts, room, nextFrom || today);
                        const meters = resolveStartingMetersForBill({
                          bills,
                          room,
                          periodFrom: nextFrom,
                          contract: nextContract,
                        });
                        const prevWaterSame = waterAfter === waterBefore;
                        const prevElecSame = elecAfter === elecBefore;
                        setWaterBefore(String(meters.waterBefore));
                        setElecBefore(String(meters.electricityBefore));
                        if (prevWaterSame || Number(waterAfter) < meters.waterBefore) {
                          setWaterAfter(String(meters.waterBefore));
                        }
                        if (prevElecSame || Number(elecAfter) < meters.electricityBefore) {
                          setElecAfter(String(meters.electricityBefore));
                        }
                        setStartingMeterSource(meters.sourceLabel);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເຖິງວັນທີ</label>
                  <input
                    type="date"
                    required
                    value={periodTo}
                    onChange={(e) => setPeriodTo(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
              </div>

              <div className="bg-teal-50/70 border border-teal-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-slate-700">
                  <span>
                    ຜູ້ເຊົ່າ: <strong className="text-slate-900">{linkedContract?.tenantName || editingBill?.tenantName || 'ບໍ່ພົບສັນຍາເຊົ່າ'}</strong>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="font-mono-num">
                    ຄ່າຫ້ອງສຸດທິຕາມສັນຍາ/ຕັ້ງຄ່າ: <strong className="text-teal-800">{formatKip(linkedPricing.netRent)}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRentRate(String(linkedPricing.grossRent));
                    setDiscountAmount(String(linkedPricing.discount));
                    if (linkedContract) {
                      const isAdv = linkedContract.rentPaymentArrangement === 'advance' && linkedContract.rentPaidStatus === 'paid';
                      setRentExcluded(isAdv);
                      setRentExclusionReason(isAdv ? 'ຄ່າເຊົ່າຈ່າຍລ່ວງໜ້າຕາມສັນຍາ' : '');
                      setGarbageDue(String(linkedContract.garbageFee ?? tariffs.garbageFee));
                    } else {
                      setRentExcluded(false);
                      setRentExclusionReason('');
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-teal-300 text-teal-800 font-semibold hover:bg-teal-50 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  ດຶງຄ່າເຊົ່າອັດຕະໂນມັດ
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-200 pt-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຄ່າເຊົ່າເຕັມ (₭)</label>
                  <FormattedNumberInput
                    min={0}
                    disabled={rentExcluded}
                    value={rentRate}
                    onValueChange={setRentRate}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ສ່ວນຫຼຸດ (₭)</label>
                  <FormattedNumberInput
                    min={0}
                    disabled={rentExcluded}
                    value={discountAmount}
                    onValueChange={setDiscountAmount}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-teal-900 mb-1">ຄ່າເຊົ່າສຸດທິ (₭)</label>
                  <FormattedNumberInput
                    min={0}
                    disabled={rentExcluded}
                    value={rentExcluded ? '0' : String(previewTotals.rentDue)}
                    onValueChange={(raw) => {
                      const targetNet = Math.max(0, Number(raw) || 0);
                      const gross = Math.max(0, Number(rentRate) || 0);
                      if (targetNet <= gross) {
                        setDiscountAmount(String(gross - targetNet));
                      } else {
                        setRentRate(String(targetNet));
                        setDiscountAmount('0');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-teal-300 bg-teal-50/40 text-sm font-mono-num font-bold text-teal-800 disabled:bg-slate-50 disabled:text-slate-400"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rentExcluded}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setRentExcluded(checked);
                        if (checked) {
                          if (!rentExclusionReason) setRentExclusionReason('ຄ່າເຊົ່າຈ່າຍລ່ວງໜ້າຕາມສັນຍາ');
                        } else if (!(Number(rentRate) > 0) && linkedPricing.grossRent > 0) {
                          setRentRate(String(linkedPricing.grossRent));
                          setDiscountAmount(String(linkedPricing.discount));
                        }
                      }}
                    />
                    ຍົກເວັ້ນຄ່າເຊົ່າ (ຈ່າຍລ່ວງໜ້າແລ້ວ)
                  </label>
                </div>
              </div>

              {resolvedStartingMeters && (
                <div className="bg-sky-50/70 border border-sky-200 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-slate-700">
                    <span>
                      ແຫຼ່ງມິເຕີເລີ່ມຕົ້ນ:{' '}
                      <strong className="text-sky-900">{startingMeterSource || resolvedStartingMeters.sourceLabel}</strong>
                    </span>
                    <span className="text-slate-300">|</span>
                    <span className="font-mono-num">
                      ນ້ຳເກົ່າ: <strong className="text-sky-900">{formatNum(resolvedStartingMeters.waterBefore)}</strong> · ໄຟເກົ່າ:{' '}
                      <strong className="text-sky-900">{formatNum(resolvedStartingMeters.electricityBefore)}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const prevWaterSame = waterAfter === waterBefore;
                      const prevElecSame = elecAfter === elecBefore;
                      setWaterBefore(String(resolvedStartingMeters.waterBefore));
                      setElecBefore(String(resolvedStartingMeters.electricityBefore));
                      if (prevWaterSame || Number(waterAfter) < resolvedStartingMeters.waterBefore) {
                        setWaterAfter(String(resolvedStartingMeters.waterBefore));
                      }
                      if (prevElecSame || Number(elecAfter) < resolvedStartingMeters.electricityBefore) {
                        setElecAfter(String(resolvedStartingMeters.electricityBefore));
                      }
                      setStartingMeterSource(resolvedStartingMeters.sourceLabel);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-sky-300 text-sky-800 font-semibold hover:bg-sky-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    ດຶງມິເຕີເລີ່ມຕົ້ນ
                  </button>
                </div>
              )}

              <div className="space-y-3 border-t border-slate-200 pt-3">
                {/* Row 1: Water meters */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ນ້ຳເກົ່າ</label>
                    <FormattedNumberInput
                      allowDecimal
                      min={0}
                      value={waterBefore}
                      onValueChange={setWaterBefore}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ນ້ຳໃໝ່</label>
                    <FormattedNumberInput
                      allowDecimal
                      min={0}
                      value={waterAfter}
                      onValueChange={setWaterAfter}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ລາຄານ້ຳ/ໜ່ວຍ</label>
                    <FormattedNumberInput
                      min={0}
                      value={waterRate}
                      onValueChange={setWaterRate}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                    />
                  </div>
                </div>

                {/* Row 2: Electricity meters */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ໄຟເກົ່າ</label>
                    <FormattedNumberInput
                      allowDecimal
                      min={0}
                      value={elecBefore}
                      onValueChange={setElecBefore}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ໄຟໃໝ່</label>
                    <FormattedNumberInput
                      allowDecimal
                      min={0}
                      value={elecAfter}
                      onValueChange={setElecAfter}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ລາຄາໄຟ/ໜ່ວຍ</label>
                    <FormattedNumberInput
                      min={0}
                      value={elecRate}
                      onValueChange={setElecRate}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                    />
                  </div>
                </div>

                {/* Row 3 (bottom): Extra water & electricity additions + sum */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-amber-50/60 border border-amber-200 rounded-lg p-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ນ້ຳເພີ່ມເຕີມ (₭)</label>
                    <FormattedNumberInput
                      min={0}
                      value={waterExtra}
                      onValueChange={setWaterExtra}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ໄຟເພີ່ມເຕີມ (₭)</label>
                    <FormattedNumberInput
                      min={0}
                      value={elecExtra}
                      onValueChange={setElecExtra}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-amber-900 mb-1">ຜົນບວກ ລວມເພີ່ມນ້ຳ/ໄຟ (₭)</label>
                    <input
                      readOnly
                      value={formatKip(previewTotals.waterExtra + previewTotals.electricityExtra)}
                      className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white text-sm font-mono-num font-bold text-amber-900"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-200 pt-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຄ່າຂີ້ເຫຍື້ອ (₭)</label>
                  <FormattedNumberInput
                    min={0}
                    value={garbageDue}
                    onValueChange={setGarbageDue}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={otherEnabled}
                      onChange={(e) => setOtherEnabled(e.target.checked)}
                    />
                    ມີຄ່າໃຊ້ຈ່າຍອື່ນໆ
                  </label>
                </div>
                {otherEnabled && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ຈຳນວນເງິນອື່ນໆ (₭)</label>
                    <FormattedNumberInput
                      min={0}
                      value={otherDue}
                      onValueChange={setOtherDue}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                    />
                  </div>
                )}
              </div>
              {otherEnabled && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ລາຍລະອຽດຄ່າອື່ນໆ</label>
                  <input
                    value={otherNote}
                    onChange={(e) => setOtherNote(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              )}

              {(() => {
                const meterWater = previewTotals.waterDue;
                const meterElec = previewTotals.electricityDue;
                const meterTotalDue =
                  previewTotals.rentDue + meterWater + meterElec + previewTotals.garbageDue + previewTotals.otherDue;
                const meterBalance = Math.max(0, meterTotalDue - previewTotals.totalPaid);
                const extraTotal = previewTotals.waterExtra + previewTotals.electricityExtra;
                const netRoomRate = Math.max(0, (Number(rentRate) || 0) - (Number(discountAmount) || 0));
                return (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2 text-xs font-mono-num">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                      <span className="font-sans font-bold text-teal-900">
                        ຄ່າຫ້ອງສຸດທິ:{' '}
                        <strong className="font-mono-num text-sm text-teal-800">
                          {rentExcluded
                            ? `${formatKip(netRoomRate)} (ຈ່າຍລ່ວງໜ້າ → 0 ₭)`
                            : formatKip(previewTotals.rentDue)}
                        </strong>
                      </span>
                      <span className="text-[11px] text-slate-600">
                        ຄ່າຂີ້ເຫຍື້ອ: {formatKip(previewTotals.garbageDue)}
                        {previewTotals.otherDue > 0 ? ` · ອື່ນໆ: ${formatKip(previewTotals.otherDue)}` : ''}
                      </span>
                    </div>
                    <div className="flex flex-wrap justify-between gap-2 text-slate-700">
                      <span className="font-sans font-semibold text-slate-600">ສະເພາະມິເຕີ:</span>
                      <span>ຄ່ານ້ຳ: {formatKip(meterWater)}</span>
                      <span>ຄ່າໄຟ: {formatKip(meterElec)}</span>
                      <span>
                        ລວມຕ້ອງຈ່າຍ: <strong className="text-slate-900">{formatKip(meterTotalDue)}</strong>
                      </span>
                      <span>
                        ຄົງເຫຼືອ: <strong className="text-slate-800">{formatKip(meterBalance)}</strong>
                      </span>
                    </div>
                    <div
                      className={`flex flex-wrap justify-between gap-2 pt-2 border-t ${
                        extraTotal > 0 ? 'border-amber-200 bg-amber-50/70 -mx-1.5 px-1.5 py-1.5 rounded' : 'border-slate-200'
                      }`}
                    >
                      <span className="font-sans font-semibold text-teal-800">
                        ລວມເພີ່ມນ້ຳ-ໄຟ ({extraTotal > 0 ? `+${formatKip(extraTotal)}` : '0 ₭'}):
                      </span>
                      <span>ຄ່ານ້ຳ: {formatKip(meterWater + previewTotals.waterExtra)}</span>
                      <span>ຄ່າໄຟ: {formatKip(meterElec + previewTotals.electricityExtra)}</span>
                      <span>
                        ລວມຕ້ອງຈ່າຍ: <strong className="text-slate-900">{formatKip(previewTotals.totalDue)}</strong>
                      </span>
                      <span>
                        ຄົງເຫຼືອ: <strong className="text-red-600">{formatKip(previewTotals.balance)}</strong>
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Repairs-style Payment Receipts & Quick Payment Checkbox inside Bill Editor */}
              {draftPaymentReceipts.length > 0 && (
                <div className="border-t border-slate-200 pt-3">
                  <p className="text-xs font-bold text-slate-900 mb-2">ປະຫວັດໃບຮັບເງິນໃນບິນນີ້</p>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {draftPaymentReceipts.map((r) => (
                      <div key={r.id} className="flex items-center justify-between text-xs bg-slate-50 px-3 py-1.5 rounded border border-slate-200">
                        <span className={`font-mono-num ${r.voided ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                          {formatDateLao(r.date)} · {formatKip(r.amount)} ({r.method === 'bank' ? 'ໂອນ' : 'ເງິນສົດ'}) {r.note ? `· ${r.note}` : ''}
                        </span>
                        {!r.voided && hasPerm('bills', 'approve') && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftPaymentReceipts((prev) =>
                                prev.map((x) =>
                                  x.id === r.id ? { ...x, voided: true, voidedAt: new Date().toISOString() } : x,
                                ),
                              )
                            }
                            className="text-red-600 font-semibold hover:underline cursor-pointer"
                          >
                            ຍົກເລີກ
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {hasPerm('bills', 'approve') && previewTotals.balance > 0 && (
                <div className="border border-emerald-200 bg-emerald-50/50 rounded-xl p-3 space-y-2.5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-emerald-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recordPaymentNow}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setRecordPaymentNow(checked);
                        if (checked) {
                          if (!editorPayAmount || Number(editorPayAmount) <= 0) {
                            setEditorPayAmount(String(previewTotals.balance));
                          }
                          if (!editorPayDate) {
                            setEditorPayDate(periodTo || todayIso());
                          }
                        }
                      }}
                    />
                    {previewTotals.totalPaid > 0
                      ? `ບັນທຶກຮັບເງິນສ່ວນທີ່ເຫຼືອພ້ອມກັນ (${formatKip(previewTotals.balance)})`
                      : `ບັນທຶກຮັບເງິນໃບບິນນີ້ທັນທີ (${formatKip(previewTotals.balance)})`}
                  </label>
                  {recordPaymentNow && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">ຈຳນວນເງິນຮັບ (₭)</label>
                        <FormattedNumberInput
                          min={1}
                          value={editorPayAmount}
                          onValueChange={setEditorPayAmount}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">ວັນທີຮັບເງິນ</label>
                        <input
                          type="date"
                          value={editorPayDate}
                          onChange={(e) => setEditorPayDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">ຊ່ອງທາງ</label>
                        <select
                          value={editorPayMethod}
                          onChange={(e) => setEditorPayMethod(e.target.value as 'cash' | 'bank')}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        >
                          <option value="bank">ໂອນຜ່ານທະນາຄານ</option>
                          <option value="cash">ເງິນສົດ</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">ໝາຍເຫດຮັບເງິນ</label>
                        <input
                          value={editorPayNote}
                          onChange={(e) => setEditorPayNote(e.target.value)}
                          placeholder="ເຊັ່ນ: BCEL One..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ໝາຍເຫດບິນ</label>
                <input
                  value={billNotes}
                  onChange={(e) => setBillNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingBill}
                  onClick={() => setBillModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
                >
                  ຍົກເລີກ
                </button>
                <button
                  type="submit"
                  disabled={savingBill}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                    recordPaymentNow
                      ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                      : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {savingBill
                    ? 'ກຳລັງບັນທຶກ...'
                    : recordPaymentNow
                      ? 'ບັນທຶກບິນ & ຮັບເງິນ'
                      : editingBill
                        ? 'ບັນທຶກການແກ້ໄຂ'
                        : 'ບັນທຶກສະບັບຮ່າງ'}
                </button>
                {hasPerm('bills', 'approve') && (!editingBill || editingBill.billStatus === 'draft') && !recordPaymentNow && (
                  <button
                    type="button"
                    disabled={savingBill}
                    onClick={() => handleSaveBill(undefined, 'issued')}
                    className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer disabled:opacity-50"
                  >
                    {savingBill ? 'ກຳລັງບັນທຶກ...' : 'ບັນທຶກ ແລະ ອອກບິນທັນທີ'}
                  </button>
                )}
              </div>
            </form>
      </DraggableModal>

      {/* Simple Direct Bill Payment Modal (Repairs-style) */}
      <DraggableModal
        open={paymentModalOpen}
        onClose={() => !savingPayment && setPaymentModalOpen(false)}
        title="ບັນທຶກຮັບເງິນຊຳລະໃບບິນ"
        maxWidthClass="max-w-lg"
        contentClassName="p-6"
      >
            <form onSubmit={handleConfirmSimplePayment} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເລືອກຫ້ອງ</label>
                  <select
                    value={payRoom}
                    onChange={(e) => {
                      const rm = e.target.value;
                      setPayRoom(rm);
                      const openList = getRoomOpenBills(rm);
                      const first = openList.find((b) => b.billStatus === 'issued') || openList[0];
                      setPayBillId(first?.id || '');
                      setPayAmount(first && first.balance > 0 ? String(first.balance) : '');
                      if (!payDateTouched) {
                        setPayDate(resolveDefaultPaymentDateForBill(first));
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {activeRooms.map((r) => {
                      const due = getRoomOpenBills(r.room).reduce((acc, b) => acc + b.balance, 0);
                      return (
                        <option key={r.id} value={r.room}>
                          ຫ້ອງ {r.room}{due > 0 ? ` (ຄ້າງ ${formatKip(due)})` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເລືອກໃບບິນ</label>
                  <select
                    value={selectedPayBill?.id || ''}
                    onChange={(e) => {
                      const chosen = bills.find((b) => !b.deleted && b.id === e.target.value);
                      setPayBillId(e.target.value);
                      setPayAmount(chosen && chosen.balance > 0 ? String(chosen.balance) : '');
                      if (!payDateTouched && chosen) {
                        setPayDate(resolveDefaultPaymentDateForBill(chosen));
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {getRoomOpenBills(payRoom).length === 0 ? (
                      <option value="">ບໍ່ມີໃບບິນຄ້າງຊຳລະ</option>
                    ) : (
                      getRoomOpenBills(payRoom).map((b) => (
                        <option key={b.id} value={b.id}>
                          {formatDateLao(b.periodFrom)}–{formatDateLao(b.periodTo)} · ຄ້າງ {formatKip(b.balance)} ({b.billStatus === 'draft' ? 'ຮ່າງ' : 'ອອກບິນແລ້ວ'})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {selectedPayBill ? (() => {
                const activeC =
                  (selectedPayBill.contractId ? contracts.find((c) => !c.deleted && c.id === selectedPayBill.contractId) : undefined) ||
                  findRoomContract(contracts, selectedPayBill.room, selectedPayBill.periodFrom);
                const rTenant =
                  (selectedPayBill.tenantId ? tenantMap.get(selectedPayBill.tenantId) : undefined) ||
                  (activeC?.tenantId ? tenantMap.get(activeC.tenantId) : undefined);
                const rTenantName = selectedPayBill.tenantName && selectedPayBill.tenantName !== '—'
                  ? selectedPayBill.tenantName
                  : activeC?.tenantName || rTenant?.name || 'ຜູ້ເຊົ່າ';
                return (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold flex items-center justify-center overflow-hidden shrink-0">
                          {rTenant?.profileImage ? (
                            <img src={rTenant.profileImage} alt={rTenantName} className="w-full h-full object-cover" />
                          ) : (
                            rTenantName.slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{rTenantName}</p>
                          <p className="text-[11px] text-slate-500 font-mono-num">
                            ຮອບ {formatDateLao(selectedPayBill.periodFrom)} – {formatDateLao(selectedPayBill.periodTo)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPayAmount(String(selectedPayBill.balance))}
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold hover:bg-emerald-100 shrink-0 cursor-pointer"
                      >
                        ຈ່າຍຄົບຍອດ ({formatKip(selectedPayBill.balance)})
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 font-mono-num text-[11px]">
                      <div>
                        <span className="text-slate-500 block">ລວມຕ້ອງຈ່າຍ</span>
                        <strong className="text-slate-900">{formatKip(selectedPayBill.totalDue)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">ຈ່າຍແລ້ວ</span>
                        <strong className="text-emerald-700">{formatKip(selectedPayBill.totalPaid)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">ຍອດຄົງເຫຼືອ</span>
                        <strong className="text-red-600">{formatKip(selectedPayBill.balance)}</strong>
                      </div>
                    </div>
                    {selectedPayBill.billStatus === 'draft' && (
                      <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                        * ບິນສະບັບຮ່າງນີ້ຈະຖືກອອກບິນ ແລະ ບັນທຶກຮັບເງິນພ້ອມກັນທັນທີ
                      </p>
                    )}
                  </div>
                );
              })() : (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-600">
                  ຫ້ອງ {payRoom} ບໍ່ມີໃບບິນຄ້າງຊຳລະໃນຂະນະນີ້
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຈຳນວນເງິນຮັບ (₭) *</label>
                  <FormattedNumberInput
                    min={1}
                    required
                    value={payAmount}
                    onValueChange={setPayAmount}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ວັນທີຮັບເງິນ</label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => {
                      setPayDate(e.target.value);
                      setPayDateTouched(true);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຊ່ອງທາງການຊຳລະ</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as 'cash' | 'bank')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="bank">ໂອນຜ່ານທະນາຄານ (Bank)</option>
                    <option value="cash">ເງິນສົດ (Cash)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ໝາຍເຫດ</label>
                  <input
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    placeholder="ເຊັ່ນ: BCEL One, ຈ່າຍແລ້ວ..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              {selectedPayBill && (selectedPayBill.paymentReceipts || []).length > 0 && (
                <div className="border-t border-slate-200 pt-2">
                  <p className="text-[11px] font-bold text-slate-800 mb-1.5">ປະຫວັດຮັບເງິນໃນໃບບິນນີ້</p>
                  <div className="space-y-1 max-h-28 overflow-y-auto">
                    {(selectedPayBill.paymentReceipts || []).map((r) => (
                      <div key={r.id} className="flex items-center justify-between text-[11px] bg-slate-50 px-2.5 py-1 rounded border border-slate-200">
                        <span className={`font-mono-num ${r.voided ? 'line-through text-slate-400' : 'text-slate-700'}`}>
                          {formatDateLao(r.date)} · {formatKip(r.amount)} ({r.method === 'bank' ? 'ໂອນ' : 'ເງິນສົດ'}) {r.note ? `· ${r.note}` : ''}
                        </span>
                        {!r.voided && hasPerm('bills', 'approve') && (
                          <button
                            type="button"
                            onClick={() => handleVoidReceipt(selectedPayBill, r)}
                            className="text-red-600 font-semibold hover:underline cursor-pointer"
                          >
                            ຍົກເລີກ
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingPayment}
                  onClick={() => setPaymentModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
                >
                  ຍົກເລີກ
                </button>
                <button
                  type="submit"
                  disabled={savingPayment || !selectedPayBill || selectedPayBill.balance <= 0}
                  className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer disabled:opacity-50"
                >
                  {savingPayment ? 'ກຳລັງບັນທຶກ...' : 'ຢືນຢັນຮັບເງິນ'}
                </button>
              </div>
            </form>
      </DraggableModal>

      <DraggableModal
        open={Boolean(photoPreview)}
        onClose={() => setPhotoPreview(null)}
        title={photoPreview?.title || 'ຮູບຜູ້ເຊົ່າ'}
        maxWidthClass="max-w-md"
        contentClassName="p-4"
      >
        {photoPreview && (
          <div className="space-y-3">
            <img
              src={photoPreview.src}
              alt={photoPreview.title}
              className="w-full max-h-[65vh] object-contain rounded-lg border border-slate-200 bg-slate-50"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPhotoPreview(null)}
                className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                ປິດ
              </button>
            </div>
          </div>
        )}
      </DraggableModal>

      {/* Bulk Generator Modal */}
      <DraggableModal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        title={
          <span className="flex items-center gap-2">
            <FilePlus2 className="w-4 h-4 text-teal-700" />
            ສ້າງບິນຕາມຮອບສັນຍາຫຼາຍຫ້ອງພ້ອມກັນ
          </span>
        }
        maxWidthClass="max-w-md"
        contentClassName="p-6"
      >
            <form onSubmit={handleBulkCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ເດືອນອ້າງອີງ (ຕັດຮອບຕາມວັນເຂົ້າຂອງແຕ່ລະສັນຍາ)</label>
                <input
                  type="month"
                  required
                  value={bulkMonth}
                  onChange={(e) => setBulkMonth(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">ເລືອກຫ້ອງ</label>
                <div className="grid grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                  {activeRooms.map((r) => {
                    const checked = bulkSelectedRooms.includes(r.room);
                    return (
                      <label
                        key={r.id}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                          checked ? 'bg-teal-50 border-teal-300 text-teal-900 font-semibold' : 'bg-white border-slate-200'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) setBulkSelectedRooms((prev) => [...prev, r.room]);
                            else setBulkSelectedRooms((prev) => prev.filter((x) => x !== r.room));
                          }}
                        />
                        ຫ້ອງ {r.room}
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  ຍົກເລີກ
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                >
                  ສ້າງບິນ ({bulkSelectedRooms.length} ຫ້ອງ)
                </button>
              </div>
            </form>
      </DraggableModal>
    </div>
  );
}
