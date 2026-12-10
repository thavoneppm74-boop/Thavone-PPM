import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  MessageCircle,
  Printer,
  Send,
  Trash2,
  Wrench,
} from 'lucide-react';
import { NOTIFICATION_TEMPLATES } from '../constants/laos';
import { useRental } from '../context/RentalContext';
import type { NotificationCategory, NotificationPriority, RoomNotificationRecord } from '../types/rental';
import {
  buildWhatsAppHref,
  isContractActiveOn,
  makeSafeId,
  normalizeRoomKey,
  todayIso,
} from '../utils/rentalMath';

export function NotificationsView() {
  const {
    firebaseUser,
    currentUser,
    rooms,
    tenants,
    contracts,
    notifications,
    systemAlerts,
    notificationPreset,
    setNotificationPreset,
    hasPerm,
    upsertDoc,
    patchDoc,
    softDeleteDoc,
    confirmDialog,
    toast,
    setPrintDoc,
    openRepairComposer,
  } = useRental();

  const [tab, setTab] = useState<'alerts' | 'compose' | 'history'>('alerts');
  const [priorityFilter, setPriorityFilter] = useState<'all' | NotificationPriority>('all');
  const [historyRoomFilter, setHistoryRoomFilter] = useState('all');

  // Composer state
  const [selectedRooms, setSelectedRooms] = useState<string[]>([]);
  const [category, setCategory] = useState<NotificationCategory>('general_notice');
  const [priority, setPriority] = useState<NotificationPriority>('normal');
  const [channel, setChannel] = useState<'in_app' | 'whatsapp' | 'print_slip'>('whatsapp');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [relatedEntityType, setRelatedEntityType] = useState('');
  const [relatedEntityId, setRelatedEntityId] = useState('');
  const [lastDispatched, setLastDispatched] = useState<RoomNotificationRecord[]>([]);

  const today = todayIso();
  const activeRooms = useMemo(() => rooms.filter((r) => !r.deleted), [rooms]);

  // Apply preset when jumped from Dashboard/Bills/Contracts/Repairs/Bell
  useEffect(() => {
    if (!notificationPreset) return;
    setTab('compose');
    if (notificationPreset.rooms && notificationPreset.rooms.length > 0) {
      setSelectedRooms(notificationPreset.rooms);
    }
    if (notificationPreset.category) setCategory(notificationPreset.category);
    if (notificationPreset.priority) setPriority(notificationPreset.priority);
    if (notificationPreset.title) setTitle(notificationPreset.title);
    if (notificationPreset.message) setMessage(notificationPreset.message);
    setRelatedEntityType(notificationPreset.relatedEntityType || '');
    setRelatedEntityId(notificationPreset.relatedEntityId || '');
    setLastDispatched([]);
    setNotificationPreset(null);
  }, [notificationPreset, setNotificationPreset]);

  const roomTenantMap = useMemo(() => {
    const map = new Map<string, { tenantId: string; tenantName: string; phone: string }>();
    for (const c of contracts) {
      if (!isContractActiveOn(c, today)) continue;
      const t = tenants.find((x) => !x.deleted && x.id === c.tenantId);
      map.set(normalizeRoomKey(c.room), {
        tenantId: c.tenantId,
        tenantName: c.tenantName || t?.name || '',
        phone: c.phone || t?.phone || '',
      });
    }
    return map;
  }, [contracts, tenants, today]);

  const filteredAlerts = useMemo(() => {
    return systemAlerts.filter((a) => priorityFilter === 'all' || a.priority === priorityFilter);
  }, [systemAlerts, priorityFilter]);

  const filteredHistory = useMemo(() => {
    return notifications
      .filter((n) => !n.deleted)
      .filter((n) => historyRoomFilter === 'all' || normalizeRoomKey(n.room) === normalizeRoomKey(historyRoomFilter))
      .sort((a, b) => {
        const aTime = (a.createdAt as { seconds?: number })?.seconds || 0;
        const bTime = (b.createdAt as { seconds?: number })?.seconds || 0;
        return bTime - aTime;
      });
  }, [notifications, historyRoomFilter]);

  const applyTemplate = (tpl: (typeof NOTIFICATION_TEMPLATES)[number]) => {
    setCategory(tpl.category);
    setPriority(tpl.priority);
    setTitle(tpl.title);
    setMessage(tpl.body);
  };

  const selectOccupiedRooms = () => {
    const occ = activeRooms.filter((r) => roomTenantMap.has(normalizeRoomKey(r.room))).map((r) => r.room);
    setSelectedRooms(occ);
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !currentUser) return;
    if (selectedRooms.length === 0) {
      toast('ກະລຸນາເລືອກຢ່າງໜ້ອຍ 1 ຫ້ອງເພື່ອສົ່ງແຈ້ງເຕືອນ', 'error');
      return;
    }
    if (!title.trim() || !message.trim()) {
      toast('ກະລຸນາປ້ອນຫົວຂໍ້ ແລະ ຂໍ້ຄວາມແຈ້ງເຕືອນ', 'error');
      return;
    }

    const createdList: RoomNotificationRecord[] = [];
    for (const rName of selectedRooms) {
      const rKey = normalizeRoomKey(rName);
      const rObj = activeRooms.find((r) => normalizeRoomKey(r.room) === rKey);
      const occupant = roomTenantMap.get(rKey);
      const personalizedMsg = message
        .replace(/\{room\}/g, rName)
        .replace(/\{tenantName\}/g, occupant?.tenantName || 'ທ່ານຜູ້ເຊົ່າ');

      const id = makeSafeId('notif');
      const payload: Omit<RoomNotificationRecord, 'id' | 'createdAt' | 'updatedAt'> = {
        roomId: rObj?.id || '',
        room: rName,
        tenantId: occupant?.tenantId || '',
        tenantName: occupant?.tenantName || '',
        tenantPhone: occupant?.phone || '',
        category,
        priority,
        title: title.trim(),
        message: personalizedMsg.trim(),
        channel,
        status: 'sent',
        relatedEntityType: relatedEntityType || '',
        relatedEntityId: relatedEntityId || '',
        sentByUid: firebaseUser.uid,
        sentByName: currentUser.displayName,
        deleted: false,
      };
      await upsertDoc('notifications', id, payload, true, {
        module: 'notifications',
        action: 'dispatch',
        summary: `ສົ່ງແຈ້ງເຕືອນຫາຫ້ອງ ${rName}: ${title.trim()}`,
      });
      createdList.push({ id, ...payload });
    }

    setLastDispatched(createdList);
    toast(`ບັນທຶກ ແລະ ສົ່ງແຈ້ງເຕືອນຫາ ${createdList.length} ຫ້ອງສຳເລັດ`, 'success');
  };

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast('ສຳເນົາຂໍ້ຄວາມແລ້ວ', 'success');
    } catch {
      toast('ບໍ່ສາມາດສຳເນົາໄດ້ອັດຕະໂນມັດ', 'error');
    }
  };

  const handleStatusUpdate = async (n: RoomNotificationRecord, nextStatus: 'acknowledged' | 'resolved') => {
    await patchDoc(
      'notifications',
      n.id,
      {
        status: nextStatus,
        acknowledgedAt: nextStatus === 'acknowledged' ? new Date().toISOString() : n.acknowledgedAt || '',
        resolvedAt: nextStatus === 'resolved' ? new Date().toISOString() : n.resolvedAt || '',
      },
      { module: 'notifications', action: nextStatus, summary: `ອັບເດດແຈ້ງເຕືອນຫ້ອງ ${n.room} ເປັນ ${nextStatus}` },
    );
    toast('ອັບເດດສະຖານະແລ້ວ', 'success');
  };

  const handleDeleteNotification = async (n: RoomNotificationRecord) => {
    const ok = await confirmDialog({
      title: 'ລຶບປະຫວັດແຈ້ງເຕືອນ',
      message: `ຕ້ອງການລຶບແຈ້ງເຕືອນ "${n.title}" ຂອງຫ້ອງ ${n.room} ບໍ?`,
      confirmLabel: 'ລຶບ',
      danger: true,
    });
    if (!ok) return;
    await softDeleteDoc('notifications', n.id);
    toast('ລຶບແຈ້ງເຕືອນແລ້ວ', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">ສູນແຈ້ງເຕືອນອັດຕະໂນມັດ & ສົ່ງຂໍ້ຄວາມຫາຫ້ອງ</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            ກວດຈັບບິນຄ້າງ, ສັນຍາໃກ້ໝົດອາຍຸ, ມັດຈຳຄ້າງ, ງານສ້ອມຄ້າງ ແລະ ສົ່ງໃບແຈ້ງເຕືອນຫາຫ້ອງຜ່ານ WhatsApp ຫຼື ພິມໃບແຈ້ງການ
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab('alerts')}
            className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
              tab === 'alerts' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            ແຈ້ງເຕືອນລະບົບ ({systemAlerts.length})
          </button>
          {hasPerm('notifications', 'create') && (
            <button
              type="button"
              onClick={() => setTab('compose')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                tab === 'compose' ? 'bg-teal-700 text-white' : 'text-slate-600'
              }`}
            >
              ສົ່ງແຈ້ງເຕືອນຫາຫ້ອງ
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
              tab === 'history' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            ປະຫວັດການສົ່ງ ({filteredHistory.length})
          </button>
        </div>
      </div>

      {/* TAB 1: Live Automated System Alerts */}
      {tab === 'alerts' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 mr-2">ລະດັບຄວາມສຳຄັນ:</span>
            {[
              { k: 'all', label: `ທັງໝົດ (${systemAlerts.length})` },
              { k: 'urgent', label: `ດ່ວນ (${systemAlerts.filter((a) => a.priority === 'urgent').length})` },
              { k: 'warning', label: `ເຕືອນ (${systemAlerts.filter((a) => a.priority === 'warning').length})` },
              { k: 'normal', label: `ທົ່ວໄປ (${systemAlerts.filter((a) => a.priority === 'normal').length})` },
            ].map((f) => (
              <button
                key={f.k}
                type="button"
                onClick={() => setPriorityFilter(f.k as typeof priorityFilter)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  priorityFilter === f.k ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredAlerts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800">ບໍ່ມີລາຍການແຈ້ງເຕືອນຄ້າງໃນໝວດນີ້</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredAlerts.map((al) => {
                const waHref = buildWhatsAppHref(al.tenantPhone, al.suggestedMessage);
                return (
                  <div key={al.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <AlertTriangle
                            className={`w-4 h-4 shrink-0 ${
                              al.priority === 'urgent'
                                ? 'text-red-600'
                                : al.priority === 'warning'
                                  ? 'text-amber-600'
                                  : 'text-slate-500'
                            }`}
                          />
                          <h3 className="text-sm font-bold text-slate-900">{al.title}</h3>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold shrink-0 ${
                            al.priority === 'urgent'
                              ? 'bg-red-50 text-red-700'
                              : al.priority === 'warning'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {al.priority === 'urgent' ? 'ດ່ວນ' : al.priority === 'warning' ? 'ເຕືອນ' : 'ແຈ້ງ'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5">{al.description}</p>
                      <p className="text-[11px] text-slate-500 mt-2 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        {al.suggestedMessage}
                      </p>
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {hasPerm('notifications', 'create') && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRooms([al.room]);
                              setCategory(al.category);
                              setPriority(al.priority);
                              setTitle(al.title);
                              setMessage(al.suggestedMessage);
                              setRelatedEntityType(al.relatedEntityType);
                              setRelatedEntityId(al.relatedEntityId);
                              setTab('compose');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            ສົ່ງແຈ້ງເຕືອນຫາຫ້ອງ {al.room}
                          </button>
                        )}
                        {hasPerm('repairs', 'create') &&
                          (al.relatedEntityType === 'repair' || al.category === 'repair_update') && (
                            <button
                              type="button"
                              onClick={() =>
                                openRepairComposer({
                                  room: al.room,
                                  issue: al.description,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                            >
                              <Wrench className="w-3.5 h-3.5" />
                              ບັນທຶກ/ສ້ອມແປງ
                            </button>
                          )}
                      </div>
                      {waHref && (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp ດ່ວນ
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Room Notification Composer */}
      {tab === 'compose' && hasPerm('notifications', 'create') && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
              <Bell className="w-4 h-4 text-teal-700" />
              ສ້າງ ແລະ ສົ່ງແຈ້ງເຕືອນຫາຫ້ອງ
            </h2>

            <form onSubmit={handleDispatch} className="space-y-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <label className="text-xs font-semibold text-slate-700">
                    ເລືອກຫ້ອງປາຍທາງ * ({selectedRooms.length} ຫ້ອງ)
                  </label>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={selectOccupiedRooms}
                      className="text-teal-700 font-semibold hover:underline cursor-pointer"
                    >
                      ເລືອກທຸກຫ້ອງທີ່ມີຜູ້ເຊົ່າ
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedRooms(activeRooms.map((r) => r.room))}
                      className="text-slate-600 font-semibold hover:underline cursor-pointer"
                    >
                      ທຸກຫ້ອງ
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedRooms([])}
                      className="text-slate-400 hover:underline cursor-pointer"
                    >
                      ລ້າງ
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2 max-h-40 overflow-y-auto p-1">
                  {activeRooms.map((r) => {
                    const checked = selectedRooms.includes(r.room);
                    const occ = roomTenantMap.get(normalizeRoomKey(r.room));
                    return (
                      <label
                        key={r.id}
                        className={`flex flex-col px-2.5 py-2 rounded-lg border text-xs cursor-pointer ${
                          checked ? 'bg-teal-50 border-teal-400 text-teal-900 font-semibold' : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) setSelectedRooms((prev) => [...prev, r.room]);
                              else setSelectedRooms((prev) => prev.filter((x) => x !== r.room));
                            }}
                          />
                          <span>ຫ້ອງ {r.room}</span>
                        </div>
                        <span className="text-[10px] text-slate-500 truncate mt-0.5">
                          {occ ? occ.tenantName : 'ວ່າງ'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ປະເພດແຈ້ງເຕືອນ</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as NotificationCategory)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="overdue_bill">ແຈ້ງບິນຄ້າງຊຳລະ</option>
                    <option value="bill_issued">ແຈ້ງໃບບິນປະຈຳເດືອນ</option>
                    <option value="contract_expiry">ແຈ້ງສັນຍາໃກ້ໝົດອາຍຸ</option>
                    <option value="repair_update">ແຈ້ງຄວາມຄືບໜ້າສ້ອມແປງ</option>
                    <option value="general_notice">ປະກາດທົ່ວໄປ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ລະດັບຄວາມສຳຄັນ</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as NotificationPriority)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="normal">ທົ່ວໄປ</option>
                    <option value="warning">ແຈ້ງເຕືອນ</option>
                    <option value="urgent">ດ່ວນທີ່ສຸດ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ຊ່ອງທາງຫຼັກ</label>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as 'in_app' | 'whatsapp' | 'print_slip')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="whatsapp">WhatsApp + ບັນທຶກໃນລະບົບ</option>
                    <option value="print_slip">ພິມໃບແຈ້ງເຕືອນຕິດໜ້າຫ້ອງ</option>
                    <option value="in_app">ບັນທຶກແຈ້ງເຕືອນໃນລະບົບ</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ຫົວຂໍ້ແຈ້ງເຕືອນ *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="ເຊັ່ນ: ແຈ້ງເຕືອນຊຳລະຄ່າເຊົ່າປະຈຳເດືອນ"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">ເນື້ອໃນຂໍ້ຄວາມ *</label>
                  <span className="text-[11px] text-slate-400">ໃຊ້ {'{room}'} ຫຼື {'{tenantName}'} ເພື່ອແທນຄ່າອັດຕະໂນມັດ</span>
                </div>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="ພິມຂໍ້ຄວາມແຈ້ງເຕືອນ..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  ສົ່ງແຈ້ງເຕືອນ ({selectedRooms.length} ຫ້ອງ)
                </button>
              </div>
            </form>

            {/* Instant Per-Room Dispatch Actions */}
            {lastDispatched.length > 0 && (
              <div className="mt-6 pt-4 border-t border-slate-200 space-y-2.5">
                <p className="text-xs font-bold text-emerald-800">
                  ✓ ບັນທຶກແຈ້ງເຕືອນສຳເລັດ! ກົດສົ່ງຜ່ານ WhatsApp ຫຼື ພິມໃບແຈ້ງໄດ້ເລີຍ:
                </p>
                {lastDispatched.map((n) => {
                  const waHref = buildWhatsAppHref(n.tenantPhone, n.message);
                  return (
                    <div
                      key={n.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-emerald-50/60 border border-emerald-200 text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-900">ຫ້ອງ {n.room}</span>{' '}
                        <span className="text-slate-600">({n.tenantName || 'ບໍ່ມີຊື່ຜູ້ເຊົ່າ'})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {waHref && (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> ສົ່ງ WhatsApp
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopyText(n.message)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 font-semibold cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" /> ສຳເນົາ
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPrintDoc({
                              title: `ໃບແຈ້ງເຕືອນຫ້ອງ ${n.room}`,
                              kind: 'notice',
                              payload: n as unknown as Record<string, unknown>,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 font-semibold cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" /> ພິມໃບແຈ້ງ
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Lao Message Templates */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-3">ແບບຟອມຂໍ້ຄວາມສຳເລັດຮູບ</h3>
            <div className="space-y-2.5">
              {NOTIFICATION_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.category}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="w-full text-left p-3 rounded-lg border border-slate-200 hover:border-teal-600 hover:bg-teal-50/40 transition-colors cursor-pointer"
                >
                  <p className="text-xs font-bold text-slate-900">{tpl.title}</p>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{tpl.body}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Notification Log */}
      {tab === 'history' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3 flex items-center gap-3">
            <label className="text-xs font-semibold text-slate-600">ກອງຕາມຫ້ອງ:</label>
            <select
              value={historyRoomFilter}
              onChange={(e) => setHistoryRoomFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
            >
              <option value="all">ທຸກຫ້ອງ</option>
              {activeRooms.map((r) => (
                <option key={r.id} value={r.room}>
                  ຫ້ອງ {r.room}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredHistory.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">ຍັງບໍ່ມີປະຫວັດການສົ່ງແຈ້ງເຕືອນ</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredHistory.map((n) => {
                  const waHref = buildWhatsAppHref(n.tenantPhone, n.message);
                  return (
                    <div key={n.id} className="p-4 flex flex-wrap items-start justify-between gap-3 hover:bg-slate-50/60">
                      <div className="space-y-1 max-w-2xl">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-slate-900">ຫ້ອງ {n.room}</span>
                          {n.tenantName && <span className="text-xs text-slate-600">· {n.tenantName}</span>}
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              n.priority === 'urgent'
                                ? 'bg-red-50 text-red-700'
                                : n.priority === 'warning'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {n.priority === 'urgent' ? 'ດ່ວນ' : n.priority === 'warning' ? 'ເຕືອນ' : 'ທົ່ວໄປ'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              n.status === 'resolved'
                                ? 'bg-emerald-50 text-emerald-700'
                                : n.status === 'acknowledged'
                                  ? 'bg-teal-50 text-teal-800'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {n.status === 'resolved' ? 'ແກ້ໄຂແລ້ວ' : n.status === 'acknowledged' ? 'ຮັບຊາບແລ້ວ' : 'ສົ່ງແລ້ວ'}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-slate-800">{n.title}</p>
                        <p className="text-xs text-slate-600 whitespace-pre-line">{n.message}</p>
                        <p className="text-[11px] text-slate-400">ສົ່ງໂດຍ: {n.sentByName || '—'}</p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {waHref && (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                            title="ສົ່ງ WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setPrintDoc({
                              title: `ໃບແຈ້ງເຕືອນຫ້ອງ ${n.room}`,
                              kind: 'notice',
                              payload: n as unknown as Record<string, unknown>,
                            })
                          }
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                          title="ພິມໃບແຈ້ງ"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {hasPerm('notifications', 'edit') && n.status === 'sent' && (
                          <button
                            type="button"
                            onClick={() => handleStatusUpdate(n, 'acknowledged')}
                            className="p-1.5 rounded-lg border border-teal-200 text-teal-700 hover:bg-teal-50 cursor-pointer"
                            title="ໝາຍວ່າຮັບຊາບແລ້ວ"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {hasPerm('notifications', 'edit') && n.status !== 'resolved' && (
                          <button
                            type="button"
                            onClick={() => handleStatusUpdate(n, 'resolved')}
                            className="p-1.5 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                            title="ໝາຍວ່າແກ້ໄຂແລ້ວ"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {hasPerm('notifications', 'delete') && (
                          <button
                            type="button"
                            onClick={() => handleDeleteNotification(n)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
