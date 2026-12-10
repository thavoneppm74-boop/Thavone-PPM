import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Building2,
  Database,
  FileText,
  Home,
  Phone,
  Receipt,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import { useRental } from '../context/RentalContext';
import {
  classifyTenantTenure,
  findRoomContract,
  formatDateLao,
  formatKip,
  formatPhoneLao,
  getContractPaymentStatusInfo,
  getContractRoundProgress,
  monthEndDate,
  monthNow,
  normalizeRoomKey,
  resolveContractPricing,
  todayIso,
} from '../utils/rentalMath';
import { FinanceChartsSection, type CategorySlice } from './FinanceCharts';

const INCOME_COLORS = ['#0d9488', '#0284c7', '#2563eb', '#10b981', '#f59e0b', '#6366f1'];
const EXPENSE_COLORS = ['#e11d48', '#f97316', '#f59e0b', '#64748b', '#8b5cf6', '#0ea5e9'];

export function DashboardView() {
  const {
    rooms,
    tenants,
    equipment,
    contracts,
    bills,
    repairs,
    transactions,
    systemAlerts,
    rangeFromDate,
    rangeToDate,
    rangeFromMonth,
    rangeToMonth,
    setDateRange,
    setActiveView,
    openNotificationComposer,
    seedSampleData,
    hasPerm,
  } = useRental();

  const today = todayIso();
  const activeRooms = useMemo(() => rooms.filter((r) => !r.deleted), [rooms]);

  const tenantMap = useMemo(() => {
    const m = new Map<string, (typeof tenants)[number]>();
    tenants.filter((t) => !t.deleted).forEach((t) => m.set(t.id, t));
    return m;
  }, [tenants]);

  const activeContracts = useMemo(() => {
    const byRoom = new Map<string, (typeof contracts)[number]>();
    for (const r of activeRooms) {
      const c = findRoomContract(contracts, r.room, today);
      if (c) byRoom.set(normalizeRoomKey(r.room), c);
    }
    return Array.from(byRoom.values());
  }, [activeRooms, contracts, today]);

  const occupiedRoomKeys = useMemo(
    () => new Set(activeContracts.map((c) => normalizeRoomKey(c.room))),
    [activeContracts],
  );
  const occupiedCount = activeRooms.filter((r) => occupiedRoomKeys.has(normalizeRoomKey(r.room))).length;
  const vacantCount = Math.max(0, activeRooms.length - occupiedCount);

  const openRepairs = useMemo(
    () => repairs.filter((r) => !r.deleted && r.status !== 'completed'),
    [repairs],
  );

  const rangeMetrics = useMemo(() => {
    const inDateRange = (raw?: string) => {
      const s = String(raw || '').trim();
      if (!s) return false;
      const d = s.length === 7 ? `${s}-01` : s.slice(0, 10);
      return d >= rangeFromDate && d <= rangeToDate;
    };

    let billedTotal = 0;
    let collectedBills = 0;
    let unpaidBalance = 0;

    let incRent = 0;
    let incWater = 0;
    let incElec = 0;
    let incGarbage = 0;
    let incOther = 0;

    for (const b of bills) {
      if (b.deleted) continue;
      if (b.billStatus === 'issued' && b.balance > 0) {
        unpaidBalance += b.balance;
      }
      const bDate = b.periodFrom || b.month || '';
      if (inDateRange(bDate)) {
        billedTotal += b.totalDue || 0;
        collectedBills += b.totalPaid || 0;
      }

      const receipts = (b.paymentReceipts || []).filter((r) => !r.voided);
      if (receipts.length > 0) {
        for (const r of receipts) {
          if (inDateRange(r.date)) {
            const a = r.allocations || {};
            incRent += a.rent || 0;
            incWater += (a.water || 0) + (a.waterExtra || 0);
            incElec += (a.electricity || 0) + (a.electricityExtra || 0);
            incGarbage += a.garbage || 0;
            incOther += a.other || 0;
          }
        }
      } else if (b.totalPaid > 0 && inDateRange(bDate)) {
        incRent += b.rentPaid || 0;
        incWater += b.waterPaid || 0;
        incElec += b.electricityPaid || 0;
        incGarbage += b.garbagePaid || 0;
        incOther += b.otherPaid || 0;
      }
    }

    const extraIncomeByCat = new Map<string, number>();
    const expenseByCat = new Map<string, number>();
    let extraIncome = 0;
    let totalExpenses = 0;

    for (const tx of transactions) {
      if (tx.deleted || tx.voidedAt) continue;
      const tDate = tx.paymentDate || tx.date || tx.serviceMonth || '';
      if (inDateRange(tDate) && tx.paymentStatus !== 'unpaid') {
        const amt = tx.amount || 0;
        const cat = (tx.category || 'ອື່ນໆ').trim() || 'ອື່ນໆ';
        if (tx.type === 'income') {
          extraIncome += amt;
          extraIncomeByCat.set(cat, (extraIncomeByCat.get(cat) || 0) + amt);
        } else {
          totalExpenses += amt;
          expenseByCat.set(cat, (expenseByCat.get(cat) || 0) + amt);
        }
      }
    }

    let repairExp = 0;
    let repairInc = 0;
    for (const rep of repairs) {
      if (rep.deleted) continue;
      for (const p of rep.ownerPayments || []) {
        if (p.voided) continue;
        if (inDateRange(p.date)) {
          totalExpenses += p.amount || 0;
          repairExp += p.amount || 0;
        }
      }
      for (const r of rep.tenantReceipts || []) {
        if (r.voided) continue;
        if (inDateRange(r.date)) {
          extraIncome += r.amount || 0;
          repairInc += r.amount || 0;
        }
      }
    }
    if (repairExp > 0) {
      expenseByCat.set('ຄ່າສ້ອມແປງອຸປະກອນ', (expenseByCat.get('ຄ່າສ້ອມແປງອຸປະກອນ') || 0) + repairExp);
    }

    const receiptBillIncome = incRent + incWater + incElec + incGarbage + incOther;
    const totalIncome = Math.max(collectedBills, receiptBillIncome) + extraIncome;

    const incomeSlices: CategorySlice[] = [
      { label: 'ຄ່າເຊົ່າຫ້ອງ', amount: incRent, color: INCOME_COLORS[0] },
      { label: 'ຄ່າໄຟຟ້າ', amount: incElec, color: INCOME_COLORS[1] },
      { label: 'ຄ່ານ້ຳປະປາ', amount: incWater, color: INCOME_COLORS[2] },
      { label: 'ຄ່າຂີ້ເຫຍື້ອ', amount: incGarbage, color: INCOME_COLORS[3] },
      { label: 'ຊົດເຊີຍສ້ອມ & ຄ່າອື່ນໆ', amount: incOther + repairInc, color: INCOME_COLORS[4] },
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
      billedTotal,
      totalIncome,
      totalExpenses,
      netProfit: totalIncome - totalExpenses,
      unpaidBalance,
      incomeSlices,
      expenseSlices,
    };
  }, [bills, transactions, repairs, rangeFromDate, rangeToDate]);

  // 6-month trend bars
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
        const receipts = (b.paymentReceipts || []).filter((r) => !r.voided);
        if (receipts.length > 0) {
          for (const r of receipts) {
            if ((r.date || '').slice(0, 7) === m) income += r.amount || 0;
          }
        } else if ((b.periodFrom || b.month || '').slice(0, 7) === m) {
          income += b.totalPaid || 0;
        }
      }
      for (const tx of transactions) {
        if (tx.deleted || tx.voidedAt) continue;
        if ((tx.paymentDate || tx.date || '').slice(0, 7) === m && tx.paymentStatus !== 'unpaid') {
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
  }, [bills, transactions, repairs, rangeToMonth]);

  if (activeRooms.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center max-w-2xl mx-auto my-8">
        <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center mx-auto mb-4">
          <Building2 className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">ຍິນດີຕ້ອນຮັບສູ່ລະບົບບໍລິຫານຫ້ອງເຊົ່າໃໝ່</h2>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          ຖານຂໍ້ມູນໃໝ່ນີ້ແຍກອອກຈາກ Google Sheets ເກົ່າຢ່າງສົມບູນ. ທ່ານສາມາດເລີ່ມເພີ່ມຫ້ອງເອງ, ນຳເຂົ້າໄຟລ໌ JSON ສຳຮອງຈາກລະບົບເກົ່າ, ຫຼື ໂຫຼດຂໍ້ມູນຕົວຢ່າງເພື່ອທົດລອງໃຊ້ງານໄດ້ທັນທີ.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {hasPerm('settings', 'edit') && (
            <button
              type="button"
              onClick={seedSampleData}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 cursor-pointer"
            >
              <Database className="w-4 h-4" />
              ໂຫຼດຂໍ້ມູນຕົວຢ່າງ (6 ຫ້ອງ)
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveView('rooms')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            ໄປໜ້າຈັດການຫ້ອງ
          </button>
          <button
            type="button"
            onClick={() => setActiveView('settings')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
          >
            ນຳເຂົ້າຂໍ້ມູນ JSON ເກົ່າ
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">ພາບລວມ &amp; ລາຍງານ</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            ສະຫຼຸບຂໍ້ມູນຊ່ວງວັນທີ{' '}
            <span className="font-mono-num">{formatDateLao(rangeFromDate)}</span> –{' '}
            <span className="font-mono-num">{formatDateLao(rangeToDate)}</span>
          </p>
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
          {hasPerm('notifications', 'create') && (
            <button
              type="button"
              onClick={() => openNotificationComposer({})}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              ສົ່ງແຈ້ງເຕືອນຫາຫ້ອງ
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ອັດຕາການເຂົ້າພັກ</span>
            <Home className="w-4 h-4 text-teal-700" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 font-mono-num">
            {occupiedCount} / {activeRooms.length} ຫ້ອງ
          </p>
          <p className="mt-1 text-xs text-slate-500">
            ຫ້ອງວ່າງ <span className="font-semibold text-emerald-700 font-mono-num">{vacantCount}</span> ຫ້ອງ
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ລາຍຮັບເກັບໄດ້ຕົວຈິງ</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700 font-mono-num">
            {formatKip(rangeMetrics.totalIncome)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono-num">
            ລາຍຈ່າຍ: {formatKip(rangeMetrics.totalExpenses)} · ສຸດທິ {formatKip(rangeMetrics.netProfit)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ຍອດບິນຄ້າງຊຳລະທັງໝົດ</span>
            <Receipt className="w-4 h-4 text-red-600" />
          </div>
          <p
            className={`mt-2 text-2xl font-extrabold font-mono-num ${
              rangeMetrics.unpaidBalance > 0 ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {formatKip(rangeMetrics.unpaidBalance)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            ບິນອອກແລ້ວທັງໝົດ:{' '}
            <span className="font-mono-num">
              {bills.filter((b) => !b.deleted && b.billStatus === 'issued' && b.balance > 0).length}
            </span>{' '}
            ໃບ
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ສ້ອມແປງ & ແຈ້ງເຕືອນ</span>
            <Wrench className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 font-mono-num">
            {systemAlerts.length} ແຈ້ງເຕືອນ
          </p>
          <p className="mt-1 text-xs text-slate-500">
            ລາຍການສ້ອມແປງຄ້າງ: <span className="font-semibold text-amber-700 font-mono-num">{openRepairs.length}</span>
          </p>
        </div>
      </div>

      {/* Room Matrix + Live System Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900">ສະຖານະຫ້ອງເຊົ່າທັງໝົດ</h2>
            <button
              type="button"
              onClick={() => setActiveView('rooms')}
              className="text-xs font-semibold text-teal-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              ຈັດການຫ້ອງ <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {activeRooms.map((r) => {
              const rKey = normalizeRoomKey(r.room);
              const contract = activeContracts.find((c) => normalizeRoomKey(c.room) === rKey);
              const latestRoomContract = contracts
                .filter((c) => !c.deleted && normalizeRoomKey(c.room) === rKey)
                .sort(
                  (a, b) =>
                    String(b.moveIn || '').localeCompare(String(a.moveIn || '')) ||
                    (b.roundNo || 0) - (a.roundNo || 0),
                )[0];
              const displayContract = contract || latestRoomContract;
              const tenant = displayContract ? tenantMap.get(displayContract.tenantId) : undefined;
              const phoneDisplay = formatPhoneLao(contract?.phone || tenant?.phone || '');
              const roomBalance = bills
                .filter((b) => !b.deleted && normalizeRoomKey(b.room) === rKey && b.billStatus === 'issued')
                .reduce((acc, b) => acc + (b.balance || 0), 0);
              const pricing = displayContract ? resolveContractPricing(displayContract, 0) : null;
              const payInfo = getContractPaymentStatusInfo(displayContract, roomBalance);
              const roundProg = displayContract ? getContractRoundProgress(displayContract, today) : null;
              const tenure = displayContract
                ? classifyTenantTenure({
                    tenant,
                    allContracts: contracts,
                    focusContract: displayContract,
                    bills,
                    today,
                  })
                : null;

              // Build itemized problem list (numbered 1, 2...)
              const roomEqProblems = equipment.filter(
                (e) =>
                  !e.deleted &&
                  (e.roomId === r.id || normalizeRoomKey(e.room) === rKey) &&
                  e.status === 'problem',
              );
              const roomOpenRepairs = openRepairs.filter((rep) => normalizeRoomKey(rep.room) === rKey);
              const problemLabels: string[] = [];
              const seenLabels = new Set<string>();
              for (const rep of roomOpenRepairs) {
                const label = rep.equipment || 'ອຸປະກອນອື່ນ';
                const key = label.toLowerCase();
                if (!seenLabels.has(key)) {
                  seenLabels.add(key);
                  problemLabels.push(label);
                }
              }
              for (const eq of roomEqProblems) {
                const label = eq.notes ? `${eq.equipment} (${eq.notes})` : eq.equipment;
                const key = eq.equipment.toLowerCase();
                if (!seenLabels.has(key)) {
                  seenLabels.add(key);
                  problemLabels.push(label);
                }
              }

              return (
                <div
                  key={r.id}
                  className={`border rounded-xl p-3 flex flex-col justify-between transition-colors ${
                    contract
                      ? 'border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50/80'
                      : 'border-sky-200 bg-sky-50/45 hover:bg-sky-50/80'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-sm font-extrabold text-slate-900">ຫ້ອງ {r.room}</span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                          contract ? 'bg-emerald-700 text-white' : 'bg-sky-700 text-white'
                        }`}
                      >
                        {contract ? 'ມີຜູ້ເຊົ່າ' : 'ຫ້ອງວ່າງ'}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-800 mt-1 truncate">
                      {contract
                        ? contract.tenantName
                        : latestRoomContract
                          ? `ສັນຍາລ່າສຸດ: ${latestRoomContract.tenantName}`
                          : r.roomType || 'Standard'}
                    </p>
                    {contract && (
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-600 font-mono-num">
                        <Phone className="w-3 h-3 text-teal-700 shrink-0" />
                        {phoneDisplay ? (
                          <a href={`tel:${phoneDisplay.replace(/\s+/g, '')}`} className="hover:text-teal-700 hover:underline truncate">
                            {phoneDisplay}
                          </a>
                        ) : (
                          <span className="text-slate-400">ບໍ່ມີເບີໂທ</span>
                        )}
                      </div>
                    )}

                    {tenure && tenure.kind !== 'none' && (
                      <div className="mt-1.5">
                        <span
                          className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded border ${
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
                      <div className="mt-2 rounded-lg bg-white/80 border border-slate-200/80 px-2.5 py-1.5 text-[11px] space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-slate-500">ສຸດທິ/ຮອບ:</span>
                          <span className="font-mono-num font-bold text-slate-900">
                            {formatKip(pricing.netRent)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-slate-500">ລວມສັນຍາ:</span>
                          <span className="font-mono-num font-semibold text-teal-800">
                            {formatKip(
                              Number(displayContract.totalContractRent || 0) > 0
                                ? Number(displayContract.totalContractRent)
                                : pricing.netRent * roundProg.totalRounds,
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-slate-500">ຊຳລະຄ່າເຊົ່າ:</span>
                          <span
                            className={`font-bold px-1.5 py-0.5 rounded text-[10px] ${
                              payInfo.advance
                                ? 'bg-sky-100 text-sky-800'
                                : payInfo.paid
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {payInfo.label}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[10px] text-slate-600 pt-0.5 border-t border-slate-100">
                          <span className="font-mono-num">
                            {formatDateLao(displayContract.moveIn)} – {formatDateLao(displayContract.moveOut)}
                          </span>
                          <span className="font-mono-num font-semibold text-slate-700 shrink-0">
                            ຮອບ {roundProg.currentRound}/{roundProg.totalRounds}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-2 text-[11px] text-slate-400">ຍັງບໍ່ມີສັນຍາ</p>
                    )}

                    {problemLabels.length > 0 && (
                      <div className="mt-2 rounded-lg bg-amber-50/90 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-900 space-y-0.5">
                        <p className="font-bold flex items-center gap-1 text-amber-800">
                          <Wrench className="w-3 h-3 shrink-0" />
                          ມີບັນຫາ {problemLabels.length} ຈຸດ:
                        </p>
                        {problemLabels.map((lbl, idx) => (
                          <p key={lbl} className="truncate pl-1">
                            {idx + 1}. {lbl}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px] font-mono-num">
                    <span className={roomBalance > 0 ? 'text-red-600 font-bold' : 'text-slate-500'}>
                      {roomBalance > 0
                        ? `ຄ້າງບິນ ${formatKip(roomBalance)}`
                        : contract && roundProg
                          ? roundProg.daysLeft >= 0
                            ? `ເຫຼືອ ${roundProg.daysLeft} ວັນ`
                            : `ກາຍກຳນົດ ${Math.abs(roundProg.daysLeft)} ວັນ`
                          : 'ພ້ອມເຊົ່າ'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live System Alerts */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              ແຈ້ງເຕືອນດ່ວນ ({systemAlerts.length})
            </h2>
            <button
              type="button"
              onClick={() => setActiveView('notifications')}
              className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
            >
              ທັງໝົດ
            </button>
          </div>

          <div className="space-y-2.5 flex-1 overflow-y-auto max-h-96">
            {systemAlerts.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">ທຸກຫ້ອງຢູ່ໃນສະຖານະປົກກະຕິ</div>
            ) : (
              systemAlerts.slice(0, 6).map((al) => {
                const roomContract = activeContracts.find(
                  (c) => normalizeRoomKey(c.room) === normalizeRoomKey(al.room),
                );
                const alertPhone = formatPhoneLao(al.tenantPhone || roomContract?.phone || '');
                return (
                  <div key={al.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50/50">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900">{al.title}</p>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                          al.priority === 'urgent'
                            ? 'bg-red-100 text-red-700'
                            : al.priority === 'warning'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {al.priority === 'urgent' ? 'ດ່ວນ' : al.priority === 'warning' ? 'ເຕືອນ' : 'ແຈ້ງ'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1">{al.description}</p>
                    {alertPhone && (
                      <p className="text-[11px] text-slate-600 mt-1 inline-flex items-center gap-1 font-mono-num">
                        <Phone className="w-3 h-3 text-teal-700" />
                        <a href={`tel:${alertPhone.replace(/\s+/g, '')}`} className="hover:text-teal-700 hover:underline">
                          {alertPhone}
                        </a>
                      </p>
                    )}
                    {hasPerm('notifications', 'create') && (
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            openNotificationComposer({
                              rooms: [al.room],
                              category: al.category,
                              priority: al.priority,
                              title: al.title,
                              message: al.suggestedMessage,
                              relatedEntityType: al.relatedEntityType,
                              relatedEntityId: al.relatedEntityId,
                            })
                          }
                          className="mt-2 text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                        >
                          ສົ່ງແຈ້ງເຕືອນຫາຫ້ອງ {al.room} →
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Rich Cashflow Trend + Income/Expense Category Breakdown Charts */}
      <FinanceChartsSection
        monthlyTrend={monthlyTrend}
        incomeCategories={rangeMetrics.incomeSlices}
        expenseCategories={rangeMetrics.expenseSlices}
        periodLabel={`${formatDateLao(rangeFromDate)} – ${formatDateLao(rangeToDate)}`}
      />

      {/* Quick Shortcuts */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setActiveView('contracts')}
          className="bg-white border border-slate-200 rounded-xl p-4 text-left hover:border-teal-600 transition-colors flex items-center justify-between cursor-pointer"
        >
          <div>
            <p className="text-xs font-bold text-slate-900">ສັນຍາເຊົ່າທັງໝົດ</p>
            <p className="text-xs text-slate-500 mt-0.5 font-mono-num">
              ກຳລັງເຊົ່າ {activeContracts.length} ສະບັບ
            </p>
          </div>
          <FileText className="w-5 h-5 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => setActiveView('repairs')}
          className="bg-white border border-slate-200 rounded-xl p-4 text-left hover:border-teal-600 transition-colors flex items-center justify-between cursor-pointer"
        >
          <div>
            <p className="text-xs font-bold text-slate-900">ຕິດຕາມການສ້ອມແປງ</p>
            <p className="text-xs text-slate-500 mt-0.5 font-mono-num">
              ລໍຖ້າ / ກຳລັງສ້ອມ {openRepairs.length} ລາຍການ
            </p>
          </div>
          <Wrench className="w-5 h-5 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => setActiveView('finance')}
          className="bg-white border border-slate-200 rounded-xl p-4 text-left hover:border-teal-600 transition-colors flex items-center justify-between cursor-pointer"
        >
          <div>
            <p className="text-xs font-bold text-slate-900">ລາຍງານບັນຊີ & ກຳໄລ</p>
            <p className="text-xs text-slate-500 mt-0.5">ກວດສອບກະແສເງິນສົດ ແລະ ການຈັດສັນເດືອນ</p>
          </div>
          <TrendingUp className="w-5 h-5 text-slate-400" />
        </button>
      </div>
    </div>
  );
}
