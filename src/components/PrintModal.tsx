import { Printer } from 'lucide-react';
import { useRental } from '../context/RentalContext';
import type {
  BillRecord,
  ContractRecord,
  EquipmentRecord,
  RepairRecord,
  RoomNotificationRecord,
  RoomRecord,
  TariffSettings,
} from '../types/rental';
import { computeBillTotals, formatDateLao, formatKip, formatNum, formatPhoneLao, getEffectiveRoomRent } from '../utils/rentalMath';
import { DraggableModal } from './DraggableModal';

export function PrintModal() {
  const { printDoc, setPrintDoc, hotelProfile } = useRental();
  if (!printDoc) return null;
  const brandTitle = (hotelProfile.brandName || 'Rooms Rental Manage').trim() || 'Rooms Rental Manage';
  const brandLogo = (hotelProfile.logoUrl || '').trim();

  const handlePrint = () => {
    window.print();
  };

  return (
    <DraggableModal
      open={Boolean(printDoc)}
      onClose={() => setPrintDoc(null)}
      maxWidthClass="max-w-3xl"
      zIndexClass="z-[75]"
      backdropClassName="print:static print:bg-white print:p-0 print:overflow-visible"
      cardClassName="print-only-container print:!transform-none print:max-h-none print:overflow-visible print:border-0 print:shadow-none"
      contentClassName="p-8 print:p-0 text-slate-900"
      title={printDoc.title}
      subtitle={printDoc.subtitle}
      headerActions={
        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 cursor-pointer no-print"
        >
          <Printer className="w-4 h-4" />
          ພິມເອກະສານ (A4)
        </button>
      }
    >
      <div className="mb-4 pb-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex items-center gap-3">
          {brandLogo && (
            <img
              src={brandLogo}
              alt={brandTitle}
              className="w-10 h-10 rounded-lg border border-slate-200 object-cover shrink-0"
            />
          )}
          <div>
            <p className="text-sm font-extrabold text-slate-900">
              {brandTitle}{' '}
              {hotelProfile.hotelName && hotelProfile.hotelName !== brandTitle && (
                <span className="font-semibold text-teal-800">· {hotelProfile.hotelName}</span>
              )}
            </p>
            {hotelProfile.location && <p>{hotelProfile.location}</p>}
          </div>
        </div>
        <div className="text-right font-mono-num">
          {hotelProfile.phones && <p>ໂທ: {hotelProfile.phones}</p>}
          {hotelProfile.email && <p>{hotelProfile.email}</p>}
        </div>
      </div>
      {printDoc.kind === 'invoice' && <PrintableBill bill={printDoc.payload as unknown as BillRecord} />}
      {printDoc.kind === 'contract' && <PrintableContract contract={printDoc.payload as unknown as ContractRecord} />}
      {printDoc.kind === 'repair' && <PrintableRepair repair={printDoc.payload as unknown as RepairRecord} />}
      {printDoc.kind === 'notice' && (
        <PrintableNotice notice={printDoc.payload as unknown as RoomNotificationRecord} brandTitle={brandTitle} />
      )}
      {printDoc.kind === 'room' && <PrintableRoom payload={printDoc.payload} />}
      {printDoc.kind === 'owner_expenses' && <PrintableOwnerExpenses payload={printDoc.payload} />}
    </DraggableModal>
  );
}

function PrintableBill({ bill }: { bill: BillRecord }) {
  const t = computeBillTotals(bill);
  return (
    <div className="space-y-5 text-sm">
      <div className="flex items-start justify-between border-b border-slate-300 pb-4">
        <div>
          <h2 className="text-xl font-extrabold">ໃບແຈ້ງຄ່າເຊົ່າ / ໃບຮັບເງິນ</h2>
          <p className="text-xs text-slate-600 mt-1">ເລກບິນ: {bill.id}</p>
        </div>
        <div className="text-right">
          <p className="font-bold text-base">ຫ້ອງ {bill.room}</p>
          <p className="text-xs text-slate-600">
            ຮອບບິນ: {formatDateLao(bill.periodFrom)} – {formatDateLao(bill.periodTo)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-3.5 rounded-lg border border-slate-200">
        <div>
          <span className="text-slate-500">ຜູ້ເຊົ່າ:</span>{' '}
          <span className="font-bold text-slate-900">{bill.tenantName || '—'}</span>
        </div>
        <div className="text-right">
          <span className="text-slate-500">ສະຖານະບິນ:</span>{' '}
          <span className="font-bold">
            {bill.billStatus === 'closed' ? 'ປິດບິນແລ້ວ (ຈ່າຍຄົບ)' : bill.billStatus === 'issued' ? 'ອອກບິນແລ້ວ' : 'ສະບັບຮ່າງ'}
          </span>
        </div>
      </div>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b-2 border-slate-300 text-left text-xs text-slate-600">
            <th className="py-2">ລາຍການ</th>
            <th className="py-2">ລາຍລະອຽດ / ມິເຕີ</th>
            <th className="py-2 text-right">ຈຳນວນຕ້ອງຈ່າຍ</th>
            <th className="py-2 text-right">ຈ່າຍແລ້ວ</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 tabular-nums">
          <tr>
            <td className="py-2.5 font-medium">ຄ່າເຊົ່າຫ້ອງ</td>
            <td className="py-2.5 text-xs text-slate-600">
              {bill.rentExcluded
                ? bill.rentExclusionReason || 'ຈ່າຍລ່ວງໜ້າຕາມສັນຍາ'
                : bill.discountAmount
                  ? `ຫຼຸດ ${formatKip(bill.discountAmount)}`
                  : 'ຄ່າເຊົ່າຕາມສັນຍາ'}
            </td>
            <td className="py-2.5 text-right">{formatKip(t.rentDue)}</td>
            <td className="py-2.5 text-right">{formatKip(t.rentPaid)}</td>
          </tr>
          <tr>
            <td className="py-2.5 font-medium">ຄ່ານ້ຳປະປາ</td>
            <td className="py-2.5 text-xs text-slate-600">
              {formatNum(bill.waterBefore)} → {formatNum(bill.waterAfter)} ({formatNum(t.waterUsage)} ໜ່ວຍ × {formatKip(bill.waterRate)})
              {t.waterExtra > 0 ? ` + ເພີ່ມ ${formatKip(t.waterExtra)}` : ''}
            </td>
            <td className="py-2.5 text-right">{formatKip(t.waterDue + t.waterExtra)}</td>
            <td className="py-2.5 text-right">{formatKip(t.waterPaid)}</td>
          </tr>
          <tr>
            <td className="py-2.5 font-medium">ຄ່າໄຟຟ້າ</td>
            <td className="py-2.5 text-xs text-slate-600">
              {formatNum(bill.electricityBefore)} → {formatNum(bill.electricityAfter)} ({formatNum(t.electricityUsage)} ໜ່ວຍ ×{' '}
              {formatKip(bill.electricityRate)})
              {t.electricityExtra > 0 ? ` + ເພີ່ມ ${formatKip(t.electricityExtra)}` : ''}
            </td>
            <td className="py-2.5 text-right">{formatKip(t.electricityDue + t.electricityExtra)}</td>
            <td className="py-2.5 text-right">{formatKip(t.electricityPaid)}</td>
          </tr>
          <tr>
            <td className="py-2.5 font-medium">ຄ່າຂີ້ເຫຍື້ອ</td>
            <td className="py-2.5 text-xs text-slate-600">ປະຈຳຮອບບິນ</td>
            <td className="py-2.5 text-right">{formatKip(t.garbageDue)}</td>
            <td className="py-2.5 text-right">{formatKip(t.garbagePaid)}</td>
          </tr>
          {bill.otherEnabled && (
            <tr>
              <td className="py-2.5 font-medium">ຄ່າອື່ນໆ</td>
              <td className="py-2.5 text-xs text-slate-600">{bill.otherNote || '—'}</td>
              <td className="py-2.5 text-right">{formatKip(t.otherDue)}</td>
              <td className="py-2.5 text-right">{formatKip(t.otherPaid)}</td>
            </tr>
          )}
        </tbody>
        <tfoot className="border-t-2 border-slate-400 font-bold tabular-nums">
          <tr>
            <td colSpan={2} className="py-3 text-right">
              ລວມທັງໝົດ
            </td>
            <td className="py-3 text-right">{formatKip(t.totalDue)}</td>
            <td className="py-3 text-right text-emerald-700">{formatKip(t.totalPaid)}</td>
          </tr>
          <tr>
            <td colSpan={2} className="py-2 text-right text-slate-600">
              ຍອດຄ້າງຊຳລະຄົງເຫຼືອ
            </td>
            <td colSpan={2} className={`py-2 text-right text-base ${t.balance > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
              {formatKip(t.balance)}
            </td>
          </tr>
        </tfoot>
      </table>

      {bill.notes && (
        <p className="text-xs text-slate-600 border-t border-slate-200 pt-3">ໝາຍເຫດ: {bill.notes}</p>
      )}

      <div className="grid grid-cols-2 gap-8 pt-10 text-center text-xs text-slate-600">
        <div>
          <p className="mb-10">ຜູ້ຊຳລະ / ຜູ້ເຊົ່າ</p>
          <p>............................................</p>
        </div>
        <div>
          <p className="mb-10">ຜູ້ຮັບເງິນ / ເຈົ້າຂອງຫ້ອງ</p>
          <p>............................................</p>
        </div>
      </div>
    </div>
  );
}

function PrintableContract({ contract }: { contract: ContractRecord }) {
  const rules = contract.rentalRulesSnapshot || [];
  return (
    <div className="space-y-4 text-sm leading-relaxed">
      <div className="text-center border-b border-slate-300 pb-4">
        <h2 className="text-xl font-extrabold">ສັນຍາເຊົ່າຫ້ອງພັກ</h2>
        <p className="text-xs text-slate-600 mt-1">ລະຫັດສັນຍາ: {contract.contractCode || contract.room}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-lg border border-slate-200">
        <p>
          <span className="text-slate-500">ຫ້ອງເຊົ່າ:</span> <strong>ຫ້ອງ {contract.room}</strong>
        </p>
        <p>
          <span className="text-slate-500">ຜູ້ເຊົ່າ:</span> <strong>{contract.tenantName}</strong>
        </p>
        <p>
          <span className="text-slate-500">ເບີໂທ:</span> {contract.phone || '—'}
        </p>
        <p>
          <span className="text-slate-500">ເລກບັດປະຈຳຕົວ:</span> {contract.identityNo || '—'}
        </p>
        <p>
          <span className="text-slate-500">ວັນເຂົ້າຢູ່:</span> {formatDateLao(contract.moveIn)}
        </p>
        <p>
          <span className="text-slate-500">ວັນສິ້ນສຸດ:</span> {formatDateLao(contract.moveOut)} ({contract.durationMonths} ເດືອນ)
        </p>
        <p className="col-span-2">
          <span className="text-slate-500">ທີ່ຢູ່:</span> {contract.address || '—'}
        </p>
      </div>

      <table className="w-full border-collapse text-xs tabular-nums">
        <tbody className="divide-y divide-slate-200 border border-slate-200">
          <tr>
            <td className="p-2.5 text-slate-600">ຄ່າເຊົ່າ/ເດືອນ (ສ່ວນຫຼຸດ {formatKip(contract.discount || 0)})</td>
            <td className="p-2.5 text-right font-bold">{formatKip(contract.netRent)}</td>
          </tr>
          <tr>
            <td className="p-2.5 text-slate-600">ຮູບແບບການຊຳລະຄ່າເຊົ່າ</td>
            <td className="p-2.5 text-right font-semibold">
              {contract.rentPaymentArrangement === 'advance' ? 'ຈ່າຍລ່ວງໜ້າຕາມສັນຍາ' : 'ຈ່າຍລາຍເດືອນ'}
            </td>
          </tr>
          <tr>
            <td className="p-2.5 text-slate-600">ເງິນມັດຈຳ</td>
            <td className="p-2.5 text-right font-bold">{formatKip(contract.deposit || 0)}</td>
          </tr>
          <tr>
            <td className="p-2.5 text-slate-600">ເລກມິເຕີເລີ່ມຕົ້ນ (ນ້ຳ / ໄຟ)</td>
            <td className="p-2.5 text-right">
              ນ້ຳ: {formatNum(contract.waterMeterStart || 0)} · ໄຟ: {formatNum(contract.electricityMeterStart || 0)}
            </td>
          </tr>
        </tbody>
      </table>

      <div className="pt-2">
        <h3 className="font-bold text-sm mb-2">ລະບຽບ ແລະ ເງື່ອນໄຂການເຊົ່າ</h3>
        <div className="space-y-1.5 text-xs text-slate-700">
          {rules.length > 0 ? rules.map((line, i) => <p key={i}>{line}</p>) : <p>ປະຕິບັດຕາມລະບຽບຫໍພັກ.</p>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-8 pt-12 text-center text-xs text-slate-600">
        <div>
          <p className="mb-10">ລາຍເຊັນຜູ້ເຊົ່າ</p>
          <p>............................................</p>
        </div>
        <div>
          <p className="mb-10">ລາຍເຊັນເຈົ້າຂອງຫ້ອງ</p>
          <p>............................................</p>
        </div>
      </div>
    </div>
  );
}

function PrintableRepair({ repair }: { repair: RepairRecord }) {
  const activePayments = (repair.ownerPayments || []).filter((p) => !p.voided);
  const activeReceipts = (repair.tenantReceipts || []).filter((r) => !r.voided);
  const ownerPaid = activePayments.reduce((s, p) => s + (p.amount || 0), 0);
  const tenantReceived = activeReceipts.reduce((s, r) => s + (r.amount || 0), 0);
  const netBalance = Math.max(0, ownerPaid - tenantReceived);

  return (
    <div className="space-y-4 text-sm">
      <div className="flex items-start justify-between border-b border-slate-300 pb-4">
        <div>
          <h2 className="text-xl font-extrabold">ໃບບັນທຶກການສ້ອມແປງ</h2>
          <p className="text-xs text-slate-600 mt-1">ລະຫັດ: {repair.id}</p>
        </div>
        <div className="text-right">
          <p className="font-bold">ຫ້ອງ {repair.room}</p>
          <p className="text-xs text-slate-600">ວັນທີແຈ້ງ: {formatDateLao(repair.reportedAt)}</p>
        </div>
      </div>
      <div className="space-y-2 text-xs">
        <p>
          <strong>ອຸປະກອນ:</strong> {repair.equipment}
        </p>
        <p>
          <strong>ອາການ/ບັນຫາ:</strong> {repair.issue}
        </p>
        <p>
          <strong>ຊ່າງຜູ້ຮັບຜິດຊອບ:</strong> {repair.assignedTo || '—'}
        </p>
        <p>
          <strong>ວິທີແກ້ໄຂ:</strong> {repair.solution || '—'}
        </p>
      </div>
      <table className="w-full text-xs border border-slate-200 tabular-nums">
        <tbody className="divide-y divide-slate-200">
          <tr>
            <td className="p-2.5">ຄ່າແຮງງານ</td>
            <td className="p-2.5 text-right">{formatKip(repair.laborCost || 0)}</td>
          </tr>
          <tr>
            <td className="p-2.5">ຄ່າອະໄຫຼ່ / ອຸປະກອນ ({repair.quantity || 1} {repair.unit || 'ລາຍການ'})</td>
            <td className="p-2.5 text-right">{formatKip(repair.partsCost || 0)}</td>
          </tr>
          <tr className="font-bold bg-slate-50">
            <td className="p-2.5">ລວມຄ່າໃຊ້ຈ່າຍທັງໝົດ</td>
            <td className="p-2.5 text-right">{formatKip(repair.totalCost)}</td>
          </tr>
          {(repair.tenantChargeAmount || 0) > 0 && (
            <tr>
              <td className="p-2.5">ສ່ວນຮຽກເກັບຈາກຜູ້ເຊົ່າ ({repair.tenantChargeNote || '—'})</td>
              <td className="p-2.5 text-right font-bold">{formatKip(repair.tenantChargeAmount)}</td>
            </tr>
          )}
          <tr>
            <td className="p-2.5 text-red-700 font-semibold">ເຈົ້າຂອງຈ່າຍກ່ອນແລ້ວ ({activePayments.length} ຄັ້ງ)</td>
            <td className="p-2.5 text-right font-bold text-red-700">{formatKip(ownerPaid)}</td>
          </tr>
          <tr>
            <td className="p-2.5 text-emerald-700 font-semibold">ຕໍ່ມາຮັບເຂົ້າ / ຜູ້ເຊົ່າຊົດເຊີຍຄືນ ({activeReceipts.length} ຄັ້ງ)</td>
            <td className="p-2.5 text-right font-bold text-emerald-700">{formatKip(tenantReceived)}</td>
          </tr>
          <tr className="font-bold bg-slate-50">
            <td className="p-2.5">ຍັງເຫຼືອ (ຈ່າຍກ່ອນ - ຮັບເຂົ້າ)</td>
            <td className="p-2.5 text-right">{formatKip(netBalance)}</td>
          </tr>
        </tbody>
      </table>

      {(activePayments.length > 0 || activeReceipts.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2">
          <div className="border border-slate-200 rounded-lg p-3 space-y-1">
            <p className="font-bold text-slate-800">ລາຍລະອຽດການຈ່າຍກ່ອນ</p>
            {activePayments.length === 0 ? (
              <p className="text-slate-400">ຍັງບໍ່ມີ</p>
            ) : (
              activePayments.map((p) => (
                <p key={p.id} className="font-mono-num flex justify-between gap-2">
                  <span>{formatDateLao(p.date)} ({p.payee || '—'})</span>
                  <span className="font-semibold text-red-700">-{formatKip(p.amount)}</span>
                </p>
              ))
            )}
          </div>
          <div className="border border-slate-200 rounded-lg p-3 space-y-1">
            <p className="font-bold text-slate-800">ລາຍລະອຽດການຮັບຊົດເຊີຍ</p>
            {activeReceipts.length === 0 ? (
              <p className="text-slate-400">ຍັງບໍ່ມີ</p>
            ) : (
              activeReceipts.map((r) => (
                <p key={r.id} className="font-mono-num flex justify-between gap-2">
                  <span>{formatDateLao(r.date)} ({r.receivedBy || '—'})</span>
                  <span className="font-semibold text-emerald-700">+{formatKip(r.amount)}</span>
                </p>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PrintableNotice({ notice, brandTitle }: { notice: RoomNotificationRecord; brandTitle: string }) {
  return (
    <div className="space-y-5 text-sm border-2 border-slate-300 rounded-xl p-6">
      <div className="flex items-start justify-between border-b border-slate-300 pb-4">
        <div>
          <h2 className="text-xl font-extrabold">ໃບແຈ້ງເຕືອນ / ປະກາດເຖິງຫ້ອງ</h2>
          <p className="text-xs text-slate-600 mt-1">ລະດັບຄວາມສຳຄັນ: {notice.priority === 'urgent' ? 'ດ່ວນທີ່ສຸດ' : notice.priority === 'warning' ? 'ແຈ້ງເຕືອນ' : 'ທົ່ວໄປ'}</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-extrabold">ຫ້ອງ {notice.room}</p>
          <p className="text-xs text-slate-600">{notice.tenantName || ''}</p>
        </div>
      </div>

      <div>
        <h3 className="font-bold text-base mb-2">{notice.title}</h3>
        <p className="whitespace-pre-line leading-relaxed text-slate-800 bg-slate-50 p-4 rounded-lg border border-slate-200">
          {notice.message}
        </p>
      </div>

      <div className="flex justify-between text-xs text-slate-500 pt-4 border-t border-slate-200">
        <span>ສົ່ງໂດຍ: {notice.sentByName || 'ຜູ້ດູແລລະບົບ'}</span>
        <span>{brandTitle}</span>
      </div>
    </div>
  );
}

interface PrintableRoomPayload {
  room: RoomRecord;
  contract?: ContractRecord | null;
  tenantPhone?: string;
  equipmentList: Pick<EquipmentRecord, 'equipment' | 'status' | 'notes'>[];
  openRepairs: RepairRecord[];
  tariffs: TariffSettings;
}

function PrintableRoom({ payload }: { payload: Record<string, unknown> }) {
  const data = payload as unknown as PrintableRoomPayload;
  const r = data.room;
  const c = data.contract;
  const tariffs = data.tariffs;
  const eqList = data.equipmentList || [];
  const openReps = data.openRepairs || [];
  const phoneDisplay = formatPhoneLao(data.tenantPhone || c?.phone || '');
  const effectiveRent = getEffectiveRoomRent(r, tariffs.rentRate);

  return (
    <div className="space-y-5 text-sm">
      <div className="flex items-start justify-between border-b border-slate-300 pb-4">
        <div>
          <h2 className="text-xl font-extrabold">ໃບກວດສອບຫ້ອງ & ລາຍການອຸປະກອນ</h2>
          <p className="text-xs text-slate-600 mt-1">
            {r.roomType || 'Standard'} · {r.floor || 'ຊັ້ນ 1'}
          </p>
        </div>
        <div className="text-right">
          <p className="font-extrabold text-lg">ຫ້ອງ {r.room}</p>
          <p className="text-xs text-slate-600">
            ສະຖານະ: {c ? 'ມີຜູ້ເຊົ່າ' : 'ຫ້ອງວ່າງ'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-lg border border-slate-200">
        <p>
          <span className="text-slate-500">ຜູ້ເຊົ່າປັດຈຸບັນ:</span>{' '}
          <strong>{c ? c.tenantName : '— (ຫ້ອງວ່າງ)'}</strong>
        </p>
        <p>
          <span className="text-slate-500">ເບີໂທຕິດຕໍ່:</span>{' '}
          <strong className="font-mono-num">{phoneDisplay || '—'}</strong>
        </p>
        <p>
          <span className="text-slate-500">ສັນຍາເຊົ່າ:</span>{' '}
          <span className="font-mono-num">
            {c ? `${formatDateLao(c.moveIn)} – ${formatDateLao(c.moveOut)}` : '—'}
          </span>
        </p>
        <p>
          <span className="text-slate-500">ຄ່າເຊົ່າຕາມສັນຍາ / ມາດຕະຖານ:</span>{' '}
          <strong className="font-mono-num">{formatKip(c ? c.netRent : effectiveRent)}</strong>
        </p>
        <p className="col-span-2 pt-1 border-t border-slate-200 text-slate-600 font-mono-num">
          ອັດຕາກາງ: ຄ່າເຊົ່າ {formatKip(tariffs.rentRate)} · ຄ່ານ້ຳ {formatKip(tariffs.waterPrice)}/ໜ່ວຍ · ຄ່າໄຟ{' '}
          {formatKip(tariffs.electricityPrice)}/ໜ່ວຍ · ຄ່າຂີ້ເຫຍື້ອ {formatKip(tariffs.garbageFee)}/ເດືອນ
        </p>
      </div>

      <div>
        <h3 className="font-bold text-sm mb-2">ລາຍການກວດສອບອຸປະກອນພາຍໃນຫ້ອງ</h3>
        <table className="w-full border-collapse text-xs border border-slate-300">
          <thead className="bg-slate-100">
            <tr className="border-b border-slate-300 text-left">
              <th className="py-2 px-3 w-10 text-center">ລ/ດ</th>
              <th className="py-2 px-3">ລາຍການອຸປະກອນ</th>
              <th className="py-2 px-3 w-28 text-center">ສະຖານະ</th>
              <th className="py-2 px-3">ລາຍລະອຽດ / ໝາຍເຫດ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {eqList.map((eq, idx) => (
              <tr key={eq.equipment}>
                <td className="py-2 px-3 text-center font-mono-num">{idx + 1}</td>
                <td className="py-2 px-3 font-medium">{eq.equipment}</td>
                <td className="py-2 px-3 text-center font-bold">
                  {eq.status === 'problem' ? (
                    <span className="text-red-700">ມີບັນຫາ</span>
                  ) : (
                    <span className="text-emerald-700">ປົກກະຕິ</span>
                  )}
                </td>
                <td className="py-2 px-3 text-slate-600">{eq.notes || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {openReps.length > 0 && (
        <div>
          <h3 className="font-bold text-sm mb-2 text-red-700">ລາຍການແຈ້ງສ້ອມແປງທີ່ຍັງຄ້າງ</h3>
          <div className="space-y-1 text-xs bg-red-50/40 border border-red-200 rounded-lg p-3">
            {openReps.map((rep, idx) => (
              <p key={rep.id}>
                {idx + 1}. <strong>{rep.equipment}</strong> — {rep.issue} (ແຈ້ງເມື່ອ {formatDateLao(rep.reportedAt)})
              </p>
            ))}
          </div>
        </div>
      )}

      {r.notes && (
        <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
          <strong>ໝາຍເຫດຫ້ອງ:</strong> {r.notes}
        </div>
      )}

      <div className="grid grid-cols-2 gap-8 pt-10 text-center text-xs text-slate-600">
        <div>
          <p className="mb-10">ຜູ້ກວດສອບ / ເຈົ້າຂອງຫ້ອງ</p>
          <p>............................................</p>
        </div>
        <div>
          <p className="mb-10">ຜູ້ເຊົ່າຫ້ອງ</p>
          <p>............................................</p>
        </div>
      </div>
    </div>
  );
}

interface PrintableOwnerExpensesPayload {
  rangeFromDate: string;
  rangeToDate: string;
  summaryRows: { key: string; label: string; total: number; count: number }[];
  items: { date: string; categoryLabel: string; note: string; method: string; amount: number }[];
  grandTotal: number;
}

function PrintableOwnerExpenses({ payload }: { payload: Record<string, unknown> }) {
  const data = payload as unknown as PrintableOwnerExpensesPayload;
  const summaryRows = data.summaryRows || [];
  const items = data.items || [];

  return (
    <div className="space-y-5 text-sm">
      <div className="flex items-start justify-between border-b border-slate-300 pb-4">
        <div>
          <h2 className="text-xl font-extrabold">ໃບສະຫຼຸບ 4 ລາຍຈ່າຍຫຼັກຂອງເຈົ້າຂອງກິດຈະການ</h2>
          <p className="text-xs text-slate-600 mt-1">
            ຄ່າບຳລຸງຮັກສາທົ່ວໄປ · ຄ່ານ້ຳປະປາລວມ · ຄ່າໄຟຟ້າລວມ (EDL) · ຄ່າຂີ້ເຫຍື້ອສ່ວນລວມ
          </p>
        </div>
        <div className="text-right font-mono-num">
          <p className="text-xs text-slate-500">ຊ່ວງວັນທີສະຫຼຸບ</p>
          <p className="font-bold text-slate-900">
            {formatDateLao(data.rangeFromDate)} – {formatDateLao(data.rangeToDate)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        {summaryRows.map((row) => (
          <div key={row.key} className="bg-slate-50 border border-slate-200 rounded-lg p-3">
            <p className="text-slate-600 font-semibold">{row.label}</p>
            <p className="text-base font-extrabold text-slate-900 font-mono-num mt-1">{formatKip(row.total)}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">{row.count} ລາຍການ</p>
          </div>
        ))}
      </div>

      <table className="w-full border-collapse text-xs border border-slate-300 tabular-nums">
        <thead className="bg-slate-100">
          <tr className="border-b border-slate-300 text-left">
            <th className="py-2 px-3 w-10 text-center">ລ/ດ</th>
            <th className="py-2 px-3">ວັນທີ</th>
            <th className="py-2 px-3">ໝວດໝູ່</th>
            <th className="py-2 px-3">ລາຍລະອຽດ / ໝາຍເຫດ</th>
            <th className="py-2 px-3">ຊ່ອງທາງ</th>
            <th className="py-2 px-3 text-right">ຈຳນວນເງິນ</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {items.length === 0 ? (
            <tr>
              <td colSpan={6} className="py-6 text-center text-slate-500">
                ບໍ່ມີລາຍການຈ່າຍໃນຊ່ວງວັນທີ {formatDateLao(data.rangeFromDate)} – {formatDateLao(data.rangeToDate)}
              </td>
            </tr>
          ) : (
            items.map((it, idx) => (
              <tr key={`${it.date}_${idx}`}>
                <td className="py-2 px-3 text-center font-mono-num">{idx + 1}</td>
                <td className="py-2 px-3 font-mono-num">{formatDateLao(it.date)}</td>
                <td className="py-2 px-3 font-semibold">{it.categoryLabel}</td>
                <td className="py-2 px-3 text-slate-600">{it.note || '—'}</td>
                <td className="py-2 px-3">{it.method === 'bank' ? 'ໂອນທະນາຄານ' : 'ເງິນສົດ'}</td>
                <td className="py-2 px-3 text-right font-bold text-red-700 font-mono-num">{formatKip(it.amount)}</td>
              </tr>
            ))
          )}
        </tbody>
        <tfoot className="border-t-2 border-slate-400 bg-slate-50 font-extrabold">
          <tr>
            <td colSpan={5} className="py-2.5 px-3 text-right">
              ລວມຍອດທັງໝົດ ({formatDateLao(data.rangeFromDate)} – {formatDateLao(data.rangeToDate)})
            </td>
            <td className="py-2.5 px-3 text-right text-red-700 font-mono-num text-sm">{formatKip(data.grandTotal)}</td>
          </tr>
        </tfoot>
      </table>

      <div className="grid grid-cols-2 gap-8 pt-10 text-center text-xs text-slate-600">
        <div>
          <p className="mb-10">ຜູ້ຈັດທຳບັນຊີ</p>
          <p>............................................</p>
        </div>
        <div>
          <p className="mb-10">ເຈົ້າຂອງກິດຈະການ / ຜູ້ອະນຸມັດ</p>
          <p>............................................</p>
        </div>
      </div>
    </div>
  );
}

