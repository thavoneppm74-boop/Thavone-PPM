import React, { useMemo, useState } from 'react';
import { Banknote, Building2, CheckCircle2, CreditCard, Edit3, History, Plus, Printer, Search, Trash2, TrendingDown, TrendingUp, Wrench } from 'lucide-react';
import { BUILDING_COMMON_ROOM_ID, BUILDING_COMMON_ROOM_LABEL } from '../constants/laos';
import { useRental } from '../context/RentalContext';
import type { ExpenseScope, RepairOwnerPayment, RepairRecord, RepairTenantReceipt, TransactionRecord } from '../types/rental';
import { formatDateLao, formatKip, makeSafeId, monthEndDate, monthNow, normalizeRoomKey, todayIso } from '../utils/rentalMath';
import { DraggableModal } from './DraggableModal';
import { FinanceChartsSection, type CategorySlice } from './FinanceCharts';
import { FormattedNumberInput } from './FormattedNumberInput';

const INCOME_COLORS = ['#0d9488', '#0284c7', '#2563eb', '#10b981', '#f59e0b', '#6366f1'];
const EXPENSE_COLORS = ['#e11d48', '#f97316', '#f59e0b', '#64748b', '#8b5cf6', '#0ea5e9'];

type UtilityKind = 'electricity' | 'water' | 'garbage' | 'other';
type OwnerMainExpenseKey = 'maintenance' | 'water' | 'electricity' | 'garbage';

const OWNER_MAIN_EXPENSE_META: {
  key: OwnerMainExpenseKey;
  label: string;
  badgeClass: string;
}[] = [
  { key: 'maintenance', label: 'ຄ່າບຳລຸງຮັກສາທົ່ວໄປ', badgeClass: 'bg-slate-100 text-slate-800 border-slate-300' },
  { key: 'water', label: 'ຈ່າຍຄ່ານ້ຳປະປາລວມ', badgeClass: 'bg-sky-50 text-sky-800 border-sky-200' },
  { key: 'electricity', label: 'ຈ່າຍຄ່າໄຟຟ້າລວມ (EDL)', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  { key: 'garbage', label: 'ຄ່າຂີ້ເຫຍື້ອສ່ວນລວມ', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
];

function classifyOwnerMainExpense(category: string, note = '', scope?: ExpenseScope): OwnerMainExpenseKey | null {
  const cat = (category || '').trim();
  const text = `${cat} ${note}`.toLowerCase();
  if (/ບຳລຸງຮັກສາ|maintenance/.test(text) && scope !== 'tenant_advance') return 'maintenance';
  if (scope === 'owner_utility' || /ສ່ວນລວມ|ລວມ|edl/.test(text)) {
    if (/ໄຟ|edl|electric/.test(text) && !/ນ້ຳ-ໄຟ/.test(text)) return 'electricity';
    if (/ນ້ຳ|water/.test(text) && !/ນ້ຳ-ໄຟ/.test(text)) return 'water';
    if (/ຂີ້ເຫຍື້ອ|garbage|waste/.test(text)) return 'garbage';
  }
  if (cat === 'ຈ່າຍຄ່າໄຟຟ້າລວມ (EDL)') return 'electricity';
  if (cat === 'ຈ່າຍຄ່ານ້ຳປະປາລວມ') return 'water';
  if (cat === 'ຄ່າຂີ້ເຫຍື້ອສ່ວນລວມ' || cat === 'ຈ່າຍຄ່າຂີ້ເຫຍື້ອລວມ') return 'garbage';
  if (cat === 'ຄ່າບຳລຸງຮັກສາທົ່ວໄປ') return 'maintenance';
  return null;
}

const UTILITY_CARDS_META: {
  key: UtilityKind;
  label: string;
  presetCategory: string;
  borderClass: string;
  badgeClass: string;
}[] = [
  {
    key: 'electricity',
    label: 'ຄ່າໄຟຟ້າ',
    presetCategory: 'ຈ່າຍຄ່າໄຟຟ້າລວມ (EDL)',
    borderClass: 'border-amber-200',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    key: 'water',
    label: 'ຄ່ານ້ຳປະປາ',
    presetCategory: 'ຈ່າຍຄ່ານ້ຳປະປາລວມ',
    borderClass: 'border-sky-200',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  {
    key: 'garbage',
    label: 'ຄ່າຂີ້ເຫຍື້ອ',
    presetCategory: 'ຄ່າຂີ້ເຫຍື້ອສ່ວນລວມ',
    borderClass: 'border-emerald-200',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  {
    key: 'other',
    label: 'ຄ່າອື່ນໆ',
    presetCategory: 'ຈ່າຍຄ່າບໍລິການອື່ນໆສ່ວນລວມ',
    borderClass: 'border-slate-200',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
];

function classifyUtilityKind(category: string, note = ''): UtilityKind {
  const text = `${category} ${note}`.toLowerCase();
  if (/ໄຟ|edl|electric/.test(text) && !/ນ້ຳ-ໄຟ/.test(text)) return 'electricity';
  if (/ນ້ຳ|water/.test(text) && !/ນ້ຳ-ໄຟ/.test(text)) return 'water';
  if (/ຂີ້ເຫຍື້ອ|garbage|waste/.test(text) && !/ນ້ຳ-ໄຟ-ຂີ້ເຫຍື້ອ/.test(text)) return 'garbage';
  if (/ໄຟ/.test(text)) return 'electricity';
  if (/ນ້ຳ/.test(text)) return 'water';
  if (/ຂີ້ເຫຍື້ອ/.test(text)) return 'garbage';
  return 'other';
}

const EXPENSE_SCOPE_META: Record<ExpenseScope, { label: string; badgeClass: string }> = {
  owner_utility: {
    label: 'ນ້ຳ-ໄຟ-ຂີ້ເຫຍື້ອລວມ (ເຈົ້າຂອງຈ່າຍ)',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  owner_operating: {
    label: 'ດຳເນີນງານ / ທົ່ວໄປເຈົ້າຂອງ',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  tenant_advance: {
    label: 'ຈ່າຍກ່ອນແທນຜູ້ເຊົ່າ / ສ້ອມແປງ',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  tenant_reimbursement: {
    label: 'ຜູ້ເຊົ່າຈ່າຍຊົດເຊີຍຄືນ',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
  },
};

function classifyTxScope(tx: TransactionRecord): ExpenseScope {
  if (
    tx.expenseScope === 'owner_utility' ||
    tx.expenseScope === 'owner_operating' ||
    tx.expenseScope === 'tenant_advance' ||
    tx.expenseScope === 'tenant_reimbursement'
  ) {
    return tx.expenseScope;
  }
  const cat = tx.category || '';
  if (tx.type === 'expense') {
    if (/ນ້ຳ|ໄຟ|ຂີ້ເຫຍື້ອ|ສ່ວນລວມ/.test(cat)) return 'owner_utility';
    if (/ສ້ອມ|ແທນຜູ້ເຊົ່າ/.test(cat)) return 'tenant_advance';
    return 'owner_operating';
  }
  if (/ຊົດເຊີຍ|ສ້ອມ/.test(cat)) return 'tenant_reimbursement';
  return 'owner_operating';
}

export function FinanceView() {
  const {
    firebaseUser,
    currentUser,
    rooms,
    bills,
    repairs,
    transactions,
    rangeToMonth,
    rangeFromDate,
    rangeToDate,
    setDateRange,
    hasPerm,
    upsertDoc,
    patchDoc,
    softDeleteDoc,
    confirmDialog,
    toast,
    setPrintDoc,
  } = useRental();

  const [viewMode, setViewMode] = useState<'cashflow' | 'accrual'>('cashflow');
  const [ownerMainTab, setOwnerMainTab] = useState<'current' | 'history'>('current');
  const [showAllRepairHistory, setShowAllRepairHistory] = useState(false);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);

  const [date, setDate] = useState(todayIso());
  const [serviceMonth, setServiceMonth] = useState(monthNow());
  const [serviceMonthTouched, setServiceMonthTouched] = useState(false);
  const [room, setRoom] = useState('');
  const [type, setType] = useState<'income' | 'expense'>('expense');
  const [expenseScope, setExpenseScope] = useState<ExpenseScope>('owner_utility');
  const [category, setCategory] = useState('ຈ່າຍຄ່າໄຟຟ້າລວມ (EDL)');
  const [amount, setAmount] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'partial' | 'unpaid'>('paid');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [payee, setPayee] = useState('');
  const [note, setNote] = useState('');

  // Repair payment / receipt edit modal state
  const [repairEntryEdit, setRepairEntryEdit] = useState<{
    repair: RepairRecord;
    kind: 'ownerPayment' | 'tenantReceipt';
    entryId: string;
    date: string;
    amount: string;
    method: 'cash' | 'bank';
    counterparty: string;
    note: string;
  } | null>(null);

  const activeRooms = useMemo(() => rooms.filter((r) => !r.deleted), [rooms]);

  const summary = useMemo(() => {
    let billRent = 0;
    let billWater = 0;
    let billElec = 0;
    let billGarbage = 0;
    let billOther = 0;
    let billedElecDue = 0;
    let billedWaterDue = 0;
    let billedGarbageDue = 0;
    let billedOtherDue = 0;
    let collectedElecInRange = 0;
    let collectedWaterInRange = 0;
    let collectedGarbageInRange = 0;
    let collectedOtherInRange = 0;
    let roomRepairReimbursed = 0;
    let roomRepairAdvanceOut = 0;
    let commonRepairExpense = 0;
    let manualIncome = 0;
    let manualExpense = 0;
    let ownerUtilityPaidOut = 0;
    const ownerUtilityByKind: Record<UtilityKind, number> = {
      electricity: 0,
      water: 0,
      garbage: 0,
      other: 0,
    };
    let ownerOperatingPaidOut = 0;
    let tenantAdvanceManual = 0;
    let tenantReimbursedManual = 0;

    for (const b of bills) {
      if (b.deleted) continue;
      const bPeriodDate = (b.periodFrom || (b.month ? `${b.month}-01` : '')).slice(0, 10);
      if (bPeriodDate >= rangeFromDate && bPeriodDate <= rangeToDate && b.billStatus !== 'draft') {
        billedElecDue += (b.electricityDue || 0) + (b.electricityExtra || 0);
        billedWaterDue += (b.waterDue || 0) + (b.waterExtra || 0);
        billedGarbageDue += b.garbageDue || 0;
        billedOtherDue += b.otherDue || 0;
      }

      const receipts = (b.paymentReceipts || []).filter((r) => !r.voided);
      if (receipts.length > 0) {
        for (const r of receipts) {
          const rd = (r.date || '').slice(0, 10);
          if (rd >= rangeFromDate && rd <= rangeToDate) {
            const a = r.allocations || {};
            const rWater = (a.water || 0) + (a.waterExtra || 0);
            const rElec = (a.electricity || 0) + (a.electricityExtra || 0);
            const rGarb = a.garbage || 0;
            const rOther = a.other || 0;
            collectedWaterInRange += rWater;
            collectedElecInRange += rElec;
            collectedGarbageInRange += rGarb;
            collectedOtherInRange += rOther;
            if (viewMode === 'cashflow') {
              billRent += a.rent || 0;
              billWater += rWater;
              billElec += rElec;
              billGarbage += rGarb;
              billOther += rOther;
            }
          }
        }
      } else if (b.totalPaid > 0) {
        const bPaidDate = (b.rentPaidAt || b.closedAt || b.periodFrom || (b.month ? `${b.month}-01` : '')).slice(0, 10);
        if (bPaidDate >= rangeFromDate && bPaidDate <= rangeToDate) {
          collectedWaterInRange += b.waterPaid || 0;
          collectedElecInRange += b.electricityPaid || 0;
          collectedGarbageInRange += b.garbagePaid || 0;
          collectedOtherInRange += b.otherPaid || 0;
          if (viewMode === 'cashflow') {
            billRent += b.rentPaid || 0;
            billWater += b.waterPaid || 0;
            billElec += b.electricityPaid || 0;
            billGarbage += b.garbagePaid || 0;
            billOther += b.otherPaid || 0;
          }
        }
      }

      if (viewMode === 'accrual' && bPeriodDate >= rangeFromDate && bPeriodDate <= rangeToDate && b.billStatus !== 'draft') {
        billRent += b.rentDue || 0;
        billWater += (b.waterDue || 0) + (b.waterExtra || 0);
        billElec += (b.electricityDue || 0) + (b.electricityExtra || 0);
        billGarbage += b.garbageDue || 0;
        billOther += b.otherDue || 0;
      }
    }

    for (const rep of repairs) {
      if (rep.deleted) continue;
      const isCommon = rep.roomId === BUILDING_COMMON_ROOM_ID || rep.room === BUILDING_COMMON_ROOM_LABEL;
      for (const p of rep.ownerPayments || []) {
        if (p.voided) continue;
        const pd = (p.date || '').slice(0, 10);
        if (pd >= rangeFromDate && pd <= rangeToDate) {
          if (isCommon) commonRepairExpense += p.amount || 0;
          else roomRepairAdvanceOut += p.amount || 0;
        }
      }
      if (!isCommon) {
        for (const r of rep.tenantReceipts || []) {
          if (r.voided) continue;
          const rd = (r.date || '').slice(0, 10);
          if (rd >= rangeFromDate && rd <= rangeToDate) roomRepairReimbursed += r.amount || 0;
        }
      }
    }

    const extraIncomeByCat = new Map<string, number>();
    const expenseByCat = new Map<string, number>();

    for (const tx of transactions) {
      if (tx.deleted || tx.voidedAt) continue;
      const rawTxDate = (tx.paymentDate || tx.date || '').slice(0, 10);
      const accrualDate =
        tx.serviceMonth && rawTxDate.slice(0, 7) !== tx.serviceMonth
          ? `${tx.serviceMonth}-01`
          : rawTxDate;
      const d = (viewMode === 'cashflow' ? rawTxDate : accrualDate).slice(0, 10);
      if (d >= rangeFromDate && d <= rangeToDate && (viewMode === 'accrual' || tx.paymentStatus !== 'unpaid')) {
        const amt = tx.amount || 0;
        const cat = (tx.category || 'ລາຍການທົ່ວໄປ').trim() || 'ລາຍການທົ່ວໄປ';
        const scope = classifyTxScope(tx);
        if (tx.type === 'income') {
          manualIncome += amt;
          if (scope === 'tenant_reimbursement') {
            tenantReimbursedManual += amt;
          } else {
            extraIncomeByCat.set(cat, (extraIncomeByCat.get(cat) || 0) + amt);
          }
        } else {
          manualExpense += amt;
          if (scope === 'owner_utility') {
            ownerUtilityPaidOut += amt;
            const kind = classifyUtilityKind(cat, tx.note || '');
            ownerUtilityByKind[kind] += amt;
          } else if (scope === 'tenant_advance') {
            tenantAdvanceManual += amt;
          } else {
            ownerOperatingPaidOut += amt;
          }
          expenseByCat.set(cat, (expenseByCat.get(cat) || 0) + amt);
        }
      }
    }

    if (commonRepairExpense > 0) {
      expenseByCat.set('ສ້ອມແປງອາຄານສ່ວນລວມ (ເຈົ້າຂອງ)', (expenseByCat.get('ສ້ອມແປງອາຄານສ່ວນລວມ (ເຈົ້າຂອງ)') || 0) + commonRepairExpense);
    }
    if (roomRepairAdvanceOut > 0) {
      expenseByCat.set('ສ້ອມແປງອຸປະກອນໃນຫ້ອງ (ຈ່າຍກ່ອນ)', (expenseByCat.get('ສ້ອມແປງອຸປະກອນໃນຫ້ອງ (ຈ່າຍກ່ອນ)') || 0) + roomRepairAdvanceOut);
    }

    const repairExpense = commonRepairExpense + roomRepairAdvanceOut;
    const repairIncome = roomRepairReimbursed;
    const totalIncome = billRent + billWater + billElec + billGarbage + billOther + repairIncome + manualIncome;
    const totalExpense = repairExpense + manualExpense;

    const collectedUtilities = billWater + billElec + billGarbage + billOther;
    const tenantAdvancePaidOut = roomRepairAdvanceOut + tenantAdvanceManual;
    const tenantReimbursed = roomRepairReimbursed + tenantReimbursedManual;
    const netAdvanceBalance = tenantAdvancePaidOut - tenantReimbursed;
    const ownerTotalExpense = ownerUtilityPaidOut + ownerOperatingPaidOut + commonRepairExpense;

    const utilityBreakdown: Record<
      UtilityKind,
      { ownerPrepaid: number; billedDue: number; collected: number; uncollected: number; vsPrepaidDiff: number }
    > = {
      electricity: {
        ownerPrepaid: ownerUtilityByKind.electricity,
        billedDue: billedElecDue,
        collected: collectedElecInRange,
        uncollected: Math.max(0, billedElecDue - collectedElecInRange),
        vsPrepaidDiff: collectedElecInRange - ownerUtilityByKind.electricity,
      },
      water: {
        ownerPrepaid: ownerUtilityByKind.water,
        billedDue: billedWaterDue,
        collected: collectedWaterInRange,
        uncollected: Math.max(0, billedWaterDue - collectedWaterInRange),
        vsPrepaidDiff: collectedWaterInRange - ownerUtilityByKind.water,
      },
      garbage: {
        ownerPrepaid: ownerUtilityByKind.garbage,
        billedDue: billedGarbageDue,
        collected: collectedGarbageInRange,
        uncollected: Math.max(0, billedGarbageDue - collectedGarbageInRange),
        vsPrepaidDiff: collectedGarbageInRange - ownerUtilityByKind.garbage,
      },
      other: {
        ownerPrepaid: ownerUtilityByKind.other,
        billedDue: billedOtherDue,
        collected: collectedOtherInRange,
        uncollected: Math.max(0, billedOtherDue - collectedOtherInRange),
        vsPrepaidDiff: collectedOtherInRange - ownerUtilityByKind.other,
      },
    };

    const incomeSlices: CategorySlice[] = [
      { label: 'ຄ່າເຊົ່າຫ້ອງ', amount: billRent, color: INCOME_COLORS[0] },
      { label: 'ຄ່າໄຟຟ້າ', amount: billElec, color: INCOME_COLORS[1] },
      { label: 'ຄ່ານ້ຳປະປາ', amount: billWater, color: INCOME_COLORS[2] },
      { label: 'ຄ່າຂີ້ເຫຍື້ອ', amount: billGarbage, color: INCOME_COLORS[3] },
      { label: 'ຄ່າອື່ນໆ & ຊົດເຊີຍສ້ອມ', amount: billOther + tenantReimbursed, color: INCOME_COLORS[4] },
      ...Array.from(extraIncomeByCat.entries()).map(([cat, amt], idx) => ({
        label: cat,
        amount: amt,
        color: INCOME_COLORS[(5 + idx) % INCOME_COLORS.length],
      })),
    ];

    const expenseSlices: CategorySlice[] = Array.from(expenseByCat.entries()).map(([cat, amt], idx) => ({
      label: cat,
      amount: amt,
      color: EXPENSE_COLORS[idx % EXPENSE_COLORS.length],
    }));

    return {
      billRent,
      billWater,
      billElec,
      billGarbage,
      billOther,
      collectedUtilities,
      utilityBreakdown,
      repairIncome,
      repairExpense,
      commonRepairExpense,
      roomRepairAdvanceOut,
      manualIncome,
      manualExpense,
      ownerUtilityPaidOut,
      ownerOperatingPaidOut,
      ownerTotalExpense,
      tenantAdvancePaidOut,
      tenantReimbursed,
      netAdvanceBalance,
      totalIncome,
      totalExpense,
      net: totalIncome - totalExpense,
      incomeSlices,
      expenseSlices,
    };
  }, [bills, repairs, transactions, viewMode, rangeFromDate, rangeToDate]);

  const ownerMainExpensesData = useMemo(() => {
    type ExpenseItemRow = {
      date: string;
      monthKey: string;
      key: OwnerMainExpenseKey;
      categoryLabel: string;
      note: string;
      method: string;
      amount: number;
    };
    const allItems: ExpenseItemRow[] = [];
    for (const tx of transactions) {
      if (tx.deleted || tx.voidedAt || tx.type !== 'expense' || tx.paymentStatus === 'unpaid') continue;
      const scope = classifyTxScope(tx);
      const matched = classifyOwnerMainExpense(tx.category || '', tx.note || '', scope);
      if (!matched) continue;
      const d = (tx.paymentDate || tx.date || '').slice(0, 10);
      const mKey = (tx.serviceMonth || d.slice(0, 7)).slice(0, 7);
      const meta = OWNER_MAIN_EXPENSE_META.find((m) => m.key === matched)!;
      allItems.push({
        date: d,
        monthKey: mKey,
        key: matched,
        categoryLabel: meta.label,
        note: tx.note || tx.category || '',
        method: tx.paymentMethod || 'cash',
        amount: tx.amount || 0,
      });
    }
    // Also include common building repairs paid by owner under ຄ່າບຳລຸງຮັກສາທົ່ວໄປ
    for (const rep of repairs) {
      if (rep.deleted) continue;
      const isCommon = rep.roomId === BUILDING_COMMON_ROOM_ID || rep.room === BUILDING_COMMON_ROOM_LABEL;
      if (!isCommon) continue;
      for (const p of rep.ownerPayments || []) {
        if (p.voided) continue;
        const d = (p.date || '').slice(0, 10);
        allItems.push({
          date: d,
          monthKey: d.slice(0, 7),
          key: 'maintenance',
          categoryLabel: 'ຄ່າບຳລຸງຮັກສາທົ່ວໄປ',
          note: `${rep.equipment}: ${rep.issue}`,
          method: p.method || 'cash',
          amount: p.amount || 0,
        });
      }
    }

    const currentItems = allItems
      .filter((it) => it.date >= rangeFromDate && it.date <= rangeToDate)
      .sort((a, b) => b.date.localeCompare(a.date));

    const currentTotals: Record<OwnerMainExpenseKey, { total: number; count: number }> = {
      maintenance: { total: 0, count: 0 },
      water: { total: 0, count: 0 },
      electricity: { total: 0, count: 0 },
      garbage: { total: 0, count: 0 },
    };
    let currentGrandTotal = 0;
    for (const it of currentItems) {
      currentTotals[it.key].total += it.amount;
      currentTotals[it.key].count += 1;
      currentGrandTotal += it.amount;
    }

    // Group older items (outside current range, or by month) for history view
    const historyByMonth = new Map<
      string,
      {
        monthKey: string;
        totals: Record<OwnerMainExpenseKey, number>;
        grandTotal: number;
        items: ExpenseItemRow[];
      }
    >();
    for (const it of allItems) {
      if (it.date >= rangeFromDate && it.date <= rangeToDate) continue;
      const mKey = it.monthKey || it.date.slice(0, 7);
      const bucket = historyByMonth.get(mKey) || {
        monthKey: mKey,
        totals: { maintenance: 0, water: 0, electricity: 0, garbage: 0 },
        grandTotal: 0,
        items: [],
      };
      bucket.totals[it.key] += it.amount;
      bucket.grandTotal += it.amount;
      bucket.items.push(it);
      historyByMonth.set(mKey, bucket);
    }

    const historyMonths = Array.from(historyByMonth.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
    return { currentItems, currentTotals, currentGrandTotal, historyMonths };
  }, [transactions, repairs, rangeFromDate, rangeToDate]);

  const monthlyTrend = useMemo(() => {
    const months: string[] = [];
    const base = new Date(`${rangeToMonth}-01T12:00:00`);
    for (let i = 5; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1, 12);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return months.map((m) => {
      let income = 0;
      let expense = 0;
      for (const b of bills) {
        if (b.deleted) continue;
        if (viewMode === 'cashflow') {
          const receipts = (b.paymentReceipts || []).filter((r) => !r.voided);
          if (receipts.length > 0) {
            for (const r of receipts) {
              if ((r.date || '').slice(0, 7) === m) income += r.amount || 0;
            }
          } else if (b.totalPaid > 0 && (b.rentPaidAt || b.closedAt || b.periodFrom || b.month || '').slice(0, 7) === m) {
            income += b.totalPaid || 0;
          }
        } else if ((b.periodFrom || b.month || '').slice(0, 7) === m && b.billStatus !== 'draft') {
          income += b.totalDue || 0;
        }
      }
      for (const tx of transactions) {
        if (tx.deleted || tx.voidedAt) continue;
        const tm = (viewMode === 'cashflow' ? tx.paymentDate || tx.date : tx.serviceMonth || tx.date).slice(0, 7);
        if (tm === m && (viewMode === 'accrual' || tx.paymentStatus !== 'unpaid')) {
          if (tx.type === 'income') income += tx.amount || 0;
          else expense += tx.amount || 0;
        }
      }
      for (const rep of repairs) {
        if (rep.deleted) continue;
        for (const p of rep.ownerPayments || []) {
          if (!p.voided && (p.date || '').slice(0, 7) === m) expense += p.amount || 0;
        }
        for (const r of rep.tenantReceipts || []) {
          if (!r.voided && (r.date || '').slice(0, 7) === m) income += r.amount || 0;
        }
      }
      return { month: m, income, expense };
    });
  }, [bills, repairs, transactions, viewMode, rangeToMonth]);

  const filteredTransactions = useMemo(() => {
    return transactions
      .filter((tx) => !tx.deleted)
      .filter((tx) => {
        const d = (tx.paymentDate || tx.date || '').slice(0, 10);
        if (d < rangeFromDate || d > rangeToDate) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            tx.category.toLowerCase().includes(q) ||
            (tx.note || '').toLowerCase().includes(q) ||
            (tx.room || '').toLowerCase().includes(q) ||
            (tx.payee || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, rangeFromDate, rangeToDate, search]);

  const openModal = (tx: TransactionRecord | null) => {
    setEditingTx(tx);
    const defaultDate = tx?.date || todayIso();
    setDate(defaultDate);
    setServiceMonth(tx?.serviceMonth || defaultDate.slice(0, 7));
    setServiceMonthTouched(Boolean(tx));
    setRoom(tx?.room || '');
    setType(tx?.type || 'expense');
    setExpenseScope(tx ? classifyTxScope(tx) : 'owner_utility');
    setCategory(tx?.category || 'ຈ່າຍຄ່າໄຟຟ້າລວມ (EDL)');
    setAmount(tx ? String(tx.amount) : '');
    setPaymentStatus(tx?.paymentStatus || 'paid');
    setPaymentMethod(tx?.paymentMethod || 'cash');
    setPayee(tx?.payee || '');
    setNote(tx?.note || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    const id = editingTx ? editingTx.id : makeSafeId('tx');
    await upsertDoc(
      'transactions',
      id,
      {
        date,
        room: room.trim(),
        type,
        expenseScope,
        category: category.trim() || 'ລາຍການທົ່ວໄປ',
        amount: Number(amount) || 0,
        note: note.trim(),
        paymentStatus,
        paymentDate: paymentStatus === 'paid' ? date : '',
        serviceMonth: /^\d{4}-\d{2}$/.test(serviceMonth) ? serviceMonth : date.slice(0, 7),
        paymentMethod,
        payee: payee.trim(),
        recorder: currentUser?.displayName || '',
        deleted: false,
        createdByUid: editingTx?.createdByUid || firebaseUser.uid,
      },
      !editingTx,
      {
        module: 'finance',
        action: editingTx ? 'update' : 'create',
        summary: `${type === 'income' ? 'ລາຍຮັບ' : 'ລາຍຈ່າຍ'}: ${category} ${formatKip(amount)}`,
      },
    );
    setModalOpen(false);
    toast('ບັນທຶກລາຍການບັນຊີແລ້ວ', 'success');
  };

  const pendingRepairActions = useMemo(() => {
    return repairs
      .filter((r) => !r.deleted)
      .map((r) => {
        const isCommon = r.roomId === BUILDING_COMMON_ROOM_ID || r.room === BUILDING_COMMON_ROOM_LABEL;
        const ownerPaid = (r.ownerPayments || []).filter((p) => !p.voided).reduce((s, p) => s + (p.amount || 0), 0);
        const tenantReceived = (r.tenantReceipts || []).filter((t) => !t.voided).reduce((s, t) => s + (t.amount || 0), 0);
        const ownerRemaining = Math.max(0, (r.totalCost || 0) - ownerPaid);
        const tenantRemaining = isCommon ? 0 : Math.max(0, (r.tenantChargeAmount || 0) - tenantReceived);
        return { repair: r, isCommon, ownerPaid, tenantReceived, ownerRemaining, tenantRemaining };
      })
      .filter((item) => item.ownerRemaining > 0 || item.tenantRemaining > 0)
      .sort((a, b) => (b.repair.reportedAt || '').localeCompare(a.repair.reportedAt || ''));
  }, [repairs]);

  const groupedRepairHistory = useMemo(() => {
    const activeRepairsList = repairs
      .filter((r) => !r.deleted)
      .sort((a, b) => (a.reportedAt || '').localeCompare(b.reportedAt || '') || a.id.localeCompare(b.id));

    const incidentCounterByRoom = new Map<string, number>();
    const incidentNoById = new Map<string, number>();
    for (const r of activeRepairsList) {
      const rKey = normalizeRoomKey(r.room) || r.room;
      const nextNo = (incidentCounterByRoom.get(rKey) || 0) + 1;
      incidentCounterByRoom.set(rKey, nextNo);
      incidentNoById.set(r.id, nextNo);
    }

    const groups = activeRepairsList
      .map((r) => {
        const isCommon = r.roomId === BUILDING_COMMON_ROOM_ID || r.room === BUILDING_COMMON_ROOM_LABEL;
        const activePayments = (r.ownerPayments || []).filter((p) => !p.voided);
        const activeReceipts = (r.tenantReceipts || []).filter((t) => !t.voided);
        if (activePayments.length === 0 && activeReceipts.length === 0) return null;

        const ownerPaid = activePayments.reduce((s, p) => s + (p.amount || 0), 0);
        const tenantReceived = activeReceipts.reduce((s, t) => s + (t.amount || 0), 0);
        const ownerRemaining = Math.max(0, (r.totalCost || 0) - ownerPaid);
        const tenantRemaining = isCommon ? 0 : Math.max(0, (r.tenantChargeAmount || 0) - tenantReceived);
        const netAdvanceBalance = isCommon ? 0 : Math.max(0, ownerPaid - tenantReceived);

        const allDates = [
          r.reportedAt || '',
          ...activePayments.map((p) => p.date || ''),
          ...activeReceipts.map((t) => t.date || ''),
        ]
          .filter(Boolean)
          .sort((a, b) => b.localeCompare(a));
        const latestDate = allDates[0] || '';
        const inRange = [
          ...activePayments.map((p) => (p.date || '').slice(0, 10)),
          ...activeReceipts.map((t) => (t.date || '').slice(0, 10)),
        ].some((d) => d >= rangeFromDate && d <= rangeToDate);

        return {
          repair: r,
          incidentNo: incidentNoById.get(r.id) || 1,
          isCommon,
          activePayments,
          activeReceipts,
          ownerPaid,
          tenantReceived,
          ownerRemaining,
          tenantRemaining,
          netAdvanceBalance,
          latestDate,
          inRange,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.latestDate.localeCompare(a.latestDate));

    return groups;
  }, [repairs, rangeFromDate, rangeToDate]);

  const visibleRepairHistory = useMemo(
    () => (showAllRepairHistory ? groupedRepairHistory : groupedRepairHistory.filter((g) => g.inRange)),
    [groupedRepairHistory, showAllRepairHistory],
  );

  const computeRepairApprovalStatus = (rep: RepairRecord, nextOwnerPayments: RepairOwnerPayment[]) => {
    const activePaid = nextOwnerPayments.filter((p) => !p.voided).reduce((s, p) => s + (p.amount || 0), 0);
    if (activePaid >= (rep.totalCost || 0) && (rep.totalCost || 0) > 0) return 'paid' as const;
    if (activePaid > 0) return 'approved' as const;
    return 'pending_approval' as const;
  };

  const handleApproveAndPayRepair = async (rep: RepairRecord, amountToPay: number) => {
    if (amountToPay <= 0) return;
    const nextPayments: RepairOwnerPayment[] = [
      ...(rep.ownerPayments || []),
      {
        id: makeSafeId('opay'),
        date: todayIso(),
        amount: amountToPay,
        method: 'cash',
        payee: rep.assignedTo || 'ຊ່າງ/ຮ້ານອະໄຫຼ່',
        note: `ເຈົ້າຂອງອະນຸມັດຈ່າຍ (${rep.equipment})`,
      },
    ];
    await patchDoc(
      'repairs',
      rep.id,
      {
        approvalStatus: computeRepairApprovalStatus(rep, nextPayments),
        ownerPayments: nextPayments,
      },
      {
        module: 'finance',
        action: 'approve_repair_payment',
        summary: `ອະນຸມັດ & ຈ່າຍຄ່າສ້ອມ ${rep.room} (${rep.equipment}): ${formatKip(amountToPay)}`,
      },
    );
    toast(`ອະນຸມັດ & ຈ່າຍຄ່າສ້ອມ ${formatKip(amountToPay)} ແລ້ວ`, 'success');
  };

  const handleReceiveRepairReimbursement = async (rep: RepairRecord, amountToReceive: number) => {
    if (amountToReceive <= 0) return;
    const nextReceipts: RepairTenantReceipt[] = [
      ...(rep.tenantReceipts || []),
      {
        id: makeSafeId('treceipt'),
        date: todayIso(),
        amount: amountToReceive,
        method: 'cash',
        receivedBy: currentUser?.displayName || '',
        note: rep.tenantChargeNote || `ຮັບຊົດເຊີຍຄ່າສ້ອມ ${rep.equipment} (ຫ້ອງ ${rep.room})`,
      },
    ];
    await patchDoc(
      'repairs',
      rep.id,
      {
        tenantReceipts: nextReceipts,
      },
      {
        module: 'finance',
        action: 'receive_repair_reimbursement',
        summary: `ຮັບເງິນຊົດເຊີຍຄ່າສ້ອມຫ້ອງ ${rep.room}: ${formatKip(amountToReceive)}`,
      },
    );
    toast(`ບັນທຶກຮັບເງິນຊົດເຊີຍ ${formatKip(amountToReceive)} ແລ້ວ`, 'success');
  };

  const handleSaveRepairEntryEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repairEntryEdit) return;
    const { repair, kind, entryId, date: dVal, amount: amtStr, method, counterparty, note: nVal } = repairEntryEdit;
    const amtNum = Math.max(0, Number(amtStr) || 0);
    if (amtNum <= 0) {
      toast('ຈຳນວນເງິນຕ້ອງຫຼາຍກວ່າ 0', 'error');
      return;
    }
    if (kind === 'ownerPayment') {
      const nextPayments = (repair.ownerPayments || []).map((p) =>
        p.id === entryId ? { ...p, date: dVal, amount: amtNum, method, payee: counterparty.trim(), note: nVal.trim() } : p,
      );
      await patchDoc(
        'repairs',
        repair.id,
        {
          ownerPayments: nextPayments,
          approvalStatus: computeRepairApprovalStatus(repair, nextPayments),
        },
        {
          module: 'finance',
          action: 'edit_repair_payment',
          summary: `ແກ້ໄຂການຈ່າຍຄ່າສ້ອມ ${repair.room} (${repair.equipment}): ${formatKip(amtNum)}`,
        },
      );
    } else {
      const nextReceipts = (repair.tenantReceipts || []).map((r) =>
        r.id === entryId ? { ...r, date: dVal, amount: amtNum, method, receivedBy: counterparty.trim(), note: nVal.trim() } : r,
      );
      await patchDoc(
        'repairs',
        repair.id,
        { tenantReceipts: nextReceipts },
        {
          module: 'finance',
          action: 'edit_repair_receipt',
          summary: `ແກ້ໄຂການຮັບຊົດເຊີຍຄ່າສ້ອມຫ້ອງ ${repair.room}: ${formatKip(amtNum)}`,
        },
      );
    }
    setRepairEntryEdit(null);
    toast('ອັບເດດລາຍການສ້ອມແປງສຳເລັດ', 'success');
  };

  const handleVoidRepairEntry = async (params: {
    repair: RepairRecord;
    kind: 'ownerPayment' | 'tenantReceipt';
    entryId: string;
    amount: number;
  }) => {
    const ok = await confirmDialog({
      title: 'ຍົກເລີກລາຍການຈ່າຍ/ຮັບຄ່າສ້ອມແປງ',
      message: `ຕ້ອງການຍົກເລີກລາຍການ ${formatKip(params.amount)} ຂອງ ${params.repair.room} (${params.repair.equipment}) ບໍ?`,
      confirmLabel: 'ຢືນຢັນຍົກເລີກ',
      danger: true,
    });
    if (!ok) return;

    if (params.kind === 'ownerPayment') {
      const nextPayments = (params.repair.ownerPayments || []).map((p) =>
        p.id === params.entryId ? { ...p, voided: true } : p,
      );
      await patchDoc(
        'repairs',
        params.repair.id,
        {
          ownerPayments: nextPayments,
          approvalStatus: computeRepairApprovalStatus(params.repair, nextPayments),
        },
        {
          module: 'finance',
          action: 'void_repair_payment',
          summary: `ຍົກເລີກການອະນຸມັດຈ່າຍຄ່າສ້ອມ ${params.repair.room}: ${formatKip(params.amount)}`,
        },
      );
    } else {
      const nextReceipts = (params.repair.tenantReceipts || []).map((r) =>
        r.id === params.entryId ? { ...r, voided: true } : r,
      );
      await patchDoc(
        'repairs',
        params.repair.id,
        { tenantReceipts: nextReceipts },
        {
          module: 'finance',
          action: 'void_repair_receipt',
          summary: `ຍົກເລີກການຮັບເງິນຊົດເຊີຍຄ່າສ້ອມຫ້ອງ ${params.repair.room}: ${formatKip(params.amount)}`,
        },
      );
    }
    toast('ຍົກເລີກລາຍການແລ້ວ — ລາຍການຈະກັບໄປຢູ່ຊ່ອງລໍຖ້າດຳເນີນການຖ້າຍັງຄ້າງ', 'success');
  };

  const handleDelete = async (tx: TransactionRecord) => {
    const ok = await confirmDialog({
      title: 'ລຶບລາຍການບັນຊີ',
      message: `ຕ້ອງການລຶບ "${tx.category}" (${formatKip(tx.amount)}) ບໍ?`,
      confirmLabel: 'ລຶບລາຍການ',
      danger: true,
    });
    if (!ok) return;
    await softDeleteDoc('transactions', tx.id, { module: 'finance', action: 'delete', summary: `ລຶບລາຍການ ${tx.category}` });
    toast('ລຶບລາຍການແລ້ວ', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">ບັນຊີການເງິນ & ສະຫຼຸບກຳໄລ</h1>
          <p className="text-xs text-slate-500 mt-0.5">ຮວມຍອດຈາກບິນຄ່າເຊົ່າ, ຄ່າສ້ອມແປງ ແລະ ລາຍຮັບ-ລາຍຈ່າຍອື່ນໆ</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
            <span className="text-slate-500 font-medium hidden sm:inline">ຊ່ວງວັນທີ:</span>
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
              className="ml-1 px-2 py-0.5 rounded bg-slate-100 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
              title="ຕັ້ງເປັນເດືອນປັດຈຸບັນ"
            >
              ເດືອນນີ້
            </button>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('cashflow')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                viewMode === 'cashflow' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              ກະແສເງິນສົດ (Cash Flow)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('accrual')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                viewMode === 'accrual' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              ຕາມເດືອນບິນ (Accrual)
            </button>
          </div>
          {hasPerm('finance', 'create') && (
            <button
              type="button"
              onClick={() => openModal(null)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              ບັນທຶກລາຍການໃໝ່
            </button>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ລວມລາຍຮັບ ({formatDateLao(rangeFromDate)} – {formatDateLao(rangeToDate)})</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700 font-mono-num">{formatKip(summary.totalIncome)}</p>
          <p className="mt-1 text-[11px] text-slate-500 font-mono-num">
            ຄ່າເຊົ່າ {formatKip(summary.billRent)} · ນ້ຳ/ໄຟ/ຂີ້ເຫຍື້ອ {formatKip(summary.billWater + summary.billElec + summary.billGarbage)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ລວມລາຍຈ່າຍ</span>
            <TrendingDown className="w-4 h-4 text-red-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-red-600 font-mono-num">{formatKip(summary.totalExpense)}</p>
          <p className="mt-1 text-[11px] text-slate-500 font-mono-num">
            ເຈົ້າຂອງ {formatKip(summary.ownerTotalExpense)} · ແທນຜູ້ເຊົ່າ/ສ້ອມ {formatKip(summary.tenantAdvancePaidOut)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ກຳໄລສຸດທິ</span>
            <CreditCard className="w-4 h-4 text-teal-700" />
          </div>
          <p className={`mt-2 text-2xl font-extrabold font-mono-num ${summary.net >= 0 ? 'text-slate-900' : 'text-red-600'}`}>
            {formatKip(summary.net)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            ຮູບແບບ: {viewMode === 'cashflow' ? 'ຕາມວັນທີຮັບ-ຈ່າຍເງິນຕົວຈິງ' : 'ຕາມຮອບບິນ/ເດືອນບໍລິການ'}
          </p>
        </div>
      </div>

      {/* 2-Case Expense Accounting Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Case 1: 4 Separate Per-Utility Reconciliation Boxes + Operating */}
        <div className="xl:col-span-7 bg-white border border-sky-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold text-sky-900 flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-sky-700 shrink-0" />
              1. ລາຍຈ່າຍເຈົ້າຂອງກິດຈະການ — ທຽບຍອດແຕ່ລະລາຍການ (ໄຟຟ້າ · ນ້ຳ · ຂີ້ເຫຍື້ອ · ອື່ນໆ)
            </h2>
            <span className="text-[11px] font-bold text-sky-800 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded font-mono-num">
              ລວມ {formatKip(summary.ownerTotalExpense)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {UTILITY_CARDS_META.map((uMeta) => {
              const row = summary.utilityBreakdown[uMeta.key];
              return (
                <div key={uMeta.key} className={`rounded-xl border ${uMeta.borderClass} bg-slate-50/40 p-3 space-y-2`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded border text-[11px] font-bold ${uMeta.badgeClass}`}>
                      {uMeta.label}
                    </span>
                    <span
                      className={`text-[11px] font-bold font-mono-num ${
                        row.vsPrepaidDiff >= 0 ? 'text-teal-800' : 'text-red-600'
                      }`}
                    >
                      ທຽບຈ່າຍກ່ອນ: {row.vsPrepaidDiff >= 0 ? '+' : ''}
                      {formatKip(row.vsPrepaidDiff)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono-num">
                    <div className="bg-white border border-slate-200/80 rounded-lg px-2 py-1.5">
                      <p className="font-sans text-[10px] text-slate-500">ເຈົ້າຂອງຈ່າຍກ່ອນ</p>
                      <p className="font-bold text-red-600">-{formatKip(row.ownerPrepaid)}</p>
                    </div>
                    <div className="bg-white border border-slate-200/80 rounded-lg px-2 py-1.5">
                      <p className="font-sans text-[10px] text-slate-500">ລວມທ້າຍຮອບທຸກຫ້ອງ</p>
                      <p className="font-bold text-slate-800">{formatKip(row.billedDue)}</p>
                    </div>
                    <div className="bg-white border border-slate-200/80 rounded-lg px-2 py-1.5">
                      <p className="font-sans text-[10px] text-slate-500">ລວມເກັບໄດ້ຈາກຫ້ອງ</p>
                      <p className="font-bold text-emerald-700">+{formatKip(row.collected)}</p>
                    </div>
                    <div className="bg-white border border-slate-200/80 rounded-lg px-2 py-1.5">
                      <p className="font-sans text-[10px] text-slate-500">ຍັງຄ້າງເກັບຈາກຫ້ອງ</p>
                      <p className={`font-bold ${row.uncollected > 0 ? 'text-amber-700' : 'text-slate-600'}`}>
                        {formatKip(row.uncollected)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600">
              ດຳເນີນງານທົ່ວໄປ &amp; ສ້ອມແປງອາຄານສ່ວນລວມ
              {summary.commonRepairExpense > 0 ? ` (ລວມສ້ອມສ່ວນລວມ ${formatKip(summary.commonRepairExpense)})` : ''}
            </span>
            <strong className="font-mono-num text-slate-900">
              -{formatKip(summary.ownerOperatingPaidOut + summary.commonRepairExpense)}
            </strong>
          </div>
        </div>

        {/* Case 2: Tenant Advance & Repair Reimbursement */}
        <div className="xl:col-span-5 bg-white border border-amber-200 rounded-xl p-4 space-y-2.5 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold text-amber-900 flex items-center gap-1.5">
                <Wrench className="w-4 h-4 text-amber-700 shrink-0" />
                2. ລາຍຈ່າຍແທນຜູ້ເຊົ່າ / ສ້ອມແປງໃນຫ້ອງ &amp; ການຫັກລົບຄືນ
              </h2>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded border font-mono-num ${
                  summary.netAdvanceBalance > 0
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-teal-50 text-teal-800 border-teal-200'
                }`}
              >
                ສຸດທິ {formatKip(summary.netAdvanceBalance)}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 xl:grid-cols-1 gap-2 text-xs font-mono-num">
              <div className="bg-amber-50/70 border border-amber-100 rounded-lg p-2.5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-sans text-slate-600">ເຈົ້າຂອງຈ່າຍກ່ອນ</p>
                  <p className="text-[10px] font-sans text-slate-500">ຊື້ອະໄຫຼ່/ຈ້າງຊ່າງໃນຫ້ອງ</p>
                </div>
                <p className="text-sm font-bold text-red-600">-{formatKip(summary.tenantAdvancePaidOut)}</p>
              </div>
              <div className="bg-teal-50/70 border border-teal-100 rounded-lg p-2.5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-sans text-slate-600">ຜູ້ເຊົ່າຊົດເຊີຍຄືນ</p>
                  <p className="text-[10px] font-sans text-slate-500">ຮັບຄືນຈາກຫ້ອງ</p>
                </div>
                <p className="text-sm font-bold text-emerald-700">+{formatKip(summary.tenantReimbursed)}</p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-sans text-slate-600">ຍອດຫັກລົບສຸດທິ</p>
                  <p className="text-[10px] font-sans text-slate-500">
                    {summary.netAdvanceBalance > 0 ? 'ຈ່າຍກ່ອນ > ຊົດເຊີຍ' : 'ຊົດເຊີຍຄືນຄົບ'}
                  </p>
                </div>
                <p
                  className={`text-sm font-bold ${
                    summary.netAdvanceBalance > 0 ? 'text-amber-800' : 'text-emerald-700'
                  }`}
                >
                  {formatKip(summary.netAdvanceBalance)}
                </p>
              </div>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed pt-1 border-t border-slate-100">
            * ລາຍການສ້ອມແປງທີ່ອະນຸມັດຈ່າຍແລ້ວຈະສະແດງຢູ່ຕາຕະລາງປະຫວັດດ້ານລຸ່ມ ເພື່ອກວດກາ ຫຼື ແກ້ໄຂໄດ້ທຸກເວລາ
          </p>
        </div>
      </div>

      {/* Pending Repair Approvals & Reimbursements */}
      {pendingRepairActions.length > 0 && (
        <div className="bg-white border border-amber-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Wrench className="w-4 h-4 text-amber-700" />
                ລາຍການສ້ອມແປງລໍຖ້າເຈົ້າຂອງອະນຸມັດຈ່າຍ &amp; ຕິດຕາມຮັບເງິນຊົດເຊີຍ ({pendingRepairActions.length})
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                ກໍລະນີສ້ອມໃນຫ້ອງ: ອະນຸມັດຈ່າຍໃຫ້ຊ່າງແລ້ວຈຶ່ງກົດຮັບເງິນຊົດເຊີຍຄືນເພື່ອຫັກລົບກັນ · ກໍລະນີສ່ວນລວມ: ອະນຸມັດເປັນລາຍຈ່າຍເຈົ້າຂອງລ້ວນໆ
              </p>
            </div>
          </div>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {pendingRepairActions.map(({ repair, isCommon, ownerPaid, tenantReceived, ownerRemaining, tenantRemaining }) => (
              <div key={repair.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-white hover:bg-slate-50/70 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-slate-900">
                      {isCommon ? repair.room : `ຫ້ອງ ${repair.room}`}
                    </span>
                    <span className="text-slate-600">· {repair.equipment}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                        isCommon
                          ? 'bg-sky-50 text-sky-800 border-sky-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {isCommon ? 'ກໍລະນີ 2: ສ່ວນລວມອາຄານ' : 'ກໍລະນີ 1: ສ້ອມໃນຫ້ອງ'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">{repair.issue}</p>
                  <p className="text-[11px] font-mono-num text-slate-600">
                    ຄ່າສ້ອມລວມ {formatKip(repair.totalCost)} · ຈ່າຍແລ້ວ {formatKip(ownerPaid)}
                    {!isCommon && (repair.tenantChargeAmount || 0) > 0 && (
                      <> · ເກັບຄືນຈາກຫ້ອງ {formatKip(repair.tenantChargeAmount || 0)} (ຮັບແລ້ວ {formatKip(tenantReceived)})</>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {ownerRemaining > 0 && (hasPerm('finance', 'approve') || hasPerm('repairs', 'approve')) && (
                    <button
                      type="button"
                      onClick={() => handleApproveAndPayRepair(repair, ownerRemaining)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      ອະນຸມັດ &amp; ຈ່າຍເງິນ ({formatKip(ownerRemaining)})
                    </button>
                  )}
                  {!isCommon && tenantRemaining > 0 && (hasPerm('finance', 'edit') || hasPerm('finance', 'approve')) && (
                    <button
                      type="button"
                      onClick={() => handleReceiveRepairReimbursement(repair, tenantRemaining)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                    >
                      <Banknote className="w-3.5 h-3.5" />
                      ຮັບເງິນຊົດເຊີຍຄືນ ({formatKip(tenantRemaining)})
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4 Main Owner Expense Categories Monthly Summary + Bill Print */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-teal-700" />
              ສະຫຼຸບ 4 ລາຍຈ່າຍຫຼັກຂອງເຈົ້າຂອງ ({formatDateLao(rangeFromDate)} – {formatDateLao(rangeToDate)})
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              ຄ່າບຳລຸງຮັກສາທົ່ວໄປ · ຈ່າຍຄ່ານ້ຳປະປາລວມ · ຈ່າຍຄ່າໄຟຟ້າລວມ (EDL) · ຄ່າຂີ້ເຫຍື້ອສ່ວນລວມ
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setOwnerMainTab('current')}
                className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                  ownerMainTab === 'current' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                ຊ່ວງວັນທີລ້າສຸດ
              </button>
              <button
                type="button"
                onClick={() => setOwnerMainTab('history')}
                className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                  ownerMainTab === 'history' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                ປະຫວັດເດືອນກ່ອນໜ້າ ({ownerMainExpensesData.historyMonths.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                setPrintDoc({
                  title: 'ໃບສະຫຼຸບ 4 ລາຍຈ່າຍຫຼັກຂອງເຈົ້າຂອງ',
                  subtitle: `${formatDateLao(rangeFromDate)} – ${formatDateLao(rangeToDate)}`,
                  kind: 'owner_expenses',
                  payload: {
                    rangeFromDate,
                    rangeToDate,
                    summaryRows: OWNER_MAIN_EXPENSE_META.map((m) => ({
                      key: m.key,
                      label: m.label,
                      total: ownerMainExpensesData.currentTotals[m.key].total,
                      count: ownerMainExpensesData.currentTotals[m.key].count,
                    })),
                    items: ownerMainExpensesData.currentItems,
                    grandTotal: ownerMainExpensesData.currentGrandTotal,
                  },
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              ເບິ່ງບິນລວມ (4 ລາຍການ)
            </button>
          </div>
        </div>

        {ownerMainTab === 'current' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {OWNER_MAIN_EXPENSE_META.map((meta) => {
              const stat = ownerMainExpensesData.currentTotals[meta.key];
              return (
                <div key={meta.key} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-1">
                  <span className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${meta.badgeClass}`}>
                    {meta.label}
                  </span>
                  <p className="text-lg font-extrabold text-red-600 font-mono-num pt-1">
                    -{formatKip(stat.total)}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono-num">{stat.count} ລາຍການໃນຊ່ວງວັນທີ</p>
                </div>
              );
            })}
          </div>
        ) : ownerMainExpensesData.historyMonths.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
            ຍັງບໍ່ມີປະຫວັດ 4 ລາຍຈ່າຍຫຼັກໃນເດືອນອື່ນນອກຊ່ວງວັນທີນີ້
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="py-2.5 px-3">ເດືອນ</th>
                  {OWNER_MAIN_EXPENSE_META.map((m) => (
                    <th key={m.key} className="py-2.5 px-3 text-right">
                      {m.label}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-right">ລວມ</th>
                  <th className="py-2.5 px-3 text-right">ບິນ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums font-mono-num">
                {ownerMainExpensesData.historyMonths.map((hm) => (
                  <tr key={hm.monthKey} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-bold text-slate-900">{hm.monthKey}</td>
                    {OWNER_MAIN_EXPENSE_META.map((m) => (
                      <td key={m.key} className="py-2.5 px-3 text-right text-slate-700">
                        {formatKip(hm.totals[m.key])}
                      </td>
                    ))}
                    <td className="py-2.5 px-3 text-right font-bold text-red-600">{formatKip(hm.grandTotal)}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setPrintDoc({
                            title: `ໃບສະຫຼຸບ 4 ລາຍຈ່າຍຫຼັກ (${hm.monthKey})`,
                            subtitle: `${hm.monthKey}-01 – ${monthEndDate(hm.monthKey)}`,
                            kind: 'owner_expenses',
                            payload: {
                              rangeFromDate: `${hm.monthKey}-01`,
                              rangeToDate: monthEndDate(hm.monthKey),
                              summaryRows: OWNER_MAIN_EXPENSE_META.map((m) => ({
                                key: m.key,
                                label: m.label,
                                total: hm.totals[m.key],
                                count: hm.items.filter((it) => it.key === m.key).length,
                              })),
                              items: [...hm.items].sort((a, b) => b.date.localeCompare(a.date)),
                              grandTotal: hm.grandTotal,
                            },
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer font-sans text-[11px] font-semibold"
                      >
                        <Printer className="w-3 h-3" />
                        ເບິ່ງບິນ
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Grouped Repair History by Room Incident (1 row per repair incident) */}
      {groupedRepairHistory.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <History className="w-4 h-4 text-teal-700" />
                ປະຫວັດການສ້ອມແປງລວມຕາມຄັ້ງ ({visibleRepairHistory.length} / {groupedRepairHistory.length})
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                ລວມຍອດ ເຈົ້າຂອງຈ່າຍກ່ອນ · ຕໍ່ມາຮັບເຂົ້າ · ຍັງເຫຼືອ ໃນແຖວດຽວກັນຕາມແຕ່ລະຄັ້ງທີ່ສ້ອມແປງ (ກອງຕາມຊ່ວງ {formatDateLao(rangeFromDate)} – {formatDateLao(rangeToDate)})
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAllRepairHistory((v) => !v)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                showAllRepairHistory
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {showAllRepairHistory
                ? 'ສະແດງສະເພາະຊ່ວງວັນທີປັດຈຸບັນ'
                : `ເບິ່ງປະຫວັດເກົ່າທັງໝົດ (${groupedRepairHistory.length})`}
            </button>
          </div>
          {visibleRepairHistory.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl space-y-2">
              <p>ບໍ່ມີລາຍການສ້ອມແປງທີ່ຊຳລະ/ຮັບເງິນໃນຊ່ວງ {formatDateLao(rangeFromDate)} – {formatDateLao(rangeToDate)}</p>
              <button
                type="button"
                onClick={() => setShowAllRepairHistory(true)}
                className="px-3 py-1.5 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800 cursor-pointer"
              >
                ສະແດງປະຫວັດເກົ່າທັງໝົດ ({groupedRepairHistory.length})
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">ຫ້ອງ / ຄັ້ງທີ &amp; ອຸປະກອນ</th>
                    <th className="py-2.5 px-3">ເຈົ້າຂອງຈ່າຍກ່ອນ</th>
                    <th className="py-2.5 px-3">ຕໍ່ມາຮັບເຂົ້າ (ຊົດເຊີຍ)</th>
                    <th className="py-2.5 px-3 text-right">ຍັງເຫຼືອ</th>
                    <th className="py-2.5 px-3 text-right">ບິນສ້ອມແປງ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums align-top">
                  {visibleRepairHistory.map((grp) => {
                    const r = grp.repair;
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-900">
                              {grp.isCommon ? r.room : `ຫ້ອງ ${r.room}`} · ຄັ້ງທີ {grp.incidentNo}
                            </span>
                            <span className="text-[10px] font-mono-num text-slate-500">
                              ({formatDateLao(grp.latestDate)})
                            </span>
                          </div>
                          <p className="font-semibold text-slate-800 mt-0.5">{r.equipment}</p>
                          <p className="text-[11px] text-slate-500">{r.issue}</p>
                          <p className="text-[11px] font-mono-num text-slate-700 mt-1">
                            ລວມຄ່າສ້ອມ: <strong>{formatKip(r.totalCost)}</strong>
                            {(r.tenantChargeAmount || 0) > 0 && ` · ເກັບຜູ້ເຊົ່າ ${formatKip(r.tenantChargeAmount)}`}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-bold text-red-600 font-mono-num">-{formatKip(grp.ownerPaid)}</p>
                          <div className="mt-1 space-y-1">
                            {grp.activePayments.map((p) => (
                              <div key={p.id} className="flex items-center justify-between gap-2 bg-red-50/50 border border-red-100 rounded px-2 py-1 text-[11px]">
                                <span className="font-mono-num text-slate-700">
                                  {formatDateLao(p.date)} · {formatKip(p.amount)}
                                </span>
                                {(hasPerm('finance', 'edit') || hasPerm('finance', 'approve') || hasPerm('repairs', 'approve')) && (
                                  <span className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRepairEntryEdit({
                                          repair: r,
                                          kind: 'ownerPayment',
                                          entryId: p.id,
                                          date: p.date || todayIso(),
                                          amount: String(p.amount),
                                          method: p.method || 'cash',
                                          counterparty: p.payee || r.assignedTo || '',
                                          note: p.note || '',
                                        })
                                      }
                                      className="text-slate-500 hover:text-slate-900 cursor-pointer"
                                      title="ແກ້ໄຂ"
                                    >
                                      <Edit3 className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleVoidRepairEntry({
                                          repair: r,
                                          kind: 'ownerPayment',
                                          entryId: p.id,
                                          amount: p.amount || 0,
                                        })
                                      }
                                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                                      title="ຍົກເລີກ"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          {grp.isCommon ? (
                            <span className="text-[11px] text-slate-400">ສ່ວນລວມ (ບໍ່ເກັບຜູ້ເຊົ່າ)</span>
                          ) : (
                            <>
                              <p className="font-bold text-emerald-700 font-mono-num">+{formatKip(grp.tenantReceived)}</p>
                              <div className="mt-1 space-y-1">
                                {grp.activeReceipts.length === 0 ? (
                                  <span className="text-[11px] text-slate-400">ຍັງບໍ່ທັນຮັບເຂົ້າ</span>
                                ) : (
                                  grp.activeReceipts.map((t) => (
                                    <div key={t.id} className="flex items-center justify-between gap-2 bg-teal-50/50 border border-teal-100 rounded px-2 py-1 text-[11px]">
                                      <span className="font-mono-num text-slate-700">
                                        {formatDateLao(t.date)} · {formatKip(t.amount)}
                                      </span>
                                      {(hasPerm('finance', 'edit') || hasPerm('finance', 'approve') || hasPerm('repairs', 'approve')) && (
                                        <span className="inline-flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setRepairEntryEdit({
                                                repair: r,
                                                kind: 'tenantReceipt',
                                                entryId: t.id,
                                                date: t.date || todayIso(),
                                                amount: String(t.amount),
                                                method: t.method || 'cash',
                                                counterparty: t.receivedBy || '',
                                                note: t.note || '',
                                              })
                                            }
                                            className="text-slate-500 hover:text-slate-900 cursor-pointer"
                                            title="ແກ້ໄຂ"
                                          >
                                            <Edit3 className="w-3 h-3" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleVoidRepairEntry({
                                                repair: r,
                                                kind: 'tenantReceipt',
                                                entryId: t.id,
                                                amount: t.amount || 0,
                                              })
                                            }
                                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                                            title="ຍົກເລີກ"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        </span>
                                      )}
                                    </div>
                                  ))
                                )}
                              </div>
                            </>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num">
                          {grp.isCommon ? (
                            <span className={`font-bold ${grp.ownerRemaining > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                              {grp.ownerRemaining > 0 ? `ຄ້າງຈ່າຍ ${formatKip(grp.ownerRemaining)}` : 'ຈ່າຍຄົບແລ້ວ'}
                            </span>
                          ) : (
                            <div className="space-y-0.5">
                              <p className={`font-bold ${grp.netAdvanceBalance > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                                {grp.netAdvanceBalance > 0 ? `ຄ້າງຊົດເຊີຍ ${formatKip(grp.netAdvanceBalance)}` : 'ຊົດເຊີຍຄົບ (0 ₭)'}
                              </p>
                              {grp.ownerRemaining > 0 && (
                                <p className="text-[10px] text-red-600">ຍັງຄ້າງຈ່າຍຊ່າງ {formatKip(grp.ownerRemaining)}</p>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setPrintDoc({
                                title: `ໃບບັນທຶກການສ້ອມແປງ ${grp.isCommon ? r.room : `ຫ້ອງ ${r.room}`} · ຄັ້ງທີ ${grp.incidentNo}`,
                                subtitle: `${r.equipment} (${formatDateLao(r.reportedAt)})`,
                                kind: 'repair',
                                payload: r as unknown as Record<string, unknown>,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer font-semibold"
                            title="ເບິ່ງ ແລະ ພິມບິນສ້ອມແປງ"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            ເບິ່ງບິນສ້ອມແປງ
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Interactive Income & Expense Breakdown Charts */}
      <FinanceChartsSection
        monthlyTrend={monthlyTrend}
        incomeCategories={summary.incomeSlices}
        expenseCategories={summary.expenseSlices}
        periodLabel={`${formatDateLao(rangeFromDate)} – ${formatDateLao(rangeToDate)}`}
      />

      {/* Search */}
      <div className="bg-white border border-slate-200 rounded-xl p-3">
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ຄົ້ນຫາໝວດໝູ່, ຫ້ອງ, ໝາຍເຫດ..."
            className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
          />
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredTransactions.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">ບໍ່ມີລາຍການບັນທຶກເພີ່ມເຕີມໃນຊ່ວງເດືອນນີ້</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="py-3 px-4">ວັນທີ</th>
                  <th className="py-3 px-4">ປະເພດ</th>
                  <th className="py-3 px-4">ໝວດໝູ່ / ລາຍລະອຽດ</th>
                  <th className="py-3 px-4">ຫ້ອງ</th>
                  <th className="py-3 px-4 text-right">ຈຳນວນເງິນ</th>
                  <th className="py-3 px-4">ສະຖານະ</th>
                  <th className="py-3 px-4 text-right">ຈັດການ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {filteredTransactions.map((tx) => {
                  const scope = classifyTxScope(tx);
                  const scopeMeta = EXPENSE_SCOPE_META[scope];
                  return (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono-num text-slate-700">{formatDateLao(tx.date)}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          tx.type === 'income' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {tx.type === 'income' ? 'ລາຍຮັບ' : 'ລາຍຈ່າຍ'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-semibold text-slate-900">{tx.category}</p>
                        {tx.serviceMonth && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-mono-num font-semibold">
                            ປະຈຳເດືອນ {tx.serviceMonth}
                          </span>
                        )}
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${scopeMeta.badgeClass}`}>
                          {scopeMeta.label}
                        </span>
                      </div>
                      {tx.note && <p className="text-[11px] text-slate-500 mt-0.5">{tx.note}</p>}
                    </td>
                    <td className="py-3 px-4 font-mono-num">{tx.room || '—'}</td>
                    <td
                      className={`py-3 px-4 text-right font-mono-num font-bold ${
                        tx.type === 'income' ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatKip(tx.amount)}
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-[11px] font-semibold text-slate-600">
                        {tx.paymentStatus === 'paid' ? 'ຈ່າຍແລ້ວ' : tx.paymentStatus === 'partial' ? 'ບາງສ່ວນ' : 'ຄ້າງຈ່າຍ'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        {hasPerm('finance', 'edit') && (
                          <button
                            type="button"
                            onClick={() => openModal(tx)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {hasPerm('finance', 'delete') && (
                          <button
                            type="button"
                            onClick={() => handleDelete(tx)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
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

      {/* Transaction Modal */}
      <DraggableModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTx ? 'ແກ້ໄຂລາຍການບັນຊີ' : 'ບັນທຶກລາຍຮັບ / ລາຍຈ່າຍ'}
        maxWidthClass="max-w-md"
        contentClassName="p-6"
      >
            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ກໍລະນີການບັນທຶກບັນຊີ *</label>
                <select
                  value={expenseScope}
                  onChange={(e) => {
                    const nextScope = e.target.value as ExpenseScope;
                    setExpenseScope(nextScope);
                    if (nextScope === 'tenant_reimbursement') {
                      setType('income');
                      if (!category || category === 'ຄ່ານ້ຳ-ໄຟ-ຂີ້ເຫຍື້ອສ່ວນລວມ') {
                        setCategory('ຮັບຊົດເຊີຍຄ່າສ້ອມຈາກຜູ້ເຊົ່າ');
                      }
                    } else if (nextScope === 'owner_utility') {
                      setType('expense');
                      if (!category || category === 'ຮັບຊົດເຊີຍຄ່າສ້ອມຈາກຜູ້ເຊົ່າ') {
                        setCategory('ຄ່ານ້ຳ-ໄຟ-ຂີ້ເຫຍື້ອສ່ວນລວມ');
                      }
                    } else if (nextScope === 'tenant_advance') {
                      setType('expense');
                      if (!category || category === 'ຄ່ານ້ຳ-ໄຟ-ຂີ້ເຫຍື້ອສ່ວນລວມ') {
                        setCategory('ຊື້ອະໄຫຼ່/ຈ້າງຊ່າງສ້ອມແທນຜູ້ເຊົ່າ');
                      }
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="owner_utility">1. ເຈົ້າຂອງຈ່າຍຄ່ານ້ຳ-ໄຟ-ຂີ້ເຫຍື້ອສ່ວນລວມ</option>
                  <option value="owner_operating">1. ລາຍຈ່າຍ/ລາຍຮັບດຳເນີນງານເຈົ້າຂອງ (ເງິນເດືອນ/ທົ່ວໄປ)</option>
                  <option value="tenant_advance">2. ເຈົ້າຂອງຈ່າຍກ່ອນ (ຊື້ເຄື່ອງ/ຈ້າງຊ່າງ/ແທນຜູ້ເຊົ່າ)</option>
                  <option value="tenant_reimbursement">2. ຜູ້ເຊົ່າຈ່າຍຊົດເຊີຍຄ່າສ້ອມ/ຄ່າໃຊ້ຈ່າຍຄືນ</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ປະເພດ</label>
                  <select
                    value={type}
                    onChange={(e) => {
                      const nextType = e.target.value as 'income' | 'expense';
                      setType(nextType);
                      if (nextType === 'income' && (expenseScope === 'owner_utility' || expenseScope === 'tenant_advance')) {
                        setExpenseScope(expenseScope === 'tenant_advance' ? 'tenant_reimbursement' : 'owner_operating');
                      } else if (nextType === 'expense' && expenseScope === 'tenant_reimbursement') {
                        setExpenseScope('tenant_advance');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="expense">ລາຍຈ່າຍ (Expense)</option>
                    <option value="income">ລາຍຮັບ (Income)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ວັນທີຈ່າຍ/ຮັບ</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value);
                      if (!serviceMonthTouched) {
                        setServiceMonth(e.target.value.slice(0, 7));
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ປະຈຳເດືອນ</label>
                  <input
                    type="month"
                    required
                    value={serviceMonth}
                    onChange={(e) => {
                      setServiceMonthTouched(true);
                      setServiceMonth(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
              </div>

              {expenseScope === 'owner_utility' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ເລືອກລາຍການຍ່ອຍ (ໄຟ / ນ້ຳ / ຂີ້ເຫຍື້ອ / ອື່ນໆ)</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {UTILITY_CARDS_META.map((u) => {
                      const active = classifyUtilityKind(category) === u.key;
                      return (
                        <button
                          key={u.key}
                          type="button"
                          onClick={() => setCategory(u.presetCategory)}
                          className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {u.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ໝວດໝູ່ *</label>
                <input
                  required
                  list="tx-cats"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
                <datalist id="tx-cats">
                  <option value="ຄ່າບຳລຸງຮັກສາທົ່ວໄປ" />
                  <option value="ຈ່າຍຄ່ານ້ຳປະປາລວມ" />
                  <option value="ຈ່າຍຄ່າໄຟຟ້າລວມ (EDL)" />
                  <option value="ຄ່າຂີ້ເຫຍື້ອສ່ວນລວມ" />
                  <option value="ຈ່າຍຄ່າບໍລິການອື່ນໆສ່ວນລວມ" />
                  <option value="ຊື້ອະໄຫຼ່/ຈ້າງຊ່າງສ້ອມແທນຜູ້ເຊົ່າ" />
                  <option value="ຮັບຊົດເຊີຍຄ່າສ້ອມຈາກຜູ້ເຊົ່າ" />
                  <option value="ເງິນເດືອນພະນັກງານ" />
                  <option value="ຄ່າອິນເຕີເນັດ" />
                  <option value="ລາຍຮັບອື່ນໆ" />
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຈຳນວນເງິນ (₭) *</label>
                  <FormattedNumberInput
                    min={0}
                    required
                    value={amount}
                    onValueChange={setAmount}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຫ້ອງ (ຖ້າມີ)</label>
                  <select
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="">ສ່ວນລວມ</option>
                    {activeRooms.map((r) => (
                      <option key={r.id} value={r.room}>
                        ຫ້ອງ {r.room}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ສະຖານະການຈ່າຍ</label>
                  <select
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as 'paid' | 'partial' | 'unpaid')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="paid">ຈ່າຍແລ້ວ</option>
                    <option value="partial">ຈ່າຍບາງສ່ວນ</option>
                    <option value="unpaid">ຍັງບໍ່ຈ່າຍ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຊ່ອງທາງ</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="cash">ເງິນສົດ</option>
                    <option value="bank">ໂອນທະນາຄານ</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ໝາຍເຫດ</label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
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
                  ບັນທຶກລາຍການ
                </button>
              </div>
            </form>
      </DraggableModal>

      {/* Edit Approved / Paid Repair Payment Modal */}
      <DraggableModal
        open={Boolean(repairEntryEdit)}
        onClose={() => setRepairEntryEdit(null)}
        title={
          repairEntryEdit?.kind === 'ownerPayment'
            ? `ແກ້ໄຂການອະນຸມັດຈ່າຍຄ່າສ້ອມ (${repairEntryEdit?.repair.room})`
            : `ແກ້ໄຂການຮັບຊົດເຊີຍຄ່າສ້ອມ (${repairEntryEdit?.repair.room})`
        }
        maxWidthClass="max-w-md"
        contentClassName="p-6"
      >
        {repairEntryEdit && (
          <form onSubmit={handleSaveRepairEntryEdit} className="space-y-3">
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-700">
              <p className="font-bold text-slate-900">{repairEntryEdit.repair.equipment}</p>
              <p className="text-[11px] text-slate-500">{repairEntryEdit.repair.issue}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ວັນທີ</label>
                <input
                  type="date"
                  required
                  value={repairEntryEdit.date}
                  onChange={(e) => setRepairEntryEdit({ ...repairEntryEdit, date: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ຊ່ອງທາງ</label>
                <select
                  value={repairEntryEdit.method}
                  onChange={(e) =>
                    setRepairEntryEdit({ ...repairEntryEdit, method: e.target.value as 'cash' | 'bank' })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="cash">ເງິນສົດ</option>
                  <option value="bank">ໂອນທະນາຄານ</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ຈຳນວນເງິນ (₭) *</label>
              <FormattedNumberInput
                min={1}
                required
                value={repairEntryEdit.amount}
                onValueChange={(v) => setRepairEntryEdit({ ...repairEntryEdit, amount: v })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {repairEntryEdit.kind === 'ownerPayment' ? 'ຜູ້ຮັບເງິນ (ຊ່າງ/ຮ້ານ)' : 'ຜູ້ຮັບເງິນຊົດເຊີຍ'}
              </label>
              <input
                type="text"
                value={repairEntryEdit.counterparty}
                onChange={(e) => setRepairEntryEdit({ ...repairEntryEdit, counterparty: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ໝາຍເຫດ</label>
              <textarea
                rows={2}
                value={repairEntryEdit.note}
                onChange={(e) => setRepairEntryEdit({ ...repairEntryEdit, note: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRepairEntryEdit(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                ຍົກເລີກ
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
              >
                ບັນທຶກການແກ້ໄຂ
              </button>
            </div>
          </form>
        )}
      </DraggableModal>
    </div>
  );
}
