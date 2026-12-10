import type {
  AlertConfigSetting,
  BillRecord,
  ContractRecord,
  PaymentReceipt,
  RepairRecord,
  RoomRecord,
  SystemAlert,
  TariffSettings,
  TenantRecord,
} from '../types/rental';

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function monthNow(): string {
  return todayIso().slice(0, 7);
}

export function monthEndDate(monthKey: string): string {
  const [y, m] = String(monthKey || monthNow()).slice(0, 7).split('-').map(Number);
  if (!y || !m) return todayIso();
  const last = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
}

export function addMonthsAnchored(anchorIso: string, n: number): string {
  const m = String(anchorIso || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const day = Number(m[3]);
  const target = new Date(y, mo + Number(n || 0), 1, 12);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`;
}

export function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.parse(`${String(fromIso || '').slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${String(toIso || '').slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86400000);
}

export function normalizeRoomKey(room: string | number | undefined): string {
  const raw = String(room ?? '').trim();
  if (!raw) return '';
  if (/^\d+$/.test(raw)) {
    const n = Number(raw);
    if (n >= 1) return String(n).padStart(2, '0');
  }
  return raw;
}

export function toNum(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val ?? '').replace(/,/g, '').trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function formatKip(val: unknown): string {
  return `${Math.round(toNum(val)).toLocaleString('en-US')} ₭`;
}

export function formatNum(val: unknown, maxFractionDigits = 2): string {
  const n = toNum(val);
  return n.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  });
}

export function formatPhoneLao(phone: string | number | undefined): string {
  const raw = String(phone ?? '').trim();
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return raw;
  const local =
    digits.startsWith('856') && digits.length >= 10
      ? `0${digits.slice(3)}`
      : (digits.startsWith('20') || digits.startsWith('30')) && digits.length >= 9
        ? `0${digits}`
        : digits;
  if (local.startsWith('020') && local.length === 11) {
    return `${local.slice(0, 3)} ${local.slice(3, 7)} ${local.slice(7)}`;
  }
  if (local.startsWith('030') && local.length === 10) {
    return `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
  }
  return local;
}

export function formatDateLao(iso: string | undefined): string {
  const s = String(iso || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s || '—';
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

export function emailToInviteId(email: string): string {
  return String(email || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
}

export function normalizeWhatsAppPhone(phone: string | undefined): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('856')) return digits;
  if (digits.startsWith('020')) return `856${digits.slice(1)}`;
  if (digits.startsWith('20') && digits.length >= 10) return `856${digits}`;
  if (digits.startsWith('030')) return `856${digits.slice(1)}`;
  if (digits.startsWith('0')) return `856${digits.slice(1)}`;
  return digits;
}

export function buildWhatsAppHref(phone: string | undefined, message: string): string | null {
  const normalized = normalizeWhatsAppPhone(phone);
  if (!normalized) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function deriveHotelContactLinks(
  phones: string | undefined,
  fallbackTel = '+8562022248543',
  fallbackWhatsapp = '8562022248543',
): { primaryPhoneTel: string; whatsappNumber: string } {
  const firstSegment = String(phones || '')
    .split(/[-·,/|]/)[0]
    ?.trim();
  const wa = normalizeWhatsAppPhone(firstSegment);
  if (!wa) {
    return { primaryPhoneTel: fallbackTel, whatsappNumber: fallbackWhatsapp };
  }
  return {
    primaryPhoneTel: `+${wa}`,
    whatsappNumber: wa,
  };
}

export async function compressImageToDataUrl(file: File, maxDim = 480, maxBytes = 48000): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        let quality = 0.78;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > maxBytes && quality > 0.3) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 85000) {
          reject(new Error('ຮູບພາບໃຫຍ່ເກີນຂະໜາດທີ່ອະນຸຍາດ'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function contractEffectiveEnd(c: ContractRecord): string {
  if ((c.status === 'early_terminated' || c.status === 'ended' || c.status === 'superseded') && c.endedAt) {
    return c.endedAt;
  }
  return c.moveOut;
}

export function isContractActiveOn(c: ContractRecord, dateIso = todayIso()): boolean {
  if (c.deleted || c.status !== 'active') return false;
  return c.moveIn <= dateIso && contractEffectiveEnd(c) > dateIso;
}

export function findRoomContract(
  contracts: ContractRecord[],
  room: string,
  refDate = todayIso(),
): ContractRecord | undefined {
  const rKey = normalizeRoomKey(room);
  if (!rKey) return undefined;
  const sortLatest = (a: ContractRecord, b: ContractRecord) =>
    String(b.moveIn || '').localeCompare(String(a.moveIn || '')) || (b.roundNo || 0) - (a.roundNo || 0);
  const activeOnDate = contracts
    .filter((c) => isContractActiveOn(c, refDate) && normalizeRoomKey(c.room) === rKey)
    .sort(sortLatest)[0];
  if (activeOnDate) return activeOnDate;
  // Fallback: latest contract marked 'active' for this room (handles boundary dates like moveOut === today)
  return contracts
    .filter((c) => !c.deleted && c.status === 'active' && normalizeRoomKey(c.room) === rKey)
    .sort(sortLatest)[0];
}

export function computeAnchoredBillingPeriod(params: {
  moveIn?: string;
  targetMonth: string;
  prevBillsForRoom: BillRecord[];
}): { periodFrom: string; periodTo: string; month: string } {
  const safeTarget = /^\d{4}-\d{2}$/.test(params.targetMonth) ? params.targetMonth : monthNow();
  const anchorIso = /^\d{4}-\d{2}-\d{2}$/.test(String(params.moveIn || '').slice(0, 10))
    ? String(params.moveIn).slice(0, 10)
    : `${safeTarget}-01`;
  const anchorDay = Math.max(1, Math.min(31, Number(anchorIso.slice(8, 10)) || 1));

  const clampMonthDay = (ym: string, day: number): string => {
    const [y, m] = ym.split('-').map(Number);
    if (!y || !m) return todayIso();
    const last = new Date(y, m, 0).getDate();
    return `${y}-${String(m).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`;
  };

  const nextMonthAnchored = (fromIso: string): string => {
    const [y, m] = fromIso.slice(0, 7).split('-').map(Number);
    if (!y || !m) return addMonthsAnchored(fromIso, 1);
    const nextDate = new Date(y, m, 1, 12); // m is 1-based, so Date(y, m, 1) is 1st of next month
    const nextYm = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`;
    return clampMonthDay(nextYm, anchorDay);
  };

  const baseFrom = clampMonthDay(safeTarget, anchorDay);
  const latestPrev = [...params.prevBillsForRoom]
    .filter((b) => !b.deleted && /^\d{4}-\d{2}-\d{2}$/.test(String(b.periodTo || '')))
    .sort((a, b) => String(b.periodTo).localeCompare(String(a.periodTo)))[0];

  const periodFrom =
    latestPrev && latestPrev.periodTo >= baseFrom && latestPrev.periodTo >= anchorIso
      ? latestPrev.periodTo
      : baseFrom;
  const periodTo = nextMonthAnchored(periodFrom);
  return {
    periodFrom,
    periodTo,
    month: periodFrom.slice(0, 7),
  };
}

export function resolveStartingMetersForBill(params: {
  bills: BillRecord[];
  room: string;
  periodFrom: string;
  contract?: ContractRecord;
  excludeBillId?: string;
}): {
  waterBefore: number;
  electricityBefore: number;
  source: 'prior_bill' | 'contract' | 'default';
  sourceLabel: string;
} {
  const rKey = normalizeRoomKey(params.room);
  const safeFrom = String(params.periodFrom || '').slice(0, 10);
  const contract = params.contract;

  const priorBills = params.bills
    .filter((b) => {
      if (b.deleted || b.id === params.excludeBillId) return false;
      if (normalizeRoomKey(b.room) !== rKey) return false;
      if (contract) {
        if (b.contractId && b.contractId !== contract.id) return false;
        if (!b.contractId && contract.moveIn && String(b.periodFrom || '') < contract.moveIn) return false;
      }
      if (safeFrom && String(b.periodFrom || '') >= safeFrom) return false;
      return true;
    })
    .sort((a, b) => {
      const aEndedBefore = safeFrom && String(a.periodTo || '') <= safeFrom ? 1 : 0;
      const bEndedBefore = safeFrom && String(b.periodTo || '') <= safeFrom ? 1 : 0;
      if (aEndedBefore !== bEndedBefore) return bEndedBefore - aEndedBefore;
      return (
        String(b.periodTo || '').localeCompare(String(a.periodTo || '')) ||
        String(b.periodFrom || '').localeCompare(String(a.periodFrom || ''))
      );
    });

  const prior = priorBills[0];
  if (prior) {
    return {
      waterBefore: toNum(prior.waterAfter),
      electricityBefore: toNum(prior.electricityAfter),
      source: 'prior_bill',
      sourceLabel: `ບິນກ່ອນໜ້າ (${formatDateLao(prior.periodFrom)} – ${formatDateLao(prior.periodTo)})`,
    };
  }

  if (contract) {
    return {
      waterBefore: toNum(contract.waterMeterStart),
      electricityBefore: toNum(contract.electricityMeterStart),
      source: 'contract',
      sourceLabel: `ມິເຕີເລີ່ມຕົ້ນໃນສັນຍາ (${formatDateLao(contract.moveIn)})`,
    };
  }

  return {
    waterBefore: 0,
    electricityBefore: 0,
    source: 'default',
    sourceLabel: 'ຄ່າເລີ່ມຕົ້ນ 0',
  };
}

export function computeContractRounds(contract: ContractRecord): {
  round: number;
  from: string;
  to: string;
}[] {
  const totalRounds = Math.max(1, Math.round(toNum(contract.durationMonths)) || 1);
  const moveIn = String(contract.moveIn || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(moveIn)) return [];
  const rounds: { round: number; from: string; to: string }[] = [];
  for (let i = 0; i < totalRounds; i++) {
    const from = addMonthsAnchored(moveIn, i);
    const to = addMonthsAnchored(moveIn, i + 1);
    if (from && to) {
      rounds.push({ round: i + 1, from, to });
    }
  }
  return rounds;
}

export function findContractBillForRound(
  bills: BillRecord[],
  contract: ContractRecord,
  roundFrom: string,
): BillRecord | undefined {
  const rKey = normalizeRoomKey(contract.room);
  return bills.find(
    (b) =>
      !b.deleted &&
      normalizeRoomKey(b.room) === rKey &&
      b.periodFrom === roundFrom &&
      (!b.contractId || b.contractId === contract.id),
  );
}

export function findNextUnbilledRoundForContract(
  contract: ContractRecord,
  bills: BillRecord[],
): { round: number; from: string; to: string } | null {
  const rounds = computeContractRounds(contract);
  for (const rd of rounds) {
    if (!findContractBillForRound(bills, contract, rd.from)) {
      return rd;
    }
  }
  return null;
}

export function resolveContractRoundNumber(
  contract: ContractRecord | undefined,
  periodFrom: string,
): number | null {
  if (!contract || !periodFrom) return null;
  const rounds = computeContractRounds(contract);
  const exact = rounds.find((r) => r.from === periodFrom);
  return exact ? exact.round : null;
}

export function buildContractBillPayload(params: {
  contract: ContractRecord;
  roomObj?: RoomRecord;
  round: { round: number; from: string; to: string };
  bills: BillRecord[];
  tariffs: TariffSettings;
  createdByUid: string;
}): Omit<BillRecord, 'id' | 'createdAt' | 'updatedAt'> {
  const { contract, roomObj, round, bills, tariffs, createdByUid } = params;
  const safeRoom = String(contract.room || roomObj?.room || 'ROOM').trim().slice(0, 40) || 'ROOM';
  const safeRoomId = String(contract.roomId || roomObj?.id || `room_${normalizeRoomKey(safeRoom)}`).slice(0, 128);
  const pricing = resolveContractPricing(contract, getEffectiveRoomRent(roomObj, tariffs.rentRate));
  const isAdv = contract.rentPaymentArrangement === 'advance' && contract.rentPaidStatus === 'paid';
  const rentDueVal = isAdv ? 0 : pricing.netRent;
  const garbVal = toNum(contract.garbageFee ?? tariffs.garbageFee);
  const meters = resolveStartingMetersForBill({
    bills,
    room: safeRoom,
    periodFrom: round.from,
    contract,
  });
  const totalDueVal = rentDueVal + garbVal;

  return {
    roomId: safeRoomId,
    room: safeRoom,
    month: round.from.slice(0, 7),
    tenantId: String(contract.tenantId || '').slice(0, 128),
    tenantName: String(contract.tenantName || '—').slice(0, 150),
    contractId: String(contract.id || '').slice(0, 128),
    periodFrom: round.from,
    periodTo: round.to,
    periodMonths: 1,
    rentRate: pricing.grossRent,
    discountAmount: pricing.discount,
    rentDue: rentDueVal,
    rentPaid: 0,
    rentPaidAt: '',
    rentExcluded: isAdv,
    rentExclusionReason: isAdv ? 'ຄ່າເຊົ່າຈ່າຍລ່ວງໜ້າຕາມສັນຍາ' : '',
    waterBefore: meters.waterBefore,
    waterAfter: meters.waterBefore,
    waterRate: toNum(tariffs.waterPrice),
    waterUsage: 0,
    waterExtra: 0,
    waterDue: 0,
    waterPaid: 0,
    electricityBefore: meters.electricityBefore,
    electricityAfter: meters.electricityBefore,
    electricityRate: toNum(tariffs.electricityPrice),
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
    notes: `ຮອບທີ ${round.round}/${Math.max(1, Math.round(toNum(contract.durationMonths)) || 1)} (${contract.contractCode || safeRoom})`,
    deleted: false,
    createdByUid,
  };
}

export function findFollowupContractRound(
  closedBill: BillRecord,
  contracts: ContractRecord[],
  bills: BillRecord[],
): { contract: ContractRecord; round: { round: number; from: string; to: string } } | null {
  const rKey = normalizeRoomKey(closedBill.room);
  const currentContract =
    (closedBill.contractId
      ? contracts.find((c) => !c.deleted && c.id === closedBill.contractId)
      : undefined) ||
    contracts
      .filter(
        (c) =>
          !c.deleted &&
          normalizeRoomKey(c.room) === rKey &&
          c.moveIn <= closedBill.periodFrom &&
          contractEffectiveEnd(c) >= closedBill.periodTo,
      )
      .sort((a, b) => b.moveIn.localeCompare(a.moveIn))[0];

  if (!currentContract) return null;

  const currentRounds = computeContractRounds(currentContract);
  const curIdx = currentRounds.findIndex((r) => r.from === closedBill.periodFrom);
  const nextInCurrent =
    (curIdx >= 0 ? currentRounds[curIdx + 1] : undefined) ||
    currentRounds.find((r) => r.from === closedBill.periodTo);

  if (nextInCurrent) {
    if (currentContract.status !== 'active') return null;
    const exists = findContractBillForRound(bills, currentContract, nextInCurrent.from);
    return exists ? null : { contract: currentContract, round: nextInCurrent };
  }

  // Current contract's final round is closed -> check if there is a follow-up / renewed active contract
  const nextContract = contracts
    .filter(
      (c) =>
        !c.deleted &&
        c.id !== currentContract.id &&
        c.status === 'active' &&
        normalizeRoomKey(c.room) === rKey &&
        (c.previousContractId === currentContract.id || c.moveIn >= closedBill.periodTo),
    )
    .sort((a, b) => a.moveIn.localeCompare(b.moveIn))[0];

  if (!nextContract) return null;
  const nextRounds = computeContractRounds(nextContract);
  const firstRound = nextRounds[0];
  if (!firstRound) return null;
  const exists = findContractBillForRound(bills, nextContract, firstRound.from);
  return exists ? null : { contract: nextContract, round: firstRound };
}

export function getEffectiveRoomRent(roomObj: RoomRecord | undefined, globalRentRate: number): number {
  const custom = toNum(roomObj?.defaultRent);
  return custom > 0 ? custom : Math.max(0, toNum(globalRentRate));
}

export function resolveContractPricing(
  contract: ContractRecord | undefined,
  fallbackRent: number,
): { grossRent: number; discount: number; netRent: number } {
  if (!contract) {
    const base = Math.max(0, toNum(fallbackRent));
    return { grossRent: base, discount: 0, netRent: base };
  }
  const storedRent = Math.max(0, toNum(contract.rent));
  const storedNet = Math.max(0, toNum(contract.netRent));
  const storedDiscount = Math.max(0, toNum(contract.discount));

  if (storedRent > 0) {
    const netRent = storedNet > 0 ? Math.min(storedRent, storedNet) : Math.max(0, storedRent - storedDiscount);
    const discount = Math.max(0, storedRent - netRent);
    return { grossRent: storedRent, discount, netRent };
  }
  if (storedNet > 0) {
    return { grossRent: storedNet, discount: 0, netRent: storedNet };
  }
  const base = Math.max(0, toNum(fallbackRent));
  return { grossRent: base, discount: 0, netRent: base };
}

export function findContractOverlap(
  contracts: ContractRecord[],
  room: string,
  moveIn: string,
  moveOut: string,
  excludeIds: string[] = [],
): ContractRecord | null {
  const rKey = normalizeRoomKey(room);
  for (const c of contracts) {
    if (c.deleted || excludeIds.includes(c.id)) continue;
    if (normalizeRoomKey(c.room) !== rKey) continue;
    const cEnd = contractEffectiveEnd(c);
    if (moveIn < cEnd && c.moveIn < moveOut) {
      return c;
    }
  }
  return null;
}

export function computeBillTotals(draft: Partial<BillRecord>): {
  rentDue: number;
  waterUsage: number;
  waterDue: number;
  waterExtra: number;
  electricityUsage: number;
  electricityDue: number;
  electricityExtra: number;
  garbageDue: number;
  otherDue: number;
  utilityDue: number;
  totalDue: number;
  rentPaid: number;
  waterPaid: number;
  electricityPaid: number;
  garbagePaid: number;
  otherPaid: number;
  utilityPaid: number;
  totalPaid: number;
  balance: number;
} {
  const rentRate = Math.max(0, toNum(draft.rentRate));
  const discount = Math.min(rentRate, Math.max(0, toNum(draft.discountAmount)));
  const rentDue = draft.rentExcluded ? 0 : Math.max(0, rentRate - discount);

  const waterBefore = Math.max(0, toNum(draft.waterBefore));
  const waterAfter = Math.max(waterBefore, toNum(draft.waterAfter));
  const waterUsage = Math.max(0, waterAfter - waterBefore);
  const waterRate = Math.max(0, toNum(draft.waterRate));
  const waterDue = waterUsage * waterRate;
  const waterExtra = Math.max(0, toNum(draft.waterExtra));

  const elecBefore = Math.max(0, toNum(draft.electricityBefore));
  const elecAfter = Math.max(elecBefore, toNum(draft.electricityAfter));
  const elecUsage = Math.max(0, elecAfter - elecBefore);
  const elecRate = Math.max(0, toNum(draft.electricityRate));
  const elecDue = elecUsage * elecRate;
  const elecExtra = Math.max(0, toNum(draft.electricityExtra));

  const garbageDue = Math.max(0, toNum(draft.garbageDue));
  const otherDue = draft.otherEnabled ? Math.max(0, toNum(draft.otherDue)) : 0;

  const utilityDue = waterDue + waterExtra + elecDue + elecExtra + garbageDue;
  const totalDue = rentDue + utilityDue + otherDue;

  // Recompute paid totals from active (non-voided) paymentReceipts if present, else stored numbers
  const receipts = Array.isArray(draft.paymentReceipts) ? draft.paymentReceipts.filter((r) => !r.voided) : [];
  let rentPaid = Math.min(rentDue, Math.max(0, toNum(draft.rentPaid)));
  let waterPaid = Math.min(waterDue + waterExtra, Math.max(0, toNum(draft.waterPaid)));
  let elecPaid = Math.min(elecDue + elecExtra, Math.max(0, toNum(draft.electricityPaid)));
  let garbagePaid = Math.min(garbageDue, Math.max(0, toNum(draft.garbagePaid)));
  let otherPaid = Math.min(otherDue, Math.max(0, toNum(draft.otherPaid)));

  if (receipts.length > 0 && receipts.some((r) => r.allocations)) {
    rentPaid = 0;
    waterPaid = 0;
    elecPaid = 0;
    garbagePaid = 0;
    otherPaid = 0;
    for (const r of receipts) {
      const a = r.allocations || {};
      rentPaid += toNum(a.rent);
      waterPaid += toNum(a.water) + toNum(a.waterExtra);
      elecPaid += toNum(a.electricity) + toNum(a.electricityExtra);
      garbagePaid += toNum(a.garbage);
      otherPaid += toNum(a.other);
    }
    rentPaid = Math.min(rentDue, rentPaid);
    waterPaid = Math.min(waterDue + waterExtra, waterPaid);
    elecPaid = Math.min(elecDue + elecExtra, elecPaid);
    garbagePaid = Math.min(garbageDue, garbagePaid);
    otherPaid = Math.min(otherDue, otherPaid);
  }

  const utilityPaid = waterPaid + elecPaid + garbagePaid;
  const totalPaid = Math.min(totalDue, rentPaid + utilityPaid + otherPaid);
  const balance = Math.max(0, totalDue - totalPaid);

  return {
    rentDue,
    waterUsage,
    waterDue,
    waterExtra,
    electricityUsage: elecUsage,
    electricityDue: elecDue,
    electricityExtra: elecExtra,
    garbageDue,
    otherDue,
    utilityDue,
    totalDue,
    rentPaid,
    waterPaid,
    electricityPaid: elecPaid,
    garbagePaid,
    otherPaid,
    utilityPaid,
    totalPaid,
    balance,
  };
}

/**
 * Allocates a single payment amount FIFO across oldest unpaid issued bills for a room.
 */
export function allocateFifoPayment(
  bills: BillRecord[],
  room: string,
  paymentAmount: number,
  date: string,
  method: 'cash' | 'bank',
  receivedBy: string,
  recordedBy: string,
  note: string,
): { updatedBills: BillRecord[]; allocatedTotal: number; unallocatedRemainder: number } {
  const rKey = normalizeRoomKey(room);
  const candidates = bills
    .filter((b) => !b.deleted && normalizeRoomKey(b.room) === rKey && b.billStatus === 'issued' && b.balance > 0)
    .sort((a, b) => a.periodFrom.localeCompare(b.periodFrom));

  let remaining = Math.max(0, toNum(paymentAmount));
  let allocatedTotal = 0;
  const updatedBills: BillRecord[] = [];

  for (const bill of candidates) {
    if (remaining <= 0) break;
    const totals = computeBillTotals(bill);
    const rentRem = Math.max(0, totals.rentDue - totals.rentPaid);
    const waterRem = Math.max(0, totals.waterDue + totals.waterExtra - totals.waterPaid);
    const elecRem = Math.max(0, totals.electricityDue + totals.electricityExtra - totals.electricityPaid);
    const garbRem = Math.max(0, totals.garbageDue - totals.garbagePaid);
    const otherRem = Math.max(0, totals.otherDue - totals.otherPaid);

    const alloc = {
      rent: 0,
      water: 0,
      electricity: 0,
      garbage: 0,
      other: 0,
    };

    const take = (need: number) => {
      const used = Math.min(need, remaining);
      remaining -= used;
      return used;
    };

    alloc.rent = take(rentRem);
    alloc.water = take(waterRem);
    alloc.electricity = take(elecRem);
    alloc.garbage = take(garbRem);
    alloc.other = take(otherRem);

    const applied = alloc.rent + alloc.water + alloc.electricity + alloc.garbage + alloc.other;
    if (applied <= 0) continue;

    allocatedTotal += applied;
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
    const nextTotalPaid = nextRentPaid + nextUtilityPaid + nextOtherPaid;
    const nextBalance = Math.max(0, totals.totalDue - nextTotalPaid);
    const nextStatus = nextBalance <= 0.01 ? 'closed' : bill.billStatus;

    updatedBills.push({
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
      closedAt: nextStatus === 'closed' ? date : bill.closedAt || '',
    });
  }

  return {
    updatedBills,
    allocatedTotal,
    unallocatedRemainder: remaining,
  };
}

export function scanSystemAlerts(params: {
  rooms: RoomRecord[];
  tenants: TenantRecord[];
  contracts: ContractRecord[];
  bills: BillRecord[];
  repairs: RepairRecord[];
  tariffs: TariffSettings;
  alertConfig?: AlertConfigSetting;
}): SystemAlert[] {
  const { rooms, tenants, contracts, bills, repairs, alertConfig } = params;
  const today = todayIso();
  const expiryWarnDays = alertConfig?.contractExpiryWarnDays ?? 15;
  const overdueWarnDays = alertConfig?.overdueWarnDays ?? 3;
  const repairWarnDays = alertConfig?.repairWarnDays ?? 3;
  const alerts: SystemAlert[] = [];

  const roomByKey = new Map<string, RoomRecord>();
  rooms.filter((r) => !r.deleted).forEach((r) => roomByKey.set(normalizeRoomKey(r.room), r));

  const tenantById = new Map<string, TenantRecord>();
  tenants.filter((t) => !t.deleted).forEach((t) => tenantById.set(t.id, t));

  // 1. Overdue / unpaid issued bills
  for (const b of bills) {
    if (b.deleted || b.billStatus !== 'issued' || b.balance <= 0) continue;
    const refDate = b.issuedAt || b.periodFrom;
    const overdueDays = Math.max(0, daysBetween(refDate, today));
    if (overdueDays >= overdueWarnDays || b.periodTo <= today) {
      const t = b.tenantId ? tenantById.get(b.tenantId) : undefined;
      const roomDoc = roomByKey.get(normalizeRoomKey(b.room));
      alerts.push({
        id: `alert_bill_${b.id}`,
        category: 'overdue_bill',
        priority: overdueDays >= 7 ? 'urgent' : 'warning',
        room: b.room,
        roomId: roomDoc?.id || b.roomId,
        tenantId: b.tenantId,
        tenantName: b.tenantName || t?.name || 'ຜູ້ເຊົ່າ',
        tenantPhone: t?.phone || '',
        title: `ຫ້ອງ ${b.room}: ບິນຄ້າງຊຳລະ ${formatKip(b.balance)}`,
        description: `ຮອບບິນ ${formatDateLao(b.periodFrom)} – ${formatDateLao(b.periodTo)} ຄ້າງ ${overdueDays} ວັນ`,
        suggestedMessage: `ສະບາຍດີທ່ານ ${b.tenantName || t?.name || ''} (ຫ້ອງ ${b.room}), ໃບບິນຮອບ ${formatDateLao(b.periodFrom)} – ${formatDateLao(b.periodTo)} ມີຍອດຄ້າງຊຳລະ ${formatKip(b.balance)}. ກະລຸນາຊຳລະພາຍໃນກຳນົດ. ຂໍຂອບໃຈ.`,
        relatedEntityType: 'bill',
        relatedEntityId: b.id,
        daysMetric: overdueDays,
        amountMetric: b.balance,
      });
    }
  }

  // 2. Expiring contracts & unpaid deposits & missing current cycle bill
  for (const c of contracts) {
    if (!isContractActiveOn(c, today)) continue;
    const t = tenantById.get(c.tenantId);
    const roomDoc = roomByKey.get(normalizeRoomKey(c.room));
    const daysLeft = daysBetween(today, c.moveOut);

    if (daysLeft >= 0 && daysLeft <= expiryWarnDays) {
      alerts.push({
        id: `alert_contract_${c.id}`,
        category: 'contract_expiry',
        priority: daysLeft <= 5 ? 'urgent' : 'warning',
        room: c.room,
        roomId: roomDoc?.id || c.roomId,
        tenantId: c.tenantId,
        tenantName: c.tenantName || t?.name || '',
        tenantPhone: c.phone || t?.phone || '',
        title: `ຫ້ອງ ${c.room}: ສັນຍາໃກ້ໝົດອາຍຸ (ເຫຼືອ ${daysLeft} ວັນ)`,
        description: `ຜູ້ເຊົ່າ ${c.tenantName} · ໝົດສັນຍາ ${formatDateLao(c.moveOut)}`,
        suggestedMessage: `ສະບາຍດີທ່ານ ${c.tenantName} (ຫ້ອງ ${c.room}), ສັນຍາເຊົ່າຂອງທ່ານຈະສິ້ນສຸດໃນວັນທີ ${formatDateLao(c.moveOut)} (ເຫຼືອ ${daysLeft} ວັນ). ກະລຸນາແຈ້ງຫາກຕ້ອງການຕໍ່ສັນຍາ.`,
        relatedEntityType: 'contract',
        relatedEntityId: c.id,
        daysMetric: daysLeft,
      });
    }

    if (c.deposit && c.deposit > 0 && c.depositPaidStatus === 'unpaid') {
      alerts.push({
        id: `alert_deposit_${c.id}`,
        category: 'overdue_bill',
        priority: 'warning',
        room: c.room,
        roomId: roomDoc?.id || c.roomId,
        tenantId: c.tenantId,
        tenantName: c.tenantName || t?.name || '',
        tenantPhone: c.phone || t?.phone || '',
        title: `ຫ້ອງ ${c.room}: ຍັງຄ້າງເງິນມັດຈຳ ${formatKip(c.deposit)}`,
        description: `ຜູ້ເຊົ່າ ${c.tenantName} · ເຂົ້າຢູ່ ${formatDateLao(c.moveIn)}`,
        suggestedMessage: `ສະບາຍດີທ່ານ ${c.tenantName} (ຫ້ອງ ${c.room}), ຍັງຄ້າງຊຳລະເງິນມັດຈຳຕາມສັນຍາຈຳນວນ ${formatKip(c.deposit)}. ກະລຸນາດຳເນີນການຊຳລະດ້ວຍ.`,
        relatedEntityType: 'contract',
        relatedEntityId: c.id,
        amountMetric: c.deposit,
      });
    }

    // Check if current month cycle bill is missing
    const curMonth = today.slice(0, 7);
    const hasBillThisMonth = bills.some(
      (b) =>
        !b.deleted &&
        normalizeRoomKey(b.room) === normalizeRoomKey(c.room) &&
        (b.contractId === c.id || !b.contractId) &&
        (b.month === curMonth || b.periodFrom.slice(0, 7) === curMonth),
    );
    if (!hasBillThisMonth) {
      alerts.push({
        id: `alert_missing_bill_${c.id}_${curMonth}`,
        category: 'bill_issued',
        priority: 'normal',
        room: c.room,
        roomId: roomDoc?.id || c.roomId,
        tenantId: c.tenantId,
        tenantName: c.tenantName || t?.name || '',
        tenantPhone: c.phone || t?.phone || '',
        title: `ຫ້ອງ ${c.room}: ຍັງບໍ່ໄດ້ອອກບິນຮອບປັດຈຸບັນ`,
        description: `ຜູ້ເຊົ່າ ${c.tenantName} · ກະລຸນາຈົດເລກມິເຕີ ແລະ ສ້າງບິນຕາມຮອບສັນຍາ`,
        suggestedMessage: `ສະບາຍດີທ່ານ ${c.tenantName} (ຫ້ອງ ${c.room}), ກຳລັງດຳເນີນການກວດຈົດມິເຕີນ້ຳ-ໄຟ ເພື່ອອອກບິນຕາມຮອບສັນຍາ.`,
        relatedEntityType: 'contract',
        relatedEntityId: c.id,
      });
    }
  }

  // 3. Open repairs exceeding warn threshold
  for (const rep of repairs) {
    if (rep.deleted || rep.status === 'completed') continue;
    const openDays = Math.max(0, daysBetween(rep.reportedAt, today));
    if (openDays >= repairWarnDays || rep.status === 'reported') {
      const activeC = contracts.find((c) => isContractActiveOn(c, today) && normalizeRoomKey(c.room) === normalizeRoomKey(rep.room));
      const t = activeC ? tenantById.get(activeC.tenantId) : undefined;
      alerts.push({
        id: `alert_repair_${rep.id}`,
        category: 'repair_update',
        priority: openDays >= repairWarnDays * 2 ? 'urgent' : 'warning',
        room: rep.room,
        roomId: rep.roomId,
        tenantId: t?.id,
        tenantName: activeC?.tenantName || t?.name || '',
        tenantPhone: activeC?.phone || t?.phone || '',
        title: `ຫ້ອງ ${rep.room}: ແຈ້ງສ້ອມແປງຄ້າງ (${rep.equipment})`,
        description: `${rep.issue} · ລາຍງານເມື່ອ ${formatDateLao(rep.reportedAt)} (${openDays} ວັນ)`,
        suggestedMessage: `ສະບາຍດີທ່ານ ${activeC?.tenantName || ''} (ຫ້ອງ ${rep.room}), ລາຍການສ້ອມແປງ ${rep.equipment} ຢູ່ໃນຂັ້ນຕອນດຳເນີນການ. ຊ່າງຈະປະສານຫາທ່ານໄວໆນີ້.`,
        relatedEntityType: 'repair',
        relatedEntityId: rep.id,
        daysMetric: openDays,
      });
    }
  }

  const priorityRank = { urgent: 0, warning: 1, normal: 2 };
  return alerts.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || a.room.localeCompare(b.room));
}

export function hydrateBillRecord(id: string, raw: Record<string, unknown>): BillRecord {
  const room = String(raw.room || '').trim();
  const periodFrom = String(raw.periodFrom || todayIso()).slice(0, 10);
  const periodTo = String(raw.periodTo || addMonthsAnchored(periodFrom, 1) || periodFrom).slice(0, 10);
  const month = String(raw.month || periodFrom.slice(0, 7)).slice(0, 7);
  const paymentReceipts = Array.isArray(raw.paymentReceipts) ? (raw.paymentReceipts as PaymentReceipt[]) : [];
  const revisionHistory = Array.isArray(raw.revisionHistory)
    ? (raw.revisionHistory as BillRecord['revisionHistory'])
    : [];
  const totalDue = toNum(raw.totalDue);
  const totalPaid = toNum(raw.totalPaid);
  const balance = raw.balance !== undefined ? toNum(raw.balance) : Math.max(0, totalDue - totalPaid);

  return {
    ...(raw as unknown as BillRecord),
    id,
    roomId: String(raw.roomId || `room_${normalizeRoomKey(room) || 'default'}`),
    room,
    month,
    tenantId: String(raw.tenantId || ''),
    tenantName: String(raw.tenantName || ''),
    contractId: String(raw.contractId || ''),
    periodFrom,
    periodTo,
    periodMonths: toNum(raw.periodMonths || 1) || 1,
    rentRate: toNum(raw.rentRate),
    discountAmount: toNum(raw.discountAmount),
    rentDue: toNum(raw.rentDue),
    rentPaid: toNum(raw.rentPaid),
    rentPaidAt: String(raw.rentPaidAt || ''),
    rentExcluded: Boolean(raw.rentExcluded),
    rentExclusionReason: String(raw.rentExclusionReason || ''),
    waterBefore: toNum(raw.waterBefore),
    waterAfter: toNum(raw.waterAfter),
    waterRate: toNum(raw.waterRate),
    waterUsage: toNum(raw.waterUsage),
    waterExtra: toNum(raw.waterExtra),
    waterDue: toNum(raw.waterDue),
    waterPaid: toNum(raw.waterPaid),
    electricityBefore: toNum(raw.electricityBefore),
    electricityAfter: toNum(raw.electricityAfter),
    electricityRate: toNum(raw.electricityRate),
    electricityUsage: toNum(raw.electricityUsage),
    electricityExtra: toNum(raw.electricityExtra),
    electricityDue: toNum(raw.electricityDue),
    electricityPaid: toNum(raw.electricityPaid),
    garbageDue: toNum(raw.garbageDue),
    garbagePaid: toNum(raw.garbagePaid),
    utilityDue: toNum(raw.utilityDue),
    utilityPaid: toNum(raw.utilityPaid),
    otherEnabled: Boolean(raw.otherEnabled),
    otherNote: String(raw.otherNote || ''),
    otherDue: toNum(raw.otherDue),
    otherPaid: toNum(raw.otherPaid),
    totalDue,
    totalPaid,
    balance,
    paymentReceipts,
    revisionHistory,
    billStatus: (['draft', 'issued', 'closed'].includes(String(raw.billStatus))
      ? raw.billStatus
      : 'draft') as BillRecord['billStatus'],
    issuedAt: String(raw.issuedAt || ''),
    closedAt: String(raw.closedAt || ''),
    finalBill: Boolean(raw.finalBill),
    notes: String(raw.notes || ''),
    deleted: Boolean(raw.deleted),
    createdByUid: String(raw.createdByUid || ''),
  };
}

export function prepareCanonicalBillPayload(
  raw: Record<string, unknown>,
  uid: string,
  options: { compact?: boolean; preserveExplicitTotals?: boolean } = {},
): Record<string, unknown> {
  const cleanId = (v: unknown, fallback = ''): string => {
    const s = String(v ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    return /^[a-zA-Z0-9_-]{1,128}$/.test(s) ? s : fallback;
  };
  const cleanDate = (v: unknown): string => {
    const s = String(v ?? '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
  };

  const room = String(raw.room || raw.roomId || 'ROOM').trim().slice(0, 40) || 'ROOM';
  const fallbackRoomId = `room_${normalizeRoomKey(room).replace(/[^a-zA-Z0-9_-]/g, '_') || 'default'}`.slice(0, 128);
  const roomId = cleanId(raw.roomId, fallbackRoomId);

  const periodFrom = cleanDate(raw.periodFrom) || todayIso();
  const rawTo = cleanDate(raw.periodTo);
  const periodTo = rawTo && rawTo >= periodFrom ? rawTo : addMonthsAnchored(periodFrom, 1) || periodFrom;
  const rawMonth = String(raw.month || '').slice(0, 7);
  const month = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : periodFrom.slice(0, 7);

  const receipts = Array.isArray(raw.paymentReceipts)
    ? raw.paymentReceipts
        .filter((x): x is PaymentReceipt => x !== null && typeof x === 'object' && !Array.isArray(x))
        .slice(-100)
    : [];
  const revisions = Array.isArray(raw.revisionHistory)
    ? raw.revisionHistory
        .filter((x) => x !== null && typeof x === 'object' && !Array.isArray(x))
        .slice(-100)
    : [];

  const totals = computeBillTotals({
    rentRate: toNum(raw.rentRate),
    discountAmount: toNum(raw.discountAmount),
    rentExcluded: Boolean(raw.rentExcluded),
    waterBefore: toNum(raw.waterBefore),
    waterAfter: toNum(raw.waterAfter),
    waterRate: toNum(raw.waterRate),
    waterExtra: toNum(raw.waterExtra),
    electricityBefore: toNum(raw.electricityBefore),
    electricityAfter: toNum(raw.electricityAfter),
    electricityRate: toNum(raw.electricityRate),
    electricityExtra: toNum(raw.electricityExtra),
    garbageDue: toNum(raw.garbageDue),
    otherEnabled: Boolean(raw.otherEnabled),
    otherDue: toNum(raw.otherDue),
    paymentReceipts: receipts,
    rentPaid: toNum(raw.rentPaid),
    waterPaid: toNum(raw.waterPaid),
    electricityPaid: toNum(raw.electricityPaid),
    garbagePaid: toNum(raw.garbagePaid),
    otherPaid: toNum(raw.otherPaid),
  });

  const useExplicit = Boolean(options.preserveExplicitTotals) && raw.totalDue !== undefined;
  const totalDue = useExplicit ? toNum(raw.totalDue) : totals.totalDue;
  const totalPaid = useExplicit ? toNum(raw.totalPaid) : totals.totalPaid;
  const balance = useExplicit ? Math.max(0, totalDue - totalPaid) : totals.balance;

  const billStatus = (['draft', 'issued', 'closed'].includes(String(raw.billStatus))
    ? String(raw.billStatus)
    : 'draft') as BillRecord['billStatus'];

  const tenantId = cleanId(raw.tenantId, '');
  const tenantName = String(raw.tenantName || '').trim().slice(0, 150);
  const contractId = cleanId(raw.contractId, '');
  const rentPaidAt = cleanDate(raw.rentPaidAt);
  const rentExcluded = Boolean(raw.rentExcluded);
  const rentExclusionReason = String(raw.rentExclusionReason || '').trim().slice(0, 200);
  const otherEnabled = Boolean(raw.otherEnabled);
  const otherNote = String(raw.otherNote || '').trim().slice(0, 300);
  const issuedAt = cleanDate(raw.issuedAt);
  const closedAt = cleanDate(raw.closedAt);
  const finalBill = Boolean(raw.finalBill);
  const notes = String(raw.notes || '').trim().slice(0, 1500);
  const createdByUid = cleanId(raw.createdByUid, uid);

  const full: Record<string, unknown> = {
    roomId,
    room,
    month,
    tenantId,
    tenantName,
    contractId,
    periodFrom,
    periodTo,
    periodMonths: Math.max(1, Math.round(toNum(raw.periodMonths || 1)) || 1),
    rentRate: toNum(raw.rentRate),
    discountAmount: toNum(raw.discountAmount),
    rentDue: useExplicit && raw.rentDue !== undefined ? toNum(raw.rentDue) : totals.rentDue,
    rentPaid: useExplicit && raw.rentPaid !== undefined ? toNum(raw.rentPaid) : totals.rentPaid,
    rentPaidAt,
    rentExcluded,
    rentExclusionReason,
    waterBefore: toNum(raw.waterBefore),
    waterAfter: Math.max(toNum(raw.waterBefore), toNum(raw.waterAfter)),
    waterRate: toNum(raw.waterRate),
    waterUsage: useExplicit && raw.waterUsage !== undefined ? toNum(raw.waterUsage) : totals.waterUsage,
    waterExtra: totals.waterExtra,
    waterDue: useExplicit && raw.waterDue !== undefined ? toNum(raw.waterDue) : totals.waterDue,
    waterPaid: useExplicit && raw.waterPaid !== undefined ? toNum(raw.waterPaid) : totals.waterPaid,
    electricityBefore: toNum(raw.electricityBefore),
    electricityAfter: Math.max(toNum(raw.electricityBefore), toNum(raw.electricityAfter)),
    electricityRate: toNum(raw.electricityRate),
    electricityUsage:
      useExplicit && raw.electricityUsage !== undefined ? toNum(raw.electricityUsage) : totals.electricityUsage,
    electricityExtra: totals.electricityExtra,
    electricityDue: useExplicit && raw.electricityDue !== undefined ? toNum(raw.electricityDue) : totals.electricityDue,
    electricityPaid:
      useExplicit && raw.electricityPaid !== undefined ? toNum(raw.electricityPaid) : totals.electricityPaid,
    garbageDue: totals.garbageDue,
    garbagePaid: useExplicit && raw.garbagePaid !== undefined ? toNum(raw.garbagePaid) : totals.garbagePaid,
    utilityDue: useExplicit && raw.utilityDue !== undefined ? toNum(raw.utilityDue) : totals.utilityDue,
    utilityPaid: useExplicit && raw.utilityPaid !== undefined ? toNum(raw.utilityPaid) : totals.utilityPaid,
    otherEnabled,
    otherNote,
    otherDue: totals.otherDue,
    otherPaid: useExplicit && raw.otherPaid !== undefined ? toNum(raw.otherPaid) : totals.otherPaid,
    totalDue,
    totalPaid,
    balance,
    paymentReceipts: receipts,
    revisionHistory: revisions,
    billStatus,
    issuedAt,
    closedAt,
    finalBill,
    notes,
    deleted: Boolean(raw.deleted),
    createdByUid,
  };

  if (!options.compact) {
    return full;
  }

  // Compact mode strips empty optional strings, empty optional arrays, and false optional booleans
  const optionalEmptyStrings = new Set([
    'tenantId',
    'tenantName',
    'contractId',
    'rentPaidAt',
    'rentExclusionReason',
    'otherNote',
    'issuedAt',
    'closedAt',
    'notes',
  ]);
  const optionalEmptyArrays = new Set(['paymentReceipts', 'revisionHistory']);
  const optionalFalseBools = new Set(['rentExcluded', 'otherEnabled', 'finalBill']);

  const compactOut: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(full)) {
    if (optionalEmptyStrings.has(k) && v === '') continue;
    if (optionalEmptyArrays.has(k) && Array.isArray(v) && v.length === 0) continue;
    if (optionalFalseBools.has(k) && v === false) continue;
    compactOut[k] = v;
  }
  return compactOut;
}

export function getBillOverdueDays(bill: Pick<BillRecord, 'billStatus' | 'balance' | 'issuedAt' | 'periodTo' | 'periodFrom'>, today = todayIso()): number {
  if (bill.billStatus !== 'issued' || (bill.balance || 0) <= 0) return 0;
  const refDate = String(bill.issuedAt || bill.periodTo || bill.periodFrom || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(refDate)) return 0;
  return Math.max(0, daysBetween(refDate, today));
}

export function getContractRoundProgress(
  contract: ContractRecord,
  today = todayIso(),
): { currentRound: number; totalRounds: number; daysLeft: number } {
  const totalRounds = Math.max(1, Math.round(toNum(contract.durationMonths)) || 1);
  const rounds = computeContractRounds(contract);
  let currentRound = 1;
  for (const r of rounds) {
    if (today >= r.from) {
      currentRound = r.round;
    }
  }
  const endDate = contractEffectiveEnd(contract);
  const daysLeft = endDate ? daysBetween(today, endDate) : 0;
  return { currentRound, totalRounds, daysLeft };
}

export function getContractPaymentStatusInfo(
  contract: ContractRecord | undefined,
  unpaidRoomBillsBalance = 0,
): { paid: boolean; advance: boolean; label: string } {
  if (!contract) {
    return { paid: false, advance: false, label: 'ຍັງບໍ່ມີສັນຍາ' };
  }
  if (contract.rentPaymentArrangement === 'advance' && contract.rentPaidStatus === 'paid') {
    return { paid: true, advance: true, label: 'ຈ່າຍລ່ວງໜ້າແລ້ວ' };
  }
  if (contract.rentPaidStatus === 'paid' && unpaidRoomBillsBalance <= 0) {
    return { paid: true, advance: false, label: 'ຈ່າຍແລ້ວ' };
  }
  if (contract.rentPaidStatus === 'paid') {
    return { paid: true, advance: false, label: 'ຈ່າຍແລ້ວ' };
  }
  return { paid: false, advance: false, label: 'ຍັງບໍ່ທັນຈ່າຍ' };
}

export type TenantTenureKind = 'new' | 'continuous_veteran' | 'returning' | 'none';

export interface TenantTenureClassification {
  kind: TenantTenureKind;
  isActive: boolean;
  rounds: number;
  contractCount: number;
  shortLabel: string;
  fullLabel: string;
}

export function classifyTenantTenure(params: {
  tenant?: TenantRecord;
  allContracts: ContractRecord[];
  focusContract?: ContractRecord;
  bills?: BillRecord[];
  today?: string;
}): TenantTenureClassification {
  const today = params.today || todayIso();
  const focus = params.focusContract;
  const targetTenantId = focus?.tenantId || params.tenant?.id || '';

  const allForTenant = params.allContracts
    .filter((c) => !c.deleted && targetTenantId && c.tenantId === targetTenantId)
    .sort(
      (a, b) =>
        String(a.moveIn || '').localeCompare(String(b.moveIn || '')) ||
        (a.roundNo || 0) - (b.roundNo || 0),
    );

  const scopedContracts = focus
    ? allForTenant.filter(
        (c) =>
          c.id === focus.id ||
          String(c.moveIn || '') < String(focus.moveIn || '') ||
          (String(c.moveIn || '') === String(focus.moveIn || '') && (c.roundNo || 0) <= (focus.roundNo || 0)),
      )
    : allForTenant;

  const effectiveIsActive = focus
    ? isContractActiveOn(focus, today) || focus.status === 'active'
    : allForTenant.some((c) => isContractActiveOn(c, today) || c.status === 'active');

  if (scopedContracts.length === 0) {
    if (params.tenant?.returningTenant || params.tenant?.previousTenantId) {
      return {
        kind: 'returning',
        isActive: effectiveIsActive,
        rounds: 0,
        contractCount: 0,
        shortLabel: 'ຜູ້ເຊົ່າເກົ່າ · ກັບມາເຊົ່າຕື່ມ',
        fullLabel: effectiveIsActive
          ? 'ຜູ້ເຊົ່າເກົ່າ · ກັບມາເຊົ່າຕື່ມ · ກຳລັງເຊົ່າ'
          : 'ຜູ້ເຊົ່າເກົ່າ · ກັບມາເຊົ່າຕື່ມ',
      };
    }
    return {
      kind: 'none',
      isActive: false,
      rounds: 0,
      contractCount: 0,
      shortLabel: 'ຍັງບໍ່ມີສັນຍາ',
      fullLabel: 'ຍັງບໍ່ມີສັນຍາ',
    };
  }

  // Split contracts into continuous stay streaks (gap >= 25 days = departed & returned)
  const streaks: ContractRecord[][] = [];
  for (const c of scopedContracts) {
    const lastStreak = streaks[streaks.length - 1];
    if (!lastStreak) {
      streaks.push([c]);
      continue;
    }
    const prev = lastStreak[lastStreak.length - 1];
    const prevEnd = contractEffectiveEnd(prev);
    const gapDays = prevEnd && c.moveIn ? daysBetween(prevEnd, c.moveIn) : 0;
    const linked = Boolean(c.previousContractId && c.previousContractId === prev.id);
    if (!linked && gapDays >= 25) {
      streaks.push([c]);
    } else {
      lastStreak.push(c);
    }
  }

  const latestStreak = streaks[streaks.length - 1] || [];
  const hasPreviousDeparture =
    streaks.length > 1 || Boolean(params.tenant?.returningTenant || params.tenant?.previousTenantId);

  const streakIds = new Set(latestStreak.map((c) => c.id));
  const streakStart = latestStreak[0]?.moveIn || today;
  const lastInStreak = latestStreak[latestStreak.length - 1];
  const streakCapEnd = lastInStreak ? contractEffectiveEnd(lastInStreak) : today;
  const refEnd = streakCapEnd && streakCapEnd < today ? streakCapEnd : today;

  // Count how many monthly rounds have been reached/elapsed in the current continuous streak
  let elapsedRounds = 1;
  if (/^\d{4}-\d{2}-\d{2}$/.test(streakStart) && /^\d{4}-\d{2}-\d{2}$/.test(refEnd) && refEnd > streakStart) {
    let probe = 1;
    while (probe < 240) {
      const nextStart = addMonthsAnchored(streakStart, probe);
      if (!nextStart || nextStart > refEnd) break;
      elapsedRounds = probe + 1;
      probe++;
    }
  }

  const billedRounds = params.bills
    ? params.bills.filter((b) => !b.deleted && b.contractId && streakIds.has(b.contractId)).length
    : 0;

  const contractCount = scopedContracts.length;
  const continuousRounds = Math.max(latestStreak.length, elapsedRounds, billedRounds);

  if (hasPreviousDeparture) {
    return {
      kind: 'returning',
      isActive: effectiveIsActive,
      rounds: continuousRounds,
      contractCount,
      shortLabel: 'ຜູ້ເຊົ່າເກົ່າ · ກັບມາເຊົ່າຕື່ມ',
      fullLabel: effectiveIsActive
        ? 'ຜູ້ເຊົ່າເກົ່າ · ກັບມາເຊົ່າຕື່ມ · ກຳລັງເຊົ່າ'
        : 'ຜູ້ເຊົ່າເກົ່າ · ກັບມາເຊົ່າຕື່ມ',
    };
  }

  if (continuousRounds > 3) {
    return {
      kind: 'continuous_veteran',
      isActive: effectiveIsActive,
      rounds: continuousRounds,
      contractCount,
      shortLabel: 'ຜູ້ເຊົ່າເກົ່າ · ຍັງເຊົ່າຕໍ່',
      fullLabel: effectiveIsActive
        ? 'ຜູ້ເຊົ່າເກົ່າ · ຍັງເຊົ່າຕໍ່ · ກຳລັງເຊົ່າ'
        : 'ຜູ້ເຊົ່າເກົ່າ · ຍັງເຊົ່າຕໍ່',
    };
  }

  return {
    kind: 'new',
    isActive: effectiveIsActive,
    rounds: continuousRounds,
    contractCount,
    shortLabel: 'ຜູ້ໃໝ່',
    fullLabel: effectiveIsActive ? 'ຜູ້ໃໝ່ · ກຳລັງເຊົ່າ' : 'ຜູ້ເຊົ່າໃໝ່',
  };
}


