import { useMemo, useState } from 'react';
import { formatKip } from '../utils/rentalMath';

export interface MonthlyCashflowPoint {
  month: string;
  income: number;
  expense: number;
}

export interface CategorySlice {
  label: string;
  amount: number;
  color: string;
}

interface FinanceChartsSectionProps {
  monthlyTrend: MonthlyCashflowPoint[];
  incomeCategories: CategorySlice[];
  expenseCategories: CategorySlice[];
  periodLabel: string;
}

function formatCompactKip(val: number): string {
  if (val >= 1_000_000) {
    const m = val / 1_000_000;
    return `${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (val >= 1_000) {
    return `${Math.round(val / 1_000)}K`;
  }
  return String(Math.round(val));
}

function DonutBreakdownCard({
  title,
  subtitle,
  total,
  slices,
  emptyText,
  accentClass,
}: {
  title: string;
  subtitle: string;
  total: number;
  slices: CategorySlice[];
  emptyText: string;
  accentClass: string;
}) {
  const nonZero = useMemo(
    () => slices.filter((s) => s.amount > 0).sort((a, b) => b.amount - a.amount),
    [slices],
  );

  const radius = 50;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    let offset = 0;
    return nonZero.map((s) => {
      const ratio = total > 0 ? s.amount / total : 0;
      const dash = ratio * circumference;
      const item = { ...s, ratio, dash, offset };
      offset += dash;
      return item;
    });
  }, [nonZero, total, circumference]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
      <div>
        <div className="flex items-start justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
          </div>
          <span className={`text-sm font-extrabold font-mono-num shrink-0 ${accentClass}`}>
            {formatKip(total)}
          </span>
        </div>

        {nonZero.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
            {emptyText}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 items-center">
            <div className="sm:col-span-2 flex items-center justify-center">
              <div className="relative w-36 h-36">
                <svg viewBox="0 0 130 130" className="w-full h-full -rotate-90">
                  <circle
                    cx="65"
                    cy="65"
                    r={radius}
                    fill="transparent"
                    stroke="#f1f5f9"
                    strokeWidth="16"
                  />
                  {segments.map((seg) => (
                    <circle
                      key={seg.label}
                      cx="65"
                      cy="65"
                      r={radius}
                      fill="transparent"
                      stroke={seg.color}
                      strokeWidth="16"
                      strokeDasharray={`${seg.dash} ${circumference}`}
                      strokeDashoffset={-seg.offset}
                    >
                      <title>
                        {seg.label}: {formatKip(seg.amount)} ({Math.round(seg.ratio * 100)}%)
                      </title>
                    </circle>
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
                  <span className="text-[10px] text-slate-500 font-medium">ລວມທັງໝົດ</span>
                  <span className="text-xs font-extrabold text-slate-900 font-mono-num">
                    {formatCompactKip(total)} ₭
                  </span>
                </div>
              </div>
            </div>

            <div className="sm:col-span-3 space-y-2.5">
              {segments.map((seg) => {
                const pct = Math.round(seg.ratio * 100);
                return (
                  <div key={seg.label} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 min-w-0 text-slate-700 font-medium">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: seg.color }}
                        />
                        <span className="truncate">{seg.label}</span>
                      </span>
                      <span className="font-mono-num font-bold text-slate-900 shrink-0">
                        {formatKip(seg.amount)}{' '}
                        <span className="text-[11px] font-normal text-slate-500">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${Math.max(2, pct)}%`, backgroundColor: seg.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function FinanceChartsSection({
  monthlyTrend,
  incomeCategories,
  expenseCategories,
  periodLabel,
}: FinanceChartsSectionProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const totalIncome = useMemo(
    () => incomeCategories.reduce((sum, s) => sum + s.amount, 0),
    [incomeCategories],
  );
  const totalExpense = useMemo(
    () => expenseCategories.reduce((sum, s) => sum + s.amount, 0),
    [expenseCategories],
  );

  const maxTrendVal = useMemo(
    () => Math.max(100_000, ...monthlyTrend.flatMap((p) => [p.income, p.expense])),
    [monthlyTrend],
  );

  const activeIdx =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < monthlyTrend.length
      ? hoveredIdx
      : monthlyTrend.length - 1;
  const activePoint = monthlyTrend[activeIdx];

  // SVG chart coordinates for trend chart
  const chartW = 640;
  const chartH = 220;
  const padL = 52;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const groupW = monthlyTrend.length > 0 ? plotW / monthlyTrend.length : plotW;
  const barW = Math.min(26, Math.max(12, groupW * 0.28));

  const yTicks = [0, 0.25, 0.5, 0.75, 1];

  const netLinePoints = monthlyTrend
    .map((p, i) => {
      const cx = padL + groupW * i + groupW / 2;
      const netVal = Math.max(0, p.income - p.expense);
      const cy = padT + plotH - (netVal / maxTrendVal) * plotH;
      return `${cx},${cy}`;
    })
    .join(' ');

  return (
    <div className="space-y-5">
      {/* 1. Monthly Cashflow Grouped Bar + Net Line Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              ກລາບປຽບທຽບລາຍຮັບ – ລາຍຈ່າຍ 6 ເດືອນຫຼ້າສຸດ
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ຊີ້ໃສ່ແຕ່ລະເດືອນເພື່ອເບິ່ງຕົວເລກລາຍຮັບ, ລາຍຈ່າຍ ແລະ ກຳໄລສຸດທິ
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-2.5 h-2.5 rounded-sm bg-teal-600" /> ລາຍຮັບ
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> ລາຍຈ່າຍ
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-3 h-0.5 bg-slate-900" /> ກຳໄລສຸດທິ
            </span>
          </div>
        </div>

        {activePoint && (
          <div className="mb-3 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
            <span className="font-bold text-slate-900">ເດືອນ {activePoint.month}</span>
            <div className="flex flex-wrap items-center gap-4">
              <span className="text-teal-700 font-semibold">
                ລາຍຮັບ: {formatKip(activePoint.income)}
              </span>
              <span className="text-rose-600 font-semibold">
                ລາຍຈ່າຍ: {formatKip(activePoint.expense)}
              </span>
              <span
                className={`font-bold ${
                  activePoint.income - activePoint.expense >= 0 ? 'text-slate-900' : 'text-rose-700'
                }`}
              >
                ສຸດທິ: {formatKip(activePoint.income - activePoint.expense)}
              </span>
            </div>
          </div>
        )}

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="w-full min-w-[460px] h-56 select-none"
          >
            {/* Horizontal grid lines + Y labels */}
            {yTicks.map((t) => {
              const val = maxTrendVal * t;
              const y = padT + plotH - t * plotH;
              return (
                <g key={t}>
                  <line
                    x1={padL}
                    x2={chartW - padR}
                    y1={y}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeDasharray={t === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={padL - 8}
                    y={y + 3}
                    textAnchor="end"
                    fontSize="10"
                    fill="#64748b"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatCompactKip(val)}
                  </text>
                </g>
              );
            })}

            {/* Bars per month */}
            {monthlyTrend.map((p, i) => {
              const gx = padL + groupW * i;
              const centerX = gx + groupW / 2;
              const incH = Math.max(p.income > 0 ? 4 : 0, (p.income / maxTrendVal) * plotH);
              const expH = Math.max(p.expense > 0 ? 4 : 0, (p.expense / maxTrendVal) * plotH);
              const isHighlighted = activeIdx === i;

              return (
                <g
                  key={p.month}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onClick={() => setHoveredIdx(i)}
                  className="cursor-pointer"
                >
                  <rect
                    x={gx + 2}
                    y={padT}
                    width={groupW - 4}
                    height={plotH}
                    rx={6}
                    fill={isHighlighted ? '#f1f5f9' : 'transparent'}
                  />
                  <rect
                    x={centerX - barW - 2}
                    y={padT + plotH - incH}
                    width={barW}
                    height={incH}
                    rx={3}
                    fill="#0d9488"
                  >
                    <title>
                      {p.month} · ລາຍຮັບ: {formatKip(p.income)}
                    </title>
                  </rect>
                  <rect
                    x={centerX + 2}
                    y={padT + plotH - expH}
                    width={barW}
                    height={expH}
                    rx={3}
                    fill="#f43f5e"
                  >
                    <title>
                      {p.month} · ລາຍຈ່າຍ: {formatKip(p.expense)}
                    </title>
                  </rect>
                  <text
                    x={centerX}
                    y={chartH - 8}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight={isHighlighted ? '700' : '500'}
                    fill={isHighlighted ? '#0f172a' : '#64748b'}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {p.month}
                  </text>
                </g>
              );
            })}

            {/* Net Trend Line */}
            {monthlyTrend.length > 1 && (
              <polyline
                fill="none"
                stroke="#0f172a"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={netLinePoints}
                pointerEvents="none"
              />
            )}
            {monthlyTrend.map((p, i) => {
              const cx = padL + groupW * i + groupW / 2;
              const netVal = Math.max(0, p.income - p.expense);
              const cy = padT + plotH - (netVal / maxTrendVal) * plotH;
              return (
                <circle
                  key={`dot_${p.month}`}
                  cx={cx}
                  cy={cy}
                  r={activeIdx === i ? 4.5 : 3}
                  fill="#0f172a"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                  pointerEvents="none"
                />
              );
            })}
          </svg>
        </div>
      </div>

      {/* 2. Income Breakdown & Expense Breakdown Donut Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <DonutBreakdownCard
          title="ສັດສ່ວນລາຍຮັບແຕ່ລະປະເພດ"
          subtitle={`ຊ່ວງເດືອນ ${periodLabel}`}
          total={totalIncome}
          slices={incomeCategories}
          emptyText="ຍັງບໍ່ມີຂໍ້ມູນລາຍຮັບໃນຊ່ວງເດືອນນີ້"
          accentClass="text-emerald-700"
        />
        <DonutBreakdownCard
          title="ສັດສ່ວນລາຍຈ່າຍແຕ່ລະປະເພດ"
          subtitle={`ຊ່ວງເດືອນ ${periodLabel}`}
          total={totalExpense}
          slices={expenseCategories}
          emptyText="ຍັງບໍ່ມີຂໍ້ມູນລາຍຈ່າຍໃນຊ່ວງເດືອນນີ້"
          accentClass="text-rose-600"
        />
      </div>
    </div>
  );
}
