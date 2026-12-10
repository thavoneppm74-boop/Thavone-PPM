import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  CreditCard,
  Edit3,
  ExternalLink,
  FileText,
  Globe,
  Phone,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useRental } from '../context/RentalContext';
import type { BookingRecord, ContractRecord, TenantRecord } from '../types/rental';
import { DraggableModal } from './DraggableModal';
import { FormattedNumberInput } from './FormattedNumberInput';
import {
  addMonthsAnchored,
  buildContractBillPayload,
  classifyTenantTenure,
  computeContractRounds,
  findContractBillForRound,
  findContractOverlap,
  findNextUnbilledRoundForContract,
  findRoomContract,
  formatDateLao,
  formatKip,
  formatPhoneLao,
  getContractPaymentStatusInfo,
  getContractRoundProgress,
  getEffectiveRoomRent,
  makeSafeId,
  normalizeRoomKey,
  resolveContractPricing,
  todayIso,
} from '../utils/rentalMath';

export function ContractsView() {
  const {
    firebaseUser,
    currentUser,
    rooms,
    tenants,
    contracts,
    bills,
    bookings,
    tariffs,
    rentalRules,
    hotelProfile,
    hasPerm,
    upsertDoc,
    patchDoc,
    softDeleteDoc,
    confirmDialog,
    toast,
    setPrintDoc,
    setAppSurface,
    openNotificationComposer,
    openBillComposer,
    contractPreset,
    setContractPreset,
  } = useRental();

  const [contractsTab, setContractsTab] = useState<'contracts' | 'bookings'>('contracts');
  const [bookingFilter, setBookingFilter] = useState<'all' | 'pending' | 'confirmed' | 'checked_in' | 'cancelled'>('all');
  const [bookingRoomDrafts, setBookingRoomDrafts] = useState<Record<string, string>>({});

  const [search, setSearch] = useState('');
  const [roomFilter, setRoomFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'ended'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [terminateTarget, setTerminateTarget] = useState<ContractRecord | null>(null);
  const [scheduleTarget, setScheduleTarget] = useState<ContractRecord | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{ title: string; src?: string; tenant?: TenantRecord } | null>(null);

  const [editingContract, setEditingContract] = useState<ContractRecord | null>(null);
  const [renewFrom, setRenewFrom] = useState<ContractRecord | null>(null);
  const [linkingBookingId, setLinkingBookingId] = useState('');

  const [room, setRoom] = useState('');
  const [tenantId, setTenantId] = useState('');
  const [tPhone, setTPhone] = useState('');
  const [tSecondaryPhone, setTSecondaryPhone] = useState('');
  const [tIdentityNo, setTIdentityNo] = useState('');
  const [tEmergencyName, setTEmergencyName] = useState('');
  const [tEmergencyPhone, setTEmergencyPhone] = useState('');
  const [tAddress, setTAddress] = useState('');
  const [moveIn, setMoveIn] = useState(todayIso());
  const [durationMonths, setDurationMonths] = useState('6');
  const [rent, setRent] = useState(String(tariffs.rentRate));
  const [discount, setDiscount] = useState('0');
  const [rentArrangement, setRentArrangement] = useState<'monthly' | 'advance'>('monthly');
  const [rentPaidStatus, setRentPaidStatus] = useState<'unpaid' | 'paid'>('unpaid');
  const [rentPaidAt, setRentPaidAt] = useState(todayIso());
  const [rentPaidAtTouched, setRentPaidAtTouched] = useState(false);
  const [deposit, setDeposit] = useState(String(tariffs.rentRate));
  const [depositStatus, setDepositStatus] = useState<'none' | 'unpaid' | 'paid'>('unpaid');
  const [depositPaidAt, setDepositPaidAt] = useState(todayIso());
  const [depositPaidAtTouched, setDepositPaidAtTouched] = useState(false);
  const [waterStart, setWaterStart] = useState('0');
  const [elecStart, setElecStart] = useState('0');
  const [garbageFee, setGarbageFee] = useState(String(tariffs.garbageFee));
  const [notes, setNotes] = useState('');

  // Termination modal fields
  const [endedAt, setEndedAt] = useState(todayIso());
  const [refundDecision, setRefundDecision] = useState<'full' | 'partial' | 'none'>('full');
  const [refundAmount, setRefundAmount] = useState('0');
  const [retainedAmount, setRetainedAmount] = useState('0');

  const today = todayIso();
  const activeRooms = useMemo(
    () =>
      rooms
        .filter((r) => !r.deleted)
        .sort((a, b) => a.room.localeCompare(b.room, undefined, { numeric: true })),
    [rooms],
  );
  const activeTenants = useMemo(() => tenants.filter((t) => !t.deleted), [tenants]);
  const tenantMap = useMemo(() => {
    const m = new Map<string, TenantRecord>();
    activeTenants.forEach((t) => m.set(t.id, t));
    return m;
  }, [activeTenants]);

  const { canonicalActiveIdByRoom, duplicateActiveRooms } = useMemo(() => {
    const countsByRoom = new Map<string, number>();
    const roomKeys = new Set<string>();
    for (const c of contracts) {
      if (c.deleted || c.status !== 'active') continue;
      const rKey = normalizeRoomKey(c.room);
      roomKeys.add(rKey);
      countsByRoom.set(rKey, (countsByRoom.get(rKey) || 0) + 1);
    }
    const canonical = new Map<string, string>();
    const dupRooms: string[] = [];
    for (const rKey of roomKeys) {
      const winner = findRoomContract(contracts, rKey, today);
      if (winner) canonical.set(rKey, winner.id);
      if ((countsByRoom.get(rKey) || 0) > 1) dupRooms.push(rKey);
    }
    dupRooms.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return { canonicalActiveIdByRoom: canonical, duplicateActiveRooms: dupRooms };
  }, [contracts, today]);

  const vacantRooms = useMemo(
    () => activeRooms.filter((r) => !canonicalActiveIdByRoom.has(normalizeRoomKey(r.room))),
    [activeRooms, canonicalActiveIdByRoom],
  );

  const pendingBookingsCount = useMemo(
    () => bookings.filter((b) => !b.deleted && b.status === 'pending').length,
    [bookings],
  );

  const filteredBookings = useMemo(() => {
    return bookings
      .filter((b) => !b.deleted)
      .filter((b) => (bookingFilter === 'all' ? true : b.status === bookingFilter))
      .filter((b) => {
        if (roomFilter !== 'all' && normalizeRoomKey(b.assignedRoom) !== normalizeRoomKey(roomFilter)) {
          return false;
        }
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          b.guestName.toLowerCase().includes(q) ||
          b.guestPhone.toLowerCase().includes(q) ||
          b.bookingCode.toLowerCase().includes(q) ||
          b.roomType.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        return (b.checkIn || '').localeCompare(a.checkIn || '');
      });
  }, [bookings, bookingFilter, roomFilter, search]);

  const filteredContracts = useMemo(() => {
    return contracts
      .filter((c) => !c.deleted)
      .filter((c) => {
        if (roomFilter !== 'all' && normalizeRoomKey(c.room) !== normalizeRoomKey(roomFilter)) return false;
        if (statusFilter === 'active' && c.status !== 'active') return false;
        if (statusFilter === 'ended' && c.status === 'active') return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            c.room.toLowerCase().includes(q) ||
            c.tenantName.toLowerCase().includes(q) ||
            (c.contractCode || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        const aAct = a.status === 'active';
        const bAct = b.status === 'active';
        if (aAct && !bAct) return -1;
        if (!aAct && bAct) return 1;
        if (aAct && bAct) {
          const roomCmp = a.room.localeCompare(b.room, undefined, { numeric: true });
          if (roomCmp !== 0) return roomCmp;
          return b.moveIn.localeCompare(a.moveIn);
        }
        const dateCmp = b.moveIn.localeCompare(a.moveIn);
        if (dateCmp !== 0) return dateCmp;
        return a.room.localeCompare(b.room, undefined, { numeric: true });
      });
  }, [contracts, roomFilter, statusFilter, search]);

  const moveOutCalc = useMemo(() => {
    return addMonthsAnchored(moveIn, Math.max(1, Number(durationMonths) || 1));
  }, [moveIn, durationMonths]);

  const netRentCalc = Math.max(0, (Number(rent) || 0) - Math.max(0, Number(discount) || 0));

  const latestMetersForRoom = (roomStr: string) => {
    const key = normalizeRoomKey(roomStr);
    const closedBills = bills
      .filter((b) => !b.deleted && normalizeRoomKey(b.room) === key && (b.billStatus === 'issued' || b.billStatus === 'closed'))
      .sort((a, b) => b.periodTo.localeCompare(a.periodTo));
    const latest = closedBills[0];
    return {
      water: latest?.waterAfter ?? 0,
      elec: latest?.electricityAfter ?? 0,
    };
  };

  const syncTenantFields = (t?: TenantRecord, fallback?: Partial<ContractRecord>) => {
    const formattedAddress = t
      ? [t.village, t.district, t.province].filter(Boolean).join(', ') || t.address || ''
      : '';
    setTPhone(fallback?.phone ?? t?.phone ?? '');
    setTSecondaryPhone(fallback?.secondaryPhone ?? t?.secondaryPhone ?? '');
    setTIdentityNo(fallback?.identityNo ?? t?.identityNo ?? '');
    setTEmergencyName(fallback?.emergencyName ?? t?.emergencyName ?? '');
    setTEmergencyPhone(fallback?.emergencyPhone ?? t?.emergencyPhone ?? '');
    setTAddress(fallback?.address || formattedAddress);
  };

  const openNewContract = (presetTenantId?: string) => {
    setEditingContract(null);
    setRenewFrom(null);
    setLinkingBookingId('');
    const firstRoom = vacantRooms[0];
    const defaultRoom = firstRoom?.room || '';
    const baseRent = getEffectiveRoomRent(firstRoom, tariffs.rentRate);
    const meters = latestMetersForRoom(defaultRoom);
    const targetTenant =
      (presetTenantId ? activeTenants.find((t) => t.id === presetTenantId) : undefined) || activeTenants[0];
    const initMoveIn = todayIso();
    setRoom(defaultRoom);
    setTenantId(targetTenant?.id || '');
    syncTenantFields(targetTenant);
    setMoveIn(initMoveIn);
    setDurationMonths('6');
    setRent(String(baseRent));
    setDiscount('0');
    setRentArrangement('monthly');
    setRentPaidStatus('unpaid');
    setRentPaidAt(initMoveIn);
    setRentPaidAtTouched(false);
    setDeposit(String(baseRent));
    setDepositStatus('unpaid');
    setDepositPaidAt(initMoveIn);
    setDepositPaidAtTouched(false);
    setWaterStart(String(meters.water));
    setElecStart(String(meters.elec));
    setGarbageFee(String(tariffs.garbageFee));
    setNotes('');
    setModalOpen(true);
  };

  useEffect(() => {
    if (!contractPreset) return;
    if (vacantRooms.length === 0) {
      toast('ປັດຈຸບັນບໍ່ມີຫ້ອງວ່າງສຳລັບສ້າງສັນຍາໃໝ່', 'error');
      setContractPreset(null);
      return;
    }
    setContractsTab('contracts');
    openNewContract(contractPreset.tenantId);
    setContractPreset(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contractPreset]);

  const openEditContract = (c: ContractRecord) => {
    const rObj = activeRooms.find((x) => normalizeRoomKey(x.room) === normalizeRoomKey(c.room));
    const pricing = resolveContractPricing(c, getEffectiveRoomRent(rObj, tariffs.rentRate));
    const tObj = tenantMap.get(c.tenantId);
    setEditingContract(c);
    setRenewFrom(null);
    setLinkingBookingId('');
    setRoom(c.room);
    setTenantId(c.tenantId);
    syncTenantFields(tObj, {
      phone: c.phone || tObj?.phone || '',
      secondaryPhone: c.secondaryPhone || tObj?.secondaryPhone || '',
      identityNo: c.identityNo || tObj?.identityNo || '',
      emergencyName: c.emergencyName || tObj?.emergencyName || '',
      emergencyPhone: c.emergencyPhone || tObj?.emergencyPhone || '',
      address: c.address || '',
    });
    setMoveIn(c.moveIn);
    setDurationMonths(String(c.durationMonths));
    setRent(String(pricing.grossRent));
    setDiscount(String(pricing.discount));
    setRentArrangement(c.rentPaymentArrangement || 'monthly');
    setRentPaidStatus(c.rentPaidStatus || 'unpaid');
    setRentPaidAt(c.rentPaidAt || c.moveIn || todayIso());
    setRentPaidAtTouched(Boolean(c.rentPaidAt && c.rentPaidAt !== c.moveIn));
    setDeposit(String(c.deposit || 0));
    setDepositStatus(c.depositPaidStatus || 'none');
    setDepositPaidAt(c.depositPaidAt || c.moveIn || todayIso());
    setDepositPaidAtTouched(Boolean(c.depositPaidAt && c.depositPaidAt !== c.moveIn));
    setWaterStart(String(c.waterMeterStart || 0));
    setElecStart(String(c.electricityMeterStart || 0));
    setGarbageFee(String(c.garbageFee ?? tariffs.garbageFee));
    setNotes(c.notes || '');
    setModalOpen(true);
  };

  const openRenewContract = (prev: ContractRecord) => {
    const rObj = activeRooms.find((x) => normalizeRoomKey(x.room) === normalizeRoomKey(prev.room));
    const pricing = resolveContractPricing(prev, getEffectiveRoomRent(rObj, tariffs.rentRate));
    const tObj = tenantMap.get(prev.tenantId);
    setEditingContract(null);
    setRenewFrom(prev);
    setLinkingBookingId('');
    const meters = latestMetersForRoom(prev.room);
    const renewStart = prev.moveOut || todayIso();
    setRoom(prev.room);
    setTenantId(prev.tenantId);
    syncTenantFields(tObj, {
      phone: tObj?.phone || prev.phone || '',
      secondaryPhone: tObj?.secondaryPhone || prev.secondaryPhone || '',
      identityNo: tObj?.identityNo || prev.identityNo || '',
      emergencyName: tObj?.emergencyName || prev.emergencyName || '',
      emergencyPhone: tObj?.emergencyPhone || prev.emergencyPhone || '',
      address: prev.address || '',
    });
    setMoveIn(renewStart);
    setDurationMonths(String(prev.durationMonths || 6));
    setRent(String(pricing.grossRent));
    setDiscount(String(pricing.discount));
    setRentArrangement(prev.rentPaymentArrangement || 'monthly');
    setRentPaidStatus('unpaid');
    setRentPaidAt(renewStart);
    setRentPaidAtTouched(false);
    setDeposit(String(prev.deposit || pricing.netRent || 0));
    setDepositStatus(prev.depositPaidStatus || 'paid');
    setDepositPaidAt(prev.depositPaidAt || renewStart);
    setDepositPaidAtTouched(Boolean(prev.depositPaidAt && prev.depositPaidAt !== renewStart));
    setWaterStart(String(meters.water));
    setElecStart(String(meters.elec));
    setGarbageFee(String(prev.garbageFee ?? tariffs.garbageFee));
    setNotes(`ຕໍ່ສັນຍາຈາກ ${prev.contractCode || prev.room}`);
    setModalOpen(true);
  };

  const handleSaveContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    const roomObj = activeRooms.find((r) => normalizeRoomKey(r.room) === normalizeRoomKey(room));
    const tenantObj = activeTenants.find((t) => t.id === tenantId);
    if (!roomObj || !tenantObj) {
      toast('ກະລຸນາເລືອກຫ້ອງ ແລະ ຜູ້ເຊົ່າໃຫ້ຖືກຕ້ອງ', 'error');
      return;
    }

    const exclude = [editingContract?.id || '', renewFrom?.id || ''].filter(Boolean);
    const conflict = findContractOverlap(contracts, roomObj.room, moveIn, moveOutCalc, exclude);
    if (conflict) {
      toast(
        `ວັນທີສັນຍາທັບຊ້ອນກັບສັນຍາ ${conflict.contractCode || conflict.room} (${formatDateLao(conflict.moveIn)} – ${formatDateLao(conflict.moveOut)})`,
        'error',
      );
      return;
    }

    const dur = Math.max(1, Number(durationMonths) || 1);
    const totalContractRent = netRentCalc * dur;
    const advancePaid = rentArrangement === 'advance' && rentPaidStatus === 'paid' ? totalContractRent : 0;

    let roundNo = editingContract?.roundNo || 1;
    let contractCode = editingContract?.contractCode || `${roomObj.room}-R01`;
    if (renewFrom) {
      roundNo = (renewFrom.roundNo || 1) + 1;
      contractCode = `${roomObj.room}-R${String(roundNo).padStart(2, '0')}`;
    } else if (!editingContract) {
      const priorCount = contracts.filter((c) => !c.deleted && normalizeRoomKey(c.room) === normalizeRoomKey(roomObj.room)).length;
      roundNo = priorCount + 1;
      contractCode = `${roomObj.room}-R${String(roundNo).padStart(2, '0')}`;
    }

    const contractData = {
      roomId: roomObj.id,
      room: roomObj.room,
      tenantId: tenantObj.id,
      tenantName: tenantObj.name,
      phone: tPhone.trim(),
      secondaryPhone: tSecondaryPhone.trim(),
      identityNo: tIdentityNo.trim(),
      emergencyName: tEmergencyName.trim(),
      emergencyPhone: tEmergencyPhone.trim(),
      address: tAddress.trim(),
      moveIn,
      durationMonths: dur,
      moveOut: moveOutCalc,
      rent: Number(rent) || 0,
      discount: Number(discount) || 0,
      netRent: netRentCalc,
      totalContractRent,
      waterMeterStart: Number(waterStart) || 0,
      electricityMeterStart: Number(elecStart) || 0,
      garbageFee: Number(garbageFee) || 0,
      otherFee: 0,
      deposit: Number(deposit) || 0,
      rentPaymentArrangement: rentArrangement,
      rentPaidStatus,
      rentPaidAt: rentPaidStatus === 'paid' ? rentPaidAt || moveIn : '',
      depositPaidStatus: Number(deposit) > 0 ? depositStatus : 'none',
      depositPaidAt: Number(deposit) > 0 && depositStatus === 'paid' ? depositPaidAt || moveIn : '',
      status: editingContract?.status || ('active' as const),
      advancePaid,
      advanceRemaining: advancePaid,
      previousContractId: renewFrom ? renewFrom.id : editingContract?.previousContractId || '',
      roundNo,
      contractCode,
      rentalRulesSnapshot: editingContract?.rentalRulesSnapshot || rentalRules.lines,
      notes: notes.trim(),
      deleted: false,
      createdByUid: editingContract?.createdByUid || firebaseUser.uid,
    };

    const id = editingContract ? editingContract.id : makeSafeId('contract');
    await upsertDoc(
      'contracts',
      id,
      contractData,
      !editingContract,
      {
        module: 'contracts',
        action: renewFrom ? 'renew' : editingContract ? 'update' : 'create',
        summary: `${renewFrom ? 'ຕໍ່ສັນຍາ' : editingContract ? 'ແກ້ໄຂສັນຍາ' : 'ສ້າງສັນຍາໃໝ່'} ຫ້ອງ ${roomObj.room} (${contractCode})`,
      },
    );

    if (
      tPhone.trim() !== (tenantObj.phone || '') ||
      tSecondaryPhone.trim() !== (tenantObj.secondaryPhone || '') ||
      tIdentityNo.trim() !== (tenantObj.identityNo || '') ||
      tEmergencyName.trim() !== (tenantObj.emergencyName || '') ||
      tEmergencyPhone.trim() !== (tenantObj.emergencyPhone || '')
    ) {
      await patchDoc('tenants', tenantObj.id, {
        phone: tPhone.trim(),
        secondaryPhone: tSecondaryPhone.trim(),
        identityNo: tIdentityNo.trim(),
        emergencyName: tEmergencyName.trim(),
        emergencyPhone: tEmergencyPhone.trim(),
      });
    }

    if (renewFrom) {
      await patchDoc('contracts', renewFrom.id, {
        status: 'ended',
        endedAt: renewFrom.moveOut,
        supersededBy: id,
      });
    }

    if (linkingBookingId) {
      await patchDoc(
        'bookings',
        linkingBookingId,
        {
          status: 'checked_in',
          assignedRoom: roomObj.room,
          linkedContractId: id,
          handledByUid: firebaseUser.uid,
          handledByName: currentUser?.displayName || '',
        },
        {
          module: 'contracts',
          action: 'booking_checkin',
          summary: `ອອກສັນຍາຈາກການຈອງອອນລາຍຫ້ອງ ${roomObj.room} (${contractCode})`,
        },
      );
      setLinkingBookingId('');
    }

    let autoBillCreated = false;
    if (!editingContract && hasPerm('bills', 'create')) {
      const savedContractRecord: ContractRecord = { id, ...contractData };
      const round1From = moveIn;
      const round1To = addMonthsAnchored(moveIn, 1);
      if (round1From && round1To && !findContractBillForRound(bills, savedContractRecord, round1From)) {
        try {
          const billPayload = buildContractBillPayload({
            contract: savedContractRecord,
            roomObj,
            round: { round: 1, from: round1From, to: round1To },
            bills,
            tariffs,
            createdByUid: firebaseUser.uid,
          });
          const billId = makeSafeId(`bill_${roomObj.room}_${round1From.slice(0, 7)}`);
          await upsertDoc('bills', billId, billPayload, true, {
            module: 'bills',
            action: 'auto_create',
            summary: `ສ້າງບິນຮອບທີ 1 ອັດຕະໂນມັດ ຫ້ອງ ${roomObj.room} (${formatDateLao(round1From)} – ${formatDateLao(round1To)})`,
          });
          autoBillCreated = true;
        } catch (billErr) {
          console.warn('Auto-create round 1 bill failed after contract save:', billErr);
        }
      }
    }

    setModalOpen(false);
    toast(
      autoBillCreated
        ? `${renewFrom ? 'ຕໍ່ສັນຍາຮອບໃໝ່' : 'ບັນທຶກສັນຍາ'} ແລະ ສ້າງບິນຮອບທີ 1 ອັດຕະໂນມັດແລ້ວ`
        : renewFrom
          ? 'ຕໍ່ສັນຍາຮອບໃໝ່ສຳເລັດ'
          : 'ບັນທຶກສັນຍາເຊົ່າແລ້ວ',
      'success',
    );
  };

  const handleConfirmBooking = async (b: BookingRecord) => {
    if (!firebaseUser) return;
    const assigned = bookingRoomDrafts[b.id] ?? b.assignedRoom ?? '';
    await patchDoc(
      'bookings',
      b.id,
      {
        status: 'confirmed',
        assignedRoom: assigned,
        handledByUid: firebaseUser.uid,
        handledByName: currentUser?.displayName || '',
      },
      { module: 'contracts', action: 'confirm_booking', summary: `ຢືນຢັນການຈອງ ${b.bookingCode} (${b.guestName})` },
    );
    toast(`ຢືນຢັນການຈອງ ${b.bookingCode} ແລ້ວ`, 'success');
  };

  const handleCancelBooking = async (b: BookingRecord) => {
    if (!firebaseUser) return;
    const ok = await confirmDialog({
      title: `ຍົກເລີກການຈອງ ${b.bookingCode}`,
      message: `ຕ້ອງການຍົກເລີກການຈອງຂອງ ${b.guestName} (${b.roomType}) ບໍ?`,
      confirmLabel: 'ຍົກເລີກການຈອງ',
      danger: true,
    });
    if (!ok) return;
    await patchDoc(
      'bookings',
      b.id,
      {
        status: 'cancelled',
        handledByUid: firebaseUser.uid,
        handledByName: currentUser?.displayName || '',
      },
      { module: 'contracts', action: 'cancel_booking', summary: `ຍົກເລີກການຈອງ ${b.bookingCode}` },
    );
    toast('ຍົກເລີກການຈອງແລ້ວ', 'success');
  };

  const handleConvertBookingToContract = async (b: BookingRecord) => {
    if (!firebaseUser) return;
    if (vacantRooms.length === 0) {
      toast('ປັດຈຸບັນບໍ່ມີຫ້ອງວ່າງສຳລັບອອກສັນຍາ', 'error');
      return;
    }

    const cleanGuestPhone = b.guestPhone.replace(/\D/g, '');
    let matchedTenant = activeTenants.find((t) => {
      const tp = (t.phone || '').replace(/\D/g, '');
      return (cleanGuestPhone && tp && tp === cleanGuestPhone) || t.name.trim() === b.guestName.trim();
    });

    if (!matchedTenant) {
      const newTenantId = makeSafeId('tenant');
      const newTenantPayload: Omit<TenantRecord, 'id' | 'createdAt' | 'updatedAt'> = {
        name: b.guestName.trim(),
        phone: b.guestPhone.trim(),
        secondaryPhone: '',
        identityNo: '',
        emergencyName: '',
        emergencyPhone: '',
        province: '',
        district: '',
        village: '',
        address: b.guestEmail ? `Email: ${b.guestEmail}` : '',
        profileImage: '',
        idCardImage: '',
        whatsappOptIn: true,
        previousTenantId: '',
        returningTenant: false,
        notes: `ລົງທະບຽນຈາກການຈອງ ${b.bookingCode}`,
        deleted: false,
        createdByUid: firebaseUser.uid,
      };
      await upsertDoc('tenants', newTenantId, newTenantPayload, true, {
        module: 'tenants',
        action: 'create',
        summary: `ບັນທຶກຜູ້ເຊົ່າຈາກການຈອງ ${b.bookingCode}: ${b.guestName}`,
      });
      matchedTenant = { id: newTenantId, ...newTenantPayload };
    }

    const preferredRoomStr = bookingRoomDrafts[b.id] || b.assignedRoom || '';
    const chosenRoom =
      vacantRooms.find((r) => normalizeRoomKey(r.room) === normalizeRoomKey(preferredRoomStr)) ||
      vacantRooms.find((r) => (r.roomType || '').toLowerCase() === b.roomType.toLowerCase()) ||
      vacantRooms[0];

    const baseRent = getEffectiveRoomRent(chosenRoom, tariffs.rentRate);
    const meters = latestMetersForRoom(chosenRoom.room);

    setEditingContract(null);
    setRenewFrom(null);
    setLinkingBookingId(b.id);
    setRoom(chosenRoom.room);
    setTenantId(matchedTenant.id);
    syncTenantFields(matchedTenant, {
      phone: matchedTenant.phone || b.guestPhone,
    });
    const initBookingMoveIn = b.checkIn || todayIso();
    setMoveIn(initBookingMoveIn);
    setDurationMonths(b.stayUnit === 'month' ? String(Math.max(1, b.nightsOrMonths || 1)) : '1');
    setRent(String(baseRent));
    setDiscount('0');
    setRentArrangement('monthly');
    setRentPaidStatus('unpaid');
    setRentPaidAt(initBookingMoveIn);
    setRentPaidAtTouched(false);
    setDeposit(String(baseRent));
    setDepositStatus('unpaid');
    setDepositPaidAt(initBookingMoveIn);
    setDepositPaidAtTouched(false);
    setWaterStart(String(meters.water));
    setElecStart(String(meters.elec));
    setGarbageFee(String(tariffs.garbageFee));
    setNotes(`ຈາກການຈອງອອນລາຍ ${b.bookingCode}${b.notes ? ` · ${b.notes}` : ''}`);
    setModalOpen(true);
  };

  const openTerminateModal = (c: ContractRecord) => {
    setTerminateTarget(c);
    setEndedAt(todayIso());
    setRefundDecision('full');
    const dep = c.depositPaidStatus === 'paid' ? c.deposit || 0 : 0;
    setRefundAmount(String(dep));
    setRetainedAmount('0');
  };

  const handleConfirmTerminate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!terminateTarget) return;
    await patchDoc(
      'contracts',
      terminateTarget.id,
      {
        status: endedAt < terminateTarget.moveOut ? 'early_terminated' : 'ended',
        endedAt,
        refundDecision,
        refundAmount: Number(refundAmount) || 0,
        retainedAmount: Number(retainedAmount) || 0,
      },
      {
        module: 'contracts',
        action: 'terminate',
        summary: `ປິດສັນຍາຫ້ອງ ${terminateTarget.room} (${terminateTarget.contractCode || ''}) ວັນທີ ${endedAt}`,
      },
    );
    setTerminateTarget(null);
    toast('ປິດສັນຍາເຊົ່າສຳເລັດແລ້ວ', 'success');
  };

  const handleDeleteContract = async (c: ContractRecord) => {
    const ok = await confirmDialog({
      title: `ລຶບສັນຍາຫ້ອງ ${c.room}`,
      message: `ຕ້ອງການລຶບສັນຍາ ${c.contractCode || c.room} ຂອງ ${c.tenantName} ບໍ?`,
      confirmLabel: 'ລຶບສັນຍາ',
      danger: true,
    });
    if (!ok) return;
    await softDeleteDoc('contracts', c.id, { module: 'contracts', action: 'delete', summary: `ລຶບສັນຍາ ${c.contractCode || c.room}` });
    toast('ລຶບສັນຍາແລ້ວ', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">ສັນຍາເຊົ່າຫ້ອງ & ການຈອງອອນລາຍ</h1>
          <p className="text-xs text-slate-500 mt-0.5">ບັນທຶກຄ່າເຊົ່າ, ມັດຈຳ, ຕໍ່ສັນຍາ, ຈັດການຫ້ອງວ່າງ ແລະ ຢືນຢັນການຈອງຈາກໜ້າເວັບ</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setContractsTab('contracts')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                contractsTab === 'contracts' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              ສັນຍາເຊົ່າ ({filteredContracts.length})
            </button>
            <button
              type="button"
              onClick={() => setContractsTab('bookings')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                contractsTab === 'bookings' ? 'bg-teal-700 text-white' : 'text-slate-600'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              ການຈອງອອນລາຍ
              {pendingBookingsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                  {pendingBookingsCount}
                </span>
              )}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setAppSurface('public')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5 text-teal-700" />
            ໜ້າຈອງອອນລາຍ
          </button>
          {hasPerm('contracts', 'create') && (
            <button
              type="button"
              onClick={() => openNewContract()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              ສ້າງສັນຍາໃໝ່
            </button>
          )}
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
              placeholder={contractsTab === 'contracts' ? 'ຄົ້ນຫາຫ້ອງ, ຜູ້ເຊົ່າ, ລະຫັດສັນຍາ...' : 'ຄົ້ນຫາຊື່ຜູ້ຈອງ, ເບີໂທ, ລະຫັດຈອງ...'}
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
        {contractsTab === 'contracts' ? (
          <div className="flex items-center gap-1.5">
            {[
              { k: 'all', label: 'ທັງໝົດ' },
              { k: 'active', label: 'ກຳລັງເຊົ່າ' },
              { k: 'ended', label: 'ສິ້ນສຸດແລ້ວ' },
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
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { k: 'all', label: 'ທັງໝົດ' },
              { k: 'pending', label: 'ລໍຖ້າຢືນຢັນ' },
              { k: 'confirmed', label: 'ຢືນຢັນແລ້ວ' },
              { k: 'checked_in', label: 'ອອກສັນຍາແລ້ວ' },
              { k: 'cancelled', label: 'ຍົກເລີກ' },
            ].map((f) => (
              <button
                key={f.k}
                type="button"
                onClick={() => setBookingFilter(f.k as typeof bookingFilter)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  bookingFilter === f.k ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {contractsTab === 'bookings' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredBookings.length === 0 ? (
            <div className="p-10 text-center">
              <Globe className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">ຍັງບໍ່ມີລາຍການຈອງອອນລາຍ</p>
              <p className="text-xs text-slate-500 mt-1">ເມື່ອແຂກກົດຈອງຈາກໜ້າເວັບ {hotelProfile.hotelName}, ລາຍການຈະສະແດງທີ່ນີ້ທັນທີ</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold whitespace-nowrap">
                  <tr>
                    <th className="py-2.5 pl-3 pr-2.5">ລະຫັດ / ປະເພດຫ້ອງ</th>
                    <th className="py-2.5 px-2.5">ຂໍ້ມູນຜູ້ຈອງ</th>
                    <th className="py-2.5 px-2.5">ວັນເຂົ້າພັກ - ອອກ</th>
                    <th className="py-2.5 px-2.5">ຈັດຫ້ອງວ່າງ</th>
                    <th className="py-2.5 px-2.5">ສະຖານະ</th>
                    <th className="py-2.5 pl-2.5 pr-3 text-right">ຈັດການ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBookings.map((b) => {
                    const draftRoom =
                      bookingRoomDrafts[b.id] ??
                      b.assignedRoom ??
                      vacantRooms.find((r) => (r.roomType || '').toLowerCase() === b.roomType.toLowerCase())?.room ??
                      '';
                    const phoneDisplay = formatPhoneLao(b.guestPhone);
                    return (
                      <tr key={b.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pl-3 pr-2.5 whitespace-nowrap">
                          <p className="font-mono-num font-bold text-slate-900 whitespace-nowrap">{b.bookingCode}</p>
                          <p className="text-[11px] text-teal-800 font-semibold mt-0.5 whitespace-nowrap">{b.roomType}</p>
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          <p className="font-bold text-slate-900 whitespace-nowrap">{b.guestName}</p>
                          <p className="text-[11px] font-mono-num text-slate-600 inline-flex items-center gap-1 mt-0.5 whitespace-nowrap">
                            <a href={`tel:${phoneDisplay.replace(/\s+/g, '')}`} className="hover:text-teal-700 hover:underline whitespace-nowrap">
                              {phoneDisplay}
                            </a>
                            <Phone className="w-3 h-3 text-teal-700 shrink-0" />
                          </p>
                          {b.notes && <p className="text-[11px] text-slate-500 mt-0.5 whitespace-normal max-w-[220px]">{b.notes}</p>}
                        </td>
                        <td className="py-2.5 px-2.5 font-mono-num whitespace-nowrap">
                          <p className="text-slate-900 whitespace-nowrap">
                            {formatDateLao(b.checkIn)} – {formatDateLao(b.checkOut)}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5 whitespace-nowrap">
                            {b.nightsOrMonths} {b.stayUnit === 'month' ? 'ເດືອນ' : 'ຄືນ'} · {b.guestsCount} ທ່ານ
                          </p>
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          {b.status === 'checked_in' || b.status === 'cancelled' ? (
                            <span className="font-bold text-slate-800">
                              {b.assignedRoom ? `ຫ້ອງ ${b.assignedRoom}` : '—'}
                            </span>
                          ) : (
                            <select
                              value={draftRoom}
                              onChange={(e) => setBookingRoomDrafts((prev) => ({ ...prev, [b.id]: e.target.value }))}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                            >
                              <option value="">-- ເລືອກຫ້ອງວ່າງ --</option>
                              {vacantRooms.map((r) => (
                                <option key={r.id} value={r.room}>
                                  ຫ້ອງ {r.room} ({r.roomType})
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                              b.status === 'checked_in'
                                ? 'bg-emerald-50 text-emerald-700'
                                : b.status === 'confirmed'
                                  ? 'bg-teal-50 text-teal-800'
                                  : b.status === 'cancelled'
                                    ? 'bg-slate-100 text-slate-500'
                                    : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {b.status === 'checked_in'
                              ? 'ອອກສັນຍາແລ້ວ'
                              : b.status === 'confirmed'
                                ? 'ຢືນຢັນແລ້ວ'
                                : b.status === 'cancelled'
                                  ? 'ຍົກເລີກແລ້ວ'
                                  : 'ລໍຖ້າຢືນຢັນ'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {hasPerm('contracts', 'edit') && b.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => handleConfirmBooking(b)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-700 text-white text-[11px] font-semibold hover:bg-teal-800 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                ຢືນຢັນ
                              </button>
                            )}
                            {hasPerm('contracts', 'create') && (b.status === 'pending' || b.status === 'confirmed') && (
                              <button
                                type="button"
                                onClick={() => handleConvertBookingToContract(b)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-teal-200 bg-teal-50 text-teal-800 text-[11px] font-semibold hover:bg-teal-100 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                ອອກສັນຍາ
                              </button>
                            )}
                            {hasPerm('contracts', 'edit') && (b.status === 'pending' || b.status === 'confirmed') && (
                              <button
                                type="button"
                                onClick={() => handleCancelBooking(b)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50 text-[11px] font-semibold cursor-pointer"
                              >
                                ຍົກເລີກ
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
      ) : (
        <>
      {/* Duplicate active contract notice */}
      {duplicateActiveRooms.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">
              ພົບຫ້ອງທີ່ມີສັນຍາສະຖານະ "ກຳລັງເຊົ່າ" ຫຼາຍກວ່າ 1 ສະບັບ: ຫ້ອງ {duplicateActiveRooms.join(', ')}
            </p>
            <p className="text-[11px] text-amber-800 mt-0.5">
              ລະບົບຈະອ້າງອີງສັນຍາລ່າສຸດເປັນຫຼັກ. ແນະນຳໃຫ້ປິດ ຫຼື ລຶບສັນຍາເກົ່າທີ່ຊ້ຳອອກ ເພື່ອບໍ່ໃຫ້ຂໍ້ມູນຫ້ອງຊ້ຳກັນ.
            </p>
          </div>
        </div>
      )}

      {/* Contracts Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredContracts.length === 0 ? (
          <div className="p-10 text-center">
            <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">ຍັງບໍ່ມີສັນຍາເຊົ່າ</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold whitespace-nowrap">
                <tr>
                  <th className="py-2.5 pl-3 pr-2.5">ລະຫັດ / ຫ້ອງ</th>
                  <th className="py-2.5 px-2.5">ຜູ້ເຊົ່າ</th>
                  <th className="py-2.5 px-2.5">ໄລຍະສັນຍາ & ຈຳນວນຮອບ</th>
                  <th className="py-2.5 px-2.5 text-right">ຄ່າເຊົ່າສຸດທິ / ຮອບ</th>
                  <th className="py-2.5 px-2.5 text-right">ລາຄາລວມຕາມສັນຍາ</th>
                  <th className="py-2.5 px-2.5">ສະຖານະ</th>
                  <th className="py-2.5 pl-2.5 pr-3 text-right">ຈັດການ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredContracts.map((c) => {
                  const tenantObj = tenantMap.get(c.tenantId);
                  const roomObj = activeRooms.find((r) => normalizeRoomKey(r.room) === normalizeRoomKey(c.room));
                  const pricing = resolveContractPricing(c, getEffectiveRoomRent(roomObj, tariffs.rentRate));
                  const dur = Math.max(1, Number(c.durationMonths) || 1);
                  const totalContractPrice =
                    Number(c.totalContractRent || 0) > 0 ? Number(c.totalContractRent) : pricing.netRent * dur;
                  const phoneDisplay = formatPhoneLao(c.phone || tenantObj?.phone || '');
                  const isDuplicateStale =
                    c.status === 'active' &&
                    canonicalActiveIdByRoom.get(normalizeRoomKey(c.room)) !== c.id;
                  return (
                    <tr key={c.id} className={`hover:bg-slate-50/70 ${isDuplicateStale ? 'bg-amber-50/30' : ''}`}>
                      <td className="py-2.5 pl-3 pr-2.5 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <span className="font-bold text-slate-900 whitespace-nowrap">ຫ້ອງ {c.room}</span>
                          {isDuplicateStale && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                              ຊ້ຳ
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 font-mono-num whitespace-nowrap">{c.contractCode || '—'}</p>
                      </td>
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-2.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxImg({
                                title: tenantObj?.idCardImage && !tenantObj?.profileImage ? `ບັດປະຈຳຕົວ - ${c.tenantName}` : c.tenantName,
                                src: tenantObj?.profileImage || tenantObj?.idCardImage || undefined,
                                tenant: tenantObj,
                              })
                            }
                            className="w-9 h-9 rounded-full bg-slate-200 text-slate-700 font-bold flex items-center justify-center overflow-hidden shrink-0 cursor-pointer hover:ring-2 hover:ring-teal-500"
                            title="ກົດເພື່ອເບິ່ງຮູບຜູ້ເຊົ່າ"
                          >
                            {tenantObj?.profileImage ? (
                              <img src={tenantObj.profileImage} alt={c.tenantName} className="w-full h-full object-cover" />
                            ) : (
                              c.tenantName.slice(0, 2).toUpperCase()
                            )}
                          </button>
                          <div className="shrink-0 whitespace-nowrap">
                            <p className="font-semibold text-slate-900 whitespace-nowrap">{c.tenantName}</p>
                            <p className="text-[11px] text-slate-500 font-mono-num flex items-center gap-1 mt-0.5 whitespace-nowrap">
                              {phoneDisplay ? (
                                <>
                                  <a
                                    href={`tel:${phoneDisplay.replace(/\s+/g, '')}`}
                                    className="hover:text-teal-700 hover:underline whitespace-nowrap"
                                  >
                                    {phoneDisplay}
                                  </a>
                                  <Phone className="w-3 h-3 text-teal-700 shrink-0" />
                                </>
                              ) : (
                                '—'
                              )}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 font-mono-num whitespace-nowrap">
                        <p className="text-slate-900 whitespace-nowrap">
                          {formatDateLao(c.moveIn)} – {formatDateLao(c.moveOut)}
                        </p>
                        {(() => {
                          const progress = getContractRoundProgress(c, today);
                          return (
                            <div className="flex flex-wrap items-center gap-2 mt-0.5">
                              <span className="text-[11px] text-slate-500">
                                {dur} ຮອບ · {c.rentPaymentArrangement === 'advance' ? 'ຈ່າຍລ່ວງໜ້າ' : 'ລາຍຮອບ'}
                              </span>
                              {c.status === 'active' && (
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                    progress.daysLeft < 0
                                      ? 'bg-red-50 text-red-700 border border-red-200'
                                      : progress.daysLeft <= 15
                                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                        : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {progress.daysLeft > 0
                                    ? `ເຫຼືອ ${progress.daysLeft} ວັນ`
                                    : progress.daysLeft === 0
                                      ? 'ໝົດສັນຍາມື້ນີ້'
                                      : `ກາຍກຳນົດ ${Math.abs(progress.daysLeft)} ວັນ`}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setScheduleTarget(c)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                              >
                                <Calendar className="w-3 h-3" />
                                ເບິ່ງຮອບບິນ
                              </button>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono-num whitespace-nowrap">
                        <p className="font-bold text-slate-900">{formatKip(pricing.netRent)}</p>
                        {(() => {
                          const payInfo = getContractPaymentStatusInfo(c);
                          return (
                            <p
                              className={`text-[11px] font-semibold mt-0.5 ${
                                payInfo.paid ? 'text-emerald-700' : 'text-red-600'
                              }`}
                            >
                              {payInfo.label}
                            </p>
                          );
                        })()}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono-num whitespace-nowrap">
                        <p className="font-bold text-teal-800">{formatKip(totalContractPrice)}</p>
                        <p
                          className={`text-[11px] font-semibold ${
                            c.depositPaidStatus === 'paid'
                              ? 'text-emerald-700'
                              : c.depositPaidStatus === 'unpaid'
                                ? 'text-red-600'
                                : 'text-slate-400'
                          }`}
                        >
                          ມັດຈຳ {formatKip(c.deposit || 0)} ·{' '}
                          {c.depositPaidStatus === 'paid'
                            ? 'ຈ່າຍແລ້ວ'
                            : c.depositPaidStatus === 'unpaid'
                              ? 'ຄ້າງມັດຈຳ'
                              : 'ບໍ່ມີ'}
                        </p>
                      </td>
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        {(() => {
                          const tenure = classifyTenantTenure({
                            tenant: tenantObj,
                            allContracts: contracts,
                            focusContract: c,
                            bills,
                            today,
                          });
                          return (
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                  c.status === 'active'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : c.status === 'early_terminated'
                                      ? 'bg-amber-50 text-amber-800'
                                      : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {c.status === 'active'
                                  ? 'ກຳລັງເຊົ່າ'
                                  : c.status === 'early_terminated'
                                    ? 'ຍົກເລີກກ່ອນກຳນົດ'
                                    : 'ສິ້ນສຸດແລ້ວ'}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                  tenure.kind === 'returning'
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                    : tenure.kind === 'continuous_veteran'
                                      ? 'bg-teal-50 text-teal-800 border-teal-200'
                                      : 'bg-sky-50 text-sky-700 border-sky-200'
                                }`}
                              >
                                {tenure.fullLabel} {tenure.rounds > 0 ? `(ຮອບ ${tenure.rounds})` : ''}
                              </span>
                            </div>
                          );
                        })()}
                      </td>
                    <td className="py-2.5 pl-2.5 pr-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {hasPerm('bills', 'create') && c.status === 'active' && (() => {
                          const nextUnbilled = findNextUnbilledRoundForContract(c, bills);
                          const latestExistingBill = bills
                            .filter((b) => !b.deleted && normalizeRoomKey(b.room) === normalizeRoomKey(c.room) && (!b.contractId || b.contractId === c.id))
                            .sort((a, b) => b.periodFrom.localeCompare(a.periodFrom))[0];
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                if (nextUnbilled) {
                                  openBillComposer({
                                    room: c.room,
                                    contractId: c.id,
                                    periodFrom: nextUnbilled.from,
                                    periodTo: nextUnbilled.to,
                                    roundNo: nextUnbilled.round,
                                    totalRounds: dur,
                                  });
                                } else {
                                  openBillComposer({
                                    room: c.room,
                                    contractId: c.id,
                                    editBillId: latestExistingBill?.id,
                                  });
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-teal-200 bg-teal-50 text-teal-800 text-[11px] font-semibold hover:bg-teal-100 cursor-pointer"
                              title={nextUnbilled ? `ສ້າງບິນຮອບທີ ${nextUnbilled.round} (${formatDateLao(nextUnbilled.from)} – ${formatDateLao(nextUnbilled.to)})` : 'ເປີດບິນຂອງສັນຍານີ້'}
                            >
                              <Receipt className="w-3 h-3" />
                              {nextUnbilled ? 'ສ້າງບິນ' : 'ເບິ່ງບິນ'}
                            </button>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() =>
                            setPrintDoc({
                              title: `ສັນຍາເຊົ່າຫ້ອງ ${c.room}`,
                              subtitle: c.contractCode || c.tenantName,
                              kind: 'contract',
                              payload: c as unknown as Record<string, unknown>,
                            })
                          }
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                          title="ພິມສັນຍາ"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {hasPerm('notifications', 'create') && c.status === 'active' && (
                          <button
                            type="button"
                            onClick={() =>
                              openNotificationComposer({
                                rooms: [c.room],
                                category: 'contract_expiry',
                                priority: 'warning',
                                title: `ແຈ້ງເຕືອນສັນຍາຫ້ອງ ${c.room}`,
                                message: `ສະບາຍດີທ່ານ ${c.tenantName} (ຫ້ອງ ${c.room}), ສັນຍາເຊົ່າ ${c.contractCode || ''} ຈະສິ້ນສຸດໃນວັນທີ ${formatDateLao(c.moveOut)}. ກະລຸນາຕິດຕໍ່ເພື່ອຕໍ່ສັນຍາ.`,
                                relatedEntityType: 'contract',
                                relatedEntityId: c.id,
                              })
                            }
                            className="p-1.5 rounded-lg border border-teal-200 text-teal-700 hover:bg-teal-50 cursor-pointer"
                            title="ສົ່ງແຈ້ງເຕືອນຕໍ່ສັນຍາ"
                          >
                            <Bell className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {hasPerm('contracts', 'edit') && c.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => openEditContract(c)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                            title="ແກ້ໄຂ"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {hasPerm('contracts', 'create') && c.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => openRenewContract(c)}
                            className="p-1.5 rounded-lg border border-slate-200 text-teal-700 hover:bg-teal-50 cursor-pointer"
                            title="ຕໍ່ສັນຍາຮອບໃໝ່"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {hasPerm('contracts', 'approve') && c.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => openTerminateModal(c)}
                            className="p-1.5 rounded-lg border border-slate-200 text-amber-700 hover:bg-amber-50 cursor-pointer"
                            title="ປິດ/ຍົກເລີກສັນຍາ"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {hasPerm('contracts', 'delete') && (
                          <button
                            type="button"
                            onClick={() => handleDeleteContract(c)}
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
        </>
      )}

      {/* Create / Edit / Renew Modal */}
      {modalOpen && (
        <DraggableModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          maxWidthClass="max-w-2xl"
          title={
            renewFrom
              ? `ຕໍ່ສັນຍາຫ້ອງ ${renewFrom.room}`
              : editingContract
                ? `ແກ້ໄຂສັນຍາ ${editingContract.contractCode || editingContract.room}`
                : 'ສ້າງສັນຍາເຊົ່າໃໝ່'
          }
        >
            <form onSubmit={handleSaveContract} className="space-y-4">
              {!editingContract && !renewFrom && vacantRooms.length === 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-900">
                  ຂະນະນີ້ບໍ່ມີຫ້ອງວ່າງ (ທຸກຫ້ອງມີສັນຍາເຊົ່າກຳລັງເຊົ່າຢູ່ແລ້ວ).
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {!editingContract && !renewFrom ? 'ຫ້ອງວ່າງ *' : 'ຫ້ອງ *'}
                  </label>
                  <select
                    required
                    disabled={Boolean(editingContract || renewFrom)}
                    value={room}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRoom(val);
                      const rObj = activeRooms.find((x) => normalizeRoomKey(x.room) === normalizeRoomKey(val));
                      const baseRent = getEffectiveRoomRent(rObj, tariffs.rentRate);
                      setRent(String(baseRent));
                      if (!editingContract && !renewFrom) {
                        setDeposit(String(baseRent));
                      }
                      const m = latestMetersForRoom(val);
                      setWaterStart(String(m.water));
                      setElecStart(String(m.elec));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="">-- ເລືອກຫ້ອງ --</option>
                    {(editingContract || renewFrom ? activeRooms : vacantRooms).map((r) => (
                      <option key={r.id} value={r.room}>
                        ຫ້ອງ {r.room} ({r.roomType})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຜູ້ເຊົ່າ *</label>
                  <select
                    required
                    disabled={Boolean(editingContract || renewFrom)}
                    value={tenantId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setTenantId(nextId);
                      syncTenantFields(tenantMap.get(nextId));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="">-- ເລືອກຜູ້ເຊົ່າ --</option>
                    {activeTenants.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} {t.phone ? `(${t.phone})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {tenantId && (
                  <div className="sm:col-span-2 bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-800">
                        ຂໍ້ມູນຕິດຕໍ່ຜູ້ເຊົ່າ (ດຶງອັດຕະໂນມັດ · ແກ້ໄຂອັບເດດໄດ້ທັນທີ)
                      </p>
                      {tenantMap.get(tenantId)?.idCardImage && (
                        <button
                          type="button"
                          onClick={() => {
                            const t = tenantMap.get(tenantId)!;
                            setLightboxImg({ title: `ບັດປະຈຳຕົວ - ${t.name}`, src: t.idCardImage, tenant: t });
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold cursor-pointer"
                        >
                          <CreditCard className="w-3 h-3" /> ເບິ່ງຮູບບັດ
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">ເບີໂທຫຼັກ</label>
                        <input
                          value={tPhone}
                          onChange={(e) => setTPhone(e.target.value)}
                          placeholder="020..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">ເບີສຳຮອງ</label>
                        <input
                          value={tSecondaryPhone}
                          onChange={(e) => setTSecondaryPhone(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">ເລກບັດ / ພາສປອດ</label>
                        <input
                          value={tIdentityNo}
                          onChange={(e) => setTIdentityNo(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">ຜູ້ຕິດຕໍ່ສຸກເສີນ</label>
                        <input
                          value={tEmergencyName}
                          onChange={(e) => setTEmergencyName(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">ເບີສຸກເສີນ</label>
                        <input
                          value={tEmergencyPhone}
                          onChange={(e) => setTEmergencyPhone(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">ທີ່ຢູ່ຕາມບັດ/ສັນຍາ</label>
                        <input
                          value={tAddress}
                          onChange={(e) => setTAddress(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ວັນເຂົ້າຢູ່ / ເລີ່ມສັນຍາ *</label>
                  <input
                    type="date"
                    required
                    value={moveIn}
                    onChange={(e) => {
                      const nextMoveIn = e.target.value;
                      setMoveIn(nextMoveIn);
                      if (!rentPaidAtTouched) {
                        setRentPaidAt(nextMoveIn);
                      }
                      if (!depositPaidAtTouched) {
                        setDepositPaidAt(nextMoveIn);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ໄລຍະ (ຮອບ/ເດືອນ) *</label>
                    <FormattedNumberInput
                      min={1}
                      required
                      value={durationMonths}
                      onValueChange={setDurationMonths}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ວັນສິ້ນສຸດ</label>
                    <input
                      readOnly
                      value={moveOutCalc}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-sm font-mono-num text-slate-600"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3 bg-teal-50/60 border border-teal-100 rounded-xl p-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ຄ່າເຊົ່າເຕັມ / ເດືອນ (₭)</label>
                    <FormattedNumberInput
                      min={0}
                      required
                      value={rent}
                      onValueChange={setRent}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ສ່ວນຫຼຸດ / ເດືອນ (₭)</label>
                    <FormattedNumberInput
                      min={0}
                      value={discount}
                      onValueChange={setDiscount}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-teal-900 mb-1">ຄ່າເຊົ່າສຸດທິ / ເດືອນ (₭)</label>
                    <FormattedNumberInput
                      min={0}
                      value={String(netRentCalc)}
                      onValueChange={(raw) => {
                        const targetNet = Math.max(0, Number(raw) || 0);
                        const gross = Math.max(0, Number(rent) || 0);
                        if (targetNet <= gross) {
                          setDiscount(String(gross - targetNet));
                        } else {
                          setRent(String(targetNet));
                          setDiscount('0');
                        }
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-teal-300 bg-white text-sm font-mono-num font-bold text-teal-800"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຮູບແບບຊຳລະຄ່າເຊົ່າ</label>
                  <select
                    value={rentArrangement}
                    onChange={(e) => setRentArrangement(e.target.value as 'monthly' | 'advance')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="monthly">ຈ່າຍລາຍຮອບ (ຕາມວັນເຂົ້າສັນຍາ)</option>
                    <option value="advance">ຈ່າຍລ່ວງໜ້າຄົບຕາມສັນຍາ</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ສະຖານະຈ່າຍຄ່າເຊົ່າຕາມສັນຍາ</label>
                  <select
                    value={rentPaidStatus}
                    onChange={(e) => {
                      const next = e.target.value as 'unpaid' | 'paid';
                      setRentPaidStatus(next);
                      if (next === 'paid' && !rentPaidAtTouched) {
                        setRentPaidAt(moveIn || todayIso());
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="unpaid">ຍັງບໍ່ຈ່າຍ</option>
                    <option value="paid">ຈ່າຍແລ້ວ</option>
                  </select>
                  {rentPaidStatus === 'paid' && (
                    <div className="mt-2">
                      <label className="block text-[11px] font-semibold text-teal-800 mb-1">ວັນທີຈ່າຍຄ່າເຊົ່າຕາມສັນຍາ</label>
                      <input
                        type="date"
                        required
                        value={rentPaidAt}
                        onChange={(e) => {
                          setRentPaidAtTouched(true);
                          setRentPaidAt(e.target.value);
                        }}
                        className="w-full px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50/30 text-sm font-mono-num"
                      />
                      <p className="text-[10px] text-slate-500 mt-0.5">ຕັ້ງເລີ່ມຕົ້ນຕາມວັນເລີ່ມຮອບ (ປ່ຽນໄດ້ຖ້າຈ່າຍວັນອື່ນ)</p>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເງິນມັດຈຳ (₭)</label>
                  <FormattedNumberInput
                    min={0}
                    value={deposit}
                    onValueChange={setDeposit}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ສະຖານະມັດຈຳ</label>
                  <select
                    value={depositStatus}
                    onChange={(e) => {
                      const next = e.target.value as 'none' | 'unpaid' | 'paid';
                      setDepositStatus(next);
                      if (next === 'paid' && !depositPaidAtTouched) {
                        setDepositPaidAt(moveIn || todayIso());
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="none">ບໍ່ມີມັດຈຳ</option>
                    <option value="unpaid">ມີ — ຍັງບໍ່ຈ່າຍ</option>
                    <option value="paid">ຈ່າຍແລ້ວ</option>
                  </select>
                  {depositStatus === 'paid' && Number(deposit) > 0 && (
                    <div className="mt-2">
                      <label className="block text-[11px] font-semibold text-teal-800 mb-1">ວັນທີຈ່າຍເງິນມັດຈຳ</label>
                      <input
                        type="date"
                        required
                        value={depositPaidAt}
                        onChange={(e) => {
                          setDepositPaidAtTouched(true);
                          setDepositPaidAt(e.target.value);
                        }}
                        className="w-full px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50/30 text-sm font-mono-num"
                      />
                      <p className="text-[10px] text-slate-500 mt-0.5">ຕັ້ງເລີ່ມຕົ້ນຕາມວັນເລີ່ມຮອບ (ປ່ຽນໄດ້ຖ້າຈ່າຍວັນອື່ນ)</p>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເລກມິເຕີນ້ຳເລີ່ມຕົ້ນ</label>
                  <FormattedNumberInput
                    allowDecimal
                    min={0}
                    value={waterStart}
                    onValueChange={setWaterStart}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເລກມິເຕີໄຟເລີ່ມຕົ້ນ</label>
                  <FormattedNumberInput
                    allowDecimal
                    min={0}
                    value={elecStart}
                    onValueChange={setElecStart}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 flex flex-wrap justify-between gap-2 text-xs font-mono-num">
                <span>ຄ່າເຊົ່າສຸດທິ/ເດືອນ: <strong className="text-teal-800">{formatKip(netRentCalc)}</strong></span>
                <span>ລວມຕະຫຼອດສັນຍາ: <strong>{formatKip(netRentCalc * (Number(durationMonths) || 1))}</strong></span>
              </div>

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
                  {renewFrom ? 'ຢືນຢັນຕໍ່ສັນຍາ' : 'ບັນທຶກສັນຍາ'}
                </button>
              </div>
            </form>
        </DraggableModal>
      )}

      {/* Terminate Modal */}
      {terminateTarget && (
        <DraggableModal
          open={Boolean(terminateTarget)}
          onClose={() => setTerminateTarget(null)}
          maxWidthClass="max-w-md"
          title={`ປິດສັນຍາເຊົ່າຫ້ອງ ${terminateTarget.room}`}
          subtitle={`ຜູ້ເຊົ່າ: ${terminateTarget.tenantName} · ມັດຈຳ: ${formatKip(terminateTarget.deposit || 0)}`}
        >
            <form onSubmit={handleConfirmTerminate} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ວັນທີສິ້ນສຸດ / ຍ້າຍອອກ</label>
                <input
                  type="date"
                  required
                  value={endedAt}
                  onChange={(e) => setEndedAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ການຄືນເງິນມັດຈຳ</label>
                <select
                  value={refundDecision}
                  onChange={(e) => setRefundDecision(e.target.value as 'full' | 'partial' | 'none')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="full">ຄືນເຕັມຈຳນວນ</option>
                  <option value="partial">ຄືນບາງສ່ວນ (ຫັກຄ່າສ້ອມ/ຄ່າຄ້າງ)</option>
                  <option value="none">ບໍ່ຄືນມັດຈຳ (ຍຶດຕາມເງື່ອນໄຂສັນຍາ)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຈຳນວນຄືນຜູ້ເຊົ່າ (₭)</label>
                  <FormattedNumberInput
                    min={0}
                    value={refundAmount}
                    onValueChange={setRefundAmount}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຈຳນວນຫັກໄວ້ (₭)</label>
                  <FormattedNumberInput
                    min={0}
                    value={retainedAmount}
                    onValueChange={setRetainedAmount}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setTerminateTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  ຍົກເລີກ
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 cursor-pointer"
                >
                  ຢືນຢັນປິດສັນຍາ
                </button>
              </div>
            </form>
        </DraggableModal>
      )}

      {/* Anchored Billing Rounds Schedule Modal */}
      {scheduleTarget && (
        <DraggableModal
          open={Boolean(scheduleTarget)}
          onClose={() => setScheduleTarget(null)}
          maxWidthClass="max-w-lg"
          backdropDismiss
          contentClassName="p-6 space-y-4"
          title={
            <span className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-teal-700" />
              ຕາຕະລາງຮອບບິນຫ້ອງ {scheduleTarget.room} ({scheduleTarget.durationMonths} ຮອບ)
            </span>
          }
          subtitle={`ຜູ້ເຊົ່າ: ${scheduleTarget.tenantName} · ຕັດຮອບວັນທີ ${scheduleTarget.moveIn.slice(8, 10)} ຂອງທຸກເດືອນ`}
        >

            {(() => {
              const rObj = activeRooms.find((x) => normalizeRoomKey(x.room) === normalizeRoomKey(scheduleTarget.room));
              const pricing = resolveContractPricing(scheduleTarget, getEffectiveRoomRent(rObj, tariffs.rentRate));
              const dur = Math.max(1, Number(scheduleTarget.durationMonths) || 1);
              const totalContractPrice =
                Number(scheduleTarget.totalContractRent || 0) > 0
                  ? Number(scheduleTarget.totalContractRent)
                  : pricing.netRent * dur;
              const rounds = computeContractRounds(scheduleTarget);
              const roomBills = bills.filter(
                (b) => !b.deleted && normalizeRoomKey(b.room) === normalizeRoomKey(scheduleTarget.room),
              );

              return (
                <>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap justify-between gap-2 text-xs font-mono-num">
                    <span>
                      ຄ່າຫ້ອງ/ຮອບ: <strong className="text-slate-900">{formatKip(pricing.netRent)}</strong>
                    </span>
                    <span>
                      ລາຄາລວມຕາມສັນຍາ ({dur} ຮອບ):{' '}
                      <strong className="text-teal-800">{formatKip(totalContractPrice)}</strong>
                    </span>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {rounds.map((rd) => {
                      const matchedBill = roomBills.find(
                        (b) =>
                          b.periodFrom === rd.from ||
                          (b.contractId === scheduleTarget.id && b.month === rd.from.slice(0, 7)),
                      );
                      return (
                        <div key={rd.round} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-bold text-slate-900 mr-2">ຮອບ {rd.round}</span>
                            <span className="font-mono-num text-slate-700">
                              {formatDateLao(rd.from)} – {formatDateLao(rd.to)}
                            </span>
                          </div>
                          {matchedBill ? (
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-bold font-mono-num ${
                                  matchedBill.billStatus === 'closed'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : matchedBill.billStatus === 'issued'
                                      ? 'bg-amber-50 text-amber-800'
                                      : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {matchedBill.billStatus === 'closed'
                                  ? `ປິດແລ້ວ (${formatKip(matchedBill.totalPaid)})`
                                  : matchedBill.billStatus === 'issued'
                                    ? `ຄ້າງ ${formatKip(matchedBill.balance)}`
                                    : 'ສະບັບຮ່າງ'}
                              </span>
                              {hasPerm('bills', 'edit') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setScheduleTarget(null);
                                    openBillComposer({
                                      room: scheduleTarget.room,
                                      contractId: scheduleTarget.id,
                                      editBillId: matchedBill.id,
                                    });
                                  }}
                                  className="px-2 py-0.5 rounded border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                                >
                                  ເປີດບິນ
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-slate-400">ຍັງບໍ່ອອກບິນ</span>
                              {hasPerm('bills', 'create') && scheduleTarget.status === 'active' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const target = scheduleTarget;
                                    setScheduleTarget(null);
                                    openBillComposer({
                                      room: target.room,
                                      contractId: target.id,
                                      periodFrom: rd.from,
                                      periodTo: rd.to,
                                      roundNo: rd.round,
                                      totalRounds: dur,
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-semibold hover:bg-teal-100 cursor-pointer"
                                >
                                  <Receipt className="w-3 h-3" />
                                  ສ້າງບິນ
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              );
            })()}
        </DraggableModal>
      )}

      {/* Tenant Photo Lightbox */}
      {lightboxImg && (
        <DraggableModal
          open={Boolean(lightboxImg)}
          onClose={() => setLightboxImg(null)}
          maxWidthClass="max-w-md"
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
                ຍັງບໍ່ໄດ້ອັບໂຫຼດຮູບຜູ້ເຊົ່າໃນທະບຽນຂໍ້ມູນຜູ້ເຊົ່າ
              </div>
            )}
            {lightboxImg.tenant && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">ເບີໂທ:</span>
                  <span className="font-mono-num font-semibold text-slate-900">
                    {formatPhoneLao(lightboxImg.tenant.phone) || '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ເລກບັດ:</span>
                  <span className="font-mono-num font-semibold text-teal-800">
                    {lightboxImg.tenant.identityNo || '—'}
                  </span>
                </div>
              </div>
            )}
        </DraggableModal>
      )}
    </div>
  );
}
