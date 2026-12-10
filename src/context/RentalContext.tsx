import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_OWNER_EMAIL,
  buildDefaultPermissions,
  DEFAULT_RENTAL_RULES,
  DEFAULT_TARIFFS,
  PUBLIC_CATALOG_DOC_ID,
  ROOM_CATEGORY_SPECS,
  ROOM_EQUIPMENT,
  THAVONE_HOTEL_INFO,
} from '../constants/laos';
import { auth, db, googleProvider, handleFirestoreError, OperationType, stripUndefined, testConnection } from '../lib/firebase';
import type {
  ActionKey,
  AlertConfigSetting,
  AuditLogRecord,
  BillRecord,
  BookingRecord,
  ContractRecord,
  EquipmentRecord,
  HotelProfileSetting,
  ModuleKey,
  NotificationCategory,
  NotificationPriority,
  PublicHotelCatalog,
  PublicRoomTierSummary,
  RentalRulesSetting,
  RepairRecord,
  RoomNotificationRecord,
  RoomRecord,
  StaffInvite,
  SystemAlert,
  TariffSettings,
  TenantRecord,
  TransactionRecord,
  UserProfile,
} from '../types/rental';
import {
  addMonthsAnchored,
  emailToInviteId,
  findRoomContract,
  getEffectiveRoomRent,
  hydrateBillRecord,
  makeSafeId,
  monthEndDate,
  monthNow,
  normalizeRoomKey,
  prepareCanonicalBillPayload,
  scanSystemAlerts,
  todayIso,
  toNum,
} from '../utils/rentalMath';

export type AccessStatus = 'loading' | 'signed_out' | 'uninvited' | 'inactive' | 'ready';
export type AppSurfaceMode = 'public' | 'auth' | 'admin';

const COLLECTION_ALLOWED_KEYS: Record<string, Set<string>> = {
  settings: new Set([
    'kind', 'rentRate', 'waterPrice', 'electricityPrice', 'garbageFee',
    'text', 'lines', 'roomList', 'contractExpiryWarnDays', 'overdueWarnDays',
    'repairWarnDays', 'brandName', 'logoUrl', 'hotelName', 'tagline', 'location', 'phones', 'email',
    'checkInTime', 'checkOutTime', 'updatedByUid', 'createdAt', 'updatedAt',
  ]),
  rooms: new Set([
    'room', 'roomType', 'floor', 'defaultRent', 'notes', 'deleted', 'createdByUid', 'createdAt', 'updatedAt',
  ]),
  equipment: new Set([
    'roomId', 'room', 'equipment', 'status', 'notes', 'deleted', 'createdByUid', 'createdAt', 'updatedAt',
  ]),
  tenants: new Set([
    'name', 'phone', 'secondaryPhone', 'identityNo', 'emergencyName', 'emergencyPhone',
    'province', 'district', 'village', 'address', 'profileImage', 'idCardImage',
    'whatsappOptIn', 'previousTenantId', 'returningTenant', 'notes', 'deleted',
    'createdByUid', 'createdAt', 'updatedAt',
  ]),
  contracts: new Set([
    'roomId', 'room', 'tenantId', 'tenantName', 'phone', 'secondaryPhone',
    'identityNo', 'emergencyName', 'emergencyPhone', 'address', 'moveIn',
    'durationMonths', 'moveOut', 'rent', 'discount', 'netRent', 'totalContractRent',
    'waterMeterStart', 'electricityMeterStart', 'garbageFee', 'otherFee', 'deposit',
    'rentPaymentArrangement', 'rentPaidStatus', 'rentPaidAt', 'depositPaidStatus',
    'depositPaidAt', 'status', 'endedAt', 'refundDecision', 'refundAmount',
    'retainedAmount', 'advancePaid', 'advanceRemaining', 'previousContractId',
    'supersededBy', 'roundNo', 'contractCode', 'rentalRulesSnapshot', 'notes',
    'deleted', 'createdByUid', 'createdAt', 'updatedAt',
  ]),
  bills: new Set([
    'roomId', 'room', 'month', 'tenantId', 'tenantName', 'contractId',
    'periodFrom', 'periodTo', 'periodMonths', 'rentRate', 'discountAmount',
    'rentDue', 'rentPaid', 'rentPaidAt', 'rentExcluded', 'rentExclusionReason',
    'waterBefore', 'waterAfter', 'waterRate', 'waterUsage', 'waterExtra',
    'waterDue', 'waterPaid', 'electricityBefore', 'electricityAfter',
    'electricityRate', 'electricityUsage', 'electricityExtra', 'electricityDue',
    'electricityPaid', 'garbageDue', 'garbagePaid', 'utilityDue', 'utilityPaid',
    'otherEnabled', 'otherNote', 'otherDue', 'otherPaid', 'totalDue', 'totalPaid',
    'balance', 'paymentReceipts', 'revisionHistory', 'billStatus', 'issuedAt',
    'closedAt', 'finalBill', 'notes', 'deleted', 'createdByUid', 'createdAt', 'updatedAt',
  ]),
  repairs: new Set([
    'roomId', 'room', 'equipment', 'issue', 'status', 'assignedTo',
    'reportedAt', 'repairedAt', 'quantity', 'unit', 'laborCost', 'partsCost',
    'totalCost', 'solution', 'notes', 'tenantChargeAmount', 'tenantChargeNote',
    'approvalStatus', 'ownerPayments', 'tenantReceipts', 'deleted', 'createdByUid', 'createdAt', 'updatedAt',
  ]),
  transactions: new Set([
    'date', 'room', 'type', 'expenseScope', 'category', 'amount', 'note', 'paymentStatus',
    'paymentDate', 'serviceMonth', 'employeeEmail', 'employeeName', 'baseSalary',
    'bonus', 'deduction', 'salaryMonths', 'allocationList', 'paymentReceipts',
    'paymentMethod', 'payee', 'recorder', 'voidedAt', 'deleted', 'createdByUid',
    'createdAt', 'updatedAt',
  ]),
  notifications: new Set([
    'roomId', 'room', 'tenantId', 'tenantName', 'tenantPhone', 'category',
    'priority', 'title', 'message', 'channel', 'status', 'relatedEntityType',
    'relatedEntityId', 'sentByUid', 'sentByName', 'acknowledgedAt', 'resolvedAt',
    'deleted', 'createdAt', 'updatedAt',
  ]),
  bookings: new Set([
    'bookingCode', 'roomType', 'guestName', 'guestPhone', 'guestEmail',
    'checkIn', 'checkOut', 'nightsOrMonths', 'stayUnit', 'guestsCount',
    'notes', 'status', 'assignedRoom', 'linkedContractId',
    'handledByUid', 'handledByName', 'deleted', 'createdAt', 'updatedAt',
  ]),
};

function pickAllowedKeys(colName: string, obj: Record<string, unknown>): Record<string, unknown> {
  const allowed = COLLECTION_ALLOWED_KEYS[colName];
  if (!allowed) return obj;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (allowed.has(k) && v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

const CACHED_HOTEL_PROFILE_KEY = 'rrm_cached_hotel_profile_v1';
const CACHED_PUBLIC_CATALOG_KEY = 'rrm_cached_public_catalog_v1';

function readCachedJson<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeCachedJson(key: string, value: unknown): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export interface NotificationDraftPreset {
  rooms?: string[];
  category?: NotificationCategory;
  priority?: NotificationPriority;
  title?: string;
  message?: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
}

export interface RepairDraftPreset {
  room?: string;
  equipment?: string;
  issue?: string;
}

export interface BillDraftPreset {
  room: string;
  contractId?: string;
  periodFrom?: string;
  periodTo?: string;
  roundNo?: number;
  totalRounds?: number;
  editBillId?: string;
}

export interface ContractDraftPreset {
  tenantId: string;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
}

export interface PrintDocumentData {
  title: string;
  subtitle?: string;
  kind: 'invoice' | 'contract' | 'repair' | 'notice' | 'room' | 'owner_expenses';
  payload: Record<string, unknown>;
}

interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
}

interface RentalContextValue {
  firebaseUser: User | null;
  currentUser: UserProfile | null;
  accessStatus: AccessStatus;
  authError: string;
  appSurface: AppSurfaceMode;
  setAppSurface: (mode: AppSurfaceMode) => void;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  hasPerm: (module: ModuleKey, action?: ActionKey) => boolean;
  isOwner: boolean;

  activeView: ModuleKey;
  setActiveView: (view: ModuleKey) => void;
  notificationPreset: NotificationDraftPreset | null;
  setNotificationPreset: (preset: NotificationDraftPreset | null) => void;
  openNotificationComposer: (preset: NotificationDraftPreset) => void;
  repairPreset: RepairDraftPreset | null;
  setRepairPreset: (preset: RepairDraftPreset | null) => void;
  openRepairComposer: (preset: RepairDraftPreset) => void;
  billPreset: BillDraftPreset | null;
  setBillPreset: (preset: BillDraftPreset | null) => void;
  openBillComposer: (preset: BillDraftPreset) => void;
  contractPreset: ContractDraftPreset | null;
  setContractPreset: (preset: ContractDraftPreset | null) => void;
  openContractComposer: (preset: ContractDraftPreset) => void;

  rangeFromMonth: string;
  rangeToMonth: string;
  rangeFromDate: string;
  rangeToDate: string;
  setDateRange: (from: string, to: string) => void;

  rooms: RoomRecord[];
  equipment: EquipmentRecord[];
  tenants: TenantRecord[];
  contracts: ContractRecord[];
  bills: BillRecord[];
  repairs: RepairRecord[];
  transactions: TransactionRecord[];
  notifications: RoomNotificationRecord[];
  bookings: BookingRecord[];
  publicCatalog: PublicHotelCatalog | null;
  usersList: UserProfile[];
  invitesList: StaffInvite[];
  auditLogs: AuditLogRecord[];

  tariffs: TariffSettings;
  rentalRules: RentalRulesSetting;
  alertConfig: AlertConfigSetting;
  hotelProfile: HotelProfileSetting;
  brandHydrated: boolean;
  loadedSettingIds: string[];
  systemAlerts: SystemAlert[];

  toast: (message: string, tone?: 'info' | 'success' | 'error') => void;
  confirmDialog: (opts: ConfirmOptions) => Promise<boolean>;
  pendingConfirm: (ConfirmOptions & { resolve: (v: boolean) => void }) | null;
  resolveConfirm: (val: boolean) => void;

  printDoc: PrintDocumentData | null;
  setPrintDoc: (docData: PrintDocumentData | null) => void;

  upsertDoc: <T extends { id?: string }>(
    colName: string,
    id: string,
    data: Omit<T, 'id' | 'createdAt' | 'updatedAt'>,
    isNew: boolean,
    auditSummary?: { module: string; action: string; summary: string },
  ) => Promise<void>;
  patchDoc: (
    colName: string,
    id: string,
    fields: Record<string, unknown>,
    auditSummary?: { module: string; action: string; summary: string },
  ) => Promise<void>;
  softDeleteDoc: (
    colName: string,
    id: string,
    auditSummary?: { module: string; action: string; summary: string },
  ) => Promise<void>;
  hardDeleteDoc: (colName: string, id: string) => Promise<void>;
  logAudit: (module: string, action: string, targetId: string, summary: string) => Promise<void>;

  submitPublicBooking: (input: {
    roomType: string;
    guestName: string;
    guestPhone: string;
    guestEmail?: string;
    checkIn: string;
    checkOut?: string;
    nightsOrMonths: number;
    stayUnit: 'night' | 'month';
    guestsCount?: number;
    notes?: string;
  }) => Promise<{ id: string; bookingCode: string }>;

  seedSampleData: () => Promise<void>;
  importLegacyJsonBackup: (
    rawJsonText: string,
  ) => Promise<{ counts: Record<string, number>; minBillMonth?: string; maxBillMonth?: string }>;
}

const RentalContext = createContext<RentalContextValue | null>(null);

export function RentalProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [accessStatus, setAccessStatus] = useState<AccessStatus>('loading');
  const [authError, setAuthError] = useState('');
  const [appSurface, setAppSurface] = useState<AppSurfaceMode>('public');

  const [activeView, setActiveView] = useState<ModuleKey>('dashboard');
  const [notificationPreset, setNotificationPreset] = useState<NotificationDraftPreset | null>(null);
  const [repairPreset, setRepairPreset] = useState<RepairDraftPreset | null>(null);
  const [billPreset, setBillPreset] = useState<BillDraftPreset | null>(null);
  const [contractPreset, setContractPreset] = useState<ContractDraftPreset | null>(null);

  const curM = monthNow();
  const [rangeFromDate, setRangeFromDate] = useState(`${curM}-01`);
  const [rangeToDate, setRangeToDate] = useState(monthEndDate(curM));
  const rangeFromMonth = rangeFromDate.slice(0, 7);
  const rangeToMonth = rangeToDate.slice(0, 7);

  const [rooms, setRooms] = useState<RoomRecord[]>([]);
  const [equipment, setEquipment] = useState<EquipmentRecord[]>([]);
  const [tenants, setTenants] = useState<TenantRecord[]>([]);
  const [contracts, setContracts] = useState<ContractRecord[]>([]);
  const billsByIdRef = useRef<Map<string, BillRecord>>(new Map());
  const [bills, setBills] = useState<BillRecord[]>([]);
  useEffect(() => {
    const m = new Map<string, BillRecord>();
    for (const b of bills) m.set(b.id, b);
    billsByIdRef.current = m;
  }, [bills]);
  const [repairs, setRepairs] = useState<RepairRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [notifications, setNotifications] = useState<RoomNotificationRecord[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [publicCatalog, setPublicCatalog] = useState<PublicHotelCatalog | null>(() =>
    readCachedJson<PublicHotelCatalog>(CACHED_PUBLIC_CATALOG_KEY),
  );
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [invitesList, setInvitesList] = useState<StaffInvite[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  const [tariffs, setTariffs] = useState<TariffSettings>(DEFAULT_TARIFFS);
  const [rentalRules, setRentalRules] = useState<RentalRulesSetting>({
    id: 'rentalRules',
    kind: 'rentalRules',
    text: DEFAULT_RENTAL_RULES.join('\n'),
    lines: DEFAULT_RENTAL_RULES,
  });
  const [alertConfig, setAlertConfig] = useState<AlertConfigSetting>({
    id: 'alertConfig',
    kind: 'alertConfig',
    contractExpiryWarnDays: 15,
    overdueWarnDays: 3,
    repairWarnDays: 3,
  });
  const [hotelProfile, setHotelProfile] = useState<HotelProfileSetting>(() => {
    const cachedProfile = readCachedJson<HotelProfileSetting>(CACHED_HOTEL_PROFILE_KEY);
    const cachedCatalog = readCachedJson<PublicHotelCatalog>(CACHED_PUBLIC_CATALOG_KEY);
    if (cachedProfile) {
      return {
        ...cachedProfile,
        id: 'hotelProfile',
        kind: 'hotelProfile',
        brandName: cachedProfile.brandName || THAVONE_HOTEL_INFO.managementBrand,
        logoUrl: cachedProfile.logoUrl || '',
      };
    }
    if (cachedCatalog) {
      return {
        id: 'hotelProfile',
        kind: 'hotelProfile',
        brandName: cachedCatalog.brandName || THAVONE_HOTEL_INFO.managementBrand,
        logoUrl: cachedCatalog.logoUrl || '',
        hotelName: cachedCatalog.hotelName || '',
        tagline: cachedCatalog.tagline ?? THAVONE_HOTEL_INFO.tagline,
        location: cachedCatalog.location ?? THAVONE_HOTEL_INFO.location,
        phones: cachedCatalog.phones ?? THAVONE_HOTEL_INFO.phones,
        email: cachedCatalog.email ?? THAVONE_HOTEL_INFO.email,
        checkInTime: cachedCatalog.checkInTime ?? THAVONE_HOTEL_INFO.checkInTime,
        checkOutTime: cachedCatalog.checkOutTime ?? THAVONE_HOTEL_INFO.checkOutTime,
      };
    }
    return {
      id: 'hotelProfile',
      kind: 'hotelProfile',
      brandName: THAVONE_HOTEL_INFO.managementBrand,
      logoUrl: '',
      hotelName: '',
      tagline: THAVONE_HOTEL_INFO.tagline,
      location: THAVONE_HOTEL_INFO.location,
      phones: THAVONE_HOTEL_INFO.phones,
      email: THAVONE_HOTEL_INFO.email,
      checkInTime: THAVONE_HOTEL_INFO.checkInTime,
      checkOutTime: THAVONE_HOTEL_INFO.checkOutTime,
    };
  });
  const [brandHydrated, setBrandHydrated] = useState<boolean>(() =>
    Boolean(readCachedJson(CACHED_HOTEL_PROFILE_KEY) || readCachedJson(CACHED_PUBLIC_CATALOG_KEY)),
  );
  const [loadedSettingIds, setLoadedSettingIds] = useState<string[]>([]);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const [printDoc, setPrintDoc] = useState<PrintDocumentData | null>(null);

  const toast = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = makeSafeId('toast');
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const confirmDialog = useCallback((opts: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setPendingConfirm({ ...opts, resolve });
    });
  }, []);

  const resolveConfirm = useCallback(
    (val: boolean) => {
      if (pendingConfirm) {
        pendingConfirm.resolve(val);
        setPendingConfirm(null);
      }
    },
    [pendingConfirm],
  );

  const setDateRange = useCallback((from: string, to: string) => {
    const normalizeFrom = (val: string): string => {
      const s = String(val || '').trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
      if (/^\d{4}-\d{2}$/.test(s)) return `${s}-01`;
      return `${monthNow()}-01`;
    };
    const normalizeTo = (val: string): string => {
      const s = String(val || '').trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
      if (/^\d{4}-\d{2}$/.test(s)) return monthEndDate(s);
      return monthEndDate(monthNow());
    };
    const f = normalizeFrom(from);
    const t = normalizeTo(to);
    if (f <= t) {
      setRangeFromDate(f);
      setRangeToDate(t);
    } else {
      setRangeFromDate(t);
      setRangeToDate(f);
    }
  }, []);

  const openNotificationComposer = useCallback((preset: NotificationDraftPreset) => {
    setNotificationPreset(preset);
    setActiveView('notifications');
  }, []);

  const openRepairComposer = useCallback((preset: RepairDraftPreset) => {
    setRepairPreset(preset);
    setActiveView('repairs');
  }, []);

  const openBillComposer = useCallback((preset: BillDraftPreset) => {
    setBillPreset(preset);
    setActiveView('bills');
  }, []);

  const openContractComposer = useCallback((preset: ContractDraftPreset) => {
    setContractPreset(preset);
    setActiveView('contracts');
  }, []);

  // Test Firestore connection & load non-PII public hotel catalog on boot
  useEffect(() => {
    testConnection();
    const unsubCatalog = onSnapshot(
      doc(db, 'publicCatalog', PUBLIC_CATALOG_DOC_ID),
      (snap) => {
        if (snap.exists()) {
          const catalogData = { id: snap.id, ...snap.data() } as PublicHotelCatalog;
          setPublicCatalog(catalogData);
          writeCachedJson(CACHED_PUBLIC_CATALOG_KEY, catalogData);
        } else {
          setHotelProfile((prev) => (prev.hotelName ? prev : { ...prev, hotelName: THAVONE_HOTEL_INFO.hotelName }));
        }
        setBrandHydrated(true);
      },
      () => {
        setHotelProfile((prev) => (prev.hotelName ? prev : { ...prev, hotelName: THAVONE_HOTEL_INFO.hotelName }));
        setBrandHydrated(true);
      },
    );
    return () => unsubCatalog();
  }, []);

  // Sync browser tab title & favicon with active custom brand/logo
  useEffect(() => {
    const activeBrand =
      (hotelProfile.brandName || publicCatalog?.brandName || THAVONE_HOTEL_INFO.managementBrand).trim() ||
      THAVONE_HOTEL_INFO.managementBrand;
    const activeHotel = (hotelProfile.hotelName || publicCatalog?.hotelName || '').trim();
    document.title =
      activeHotel && activeHotel.toLowerCase() !== activeBrand.toLowerCase()
        ? `${activeBrand} · ${activeHotel}`
        : activeBrand;

    const customLogo = (hotelProfile.logoUrl || publicCatalog?.logoUrl || '').trim();
    if (customLogo) {
      document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="apple-touch-icon"]').forEach((el) => {
        if (el.getAttribute('href') !== customLogo) {
          el.setAttribute('href', customLogo);
        }
      });
    } else {
      document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]').forEach((el) => {
        const target = el.getAttribute('type') === 'image/svg+xml' ? '/icon.svg' : '/favicon.ico';
        if (el.getAttribute('href') !== target) {
          el.setAttribute('href', target);
        }
      });
    }
  }, [
    hotelProfile.brandName,
    hotelProfile.hotelName,
    hotelProfile.logoUrl,
    publicCatalog?.brandName,
    publicCatalog?.hotelName,
    publicCatalog?.logoUrl,
  ]);

  // Keep appSurface aligned with authentication state transitions
  useEffect(() => {
    if (accessStatus === 'ready') {
      setAppSurface((prev) => (prev === 'auth' ? 'admin' : prev));
    } else if (accessStatus === 'uninvited' || accessStatus === 'inactive') {
      setAppSurface('auth');
    } else if (accessStatus === 'signed_out') {
      setAppSurface((prev) => (prev === 'admin' ? 'public' : prev));
    }
  }, [accessStatus]);

  // Auth listener & user profile provisioning
  useEffect(() => {
    let unsubUserDoc: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubUserDoc) {
        unsubUserDoc();
        unsubUserDoc = null;
      }
      setAuthError('');
      setFirebaseUser(user);

      if (!user) {
        setCurrentUser(null);
        setAccessStatus('signed_out');
        return;
      }

      setAccessStatus('loading');
      try {
        const userRef = doc(db, 'users', user.uid);
        let snap;
        try {
          snap = await getDoc(userRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        }

        const emailLower = (user.email || '').trim().toLowerCase();
        if (!snap.exists()) {
          if (emailLower === BOOTSTRAPPED_OWNER_EMAIL) {
            const ownerPayload = {
              uid: user.uid,
              email: user.email || BOOTSTRAPPED_OWNER_EMAIL,
              displayName: user.displayName || 'ເຈົ້າຂອງລະບົບ (Owner)',
              photoUrl: user.photoURL || '',
              role: 'Owner' as const,
              active: true,
              permissions: buildDefaultPermissions('Owner'),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            try {
              await setDoc(userRef, ownerPayload);
            } catch (err) {
              handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
            }
          } else {
            const invId = emailToInviteId(emailLower);
            let invSnap;
            try {
              invSnap = await getDoc(doc(db, 'invites', invId));
            } catch {
              invSnap = null;
            }
            if (invSnap && invSnap.exists()) {
              const inv = invSnap.data() as StaffInvite;
              if (inv.active) {
                const staffPayload = {
                  uid: user.uid,
                  email: user.email || inv.email,
                  displayName: inv.displayName || user.displayName || emailLower,
                  photoUrl: inv.photoUrl || user.photoURL || '',
                  role: inv.role,
                  active: inv.active,
                  permissions: inv.permissions,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                };
                try {
                  await setDoc(userRef, staffPayload);
                } catch (err) {
                  handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
                }
              } else {
                setAccessStatus('inactive');
                return;
              }
            } else {
              setAccessStatus('uninvited');
              return;
            }
          }
        }

        unsubUserDoc = onSnapshot(
          userRef,
          (docSnap) => {
            if (!docSnap.exists()) {
              setCurrentUser(null);
              setAccessStatus('uninvited');
              return;
            }
            const profile = { id: docSnap.id, ...docSnap.data() } as UserProfile;
            setCurrentUser(profile);
            setAccessStatus(profile.active ? 'ready' : 'inactive');
          },
          (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}`),
        );
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'ບໍ່ສາມາດກວດສອບສິດການເຂົ້າໃຊ້ໄດ້');
        setAccessStatus('signed_out');
      }
    });

    return () => {
      unsubAuth();
      if (unsubUserDoc) unsubUserDoc();
    };
  }, []);

  const isOwner = useMemo(() => {
    if (!currentUser) return false;
    return currentUser.role === 'Owner' || currentUser.email.toLowerCase() === BOOTSTRAPPED_OWNER_EMAIL;
  }, [currentUser]);

  const hasPerm = useCallback(
    (module: ModuleKey, action: ActionKey = 'view'): boolean => {
      if (!currentUser || !currentUser.active) return false;
      if (isOwner) return true;
      return Boolean(currentUser.permissions?.[module]?.[action]);
    },
    [currentUser, isOwner],
  );

  // Ensure activeView falls back to first permitted module
  useEffect(() => {
    if (accessStatus !== 'ready' || !currentUser) return;
    if (!hasPerm(activeView, 'view')) {
      const order: ModuleKey[] = [
        'dashboard',
        'rooms',
        'notifications',
        'bills',
        'contracts',
        'tenants',
        'repairs',
        'finance',
        'settings',
      ];
      const firstAllowed = order.find((m) => hasPerm(m, 'view'));
      if (firstAllowed) setActiveView(firstAllowed);
    }
  }, [accessStatus, currentUser, activeView, hasPerm]);

  // Real-time Firestore collection subscriptions (gated by permissions)
  useEffect(() => {
    if (accessStatus !== 'ready' || !currentUser) return;
    const unsubs: (() => void)[] = [];

    // Shared settings
    unsubs.push(
      onSnapshot(
        collection(db, 'settings'),
        (snap) => {
          setLoadedSettingIds(snap.docs.map((d) => d.id));
          snap.forEach((d) => {
            const data = d.data() as Record<string, unknown>;
            if (d.id === 'tariffs' || data.kind === 'tariffs') {
              setTariffs({
                id: d.id,
                kind: 'tariffs',
                rentRate: Number(data.rentRate ?? DEFAULT_TARIFFS.rentRate),
                waterPrice: Number(data.waterPrice ?? DEFAULT_TARIFFS.waterPrice),
                electricityPrice: Number(data.electricityPrice ?? DEFAULT_TARIFFS.electricityPrice),
                garbageFee: Number(data.garbageFee ?? DEFAULT_TARIFFS.garbageFee),
              });
            } else if (d.id === 'rentalRules' || data.kind === 'rentalRules') {
              const lines = Array.isArray(data.lines) ? (data.lines as string[]) : DEFAULT_RENTAL_RULES;
              setRentalRules({
                id: d.id,
                kind: 'rentalRules',
                text: String(data.text || lines.join('\n')),
                lines,
              });
            } else if (d.id === 'alertConfig' || data.kind === 'alertConfig') {
              setAlertConfig({
                id: d.id,
                kind: 'alertConfig',
                contractExpiryWarnDays: Number(data.contractExpiryWarnDays ?? 15),
                overdueWarnDays: Number(data.overdueWarnDays ?? 3),
                repairWarnDays: Number(data.repairWarnDays ?? 3),
              });
            } else if (d.id === 'hotelProfile' || data.kind === 'hotelProfile') {
              const nextProfile: HotelProfileSetting = {
                id: d.id,
                kind: 'hotelProfile',
                brandName: String(data.brandName || THAVONE_HOTEL_INFO.managementBrand),
                logoUrl: String(data.logoUrl || ''),
                hotelName: String(data.hotelName || THAVONE_HOTEL_INFO.hotelName),
                tagline: String(data.tagline ?? THAVONE_HOTEL_INFO.tagline),
                location: String(data.location ?? THAVONE_HOTEL_INFO.location),
                phones: String(data.phones ?? THAVONE_HOTEL_INFO.phones),
                email: String(data.email ?? THAVONE_HOTEL_INFO.email),
                checkInTime: String(data.checkInTime ?? THAVONE_HOTEL_INFO.checkInTime),
                checkOutTime: String(data.checkOutTime ?? THAVONE_HOTEL_INFO.checkOutTime),
              };
              setHotelProfile(nextProfile);
              writeCachedJson(CACHED_HOTEL_PROFILE_KEY, nextProfile);
              setBrandHydrated(true);
            }
          });
          if (!snap.docs.some((d) => d.id === 'hotelProfile' || d.data().kind === 'hotelProfile')) {
            setHotelProfile((prev) => (prev.hotelName ? prev : { ...prev, hotelName: THAVONE_HOTEL_INFO.hotelName }));
            setBrandHydrated(true);
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'settings'),
      ),
    );

    if (hasPerm('rooms', 'view')) {
      unsubs.push(
        onSnapshot(
          collection(db, 'rooms'),
          (snap) => {
            const list = snap.docs.map((d) => ({ ...d.data(), id: d.id }) as RoomRecord);
            list.sort((a, b) => a.room.localeCompare(b.room, undefined, { numeric: true }));
            setRooms(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'rooms'),
        ),
      );
      unsubs.push(
        onSnapshot(
          collection(db, 'equipment'),
          (snap) => setEquipment(snap.docs.map((d) => ({ ...d.data(), id: d.id }) as EquipmentRecord)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'equipment'),
        ),
      );
    }

    if (hasPerm('tenants', 'view')) {
      unsubs.push(
        onSnapshot(
          collection(db, 'tenants'),
          (snap) => setTenants(snap.docs.map((d) => ({ ...d.data(), id: d.id }) as TenantRecord)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'tenants'),
        ),
      );
    }

    if (hasPerm('contracts', 'view')) {
      unsubs.push(
        onSnapshot(
          collection(db, 'contracts'),
          (snap) => setContracts(snap.docs.map((d) => ({ ...d.data(), id: d.id }) as ContractRecord)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'contracts'),
        ),
      );
      unsubs.push(
        onSnapshot(
          collection(db, 'bookings'),
          (snap) => {
            const list = snap.docs.map((d) => ({ ...d.data(), id: d.id }) as BookingRecord);
            list.sort((a, b) => String(b.checkIn || '').localeCompare(String(a.checkIn || '')));
            setBookings(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'bookings'),
        ),
      );
    }

    if (hasPerm('bills', 'view')) {
      unsubs.push(
        onSnapshot(
          collection(db, 'bills'),
          (snap) => setBills(snap.docs.map((d) => hydrateBillRecord(d.id, d.data() as Record<string, unknown>))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'bills'),
        ),
      );
    }

    if (hasPerm('repairs', 'view')) {
      unsubs.push(
        onSnapshot(
          collection(db, 'repairs'),
          (snap) => setRepairs(snap.docs.map((d) => ({ ...d.data(), id: d.id }) as RepairRecord)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'repairs'),
        ),
      );
    }

    if (hasPerm('finance', 'view')) {
      unsubs.push(
        onSnapshot(
          collection(db, 'transactions'),
          (snap) => setTransactions(snap.docs.map((d) => ({ ...d.data(), id: d.id }) as TransactionRecord)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'transactions'),
        ),
      );
    }

    if (hasPerm('notifications', 'view')) {
      unsubs.push(
        onSnapshot(
          collection(db, 'notifications'),
          (snap) => setNotifications(snap.docs.map((d) => ({ ...d.data(), id: d.id }) as RoomNotificationRecord)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'notifications'),
        ),
      );
    }

    if (isOwner) {
      unsubs.push(
        onSnapshot(
          collection(db, 'users'),
          (snap) => setUsersList(snap.docs.map((d) => ({ ...d.data(), id: d.id }) as UserProfile)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'users'),
        ),
      );
      unsubs.push(
        onSnapshot(
          collection(db, 'invites'),
          (snap) => setInvitesList(snap.docs.map((d) => ({ ...d.data(), id: d.id }) as StaffInvite)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'invites'),
        ),
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc')),
          (snap) => setAuditLogs(snap.docs.slice(0, 120).map((d) => ({ ...d.data(), id: d.id }) as AuditLogRecord)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'auditLogs'),
        ),
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [accessStatus, currentUser, hasPerm, isOwner]);

  // Publish anonymized hotel tier availability & hotel profile (no PII) when staff loads/updates rooms, contracts, or settings
  useEffect(() => {
    if (accessStatus !== 'ready' || !firebaseUser || !currentUser) return;
    if (!hasPerm('rooms', 'edit') && !hasPerm('settings', 'edit')) return;
    const activeR = rooms.filter((r) => !r.deleted);

    const today = todayIso();
    const resolveTierKey = (roomTypeStr: string): string => {
      const lower = String(roomTypeStr || '').toLowerCase();
      const matched = ROOM_CATEGORY_SPECS.find((spec) =>
        spec.matchTokens.some((tok) => lower.includes(tok)),
      );
      return matched ? matched.key : 'Standard';
    };

    const tiers: PublicRoomTierSummary[] = ROOM_CATEGORY_SPECS.map((spec) => {
      const matchedRooms = activeR.filter((r) => resolveTierKey(r.roomType) === spec.key);
      const vacantCount = matchedRooms.filter((r) => !findRoomContract(contracts, r.room, today)).length;
      const monthlyPrices = matchedRooms.map((r) => getEffectiveRoomRent(r, tariffs.rentRate)).filter((p) => p > 0);
      const minMonthly = monthlyPrices.length > 0 ? Math.min(...monthlyPrices) : spec.defaultMonthly;
      const nightlyEst =
        matchedRooms.length > 0
          ? Math.max(120000, Math.round(minMonthly / 8 / 10000) * 10000)
          : spec.defaultNightly;

      return {
        key: spec.key,
        title: spec.title,
        subtitle: spec.subtitle,
        total: matchedRooms.length,
        vacant: vacantCount,
        pricePerNight: nightlyEst,
        pricePerMonth: minMonthly,
        beds: spec.beds,
        sizeLabel: spec.sizeLabel,
        amenities: spec.amenities,
        imageUrl: spec.imageUrl,
      };
    });

    if (!brandHydrated) return;
    const totalRooms = activeR.length;
    const vacantRooms = activeR.filter((r) => !findRoomContract(contracts, r.room, today)).length;
    const nextBrandName =
      (hotelProfile.brandName || THAVONE_HOTEL_INFO.managementBrand).trim().slice(0, 120) ||
      THAVONE_HOTEL_INFO.managementBrand;
    const nextLogoUrl = String(hotelProfile.logoUrl || '').trim().slice(0, 90000);
    const nextHotelName =
      (hotelProfile.hotelName || THAVONE_HOTEL_INFO.hotelName).trim().slice(0, 150) || THAVONE_HOTEL_INFO.hotelName;
    const nextTagline = String(hotelProfile.tagline ?? THAVONE_HOTEL_INFO.tagline).trim().slice(0, 500);
    const nextLocation = String(hotelProfile.location ?? THAVONE_HOTEL_INFO.location).trim().slice(0, 300);
    const nextPhones = String(hotelProfile.phones ?? THAVONE_HOTEL_INFO.phones).trim().slice(0, 120);
    const nextEmail = String(hotelProfile.email ?? THAVONE_HOTEL_INFO.email).trim().slice(0, 200);
    const nextCheckIn = String(hotelProfile.checkInTime ?? THAVONE_HOTEL_INFO.checkInTime).trim().slice(0, 40);
    const nextCheckOut = String(hotelProfile.checkOutTime ?? THAVONE_HOTEL_INFO.checkOutTime).trim().slice(0, 40);

    const fingerprint = JSON.stringify({
      brandName: nextBrandName,
      logoUrl: nextLogoUrl,
      hotelName: nextHotelName,
      tagline: nextTagline,
      location: nextLocation,
      phones: nextPhones,
      email: nextEmail,
      checkInTime: nextCheckIn,
      checkOutTime: nextCheckOut,
      totalRooms,
      vacantRooms,
      tiers: tiers.map((t) => [t.key, t.total, t.vacant, t.pricePerMonth]),
    });
    const existingFingerprint = publicCatalog
      ? JSON.stringify({
          brandName: publicCatalog.brandName || THAVONE_HOTEL_INFO.managementBrand,
          logoUrl: publicCatalog.logoUrl || '',
          hotelName: publicCatalog.hotelName || '',
          tagline: publicCatalog.tagline || '',
          location: publicCatalog.location || '',
          phones: publicCatalog.phones || '',
          email: publicCatalog.email || '',
          checkInTime: publicCatalog.checkInTime || '',
          checkOutTime: publicCatalog.checkOutTime || '',
          totalRooms: publicCatalog.totalRooms,
          vacantRooms: publicCatalog.vacantRooms,
          tiers: (publicCatalog.tiers || []).map((t) => [t.key, t.total, t.vacant, t.pricePerMonth]),
        })
      : '';
    if (fingerprint === existingFingerprint) return;

    const timer = setTimeout(async () => {
      try {
        const ref = doc(db, 'publicCatalog', PUBLIC_CATALOG_DOC_ID);
        const snap = await getDocFromServer(ref).catch(() => null);
        const payload = {
          brandName: nextBrandName,
          logoUrl: nextLogoUrl,
          hotelName: nextHotelName,
          tagline: nextTagline,
          location: nextLocation,
          phones: nextPhones,
          email: nextEmail,
          checkInTime: nextCheckIn,
          checkOutTime: nextCheckOut,
          totalRooms,
          vacantRooms,
          tiers,
          updatedByUid: firebaseUser.uid,
        };
        if (snap && snap.exists()) {
          await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
        } else {
          await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        }
      } catch {
        // Non-fatal background public catalog sync
      }
    }, 650);

    return () => clearTimeout(timer);
  }, [accessStatus, firebaseUser, currentUser, rooms, contracts, tariffs.rentRate, hotelProfile, publicCatalog, brandHydrated, hasPerm]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'ເຂົ້າສູ່ລະບົບບໍ່ສຳເລັດ');
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const logAudit = useCallback(
    async (module: string, action: string, targetId: string, summary: string) => {
      if (!firebaseUser || !currentUser) return;
      const logId = makeSafeId('log');
      try {
        await setDoc(doc(db, 'auditLogs', logId), {
          actorUid: firebaseUser.uid,
          actorEmail: currentUser.email,
          actorName: currentUser.displayName,
          module: module.slice(0, 60),
          action: action.slice(0, 60),
          targetId: targetId.slice(0, 128),
          summary: summary.slice(0, 500),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Audit log write skipped:', err);
      }
    },
    [firebaseUser, currentUser],
  );

  const sanitizeFirestorePayload = useCallback((val: unknown): unknown => {
    if (typeof val === 'number') {
      return Number.isFinite(val) ? val : 0;
    }
    if (Array.isArray(val)) {
      return val.map((item) => sanitizeFirestorePayload(item)).filter((item) => item !== undefined);
    }
    if (val !== null && typeof val === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        if (v !== undefined) {
          out[k] = sanitizeFirestorePayload(v);
        }
      }
      return out;
    }
    return val;
  }, []);

  const isTimestampLike = (v: unknown): boolean =>
    typeof v === 'object' &&
    v !== null &&
    ('seconds' in v || typeof (v as { toDate?: unknown }).toDate === 'function');

  const isValidIdStr = (v: unknown): boolean =>
    typeof v === 'string' && v.length >= 1 && v.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(v);

  const canUpdateExistingDoc = (
    col: string,
    existingDoc: Record<string, unknown>,
    nextData: Record<string, unknown>,
  ): boolean => {
    if (!isTimestampLike(existingDoc.createdAt)) return false;
    const allowed = COLLECTION_ALLOWED_KEYS[col];
    if (allowed) {
      for (const k of Object.keys(existingDoc)) {
        if (!allowed.has(k)) return false;
      }
    }
    if (col === 'notifications') {
      if (!isValidIdStr(existingDoc.sentByUid)) return false;
    } else if (col === 'settings') {
      if (existingDoc.kind !== nextData.kind) return false;
    } else {
      if (!isValidIdStr(existingDoc.createdByUid)) return false;
    }
    if (['equipment', 'contracts', 'bills', 'repairs'].includes(col)) {
      if (!isValidIdStr(existingDoc.roomId) || (nextData.roomId && existingDoc.roomId !== nextData.roomId)) {
        return false;
      }
    }
    if (col === 'contracts') {
      if (!isValidIdStr(existingDoc.tenantId) || (nextData.tenantId && existingDoc.tenantId !== nextData.tenantId)) {
        return false;
      }
    }
    return true;
  };

  const buildSafeUpdatePayload = (col: string, cleanData: Record<string, unknown>) => {
    const updatePayload: Record<string, unknown> = { ...cleanData };
    delete updatePayload.createdAt;
    delete updatePayload.createdByUid;
    if (col === 'notifications') delete updatePayload.sentByUid;
    if (['equipment', 'contracts', 'bills', 'repairs'].includes(col)) delete updatePayload.roomId;
    if (col === 'contracts') delete updatePayload.tenantId;
    if (col === 'settings') delete updatePayload.kind;
    return updatePayload;
  };

  const safeReplaceDocWithBackup = async (
    targetRef: ReturnType<typeof doc>,
    existingDoc: Record<string, unknown>,
    replacementPayload: Record<string, unknown>,
    colName?: string,
    onPhase?: (phase: 'delete' | 'create' | 'restore') => void,
  ) => {
    const cleanReplacement = { ...replacementPayload };
    delete cleanReplacement.id;
    delete cleanReplacement.createdAt;
    delete cleanReplacement.updatedAt;
    onPhase?.('delete');
    await deleteDoc(targetRef);
    try {
      onPhase?.('create');
      await setDoc(targetRef, {
        ...cleanReplacement,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (replaceErr) {
      onPhase?.('restore');
      const uidFallback = firebaseUser?.uid || String(cleanReplacement.createdByUid || '');
      const rawBackup: Record<string, unknown> = {
        ...(colName ? pickAllowedKeys(colName, existingDoc) : existingDoc),
      };
      delete rawBackup.id;
      if (colName === 'notifications') {
        rawBackup.sentByUid = uidFallback;
      } else if (colName === 'settings') {
        rawBackup.updatedByUid = uidFallback;
      } else if (uidFallback) {
        rawBackup.createdByUid = uidFallback;
      }
      const safeBackup =
        colName === 'bills'
          ? prepareCanonicalBillPayload(rawBackup, uidFallback, { compact: true, preserveExplicitTotals: true })
          : rawBackup;
      await setDoc(targetRef, {
        ...safeBackup,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      throw replaceErr;
    }
  };

  const upsertDoc = useCallback(
    async <T extends { id?: string }>(
      colName: string,
      id: string,
      data: Omit<T, 'id' | 'createdAt' | 'updatedAt'>,
      isNew: boolean,
      auditSummary?: { module: string; action: string; summary: string },
    ) => {
      if (!firebaseUser) return;
      const isValidIdStr = (v: unknown): boolean =>
        typeof v === 'string' && v.length >= 1 && v.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(v);

      const rawSafeData = sanitizeFirestorePayload(stripUndefined(data as Record<string, unknown>)) as Record<string, unknown>;
      let safeData = pickAllowedKeys(colName, rawSafeData);
      if (isNew && ['rooms', 'equipment', 'tenants', 'contracts', 'bills', 'repairs', 'transactions'].includes(colName)) {
        safeData.createdByUid = firebaseUser.uid;
      }
      if (['equipment', 'contracts', 'bills', 'repairs'].includes(colName)) {
        const rawRoomId = String(safeData.roomId || '').trim();
        if (!isValidIdStr(rawRoomId)) {
          const fallbackRoomKey = normalizeRoomKey(String(safeData.room || '')).replace(/[^a-zA-Z0-9_-]/g, '_');
          safeData.roomId = `room_${fallbackRoomKey || 'default'}`.slice(0, 128);
        }
      }
      if (colName === 'bills') {
        safeData = prepareCanonicalBillPayload(safeData, firebaseUser.uid, {
          compact: isNew,
          preserveExplicitTotals: false,
        });
      }
      if (colName === 'contracts') {
        const rawTenantId = String(safeData.tenantId || '').trim();
        if (!isValidIdStr(rawTenantId)) {
          safeData.tenantId = makeSafeId('tenant');
        }
      }

      const ensureParentEntitiesForOwner = async (forceCreateIfUnreadable = false) => {
        if (!isOwner) return;
        if (['equipment', 'contracts', 'bills', 'repairs'].includes(colName)) {
          const rId = String(safeData.roomId || '').trim();
          if (isValidIdStr(rId) && !(colName === 'repairs' && rId === 'COMMON')) {
            const roomRef = doc(db, 'rooms', rId);
            const roomSnap = forceCreateIfUnreadable
              ? await getDocFromServer(roomRef).catch(() => null)
              : await getDocFromServer(roomRef).catch(() => getDoc(roomRef)).catch(() => null);
            if ((roomSnap && !roomSnap.exists()) || (forceCreateIfUnreadable && !roomSnap)) {
              try {
                await setDoc(roomRef, {
                  room: String(safeData.room || rId).slice(0, 40) || rId.slice(0, 40),
                  roomType: 'Standard',
                  notes: '',
                  deleted: false,
                  createdByUid: firebaseUser.uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              } catch (roomErr) {
                console.error('Failed to ensure parent room before child write:', { roomId: rId, colName, id, roomErr });
                handleFirestoreError(roomErr, OperationType.CREATE, `rooms/${rId}`);
              }
            }
          }
        }
        if (colName === 'contracts') {
          const tId = String(safeData.tenantId || '').trim();
          if (isValidIdStr(tId)) {
            const tenantRef = doc(db, 'tenants', tId);
            const tenantSnap = forceCreateIfUnreadable
              ? await getDocFromServer(tenantRef).catch(() => null)
              : await getDocFromServer(tenantRef).catch(() => getDoc(tenantRef)).catch(() => null);
            if ((tenantSnap && !tenantSnap.exists()) || (forceCreateIfUnreadable && !tenantSnap)) {
              try {
                await setDoc(tenantRef, {
                  name: String(safeData.tenantName || 'ຜູ້ເຊົ່າ').slice(0, 150) || 'ຜູ້ເຊົ່າ',
                  phone: String(safeData.phone || '').slice(0, 40),
                  deleted: false,
                  createdByUid: firebaseUser.uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              } catch (tenantErr) {
                console.error('Failed to ensure parent tenant before contract write:', { tenantId: tId, id, tenantErr });
                handleFirestoreError(tenantErr, OperationType.CREATE, `tenants/${tId}`);
              }
            }
          }
        }
      };

      const diagnoseBillForRules = (payload: Record<string, unknown>, isCreateOp: boolean): string[] => {
        if (colName !== 'bills') return [];
        const issues: string[] = [];
        const allowed = COLLECTION_ALLOWED_KEYS.bills;
        for (const k of Object.keys(payload)) {
          if (!allowed.has(k)) issues.push(`extra_key:${k}`);
        }
        const req = ['roomId', 'room', 'month', 'periodFrom', 'periodTo', 'totalDue', 'totalPaid', 'balance', 'billStatus', 'deleted', 'createdByUid'];
        for (const k of req) {
          if (!(k in payload) || payload[k] === undefined) issues.push(`missing_req:${k}`);
        }
        if (!isValidIdStr(payload.roomId)) issues.push(`bad_roomId:${String(payload.roomId)}`);
        if (typeof payload.room !== 'string' || payload.room.length < 1 || payload.room.length > 40) issues.push(`bad_room:${String(payload.room)}`);
        if (typeof payload.month !== 'string' || payload.month.length !== 7) issues.push(`bad_month:${String(payload.month)}`);
        if (typeof payload.periodFrom !== 'string' || payload.periodFrom.length !== 10) issues.push(`bad_periodFrom:${String(payload.periodFrom)}`);
        if (typeof payload.periodTo !== 'string' || payload.periodTo.length !== 10) issues.push(`bad_periodTo:${String(payload.periodTo)}`);
        if (!['draft', 'issued', 'closed'].includes(String(payload.billStatus))) issues.push(`bad_status:${String(payload.billStatus)}`);
        if (typeof payload.deleted !== 'boolean') issues.push(`bad_deleted:${typeof payload.deleted}`);
        if (!isValidIdStr(payload.createdByUid)) issues.push(`bad_createdByUid:${String(payload.createdByUid)}`);
        if (isCreateOp && payload.createdByUid !== firebaseUser.uid) {
          issues.push(`uid_mismatch:${String(payload.createdByUid)}!=${firebaseUser.uid}`);
        }
        const strBounds: Array<[string, number]> = [
          ['tenantId', 128],
          ['tenantName', 150],
          ['contractId', 128],
          ['issuedAt', 10],
          ['closedAt', 10],
          ['notes', 1500],
          ['rentPaidAt', 10],
          ['rentExclusionReason', 200],
          ['otherNote', 300],
        ];
        for (const [k, maxLen] of strBounds) {
          if (k in payload && (typeof payload[k] !== 'string' || (payload[k] as string).length > maxLen)) {
            issues.push(`bad_str:${k}=${typeof payload[k]}:${String(payload[k]).length}`);
          }
        }
        for (const boolKey of ['rentExcluded', 'otherEnabled', 'finalBill']) {
          if (boolKey in payload && typeof payload[boolKey] !== 'boolean') {
            issues.push(`bad_bool:${boolKey}=${typeof payload[boolKey]}`);
          }
        }
        for (const numKey of ['periodMonths', 'totalDue', 'totalPaid', 'balance', 'rentRate', 'discountAmount', 'rentDue', 'rentPaid', 'waterBefore', 'waterAfter', 'waterRate', 'waterUsage', 'waterExtra', 'waterDue', 'waterPaid', 'electricityBefore', 'electricityAfter', 'electricityRate', 'electricityUsage', 'electricityExtra', 'electricityDue', 'electricityPaid', 'garbageDue', 'garbagePaid', 'utilityDue', 'utilityPaid', 'otherDue', 'otherPaid']) {
          if (numKey in payload && (typeof payload[numKey] !== 'number' || !Number.isFinite(payload[numKey] as number))) {
            issues.push(`bad_num:${numKey}=${String(payload[numKey])}`);
          }
        }
        if ('paymentReceipts' in payload) {
          if (!Array.isArray(payload.paymentReceipts)) {
            issues.push('bad_paymentReceipts_type');
          } else if (payload.paymentReceipts.length > 100) {
            issues.push(`bad_paymentReceipts_len:${payload.paymentReceipts.length}`);
          } else if (payload.paymentReceipts.length > 0 && (payload.paymentReceipts[0] === null || typeof payload.paymentReceipts[0] !== 'object' || Array.isArray(payload.paymentReceipts[0]))) {
            issues.push(`bad_paymentReceipts_0:${typeof payload.paymentReceipts[0]}`);
          }
        }
        if ('revisionHistory' in payload) {
          if (!Array.isArray(payload.revisionHistory)) {
            issues.push('bad_revisionHistory_type');
          } else if (payload.revisionHistory.length > 100) {
            issues.push(`bad_revisionHistory_len:${payload.revisionHistory.length}`);
          } else if (payload.revisionHistory.length > 0 && (payload.revisionHistory[0] === null || typeof payload.revisionHistory[0] !== 'object' || Array.isArray(payload.revisionHistory[0]))) {
            issues.push(`bad_revisionHistory_0:${typeof payload.revisionHistory[0]}`);
          }
        }
        return issues;
      };

      const targetRef = doc(db, colName, id);
      const writePayload = async () => {
        if (isNew) {
          await setDoc(targetRef, {
            ...safeData,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const updateData: Record<string, unknown> = { ...safeData };
          delete updateData.createdAt;
          delete updateData.createdByUid;
          if (colName === 'notifications') delete updateData.sentByUid;
          if (['equipment', 'contracts', 'bills', 'repairs'].includes(colName)) delete updateData.roomId;
          if (colName === 'contracts') delete updateData.tenantId;
          if (colName === 'settings') delete updateData.kind;
          await updateDoc(targetRef, {
            ...updateData,
            updatedAt: serverTimestamp(),
          });
        }
      };

      try {
        if (isNew) {
          await ensureParentEntitiesForOwner(false);
        }
        await writePayload();
        if (auditSummary) {
          await logAudit(auditSummary.module, auditSummary.action, id, auditSummary.summary);
        }
      } catch (err) {
        let recovered = false;
        let finalError: unknown = err;
        let diagnosticTag = '';
        if (isOwner) {
          let recoveryStep = 'ensure_parents';
          let debugLiveExists: boolean | null = null;
          let debugLiveKeys: string[] = [];
          let debugLiveCreatedAtType = 'none';
          let debugRoomExistsOnServer: boolean | null = null;
          let debugViolations: string[] = [];
          const errCodeOf = (e: unknown) => (e as { code?: string } | null)?.code || (e instanceof Error ? e.message.slice(0, 40) : 'err');
          const origWriteErrCode = errCodeOf(err);
          let inplaceErrCode = '';
          let overwriteErrCode = '';
          let replacePhase = '';
          let debugLiveData: Record<string, unknown> | null = null;
          let debugReplacePayload: Record<string, unknown> | null = null;
          try {
            await ensureParentEntitiesForOwner(true);
            recoveryStep = 'fetch_live';
            const liveSnap = await getDocFromServer(targetRef).catch(() => getDoc(targetRef)).catch(() => null);
            debugLiveExists = liveSnap ? liveSnap.exists() : null;
            const recoveryDataCompact =
              colName === 'bills'
                ? prepareCanonicalBillPayload(safeData, firebaseUser.uid, { compact: true, preserveExplicitTotals: false })
                : safeData;

            if (liveSnap && liveSnap.exists()) {
              const liveData = liveSnap.data() as Record<string, unknown>;
              debugLiveData = liveData;
              debugLiveKeys = Object.keys(liveData);
              debugLiveCreatedAtType =
                liveData.createdAt === undefined
                  ? 'missing'
                  : isTimestampLike(liveData.createdAt)
                    ? 'timestamp'
                    : typeof liveData.createdAt;
              const resolvedUid = isValidIdStr(liveData.createdByUid) ? String(liveData.createdByUid) : firebaseUser.uid;
              const resolvedRoomId =
                colName === 'bills'
                  ? String(recoveryDataCompact.roomId || (isValidIdStr(liveData.roomId) ? liveData.roomId : ''))
                  : isValidIdStr(liveData.roomId)
                    ? String(liveData.roomId)
                    : String(recoveryDataCompact.roomId || '');
              if (colName === 'bills' && isValidIdStr(resolvedRoomId)) {
                recoveryStep = 'ensure_resolved_room';
                const rRef = doc(db, 'rooms', resolvedRoomId);
                let rSnap = await getDocFromServer(rRef).catch(() => null);
                debugRoomExistsOnServer = Boolean(rSnap && rSnap.exists());
                if (!rSnap || !rSnap.exists()) {
                  await setDoc(rRef, {
                    room: String(recoveryDataCompact.room || resolvedRoomId).slice(0, 40) || resolvedRoomId.slice(0, 40),
                    roomType: 'Standard',
                    notes: '',
                    deleted: false,
                    createdByUid: firebaseUser.uid,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                  rSnap = await getDocFromServer(rRef).catch(() => null);
                  debugRoomExistsOnServer = Boolean(rSnap && rSnap.exists());
                }
              }
              const canonicalUpdate =
                colName === 'bills'
                  ? prepareCanonicalBillPayload(
                      { ...recoveryDataCompact, createdByUid: resolvedUid, roomId: resolvedRoomId },
                      resolvedUid,
                      { compact: false, preserveExplicitTotals: false },
                    )
                  : recoveryDataCompact;
              const canonicalReplace =
                colName === 'bills'
                  ? prepareCanonicalBillPayload(
                      { ...recoveryDataCompact, createdByUid: resolvedUid, roomId: resolvedRoomId },
                      resolvedUid,
                      { compact: true, preserveExplicitTotals: false },
                    )
                  : { ...recoveryDataCompact, createdByUid: resolvedUid };
              debugReplacePayload = canonicalReplace;
              if (colName === 'bills') {
                const billPatch: Record<string, unknown> = {
                  ...canonicalUpdate,
                  ...(isTimestampLike(liveData.createdAt) ? {} : { createdAt: serverTimestamp() }),
                  updatedAt: serverTimestamp(),
                };
                debugViolations = diagnoseBillForRules(canonicalUpdate, false);
                recoveryStep = 'update_bill_inplace';
                try {
                  await updateDoc(targetRef, billPatch);
                } catch (inplaceErr) {
                  inplaceErrCode = errCodeOf(inplaceErr);
                  recoveryStep = 'set_overwrite_bill';
                  try {
                    await setDoc(targetRef, {
                      ...canonicalReplace,
                      createdAt: isTimestampLike(liveData.createdAt) ? liveData.createdAt : serverTimestamp(),
                      updatedAt: serverTimestamp(),
                    });
                  } catch (overwriteErr) {
                    overwriteErrCode = errCodeOf(overwriteErr);
                    debugViolations = diagnoseBillForRules(canonicalReplace, true);
                    if (overwriteErrCode === 'permission-denied') {
                      throw overwriteErr;
                    }
                    recoveryStep = 'replace_bill_delete_create';
                    await safeReplaceDocWithBackup(targetRef, liveData, canonicalReplace, colName, (ph) => {
                      replacePhase = ph;
                    });
                  }
                }
              } else if (canUpdateExistingDoc(colName, liveData, canonicalUpdate)) {
                recoveryStep = 'update_doc';
                try {
                  await updateDoc(targetRef, {
                    ...buildSafeUpdatePayload(colName, canonicalUpdate),
                    updatedAt: serverTimestamp(),
                  });
                } catch {
                  recoveryStep = 'replace_doc';
                  await safeReplaceDocWithBackup(targetRef, liveData, canonicalReplace, colName);
                }
              } else {
                const _unusedUid = resolvedUid;
                void _unusedUid;
                recoveryStep = 'replace_legacy_doc';
                await safeReplaceDocWithBackup(targetRef, liveData, canonicalReplace, colName);
              }
            } else {
              recoveryStep = 'create_missing';
              const createPayload: Record<string, unknown> = {
                ...recoveryDataCompact,
                createdByUid: firebaseUser.uid,
              };
              if (colName === 'bills' && isValidIdStr(String(createPayload.roomId || ''))) {
                const rRef = doc(db, 'rooms', String(createPayload.roomId));
                const rSnap = await getDocFromServer(rRef).catch(() => null);
                debugRoomExistsOnServer = Boolean(rSnap && rSnap.exists());
              }
              debugViolations = diagnoseBillForRules(createPayload, true);
              await setDoc(targetRef, {
                ...createPayload,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            recovered = true;
            if (auditSummary) {
              await logAudit(auditSummary.module, auditSummary.action, id, auditSummary.summary);
            }
          } catch (recoveryErr) {
            finalError = recoveryErr;
            const recCode = (recoveryErr as { code?: string } | null)?.code || '';
            const recMsg = recoveryErr instanceof Error ? recoveryErr.message : String(recoveryErr);
            const changedSummary: Record<string, unknown> = {};
            const payloadShape: Record<string, unknown> = {};
            const shapeOf = (v: unknown): unknown => {
              if (v === null || v === undefined) return String(v);
              if (typeof v === 'string') return `str(${v.length}):${v.slice(0, 24)}`;
              if (typeof v === 'number' || typeof v === 'boolean') return v;
              if (Array.isArray(v)) return `arr(${v.length}:${v.length > 0 ? typeof v[0] : '-'})`;
              if (isTimestampLike(v)) return 'timestamp';
              return typeof v;
            };
            if (colName === 'bills' && debugReplacePayload) {
              for (const k of Object.keys(debugReplacePayload)) {
                payloadShape[k] = shapeOf(debugReplacePayload[k]);
              }
            }
            if (colName === 'bills' && debugLiveData && debugReplacePayload) {
              for (const k of Object.keys(debugReplacePayload)) {
                if (k === 'createdAt' || k === 'updatedAt') continue;
                const a = JSON.stringify(debugLiveData[k]);
                const b = JSON.stringify(debugReplacePayload[k]);
                if (a !== b) {
                  changedSummary[k] = debugReplacePayload[k];
                }
              }
            }
            const changedKeysList = Object.keys(changedSummary);
            const rcpt0Type =
              Array.isArray(debugReplacePayload?.paymentReceipts) && debugReplacePayload.paymentReceipts.length > 0
                ? typeof debugReplacePayload.paymentReceipts[0]
                : 'none';
            const rev0Type =
              Array.isArray(debugReplacePayload?.revisionHistory) && debugReplacePayload.revisionHistory.length > 0
                ? typeof debugReplacePayload.revisionHistory[0]
                : 'none';
            const uidMatch =
              debugReplacePayload && typeof debugReplacePayload.createdByUid === 'string'
                ? debugReplacePayload.createdByUid === firebaseUser.uid
                : null;
            const billDiag =
              colName === 'bills'
                ? `, st=${String(safeData.billStatus)}, iss=${String(safeData.issuedAt || '')}, cls=${String(safeData.closedAt || '')}, rcpt=${Array.isArray(safeData.paymentReceipts) ? safeData.paymentReceipts.length : 0}:${rcpt0Type}, rev=${Array.isArray(safeData.revisionHistory) ? safeData.revisionHistory.length : 0}:${rev0Type}, uidEq=${String(uidMatch)}, diff=${changedKeysList.join('|') || 'none'}`
                : '';
            diagnosticTag = ` [step=${recoveryStep}${replacePhase ? `:${replacePhase}` : ''}, w=${origWriteErrCode}, u=${inplaceErrCode || 'ok'}, s=${overwriteErrCode || 'ok'}, code=${recCode || 'err'}, live=${String(debugLiveExists)}, cat=${debugLiveCreatedAtType}, room=${String(debugRoomExistsOnServer)}, v=${debugViolations.join('|') || 'none'}${billDiag}]`;
            console.error('Firestore upsertDoc recovery failed:', {
              path: `${colName}/${id}`,
              isNew,
              step: recoveryStep,
              replacePhase,
              origWriteErrCode,
              inplaceErrCode,
              overwriteErrCode,
              errCode: recCode,
              errMsg: recMsg,
              liveExists: debugLiveExists,
              liveCreatedAtType: debugLiveCreatedAtType,
              roomExistsOnServer: debugRoomExistsOnServer,
              violations: debugViolations,
              changedKeys: changedKeysList,
              changedSummary: colName === 'bills' ? changedSummary : undefined,
              payloadShape: colName === 'bills' ? payloadShape : undefined,
              liveRoomId: debugLiveData?.roomId,
              liveCreatedByUid: debugLiveData?.createdByUid,
              authUid: firebaseUser.uid,
              billStatus: safeData.billStatus,
              issuedAt: safeData.issuedAt,
              closedAt: safeData.closedAt,
              receiptsCount: Array.isArray(safeData.paymentReceipts) ? safeData.paymentReceipts.length : 0,
              revisionsCount: Array.isArray(safeData.revisionHistory) ? safeData.revisionHistory.length : 0,
              liveKeys: debugLiveKeys,
            });
          }
        }
        if (!recovered) {
          const origCode = (err as { code?: string } | null)?.code || '';
          const origMsg = err instanceof Error ? err.message : String(err);
          console.error('Firestore upsertDoc failed:', {
            path: `${colName}/${id}`,
            isNew,
            errCode: origCode,
            errMsg: origMsg,
            roomId: safeData.roomId,
            keyCount: Object.keys(safeData).length,
          });
          const enrichedErr =
            diagnosticTag && finalError instanceof Error
              ? new Error(`${finalError.message}${diagnosticTag}`)
              : finalError;
          handleFirestoreError(enrichedErr, isNew ? OperationType.CREATE : OperationType.UPDATE, `${colName}/${id}`);
        }
      }
    },
    [firebaseUser, currentUser, isOwner, logAudit, sanitizeFirestorePayload],
  );

  const patchDoc = useCallback(
    async (
      colName: string,
      id: string,
      fields: Record<string, unknown>,
      auditSummary?: { module: string; action: string; summary: string },
    ) => {
      if (!firebaseUser) return;
      const safeFields = sanitizeFirestorePayload(stripUndefined(fields)) as Record<string, unknown>;
      const targetRef = doc(db, colName, id);
      try {
        await updateDoc(targetRef, {
          ...safeFields,
          updatedAt: serverTimestamp(),
        });
        if (auditSummary) {
          await logAudit(auditSummary.module, auditSummary.action, id, auditSummary.summary);
        }
      } catch (err) {
        let recovered = false;
        let recoveryDiag = '';
        if (isOwner) {
          let recoveryStep = 'init';
          let debugRoomId = '';
          let debugCanUpdate: boolean | null = null;
          let debugLiveExists = false;
          let debugLiveKeys: string[] = [];
          try {
            recoveryStep = 'fetch_live';
            const liveSnap = await getDocFromServer(targetRef).catch(() => getDoc(targetRef)).catch(() => null);
            const cachedBill = colName === 'bills' ? billsByIdRef.current.get(id) : undefined;
            const liveData =
              liveSnap && liveSnap.exists()
                ? (liveSnap.data() as Record<string, unknown>)
                : cachedBill && !cachedBill.deleted
                  ? ({ ...cachedBill } as unknown as Record<string, unknown>)
                  : null;
            debugLiveExists = Boolean(liveSnap && liveSnap.exists());

            if (liveData) {
              debugLiveKeys = Object.keys(liveData);
              const merged = { ...liveData, ...safeFields };
              delete merged.id;

              const ensureRoomOnServer = async (rId: string, rName: string) => {
                if (!rId || (colName === 'repairs' && rId === 'COMMON')) return;
                const roomRef = doc(db, 'rooms', rId);
                const srvRoomSnap = await getDocFromServer(roomRef).catch(() => null);
                if (srvRoomSnap && srvRoomSnap.exists()) return;
                await setDoc(roomRef, {
                  room: String(rName || rId).slice(0, 40) || rId.slice(0, 40),
                  roomType: 'Standard',
                  notes: '',
                  deleted: false,
                  createdByUid: firebaseUser.uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              };

              if (['equipment', 'contracts', 'bills', 'repairs'].includes(colName)) {
                recoveryStep = 'ensure_room';
                const rId = String(merged.roomId || '').trim();
                const validRoomId =
                  /^[a-zA-Z0-9_-]{1,128}$/.test(rId)
                    ? rId
                    : `room_${normalizeRoomKey(String(merged.room || '')).replace(/[^a-zA-Z0-9_-]/g, '_') || 'default'}`.slice(0, 128);
                merged.roomId = validRoomId;
                debugRoomId = validRoomId;
                await ensureRoomOnServer(validRoomId, String(merged.room || validRoomId));
              }
              if (colName === 'contracts') {
                recoveryStep = 'ensure_tenant';
                const tId = String(merged.tenantId || '').trim();
                const validTenantId = /^[a-zA-Z0-9_-]{1,128}$/.test(tId) ? tId : makeSafeId('tenant');
                merged.tenantId = validTenantId;
                const tenantRef = doc(db, 'tenants', validTenantId);
                const tenantSnap = await getDocFromServer(tenantRef).catch(() => null);
                if (!tenantSnap || !tenantSnap.exists()) {
                  await setDoc(tenantRef, {
                    name: String(merged.tenantName || 'ຜູ້ເຊົ່າ').slice(0, 150) || 'ຜູ້ເຊົ່າ',
                    phone: String(merged.phone || '').slice(0, 40),
                    deleted: false,
                    createdByUid: firebaseUser.uid,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  }).catch(() => {});
                }
              }
              const resolvedUid = isValidIdStr(liveData.createdByUid) ? String(liveData.createdByUid) : firebaseUser.uid;
              if (colName === 'notifications') {
                merged.sentByUid = isValidIdStr(liveData.sentByUid) ? liveData.sentByUid : firebaseUser.uid;
              } else if (colName === 'settings') {
                merged.updatedByUid = firebaseUser.uid;
              } else {
                merged.createdByUid = resolvedUid;
              }

              const canonicalFull =
                colName === 'bills'
                  ? prepareCanonicalBillPayload(merged, resolvedUid, {
                      compact: false,
                      preserveExplicitTotals: false,
                    })
                  : pickAllowedKeys(colName, merged);

              const canonicalReplace =
                colName === 'bills'
                  ? prepareCanonicalBillPayload(
                      { ...merged, createdByUid: resolvedUid },
                      resolvedUid,
                      { compact: true, preserveExplicitTotals: false },
                    )
                  : {
                      ...pickAllowedKeys(colName, merged),
                      ...(colName === 'notifications'
                        ? { sentByUid: firebaseUser.uid }
                        : colName === 'settings'
                          ? { updatedByUid: firebaseUser.uid }
                          : { createdByUid: resolvedUid }),
                    };

              if (debugLiveExists) {
                debugCanUpdate = canUpdateExistingDoc(colName, liveData, canonicalFull);
                if (colName === 'bills') {
                  recoveryStep = 'update_bill_inplace';
                  try {
                    await updateDoc(targetRef, {
                      ...canonicalFull,
                      ...(isTimestampLike(liveData.createdAt) ? {} : { createdAt: serverTimestamp() }),
                      updatedAt: serverTimestamp(),
                    });
                  } catch {
                    recoveryStep = 'set_overwrite_bill';
                    try {
                      await setDoc(targetRef, {
                        ...canonicalReplace,
                        createdAt: isTimestampLike(liveData.createdAt) ? liveData.createdAt : serverTimestamp(),
                        updatedAt: serverTimestamp(),
                      });
                    } catch (overwriteErr) {
                      const owCode = (overwriteErr as { code?: string } | null)?.code || '';
                      if (owCode === 'permission-denied') {
                        throw overwriteErr;
                      }
                      recoveryStep = 'replace_bill_after_inplace_fail';
                      await safeReplaceDocWithBackup(targetRef, liveData, canonicalReplace, colName);
                    }
                  }
                } else if (debugCanUpdate) {
                  recoveryStep = 'update_doc';
                  try {
                    await updateDoc(targetRef, {
                      ...buildSafeUpdatePayload(colName, canonicalFull),
                      updatedAt: serverTimestamp(),
                    });
                  } catch {
                    recoveryStep = 'replace_after_update_fail';
                    await safeReplaceDocWithBackup(targetRef, liveData, canonicalReplace, colName);
                  }
                } else {
                  recoveryStep = 'replace_legacy';
                  await safeReplaceDocWithBackup(targetRef, liveData, canonicalReplace, colName);
                }
              } else {
                recoveryStep = 'recreate_missing_bill';
                await setDoc(targetRef, {
                  ...canonicalReplace,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }

              recovered = true;
              if (auditSummary) {
                await logAudit(auditSummary.module, auditSummary.action, id, auditSummary.summary);
              }
            }
          } catch (recoveryErr) {
            const recCode = (recoveryErr as { code?: string } | null)?.code || '';
            const recMsg = recoveryErr instanceof Error ? recoveryErr.message : String(recoveryErr);
            recoveryDiag = ` [step=${recoveryStep}, code=${recCode || 'err'}, roomId=${debugRoomId || 'none'}, live=${debugLiveExists}]`;
            console.error('Firestore patchDoc recovery failed:', {
              path: `${colName}/${id}`,
              step: recoveryStep,
              errCode: recCode,
              errMsg: recMsg,
              roomId: debugRoomId,
              canUpdate: debugCanUpdate,
              liveExists: debugLiveExists,
              liveKeys: debugLiveKeys,
              keys: Object.keys(safeFields),
            });
          }
        }
        if (!recovered) {
          console.error('Firestore patchDoc failed:', {
            path: `${colName}/${id}`,
            keys: Object.keys(safeFields),
            data: safeFields,
          });
          const baseErrMsg = err instanceof Error ? err.message : String(err);
          const finalErr = recoveryDiag ? new Error(`${baseErrMsg}${recoveryDiag}`) : err;
          handleFirestoreError(finalErr, OperationType.UPDATE, `${colName}/${id}`);
        }
      }
    },
    [firebaseUser, isOwner, logAudit, sanitizeFirestorePayload],
  );

  const softDeleteDoc = useCallback(
    async (
      colName: string,
      id: string,
      auditSummary?: { module: string; action: string; summary: string },
    ) => {
      if (!firebaseUser) return;
      try {
        await updateDoc(doc(db, colName, id), {
          deleted: true,
          updatedAt: serverTimestamp(),
        });
        if (auditSummary) {
          await logAudit(auditSummary.module, auditSummary.action, id, auditSummary.summary);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `${colName}/${id}`);
      }
    },
    [firebaseUser, logAudit],
  );

  const hardDeleteDoc = useCallback(
    async (colName: string, id: string) => {
      if (!firebaseUser) return;
      try {
        await deleteDoc(doc(db, colName, id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `${colName}/${id}`);
      }
    },
    [firebaseUser],
  );

  const systemAlerts = useMemo(
    () =>
      scanSystemAlerts({
        rooms,
        tenants,
        contracts,
        bills,
        repairs,
        tariffs,
        alertConfig,
      }),
    [rooms, tenants, contracts, bills, repairs, tariffs, alertConfig],
  );

  const commitBatchOps = useCallback(
    async (
      phase1Ops: { col: string; id: string; data: Record<string, unknown> }[],
      phase2Ops: { col: string; id: string; data: Record<string, unknown> }[],
    ) => {
      const buildUpdatePayload = buildSafeUpdatePayload;

      const stripDeep = (val: unknown): unknown => {
        if (typeof val === 'number') {
          return Number.isFinite(val) ? val : 0;
        }
        if (Array.isArray(val)) {
          return val.map((item) => stripDeep(item)).filter((item) => item !== undefined);
        }
        if (val !== null && typeof val === 'object') {
          const out: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
            if (v !== undefined) {
              out[k] = stripDeep(v);
            }
          }
          return out;
        }
        return val;
      };

      const dedupeOps = (list: { col: string; id: string; data: Record<string, unknown> }[]) => {
        const map = new Map<string, { col: string; id: string; data: Record<string, unknown> }>();
        for (const item of list) {
          map.set(`${item.col}/${item.id}`, item);
        }
        return Array.from(map.values());
      };

      const ownerUid = firebaseUser?.uid || '';
      let p1 = dedupeOps(phase1Ops);
      const p2 = dedupeOps(phase2Ops);
      const cols = Array.from(new Set([...p1, ...p2, { col: 'rooms' }, { col: 'tenants' }].map((op) => op.col)));

      const existingMap = new Map<string, Map<string, Record<string, unknown>>>();
      const listFailedCols = new Set<string>();
      await Promise.all(
        cols.map(async (colName) => {
          const colMap = new Map<string, Record<string, unknown>>();
          try {
            const snap = await getDocs(collection(db, colName));
            snap.forEach((d) => {
              colMap.set(d.id, d.data() as Record<string, unknown>);
            });
          } catch {
            listFailedCols.add(colName);
          }
          existingMap.set(colName, colMap);
        }),
      );

      // Ensure every parent roomId / tenantId referenced in phase 2 exists in Firestore or phase 1
      const p1RoomIds = new Set(p1.filter((op) => op.col === 'rooms').map((op) => op.id));
      const p1TenantIds = new Set(p1.filter((op) => op.col === 'tenants').map((op) => op.id));
      const liveRooms = existingMap.get('rooms') || new Map<string, Record<string, unknown>>();
      const liveTenants = existingMap.get('tenants') || new Map<string, Record<string, unknown>>();
      const extraParents: { col: string; id: string; data: Record<string, unknown> }[] = [];

      for (const op of p2) {
        if (['equipment', 'contracts', 'bills', 'repairs'].includes(op.col)) {
          const rId = String(op.data.roomId || '').trim();
          if (rId && !liveRooms.has(rId) && !p1RoomIds.has(rId)) {
            p1RoomIds.add(rId);
            extraParents.push({
              col: 'rooms',
              id: rId,
              data: {
                room: String(op.data.room || rId).slice(0, 40) || rId.slice(0, 40),
                roomType: 'Standard',
                notes: '',
                deleted: false,
                createdByUid: String(op.data.createdByUid || ownerUid),
              },
            });
          }
        }
        if (op.col === 'contracts') {
          const tId = String(op.data.tenantId || '').trim();
          if (tId && !liveTenants.has(tId) && !p1TenantIds.has(tId)) {
            p1TenantIds.add(tId);
            extraParents.push({
              col: 'tenants',
              id: tId,
              data: {
                name: String(op.data.tenantName || 'ຜູ້ເຊົ່າ').slice(0, 150) || 'ຜູ້ເຊົ່າ',
                phone: String(op.data.phone || '').slice(0, 40),
                deleted: false,
                createdByUid: String(op.data.createdByUid || ownerUid),
              },
            });
          }
        }
      }
      if (extraParents.length > 0) {
        p1 = dedupeOps([...p1, ...extraParents]);
      }

      const ensureLiveParentsForOp = async (col: string, cleanData: Record<string, unknown>) => {
        if (['equipment', 'contracts', 'bills', 'repairs'].includes(col)) {
          const rId = String(cleanData.roomId || '').trim();
          if (isValidIdStr(rId) && !(col === 'repairs' && rId === 'COMMON')) {
            const roomRef = doc(db, 'rooms', rId);
            const roomSnap = await getDocFromServer(roomRef).catch(() => getDoc(roomRef)).catch(() => null);
            if (!roomSnap || !roomSnap.exists()) {
              await setDoc(roomRef, {
                room: String(cleanData.room || rId).slice(0, 40) || rId.slice(0, 40),
                roomType: 'Standard',
                notes: '',
                deleted: false,
                createdByUid: String(cleanData.createdByUid || ownerUid),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
        if (col === 'contracts') {
          const tId = String(cleanData.tenantId || '').trim();
          if (isValidIdStr(tId)) {
            const tenantRef = doc(db, 'tenants', tId);
            const tenantSnap = await getDocFromServer(tenantRef).catch(() => getDoc(tenantRef)).catch(() => null);
            if (!tenantSnap || !tenantSnap.exists()) {
              await setDoc(tenantRef, {
                name: String(cleanData.tenantName || 'ຜູ້ເຊົ່າ').slice(0, 150) || 'ຜູ້ເຊົ່າ',
                phone: String(cleanData.phone || '').slice(0, 40),
                deleted: false,
                createdByUid: String(cleanData.createdByUid || ownerUid),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
      };

      const writeChunk = async (chunk: { col: string; id: string; data: Record<string, unknown> }[]) => {
        const batch = writeBatch(db);
        let batchHasWrites = false;

        for (const op of chunk) {
          const colMap = existingMap.get(op.col);
          let existingDoc = colMap?.get(op.id);
          if (!existingDoc && listFailedCols.has(op.col)) {
            try {
              const snap = await getDoc(doc(db, op.col, op.id));
              if (snap.exists()) {
                existingDoc = snap.data() as Record<string, unknown>;
                colMap?.set(op.id, existingDoc);
              }
            } catch {
              // Ignore if unreadable; let write rule evaluate
            }
          }

          const rawClean = stripDeep(op.data) as Record<string, unknown>;
          const cleanData =
            op.col === 'bills'
              ? prepareCanonicalBillPayload(rawClean, ownerUid, {
                  compact: !existingDoc,
                  preserveExplicitTotals: true,
                })
              : rawClean;
          if (existingDoc) {
            if (canUpdateExistingDoc(op.col, existingDoc, cleanData)) {
              batch.update(doc(db, op.col, op.id), {
                ...buildUpdatePayload(op.col, cleanData),
                updatedAt: serverTimestamp(),
              });
              batchHasWrites = true;
            } else if (isOwner) {
              // Pre-existing doc has legacy extra keys, missing createdAt/createdByUid, or mismatched parent ID.
              // Replace safely with immediate restore on write rejection so existing docs are never lost.
              const targetRef = doc(db, op.col, op.id);
              await safeReplaceDocWithBackup(targetRef, existingDoc, cleanData, op.col);
              colMap?.set(op.id, { ...cleanData, createdAt: { seconds: Math.floor(Date.now() / 1000) } });
            } else {
              batch.update(doc(db, op.col, op.id), {
                ...buildUpdatePayload(op.col, cleanData),
                updatedAt: serverTimestamp(),
              });
              batchHasWrites = true;
            }
          } else {
            batch.set(doc(db, op.col, op.id), {
              ...cleanData,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            batchHasWrites = true;
          }
        }

        if (batchHasWrites) {
          await batch.commit();
        }
      };

      const commitSubList = async (ops: { col: string; id: string; data: Record<string, unknown> }[]) => {
        if (ops.length === 0) return;
        try {
          await writeChunk(ops);
        } catch (err) {
          if (ops.length === 1) {
            const single = ops[0];
            const rawSingleClean = stripDeep(single.data) as Record<string, unknown>;
            const cleanData =
              single.col === 'bills'
                ? prepareCanonicalBillPayload(rawSingleClean, ownerUid, {
                    compact: true,
                    preserveExplicitTotals: true,
                  })
                : rawSingleClean;
            const targetRef = doc(db, single.col, single.id);
            let liveSnapExists = false;
            let liveKeys: string[] = [];
            try {
              await ensureLiveParentsForOp(single.col, cleanData);
              const liveSnap = await getDoc(targetRef).catch(() => null);
              liveSnapExists = Boolean(liveSnap && liveSnap.exists());
              if (liveSnap && liveSnap.exists()) {
                const liveData = liveSnap.data() as Record<string, unknown>;
                liveKeys = Object.keys(liveData);
                if (canUpdateExistingDoc(single.col, liveData, cleanData)) {
                  await updateDoc(targetRef, {
                    ...buildUpdatePayload(single.col, cleanData),
                    updatedAt: serverTimestamp(),
                  });
                  return;
                }
                if (isOwner) {
                  await safeReplaceDocWithBackup(targetRef, liveData, cleanData, single.col);
                  return;
                }
              } else {
                await setDoc(targetRef, {
                  ...cleanData,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
                return;
              }
            } catch (recoveryErr) {
              const recCode = (recoveryErr as { code?: string } | null)?.code || '';
              const recMsg = recoveryErr instanceof Error ? recoveryErr.message : String(recoveryErr);
              console.error('Firestore single-doc write failed after recovery:', {
                path: `${single.col}/${single.id}`,
                errCode: recCode,
                errMsg: recMsg,
                liveSnapExists,
                liveKeys,
                roomId: cleanData.roomId,
                keyCount: Object.keys(cleanData).length,
              });
              handleFirestoreError(recoveryErr, OperationType.WRITE, `${single.col}/${single.id}`);
            }

            console.error('Firestore single-doc write failed:', {
              path: `${single.col}/${single.id}`,
              liveSnapExists,
              liveKeys,
              roomId: cleanData.roomId,
              keyCount: Object.keys(cleanData).length,
            });
            handleFirestoreError(err, OperationType.WRITE, `${single.col}/${single.id}`);
          }
          const mid = Math.ceil(ops.length / 2);
          await commitSubList(ops.slice(0, mid));
          await commitSubList(ops.slice(mid));
        }
      };

      // Firestore enforces a max of 20 exists()/get() rule lookups per writeBatch.
      // Contracts evaluate up to 2 exists() calls per doc (+ up to 2 user lookups for non-owners),
      // so keeping batch chunks <= 6 guarantees every batch stays strictly within rule limits.
      const BATCH_CHUNK_SIZE = 6;
      const CONCURRENCY = 4;

      const commitPhase = async (ops: { col: string; id: string; data: Record<string, unknown> }[]) => {
        const chunks: { col: string; id: string; data: Record<string, unknown> }[][] = [];
        const byCol = new Map<string, { col: string; id: string; data: Record<string, unknown> }[]>();
        for (const op of ops) {
          const list = byCol.get(op.col) || [];
          list.push(op);
          byCol.set(op.col, list);
        }
        for (const colOps of byCol.values()) {
          for (let i = 0; i < colOps.length; i += BATCH_CHUNK_SIZE) {
            chunks.push(colOps.slice(i, i + BATCH_CHUNK_SIZE));
          }
        }
        for (let i = 0; i < chunks.length; i += CONCURRENCY) {
          await Promise.all(chunks.slice(i, i + CONCURRENCY).map((chunk) => commitSubList(chunk)));
        }
      };

      // Commit parents (settings, rooms, tenants) before children (equipment, contracts, bills, repairs)
      // so Firestore exists() relational checks succeed deterministically.
      if (p1.length > 0) await commitPhase(p1);
      if (p2.length > 0) await commitPhase(p2);
    },
    [firebaseUser, isOwner],
  );

  const seedSampleData = useCallback(async () => {
    if (!firebaseUser || !currentUser) return;
    const uid = firebaseUser.uid;
    const today = todayIso();
    const curMKey = monthNow();
    const prevDate = addMonthsAnchored(today, -1);

    const phase1: { col: string; id: string; data: Record<string, unknown> }[] = [];
    const phase2: { col: string; id: string; data: Record<string, unknown> }[] = [];

    // Save default settings
    phase1.push({
      col: 'settings',
      id: 'tariffs',
      data: {
        kind: 'tariffs',
        rentRate: DEFAULT_TARIFFS.rentRate,
        waterPrice: DEFAULT_TARIFFS.waterPrice,
        electricityPrice: DEFAULT_TARIFFS.electricityPrice,
        garbageFee: DEFAULT_TARIFFS.garbageFee,
        updatedByUid: uid,
      },
    });
    phase1.push({
      col: 'settings',
      id: 'rentalRules',
      data: {
        kind: 'rentalRules',
        text: DEFAULT_RENTAL_RULES.join('\n'),
        lines: DEFAULT_RENTAL_RULES,
        updatedByUid: uid,
      },
    });
    phase1.push({
      col: 'settings',
      id: 'alertConfig',
      data: {
        kind: 'alertConfig',
        contractExpiryWarnDays: 15,
        overdueWarnDays: 3,
        repairWarnDays: 3,
        updatedByUid: uid,
      },
    });

    const sampleRooms = ['01', '02', '03', '04', '05', '06'];
    const roomIds: Record<string, string> = {};
    for (const r of sampleRooms) {
      const rId = `room_${r}`;
      roomIds[r] = rId;
      phase1.push({
        col: 'rooms',
        id: rId,
        data: {
          room: r,
          roomType: Number(r) <= 4 ? 'Standard' : 'VIP ແອ',
          floor: Number(r) <= 3 ? 'ຊັ້ນ 1' : 'ຊັ້ນ 2',
          defaultRent: Number(r) <= 4 ? 1200000 : 1600000,
          notes: '',
          deleted: false,
          createdByUid: uid,
        },
      });
      ROOM_EQUIPMENT.forEach((eqName, idx) => {
        const isProblem = r === '02' && idx === 2;
        phase2.push({
          col: 'equipment',
          id: `eq_${r}_${idx}`,
          data: {
            roomId: rId,
            room: r,
            equipment: eqName,
            status: isProblem ? 'problem' : 'normal',
            notes: '',
            deleted: false,
            createdByUid: uid,
          },
        });
      });
    }

    // Tenants
    const t1 = 'tenant_sample_01';
    const t2 = 'tenant_sample_02';
    const t3 = 'tenant_sample_03';
    phase1.push({
      col: 'tenants',
      id: t1,
      data: {
        name: 'ທ້າວ ສົມຊາຍ ວົງພະຈັນ',
        phone: '02055112233',
        identityNo: '01-0029381',
        province: 'ນະຄອນຫຼວງວຽງຈັນ',
        district: 'ໄຊເສດຖາ',
        village: 'ໂພນທັນ',
        whatsappOptIn: true,
        returningTenant: false,
        deleted: false,
        createdByUid: uid,
      },
    });
    phase1.push({
      col: 'tenants',
      id: t2,
      data: {
        name: 'ນາງ ແກ້ວມະນີ ຈັນທະວົງ',
        phone: '02077889900',
        identityNo: '01-0087412',
        province: 'ແຂວງວຽງຈັນ',
        district: 'ວັງວຽງ',
        village: 'ວຽງແກ້ວ',
        whatsappOptIn: true,
        returningTenant: false,
        deleted: false,
        createdByUid: uid,
      },
    });
    phase1.push({
      col: 'tenants',
      id: t3,
      data: {
        name: 'ທ້າວ ບຸນມີ ໄຊຍະສິດ',
        phone: '02099123456',
        identityNo: '01-0091234',
        province: 'ແຂວງສະຫວັນນະເຂດ',
        district: 'ໄກສອນ ພົມວິຫານ',
        village: 'ທ່າແຮ່',
        whatsappOptIn: true,
        returningTenant: false,
        deleted: false,
        createdByUid: uid,
      },
    });

    // Contracts
    const c1 = 'contract_sample_01';
    const c2 = 'contract_sample_02';
    const c3 = 'contract_sample_03';
    const moveOut1 = addMonthsAnchored(prevDate, 6);
    const soonEnd = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
    phase2.push({
      col: 'contracts',
      id: c1,
      data: {
        roomId: roomIds['01'],
        room: '01',
        tenantId: t1,
        tenantName: 'ທ້າວ ສົມຊາຍ ວົງພະຈັນ',
        phone: '02055112233',
        moveIn: prevDate,
        durationMonths: 6,
        moveOut: moveOut1,
        rent: 1200000,
        discount: 0,
        netRent: 1200000,
        totalContractRent: 7200000,
        waterMeterStart: 100,
        electricityMeterStart: 520,
        garbageFee: 30000,
        deposit: 1200000,
        rentPaymentArrangement: 'monthly',
        rentPaidStatus: 'paid',
        rentPaidAt: prevDate,
        depositPaidStatus: 'paid',
        depositPaidAt: prevDate,
        status: 'active',
        roundNo: 1,
        contractCode: '01-R01',
        rentalRulesSnapshot: DEFAULT_RENTAL_RULES,
        deleted: false,
        createdByUid: uid,
      },
    });
    phase2.push({
      col: 'contracts',
      id: c2,
      data: {
        roomId: roomIds['02'],
        room: '02',
        tenantId: t2,
        tenantName: 'ນາງ ແກ້ວມະນີ ຈັນທະວົງ',
        phone: '02077889900',
        moveIn: addMonthsAnchored(soonEnd, -6),
        durationMonths: 6,
        moveOut: soonEnd,
        rent: 1200000,
        discount: 100000,
        netRent: 1100000,
        totalContractRent: 6600000,
        waterMeterStart: 45,
        electricityMeterStart: 210,
        garbageFee: 30000,
        deposit: 1100000,
        rentPaymentArrangement: 'monthly',
        rentPaidStatus: 'unpaid',
        depositPaidStatus: 'paid',
        depositPaidAt: addMonthsAnchored(soonEnd, -6),
        status: 'active',
        roundNo: 1,
        contractCode: '02-R01',
        rentalRulesSnapshot: DEFAULT_RENTAL_RULES,
        deleted: false,
        createdByUid: uid,
      },
    });
    phase2.push({
      col: 'contracts',
      id: c3,
      data: {
        roomId: roomIds['05'],
        room: '05',
        tenantId: t3,
        tenantName: 'ທ້າວ ບຸນມີ ໄຊຍະສິດ',
        phone: '02099123456',
        moveIn: prevDate,
        durationMonths: 12,
        moveOut: addMonthsAnchored(prevDate, 12),
        rent: 1600000,
        discount: 0,
        netRent: 1600000,
        totalContractRent: 19200000,
        waterMeterStart: 12,
        electricityMeterStart: 95,
        garbageFee: 30000,
        deposit: 1600000,
        rentPaymentArrangement: 'advance',
        rentPaidStatus: 'paid',
        rentPaidAt: prevDate,
        advancePaid: 19200000,
        advanceRemaining: 17600000,
        depositPaidStatus: 'unpaid',
        status: 'active',
        roundNo: 1,
        contractCode: '05-R01',
        rentalRulesSnapshot: DEFAULT_RENTAL_RULES,
        deleted: false,
        createdByUid: uid,
      },
    });

    // Bills
    phase2.push({
      col: 'bills',
      id: `bill_01_${curMKey}`,
      data: {
        roomId: roomIds['01'],
        room: '01',
        month: curMKey,
        tenantId: t1,
        tenantName: 'ທ້າວ ສົມຊາຍ ວົງພະຈັນ',
        contractId: c1,
        periodFrom: prevDate,
        periodTo: today,
        periodMonths: 1,
        rentRate: 1200000,
        discountAmount: 0,
        rentDue: 1200000,
        rentPaid: 1200000,
        rentPaidAt: today,
        rentExcluded: false,
        waterBefore: 100,
        waterAfter: 108,
        waterRate: 5000,
        waterUsage: 8,
        waterExtra: 0,
        waterDue: 40000,
        waterPaid: 40000,
        electricityBefore: 520,
        electricityAfter: 610,
        electricityRate: 1500,
        electricityUsage: 90,
        electricityExtra: 0,
        electricityDue: 135000,
        electricityPaid: 135000,
        garbageDue: 30000,
        garbagePaid: 30000,
        utilityDue: 205000,
        utilityPaid: 205000,
        otherEnabled: false,
        otherDue: 0,
        otherPaid: 0,
        totalDue: 1405000,
        totalPaid: 1405000,
        balance: 0,
        paymentReceipts: [
          {
            id: 'rcpt_sample_01',
            date: today,
            amount: 1405000,
            method: 'bank',
            receivedBy: currentUser.displayName,
            recordedBy: currentUser.displayName,
            note: 'ໂອນຊຳລະຄົບ',
            voided: false,
            allocations: { rent: 1200000, water: 40000, electricity: 135000, garbage: 30000, other: 0 },
          },
        ],
        revisionHistory: [],
        billStatus: 'closed',
        issuedAt: prevDate,
        closedAt: today,
        finalBill: false,
        deleted: false,
        createdByUid: uid,
      },
    });

    phase2.push({
      col: 'bills',
      id: `bill_02_${curMKey}`,
      data: {
        roomId: roomIds['02'],
        room: '02',
        month: curMKey,
        tenantId: t2,
        tenantName: 'ນາງ ແກ້ວມະນີ ຈັນທະວົງ',
        contractId: c2,
        periodFrom: prevDate,
        periodTo: today,
        periodMonths: 1,
        rentRate: 1200000,
        discountAmount: 100000,
        rentDue: 1100000,
        rentPaid: 500000,
        rentPaidAt: today,
        rentExcluded: false,
        waterBefore: 45,
        waterAfter: 52,
        waterRate: 5000,
        waterUsage: 7,
        waterExtra: 0,
        waterDue: 35000,
        waterPaid: 0,
        electricityBefore: 210,
        electricityAfter: 290,
        electricityRate: 1500,
        electricityUsage: 80,
        electricityExtra: 0,
        electricityDue: 120000,
        electricityPaid: 0,
        garbageDue: 30000,
        garbagePaid: 0,
        utilityDue: 185000,
        utilityPaid: 0,
        otherEnabled: false,
        otherDue: 0,
        otherPaid: 0,
        totalDue: 1285000,
        totalPaid: 500000,
        balance: 785000,
        paymentReceipts: [
          {
            id: 'rcpt_sample_02',
            date: today,
            amount: 500000,
            method: 'cash',
            receivedBy: currentUser.displayName,
            recordedBy: currentUser.displayName,
            note: 'ຈ່າຍມັດຈຳກ່ອນບາງສ່ວນ',
            voided: false,
            allocations: { rent: 500000, water: 0, electricity: 0, garbage: 0, other: 0 },
          },
        ],
        revisionHistory: [],
        billStatus: 'issued',
        issuedAt: prevDate,
        finalBill: false,
        deleted: false,
        createdByUid: uid,
      },
    });

    // Repair
    phase2.push({
      col: 'repairs',
      id: 'repair_sample_02',
      data: {
        roomId: roomIds['02'],
        room: '02',
        equipment: ROOM_EQUIPMENT[2],
        issue: 'ພັດລົມຕິດເພດານໝຸນຊ້າ ແລະ ມີສຽງດັງ',
        status: 'reported',
        assignedTo: 'ຊ່າງວຽງ',
        reportedAt: prevDate,
        quantity: 1,
        unit: 'ເຄື່ອງ',
        laborCost: 80000,
        partsCost: 120000,
        totalCost: 200000,
        tenantChargeAmount: 0,
        ownerPayments: [],
        tenantReceipts: [],
        deleted: false,
        createdByUid: uid,
      },
    });

    // Transaction
    phase2.push({
      col: 'transactions',
      id: 'tx_sample_01',
      data: {
        date: today,
        room: '',
        type: 'expense',
        category: 'ຄ່າບຳລຸງຮັກສາທົ່ວໄປ',
        amount: 150000,
        note: 'ຊື້ອຸປະກອນທຳຄວາມສະອາດສ່ວນລວມ',
        paymentStatus: 'paid',
        paymentDate: today,
        serviceMonth: curMKey,
        paymentMethod: 'cash',
        recorder: currentUser.displayName,
        deleted: false,
        createdByUid: uid,
      },
    });

    // Notification
    phase2.push({
      col: 'notifications',
      id: 'notif_sample_02',
      data: {
        roomId: roomIds['02'],
        room: '02',
        tenantId: t2,
        tenantName: 'ນາງ ແກ້ວມະນີ ຈັນທະວົງ',
        tenantPhone: '02077889900',
        category: 'overdue_bill',
        priority: 'warning',
        title: 'ແຈ້ງເຕືອນຍອດຄ້າງຊຳລະຫ້ອງ 02',
        message: 'ສະບາຍດີທ່ານ ນາງ ແກ້ວມະນີ, ຍັງມີຍອດຄ້າງຊຳລະ 785,000 ₭ ສຳລັບຮອບບິນປັດຈຸບັນ. ກະລຸນາຊຳລະດ້ວຍ.',
        channel: 'in_app',
        status: 'sent',
        sentByUid: uid,
        sentByName: currentUser.displayName,
        deleted: false,
      },
    });

    await commitBatchOps(phase1, phase2);
    await logAudit('settings', 'seed', 'sample', 'ສ້າງຂໍ້ມູນຕົວຢ່າງເລີ່ມຕົ້ນ');
    toast('ໂຫຼດຂໍ້ມູນຕົວຢ່າງສຳເລັດແລ້ວ!', 'success');
  }, [firebaseUser, currentUser, commitBatchOps, logAudit, toast]);

  const importLegacyJsonBackup = useCallback(
    async (rawJsonText: string) => {
      if (!firebaseUser) throw new Error('ຕ້ອງເຂົ້າສູ່ລະບົບກ່ອນ');
      const parsedRaw = JSON.parse(rawJsonText) as unknown;
      if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
        throw new Error('ຮູບແບບໄຟລ໌ JSON ບໍ່ຖືກຕ້ອງ');
      }
      const rootObj = parsedRaw as Record<string, unknown>;
      const hasTopCollections = ['rooms', 'tenants', 'contracts', 'bills', 'repairs', 'transactions'].some((k) =>
        Array.isArray(rootObj[k]),
      );
      const nestedCandidate =
        !hasTopCollections && rootObj.data && typeof rootObj.data === 'object' && !Array.isArray(rootObj.data)
          ? (rootObj.data as Record<string, unknown>)
          : !hasTopCollections && rootObj.backup && typeof rootObj.backup === 'object' && !Array.isArray(rootObj.backup)
            ? (rootObj.backup as Record<string, unknown>)
            : !hasTopCollections && rootObj.state && typeof rootObj.state === 'object' && !Array.isArray(rootObj.state)
              ? (rootObj.state as Record<string, unknown>)
              : rootObj;
      const parsed = nestedCandidate;
      const uid = firebaseUser.uid;
      const today = todayIso();
      let minBillMonth = '';
      let maxBillMonth = '';

      const counts: Record<string, number> = {
        rooms: 0,
        equipment: 0,
        tenants: 0,
        contracts: 0,
        bills: 0,
        repairs: 0,
        transactions: 0,
        notifications: 0,
      };

      const isDeletedFlag = (v: unknown): boolean => v === true || String(v ?? '').trim().toLowerCase() === 'true';

      const sanitizeDocId = (raw: unknown, prefix: string): string => {
        const cleaned = String(raw ?? '')
          .trim()
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .slice(0, 128);
        return cleaned || makeSafeId(prefix);
      };

      const normalizeIsoDate = (raw: unknown, fallback: string): string => {
        const s = String(raw ?? '').trim();
        if (!s) return fallback;
        const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
        if (isoMatch) {
          const out = `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
          if (/^\d{4}-\d{2}-\d{2}$/.test(out)) return out;
        }
        const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
        if (dmyMatch) {
          const out = `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
          if (/^\d{4}-\d{2}-\d{2}$/.test(out)) return out;
        }
        if (s.length >= 6 && !/^\d+$/.test(s)) {
          const parsedMs = Date.parse(s);
          if (Number.isFinite(parsedMs)) {
            const iso = new Date(parsedMs).toISOString().slice(0, 10);
            if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
          }
        }
        return fallback;
      };

      const normalizeMonthKey = (raw: unknown, fallback: string): string => {
        const s = String(raw ?? '').trim();
        if (!s) return fallback;
        const ymMatch = s.match(/^(\d{4})[-/](\d{1,2})/);
        if (ymMatch) {
          const out = `${ymMatch[1]}-${ymMatch[2].padStart(2, '0')}`;
          if (/^\d{4}-\d{2}$/.test(out)) return out;
        }
        const myMatch = s.match(/^(\d{1,2})[-/](\d{4})/);
        if (myMatch) {
          const out = `${myMatch[2]}-${myMatch[1].padStart(2, '0')}`;
          if (/^\d{4}-\d{2}$/.test(out)) return out;
        }
        const iso = normalizeIsoDate(s, '');
        if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso.slice(0, 7);
        return fallback;
      };

      const safeJsonParse = <T,>(v: unknown, fallback: T): T => {
        if (typeof v === 'string' && v.trim()) {
          try {
            return JSON.parse(v) as T;
          } catch {
            return fallback;
          }
        }
        return (v as T) ?? fallback;
      };

      const sanitizeMapArray = (raw: unknown, maxLen: number): Record<string, unknown>[] => {
        const parsedVal = safeJsonParse<unknown>(raw, []);
        if (!Array.isArray(parsedVal)) return [];
        return parsedVal
          .filter((item): item is Record<string, unknown> => item !== null && typeof item === 'object' && !Array.isArray(item))
          .slice(0, maxLen);
      };

      const phase1Ops: { col: string; id: string; data: Record<string, unknown> }[] = [];
      const phase2Ops: { col: string; id: string; data: Record<string, unknown> }[] = [];

      // Pre-seed known existing rooms from Firestore state so missing rooms don't duplicate
      const roomNameToId = new Map<string, string>();
      rooms.forEach((r) => {
        const key = normalizeRoomKey(r.room);
        if (key && !roomNameToId.has(key)) {
          roomNameToId.set(key, r.id);
        }
      });

      const knownTenantIds = new Set<string>(tenants.map((t) => t.id));

      // Optional Settings import (supports both rental12 tariffs and new app backup settings)
      if (hasPerm('settings', 'edit')) {
        if (parsed.tariffs && typeof parsed.tariffs === 'object' && !Array.isArray(parsed.tariffs)) {
          const tf = parsed.tariffs as Record<string, unknown>;
          phase1Ops.push({
            col: 'settings',
            id: 'tariffs',
            data: {
              kind: 'tariffs',
              rentRate: toNum(tf.rentRate ?? DEFAULT_TARIFFS.rentRate),
              waterPrice: toNum(tf.waterPrice ?? DEFAULT_TARIFFS.waterPrice),
              electricityPrice: toNum(tf.electricityPrice ?? DEFAULT_TARIFFS.electricityPrice),
              garbageFee: toNum(tf.garbageFee ?? DEFAULT_TARIFFS.garbageFee),
              updatedByUid: uid,
            },
          });
        }
        if (parsed.rentalRules && typeof parsed.rentalRules === 'object' && !Array.isArray(parsed.rentalRules)) {
          const rr = parsed.rentalRules as Record<string, unknown>;
          const rawLines = Array.isArray(rr.lines)
            ? rr.lines.map((x) => String(x ?? '').slice(0, 500)).filter(Boolean).slice(0, 100)
            : String(rr.text || '')
                .split(/\r?\n/)
                .map((x) => x.trim().slice(0, 500))
                .filter(Boolean)
                .slice(0, 100);
          phase1Ops.push({
            col: 'settings',
            id: 'rentalRules',
            data: {
              kind: 'rentalRules',
              text: String(rr.text || rawLines.join('\n')).slice(0, 8000),
              lines: rawLines,
              updatedByUid: uid,
            },
          });
        }
        if (parsed.alertConfig && typeof parsed.alertConfig === 'object' && !Array.isArray(parsed.alertConfig)) {
          const ac = parsed.alertConfig as Record<string, unknown>;
          phase1Ops.push({
            col: 'settings',
            id: 'alertConfig',
            data: {
              kind: 'alertConfig',
              contractExpiryWarnDays: Math.max(1, toNum(ac.contractExpiryWarnDays || 15)),
              overdueWarnDays: Math.max(1, toNum(ac.overdueWarnDays || 3)),
              repairWarnDays: Math.max(1, toNum(ac.repairWarnDays || 3)),
              updatedByUid: uid,
            },
          });
        }
      }

      const rawRooms = Array.isArray(parsed.rooms) ? (parsed.rooms as Record<string, unknown>[]) : [];
      for (const r of rawRooms) {
        if (isDeletedFlag(r.deleted)) continue;
        const roomName = normalizeRoomKey(String(r.room ?? '')).slice(0, 40);
        if (!roomName) continue;
        const id = sanitizeDocId(r.id || `room_${roomName}`, 'room');
        roomNameToId.set(roomName, id);
        phase1Ops.push({
          col: 'rooms',
          id,
          data: {
            room: roomName,
            roomType: String(r.roomType || 'Standard').slice(0, 80),
            ...(r.floor !== undefined ? { floor: String(r.floor || '').slice(0, 40) } : {}),
            ...(r.defaultRent !== undefined ? { defaultRent: toNum(r.defaultRent) } : {}),
            notes: String(r.notes || '').slice(0, 1000),
            deleted: false,
            createdByUid: uid,
          },
        });
        counts.rooms++;
      }

      const ensureRoomId = (roomStr: string) => {
        const key = normalizeRoomKey(roomStr).slice(0, 40);
        if (!key) return '';
        if (roomNameToId.has(key)) return roomNameToId.get(key)!;
        const id = sanitizeDocId(`room_${key}`, 'room');
        roomNameToId.set(key, id);
        phase1Ops.push({
          col: 'rooms',
          id,
          data: {
            room: key,
            roomType: 'Standard',
            notes: '',
            deleted: false,
            createdByUid: uid,
          },
        });
        counts.rooms++;
        return id;
      };

      const rawTenants = Array.isArray(parsed.tenants) ? (parsed.tenants as Record<string, unknown>[]) : [];
      for (const t of rawTenants) {
        if (isDeletedFlag(t.deleted)) continue;
        const name = String(t.name ?? '').trim().slice(0, 150);
        if (!name) continue;
        const id = sanitizeDocId(t.id, 'tenant');
        knownTenantIds.add(id);
        phase1Ops.push({
          col: 'tenants',
          id,
          data: {
            name,
            phone: String(t.phone || '').slice(0, 40),
            secondaryPhone: String(t.secondaryPhone || '').slice(0, 40),
            identityNo: String(t.identityNo || '').slice(0, 60),
            emergencyName: String(t.emergencyName || '').slice(0, 120),
            emergencyPhone: String(t.emergencyPhone || '').slice(0, 40),
            province: String(t.province || '').slice(0, 80),
            district: String(t.district || '').slice(0, 80),
            village: String(t.village || '').slice(0, 100),
            address: String(t.address || '').slice(0, 500),
            profileImage: String(t.profileImage || '').slice(0, 89000),
            idCardImage: String(t.idCardImage || '').slice(0, 89000),
            whatsappOptIn: Boolean(t.whatsappOptIn),
            previousTenantId: String(t.previousTenantId || '').slice(0, 128),
            returningTenant: Boolean(t.returningTenant),
            notes: String(t.notes || '').slice(0, 1500),
            deleted: false,
            createdByUid: uid,
          },
        });
        counts.tenants++;
      }

      const ensureTenantId = (rawTenantId: unknown, fallbackName: unknown, fallbackPhone: unknown): string => {
        const tId = sanitizeDocId(rawTenantId, 'tenant');
        if (!knownTenantIds.has(tId)) {
          knownTenantIds.add(tId);
          phase1Ops.push({
            col: 'tenants',
            id: tId,
            data: {
              name: String(fallbackName ?? '').trim().slice(0, 150) || 'ຜູ້ເຊົ່າ',
              phone: String(fallbackPhone || '').slice(0, 40),
              deleted: false,
              createdByUid: uid,
            },
          });
          counts.tenants++;
        }
        return tId;
      };

      const rawEquipment = Array.isArray(parsed.equipment) ? (parsed.equipment as Record<string, unknown>[]) : [];
      for (const eq of rawEquipment) {
        if (isDeletedFlag(eq.deleted)) continue;
        const roomName = normalizeRoomKey(String(eq.room ?? '')).slice(0, 40);
        const eqName = String(eq.equipment ?? '').trim().slice(0, 120);
        if (!roomName || !eqName) continue;
        const rId = ensureRoomId(roomName);
        if (!rId) continue;
        const id = sanitizeDocId(eq.id, 'eq');
        phase2Ops.push({
          col: 'equipment',
          id,
          data: {
            roomId: rId,
            room: roomName,
            equipment: eqName,
            status: String(eq.status ?? '').trim().toLowerCase() === 'problem' ? 'problem' : 'normal',
            notes: String(eq.notes || '').slice(0, 1000),
            deleted: false,
            createdByUid: uid,
          },
        });
        counts.equipment++;
      }

      const rawContracts = Array.isArray(parsed.contracts) ? (parsed.contracts as Record<string, unknown>[]) : [];
      for (const c of rawContracts) {
        if (isDeletedFlag(c.deleted)) continue;
        const roomName = normalizeRoomKey(String(c.room ?? '')).slice(0, 40);
        if (!roomName) continue;
        const rId = ensureRoomId(roomName);
        if (!rId) continue;
        const tId = ensureTenantId(c.tenantId || `tenant_${c.id || roomName}`, c.tenantName, c.phone);
        const id = sanitizeDocId(c.id, 'contract');
        const rawRulesSnap = safeJsonParse<unknown>(c.rentalRulesSnapshot, []);
        const rulesSnap = Array.isArray(rawRulesSnap)
          ? rawRulesSnap.map((x) => String(x ?? '').slice(0, 500)).filter(Boolean).slice(0, 100)
          : [];
        const moveIn = normalizeIsoDate(c.moveIn, today);
        const durationMonths = Math.max(1, Math.round(toNum(c.durationMonths)) || 1);
        const moveOut = normalizeIsoDate(c.moveOut, addMonthsAnchored(moveIn, durationMonths) || today);
        const rawStatus = String(c.status ?? '').trim().toLowerCase();
        const status = (['active', 'ended', 'early_terminated', 'superseded'].includes(rawStatus)
          ? rawStatus
          : 'active') as ContractRecord['status'];
        const rawArrangement = String(c.rentPaymentArrangement ?? '').trim().toLowerCase();
        const rawRentPaidStatus = String(c.rentPaidStatus ?? '').trim().toLowerCase();
        const rawDepPaidStatus = String(c.depositPaidStatus ?? '').trim().toLowerCase();

        phase2Ops.push({
          col: 'contracts',
          id,
          data: {
            roomId: rId,
            room: roomName,
            tenantId: tId,
            tenantName: String(c.tenantName ?? '').trim().slice(0, 150) || 'ຜູ້ເຊົ່າ',
            phone: String(c.phone || '').slice(0, 40),
            secondaryPhone: String(c.secondaryPhone || '').slice(0, 40),
            identityNo: String(c.identityNo || '').slice(0, 60),
            emergencyName: String(c.emergencyName || '').slice(0, 120),
            emergencyPhone: String(c.emergencyPhone || '').slice(0, 40),
            address: String(c.address || '').slice(0, 500),
            moveIn,
            durationMonths,
            moveOut,
            rent: toNum(c.rent),
            discount: toNum(c.discount),
            netRent: toNum(c.netRent ?? c.rent),
            totalContractRent: toNum(c.totalContractRent),
            waterMeterStart: toNum(c.waterMeterStart),
            electricityMeterStart: toNum(c.electricityMeterStart),
            garbageFee: toNum(c.garbageFee),
            otherFee: toNum(c.otherFee),
            deposit: toNum(c.deposit),
            rentPaymentArrangement: rawArrangement === 'advance' ? 'advance' : 'monthly',
            rentPaidStatus: rawRentPaidStatus === 'paid' ? 'paid' : 'unpaid',
            rentPaidAt: normalizeIsoDate(c.rentPaidAt, ''),
            depositPaidStatus:
              rawDepPaidStatus === 'paid' ? 'paid' : rawDepPaidStatus === 'unpaid' ? 'unpaid' : 'none',
            depositPaidAt: normalizeIsoDate(c.depositPaidAt, ''),
            status,
            endedAt: normalizeIsoDate(c.endedAt, ''),
            ...(c.refundDecision !== undefined ? { refundDecision: String(c.refundDecision || '').slice(0, 30) } : {}),
            ...(c.refundAmount !== undefined ? { refundAmount: toNum(c.refundAmount) } : {}),
            ...(c.retainedAmount !== undefined ? { retainedAmount: toNum(c.retainedAmount) } : {}),
            ...(c.advancePaid !== undefined ? { advancePaid: toNum(c.advancePaid) } : {}),
            ...(c.advanceRemaining !== undefined ? { advanceRemaining: toNum(c.advanceRemaining) } : {}),
            ...(c.previousContractId !== undefined
              ? { previousContractId: String(c.previousContractId || '').slice(0, 128) }
              : {}),
            ...(c.supersededBy !== undefined ? { supersededBy: String(c.supersededBy || '').slice(0, 128) } : {}),
            roundNo: toNum(c.roundNo || 1) || 1,
            contractCode: String(c.contractCode || roomName).slice(0, 60),
            rentalRulesSnapshot: rulesSnap,
            notes: String(c.notes || '').slice(0, 1500),
            deleted: false,
            createdByUid: uid,
          },
        });
        counts.contracts++;
      }

      const rawBills = Array.isArray(parsed.bills) ? (parsed.bills as Record<string, unknown>[]) : [];
      for (const b of rawBills) {
        if (isDeletedFlag(b.deleted)) continue;
        const roomName = normalizeRoomKey(String(b.room ?? b.roomNo ?? b.roomNumber ?? '')).slice(0, 40);
        if (!roomName) continue;
        const rId = ensureRoomId(roomName);
        if (!rId) continue;

        const preMonth = normalizeMonthKey(b.month ?? b.billMonth ?? b.billingMonth ?? b.period, '');
        const fallbackFrom = preMonth ? `${preMonth}-01` : today;
        const periodFrom = normalizeIsoDate(b.periodFrom ?? b.fromDate ?? b.startDate ?? b.cycleStart, fallbackFrom);
        const periodTo = normalizeIsoDate(
          b.periodTo ?? b.toDate ?? b.endDate ?? b.cycleEnd,
          addMonthsAnchored(periodFrom, 1) || periodFrom,
        );
        const month = normalizeMonthKey(b.month ?? b.billMonth ?? b.billingMonth, periodFrom.slice(0, 7));
        const id = sanitizeDocId(b.id || `bill_${roomName}_${month}`, 'bill');

        const rentDue = toNum(b.rentDue);
        const waterDue = toNum(b.waterDue);
        const waterExtra = toNum(b.waterExtra);
        const electricityDue = toNum(b.electricityDue);
        const electricityExtra = toNum(b.electricityExtra);
        const garbageDue = toNum(b.garbageDue);
        const utilityDue =
          b.utilityDue !== undefined ? toNum(b.utilityDue) : waterDue + waterExtra + electricityDue + electricityExtra + garbageDue;
        const otherDue = toNum(b.otherDue);
        const computedTotalDue = rentDue + utilityDue + otherDue;
        const totalDue =
          b.totalDue !== undefined || b.fourDue !== undefined || b.grandTotal !== undefined
            ? toNum(b.totalDue ?? b.fourDue ?? b.grandTotal)
            : computedTotalDue;
        const totalPaid = toNum(b.totalPaid);
        const rawBillStatus = String(b.billStatus ?? b.status ?? '').trim().toLowerCase();
        const billStatus = (['draft', 'issued', 'closed'].includes(rawBillStatus)
          ? rawBillStatus
          : rawBillStatus === 'paid'
            ? 'closed'
            : rawBillStatus === 'unpaid' || rawBillStatus === 'open' || rawBillStatus === 'pending'
              ? 'issued'
              : totalDue - totalPaid <= 0
                ? 'closed'
                : 'issued') as BillRecord['billStatus'];

        const cleanTenantId = String(b.tenantId ?? '').trim();
        const cleanContractId = String(b.contractId ?? '').trim();

        if (!minBillMonth || month < minBillMonth) minBillMonth = month;
        if (!maxBillMonth || month > maxBillMonth) maxBillMonth = month;

        phase2Ops.push({
          col: 'bills',
          id,
          data: {
            roomId: rId,
            room: roomName,
            month,
            tenantId: cleanTenantId ? sanitizeDocId(cleanTenantId, 'tenant') : '',
            tenantName: String(b.tenantName || '').slice(0, 150),
            contractId: cleanContractId ? sanitizeDocId(cleanContractId, 'contract') : '',
            periodFrom,
            periodTo,
            periodMonths: toNum(b.periodMonths || 1) || 1,
            rentRate: toNum(b.rentRate),
            discountAmount: toNum(b.discountAmount),
            rentDue,
            rentPaid: toNum(b.rentPaid),
            rentPaidAt: normalizeIsoDate(b.rentPaidAt, ''),
            rentExcluded: Boolean(b.rentExcluded),
            rentExclusionReason: String(b.rentExclusionReason || '').slice(0, 200),
            waterBefore: toNum(b.waterBefore),
            waterAfter: toNum(b.waterAfter),
            waterRate: toNum(b.waterRate),
            waterUsage: toNum(b.waterUsage),
            waterExtra,
            waterDue,
            waterPaid: toNum(b.waterPaid),
            electricityBefore: toNum(b.electricityBefore),
            electricityAfter: toNum(b.electricityAfter),
            electricityRate: toNum(b.electricityRate),
            electricityUsage: toNum(b.electricityUsage),
            electricityExtra,
            electricityDue,
            electricityPaid: toNum(b.electricityPaid),
            garbageDue,
            garbagePaid: toNum(b.garbagePaid),
            utilityDue,
            utilityPaid: toNum(b.utilityPaid),
            otherEnabled: Boolean(b.otherEnabled),
            otherNote: String(b.otherNote || '').slice(0, 300),
            otherDue,
            otherPaid: toNum(b.otherPaid),
            totalDue,
            totalPaid,
            balance: Math.max(0, totalDue - totalPaid),
            paymentReceipts: sanitizeMapArray(b.paymentReceipts, 100),
            revisionHistory: sanitizeMapArray(b.revisionHistory, 100),
            billStatus,
            issuedAt: normalizeIsoDate(b.issuedAt, ''),
            closedAt: normalizeIsoDate(b.closedAt, ''),
            finalBill: Boolean(b.finalBill),
            notes: String(b.notes || '').slice(0, 1500),
            deleted: false,
            createdByUid: uid,
          },
        });
        counts.bills++;
      }

      const rawRepairs = Array.isArray(parsed.repairs) ? (parsed.repairs as Record<string, unknown>[]) : [];
      for (const rep of rawRepairs) {
        if (isDeletedFlag(rep.deleted)) continue;
        const roomName = normalizeRoomKey(String(rep.room ?? '')).slice(0, 40);
        if (!roomName) continue;
        const rId = ensureRoomId(roomName);
        if (!rId) continue;
        const id = sanitizeDocId(rep.id, 'repair');
        const rawStatus = String(rep.status ?? '').trim().toLowerCase();
        phase2Ops.push({
          col: 'repairs',
          id,
          data: {
            roomId: rId,
            room: roomName,
            equipment: String(rep.equipment ?? '').trim().slice(0, 120) || 'ອຸປະກອນທົ່ວໄປ',
            issue: String(rep.issue ?? '').trim().slice(0, 1000) || 'ແຈ້ງສ້ອມແປງ',
            status: (['reported', 'in_progress', 'completed'].includes(rawStatus)
              ? rawStatus
              : 'reported') as RepairRecord['status'],
            assignedTo: String(rep.assignedTo || '').slice(0, 120),
            reportedAt: normalizeIsoDate(rep.reportedAt, today),
            repairedAt: normalizeIsoDate(rep.repairedAt, ''),
            quantity: toNum(rep.quantity || 1) || 1,
            unit: String(rep.unit || 'ລາຍການ').slice(0, 40),
            laborCost: toNum(rep.laborCost),
            partsCost: toNum(rep.partsCost),
            totalCost: toNum(rep.totalCost),
            solution: String(rep.solution || '').slice(0, 1000),
            notes: String(rep.notes || '').slice(0, 1000),
            tenantChargeAmount: toNum(rep.tenantChargeAmount),
            tenantChargeNote: String(rep.tenantChargeNote || '').slice(0, 500),
            ownerPayments: sanitizeMapArray(rep.ownerPayments, 100),
            tenantReceipts: sanitizeMapArray(rep.tenantReceipts, 100),
            deleted: false,
            createdByUid: uid,
          },
        });
        counts.repairs++;
      }

      const rawTxs = Array.isArray(parsed.transactions) ? (parsed.transactions as Record<string, unknown>[]) : [];
      for (const tx of rawTxs) {
        if (isDeletedFlag(tx.deleted)) continue;
        const id = sanitizeDocId(tx.id, 'tx');
        const date = normalizeIsoDate(tx.date, today);
        const rawType = String(tx.type ?? '').trim().toLowerCase();
        const rawPayStatus = String(tx.paymentStatus ?? '').trim().toLowerCase();
        phase2Ops.push({
          col: 'transactions',
          id,
          data: {
            date,
            room: String(tx.room ?? '').trim().slice(0, 40),
            type: rawType === 'income' ? 'income' : 'expense',
            category: String(tx.category ?? '').trim().slice(0, 120) || 'ລາຍການທົ່ວໄປ',
            amount: toNum(tx.amount),
            note: String(tx.note || '').slice(0, 1000),
            paymentStatus: (['paid', 'partial', 'unpaid'].includes(rawPayStatus)
              ? rawPayStatus
              : 'paid') as TransactionRecord['paymentStatus'],
            paymentDate: tx.paymentDate ? normalizeIsoDate(tx.paymentDate, date) : date,
            serviceMonth: normalizeMonthKey(tx.serviceMonth, date.slice(0, 7)),
            employeeEmail: String(tx.employeeEmail || '').slice(0, 200),
            employeeName: String(tx.employeeName || '').slice(0, 120),
            baseSalary: toNum(tx.baseSalary),
            bonus: toNum(tx.bonus),
            deduction: toNum(tx.deduction),
            salaryMonths: toNum(tx.salaryMonths || 1) || 1,
            allocationList: sanitizeMapArray(tx.allocationJson || tx.allocationList, 60),
            paymentReceipts: sanitizeMapArray(tx.paymentReceipts, 100),
            paymentMethod: String(tx.paymentMethod || 'cash').slice(0, 40),
            payee: String(tx.payee || '').slice(0, 120),
            recorder: String(tx.recorder || '').slice(0, 120),
            ...(tx.voidedAt ? { voidedAt: String(tx.voidedAt).slice(0, 40) } : {}),
            deleted: false,
            createdByUid: uid,
          },
        });
        counts.transactions++;
      }

      const rawNotifications = Array.isArray(parsed.notifications)
        ? (parsed.notifications as Record<string, unknown>[])
        : [];
      if (hasPerm('notifications', 'create')) {
        for (const n of rawNotifications) {
          if (isDeletedFlag(n.deleted)) continue;
          const roomName = normalizeRoomKey(String(n.room ?? '')).slice(0, 40);
          const title = String(n.title ?? '').trim().slice(0, 200);
          const message = String(n.message ?? '').trim().slice(0, 2000);
          if (!roomName || !title || !message) continue;
          const id = sanitizeDocId(n.id, 'notif');
          const cat = ['overdue_bill', 'bill_issued', 'contract_expiry', 'repair_update', 'general_notice'].includes(
            String(n.category),
          )
            ? String(n.category)
            : 'general_notice';
          const prio = ['normal', 'warning', 'urgent'].includes(String(n.priority)) ? String(n.priority) : 'normal';
          const chan = ['in_app', 'whatsapp', 'print_slip'].includes(String(n.channel))
            ? String(n.channel)
            : 'in_app';
          const st = ['sent', 'acknowledged', 'resolved'].includes(String(n.status)) ? String(n.status) : 'sent';
          phase2Ops.push({
            col: 'notifications',
            id,
            data: {
              roomId: roomNameToId.get(roomName) || sanitizeDocId(n.roomId || `room_${roomName}`, 'room'),
              room: roomName,
              tenantId: n.tenantId ? sanitizeDocId(n.tenantId, 'tenant') : '',
              tenantName: String(n.tenantName || '').slice(0, 150),
              tenantPhone: String(n.tenantPhone || '').slice(0, 40),
              category: cat,
              priority: prio,
              title,
              message,
              channel: chan,
              status: st,
              relatedEntityType: String(n.relatedEntityType || '').slice(0, 40),
              relatedEntityId: String(n.relatedEntityId || '').slice(0, 128),
              sentByUid: uid,
              sentByName: String(n.sentByName || currentUser?.displayName || '').slice(0, 120),
              acknowledgedAt: String(n.acknowledgedAt || '').slice(0, 40),
              resolvedAt: String(n.resolvedAt || '').slice(0, 40),
              deleted: false,
            },
          });
          counts.notifications++;
        }
      }

      if (phase1Ops.length === 0 && phase2Ops.length === 0) {
        throw new Error('ບໍ່ພົບຂໍ້ມູນທີ່ສາມາດນຳເຂົ້າໄດ້ໃນໄຟລ໌ JSON ນີ້');
      }

      await commitBatchOps(phase1Ops, phase2Ops);
      await logAudit('settings', 'import', 'legacy_json', 'ນຳເຂົ້າຂໍ້ມູນສຳຮອງ JSON ສຳເລັດ');
      return { counts, minBillMonth: minBillMonth || undefined, maxBillMonth: maxBillMonth || undefined };
    },
    [firebaseUser, currentUser, rooms, tenants, hasPerm, commitBatchOps, logAudit],
  );

  const submitPublicBooking = useCallback(
    async (input: {
      roomType: string;
      guestName: string;
      guestPhone: string;
      guestEmail?: string;
      checkIn: string;
      checkOut?: string;
      nightsOrMonths: number;
      stayUnit: 'night' | 'month';
      guestsCount?: number;
      notes?: string;
    }) => {
      const id = makeSafeId('bk');
      const bookingCode = `TVG-${String(Date.now()).slice(-6)}`;
      const safeCheckIn = /^\d{4}-\d{2}-\d{2}$/.test(input.checkIn) ? input.checkIn : todayIso();
      const safeOut = input.checkOut && /^\d{4}-\d{2}-\d{2}$/.test(input.checkOut) ? input.checkOut : '';
      const payload = {
        bookingCode,
        roomType: String(input.roomType || 'Standard').trim().slice(0, 80) || 'Standard',
        guestName: String(input.guestName || '').trim().slice(0, 150),
        guestPhone: String(input.guestPhone || '').trim().slice(0, 40),
        guestEmail: String(input.guestEmail || '').trim().slice(0, 200),
        checkIn: safeCheckIn,
        checkOut: safeOut,
        nightsOrMonths: Math.max(1, Math.min(365, Math.round(toNum(input.nightsOrMonths) || 1))),
        stayUnit: input.stayUnit === 'month' ? 'month' : 'night',
        guestsCount: Math.max(1, Math.min(20, Math.round(toNum(input.guestsCount) || 1))),
        notes: String(input.notes || '').trim().slice(0, 1000),
        status: 'pending' as const,
        assignedRoom: '',
        linkedContractId: '',
        handledByUid: '',
        handledByName: '',
        deleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'bookings', id), payload);
        return { id, bookingCode };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `bookings/${id}`);
      }
    },
    [],
  );

  const value: RentalContextValue = {
    firebaseUser,
    currentUser,
    accessStatus,
    authError,
    appSurface,
    setAppSurface,
    signInWithGoogle,
    logout,
    hasPerm,
    isOwner,
    activeView,
    setActiveView,
    notificationPreset,
    setNotificationPreset,
    openNotificationComposer,
    repairPreset,
    setRepairPreset,
    openRepairComposer,
    billPreset,
    setBillPreset,
    openBillComposer,
    contractPreset,
    setContractPreset,
    openContractComposer,
    rangeFromMonth,
    rangeToMonth,
    rangeFromDate,
    rangeToDate,
    setDateRange,
    rooms,
    equipment,
    tenants,
    contracts,
    bills,
    repairs,
    transactions,
    notifications,
    bookings,
    publicCatalog,
    usersList,
    invitesList,
    auditLogs,
    tariffs,
    rentalRules,
    alertConfig,
    hotelProfile,
    brandHydrated,
    loadedSettingIds,
    systemAlerts,
    toast,
    confirmDialog,
    pendingConfirm,
    resolveConfirm,
    printDoc,
    setPrintDoc,
    upsertDoc,
    patchDoc,
    softDeleteDoc,
    hardDeleteDoc,
    logAudit,
    submitPublicBooking,
    seedSampleData,
    importLegacyJsonBackup,
  };

  return (
    <RentalContext.Provider value={value}>
      {children}
      {/* Floating Toasts */}
      <div className="fixed bottom-4 right-4 z-[80] flex flex-col gap-2 max-w-sm no-print">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-3 rounded-xl text-sm font-medium border shadow-md transition-all ${
              t.tone === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : t.tone === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-slate-900 border-slate-800 text-white'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </RentalContext.Provider>
  );
}

export function useRental(): RentalContextValue {
  const ctx = useContext(RentalContext);
  if (!ctx) throw new Error('useRental must be used within RentalProvider');
  return ctx;
}
