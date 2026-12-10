import type { Timestamp } from 'firebase/firestore';

export type RoleName = 'Owner' | 'Manager' | 'Staff' | 'Technician' | 'Accountant';

export type ModuleKey =
  | 'dashboard'
  | 'rooms'
  | 'tenants'
  | 'contracts'
  | 'bills'
  | 'repairs'
  | 'finance'
  | 'notifications'
  | 'settings';

export type ActionKey = 'view' | 'create' | 'edit' | 'delete' | 'approve';

export type ModulePermissions = Record<ActionKey, boolean>;
export type PermissionMatrix = Record<ModuleKey, ModulePermissions>;

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  role: RoleName;
  active: boolean;
  permissions: PermissionMatrix;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface StaffInvite {
  id: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  role: RoleName;
  active: boolean;
  permissions: PermissionMatrix;
  createdByUid: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface TariffSettings {
  id: string;
  kind: 'tariffs';
  rentRate: number;
  waterPrice: number;
  electricityPrice: number;
  garbageFee: number;
  updatedByUid?: string;
}

export interface RentalRulesSetting {
  id: string;
  kind: 'rentalRules';
  text: string;
  lines: string[];
  updatedByUid?: string;
}

export interface AlertConfigSetting {
  id: string;
  kind: 'alertConfig';
  contractExpiryWarnDays: number;
  overdueWarnDays: number;
  repairWarnDays: number;
  updatedByUid?: string;
}

export interface RoomRecord {
  id: string;
  room: string;
  roomType: string;
  floor?: string;
  defaultRent?: number;
  notes?: string;
  deleted: boolean;
  createdByUid: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface EquipmentRecord {
  id: string;
  roomId: string;
  room: string;
  equipment: string;
  status: 'normal' | 'problem';
  notes?: string;
  deleted: boolean;
  createdByUid: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface TenantRecord {
  id: string;
  name: string;
  phone?: string;
  secondaryPhone?: string;
  identityNo?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  province?: string;
  district?: string;
  village?: string;
  address?: string;
  profileImage?: string;
  idCardImage?: string;
  whatsappOptIn?: boolean;
  previousTenantId?: string;
  returningTenant?: boolean;
  notes?: string;
  deleted: boolean;
  createdByUid: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface ContractRecord {
  id: string;
  roomId: string;
  room: string;
  tenantId: string;
  tenantName: string;
  phone?: string;
  secondaryPhone?: string;
  identityNo?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  address?: string;
  moveIn: string;
  durationMonths: number;
  moveOut: string;
  rent: number;
  discount?: number;
  netRent: number;
  totalContractRent?: number;
  waterMeterStart?: number;
  electricityMeterStart?: number;
  garbageFee?: number;
  otherFee?: number;
  deposit?: number;
  rentPaymentArrangement?: 'monthly' | 'advance';
  rentPaidStatus?: 'unpaid' | 'paid';
  rentPaidAt?: string;
  depositPaidStatus?: 'none' | 'unpaid' | 'paid';
  depositPaidAt?: string;
  status: 'active' | 'ended' | 'early_terminated' | 'superseded';
  endedAt?: string;
  refundDecision?: string;
  refundAmount?: number;
  retainedAmount?: number;
  advancePaid?: number;
  advanceRemaining?: number;
  previousContractId?: string;
  supersededBy?: string;
  roundNo?: number;
  contractCode?: string;
  rentalRulesSnapshot?: string[];
  notes?: string;
  deleted: boolean;
  createdByUid: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface PaymentReceipt {
  id: string;
  date: string;
  amount: number;
  method: 'cash' | 'bank';
  receivedBy?: string;
  recordedBy?: string;
  note?: string;
  voided?: boolean;
  voidedAt?: string;
  allocations?: {
    rent?: number;
    water?: number;
    waterExtra?: number;
    electricity?: number;
    electricityExtra?: number;
    garbage?: number;
    other?: number;
  };
}

export interface BillRevision {
  at: string;
  by: string;
  summary: string;
}

export interface BillRecord {
  id: string;
  roomId: string;
  room: string;
  month: string;
  tenantId?: string;
  tenantName?: string;
  contractId?: string;
  periodFrom: string;
  periodTo: string;
  periodMonths?: number;
  rentRate?: number;
  discountAmount?: number;
  rentDue?: number;
  rentPaid?: number;
  rentPaidAt?: string;
  rentExcluded?: boolean;
  rentExclusionReason?: string;
  waterBefore?: number;
  waterAfter?: number;
  waterRate?: number;
  waterUsage?: number;
  waterExtra?: number;
  waterDue?: number;
  waterPaid?: number;
  electricityBefore?: number;
  electricityAfter?: number;
  electricityRate?: number;
  electricityUsage?: number;
  electricityExtra?: number;
  electricityDue?: number;
  electricityPaid?: number;
  garbageDue?: number;
  garbagePaid?: number;
  utilityDue?: number;
  utilityPaid?: number;
  otherEnabled?: boolean;
  otherNote?: string;
  otherDue?: number;
  otherPaid?: number;
  totalDue: number;
  totalPaid: number;
  balance: number;
  paymentReceipts?: PaymentReceipt[];
  revisionHistory?: BillRevision[];
  billStatus: 'draft' | 'issued' | 'closed';
  issuedAt?: string;
  closedAt?: string;
  finalBill?: boolean;
  notes?: string;
  deleted: boolean;
  createdByUid: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface RepairOwnerPayment {
  id: string;
  date: string;
  amount: number;
  method: 'cash' | 'bank';
  payee?: string;
  note?: string;
  voided?: boolean;
}

export interface RepairTenantReceipt {
  id: string;
  date: string;
  amount: number;
  method: 'cash' | 'bank';
  receivedBy?: string;
  note?: string;
  voided?: boolean;
}

export type RepairApprovalStatus = 'pending_approval' | 'approved' | 'paid';

export interface RepairRecord {
  id: string;
  roomId: string;
  room: string;
  equipment: string;
  issue: string;
  status: 'reported' | 'in_progress' | 'completed';
  assignedTo?: string;
  reportedAt: string;
  repairedAt?: string;
  quantity?: number;
  unit?: string;
  laborCost?: number;
  partsCost?: number;
  totalCost: number;
  solution?: string;
  notes?: string;
  tenantChargeAmount?: number;
  tenantChargeNote?: string;
  approvalStatus?: RepairApprovalStatus;
  ownerPayments?: RepairOwnerPayment[];
  tenantReceipts?: RepairTenantReceipt[];
  deleted: boolean;
  createdByUid: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface TransactionAllocation {
  month: string;
  amount: number;
}

export type ExpenseScope = 'owner_utility' | 'owner_operating' | 'tenant_advance' | 'tenant_reimbursement';

export interface TransactionRecord {
  id: string;
  date: string;
  room?: string;
  type: 'income' | 'expense';
  expenseScope?: ExpenseScope;
  category: string;
  amount: number;
  note?: string;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  paymentDate?: string;
  serviceMonth?: string;
  employeeEmail?: string;
  employeeName?: string;
  baseSalary?: number;
  bonus?: number;
  deduction?: number;
  salaryMonths?: number;
  allocationList?: TransactionAllocation[];
  paymentReceipts?: PaymentReceipt[];
  paymentMethod?: string;
  payee?: string;
  recorder?: string;
  voidedAt?: string;
  deleted: boolean;
  createdByUid: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export type NotificationCategory =
  | 'overdue_bill'
  | 'bill_issued'
  | 'contract_expiry'
  | 'repair_update'
  | 'general_notice';

export type NotificationPriority = 'normal' | 'warning' | 'urgent';

export interface RoomNotificationRecord {
  id: string;
  roomId?: string;
  room: string;
  tenantId?: string;
  tenantName?: string;
  tenantPhone?: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  title: string;
  message: string;
  channel: 'in_app' | 'whatsapp' | 'print_slip';
  status: 'sent' | 'acknowledged' | 'resolved';
  relatedEntityType?: string;
  relatedEntityId?: string;
  sentByUid: string;
  sentByName?: string;
  acknowledgedAt?: string;
  resolvedAt?: string;
  deleted: boolean;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface AuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail?: string;
  actorName?: string;
  module: string;
  action: string;
  targetId?: string;
  summary: string;
  createdAt?: Timestamp | string;
}

export interface SystemAlert {
  id: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  room: string;
  roomId?: string;
  tenantId?: string;
  tenantName?: string;
  tenantPhone?: string;
  title: string;
  description: string;
  suggestedMessage: string;
  relatedEntityType: 'bill' | 'contract' | 'repair' | 'room';
  relatedEntityId: string;
  daysMetric?: number;
  amountMetric?: number;
}

export interface PublicRoomTierSummary {
  key: string;
  title: string;
  subtitle: string;
  total: number;
  vacant: number;
  pricePerNight: number;
  pricePerMonth: number;
  beds: string;
  sizeLabel: string;
  amenities: string[];
  imageUrl: string;
}

export interface HotelProfileSetting {
  id: string;
  kind: 'hotelProfile';
  brandName?: string;
  logoUrl?: string;
  hotelName: string;
  tagline: string;
  location: string;
  phones: string;
  email: string;
  checkInTime: string;
  checkOutTime: string;
  updatedByUid?: string;
}

export interface PublicHotelCatalog {
  id: string;
  brandName?: string;
  logoUrl?: string;
  hotelName: string;
  tagline: string;
  location: string;
  phones: string;
  email: string;
  checkInTime: string;
  checkOutTime: string;
  totalRooms: number;
  vacantRooms: number;
  tiers: PublicRoomTierSummary[];
  updatedByUid?: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export type BookingStatus = 'pending' | 'confirmed' | 'checked_in' | 'cancelled';

export interface BookingRecord {
  id: string;
  bookingCode: string;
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
  status: BookingStatus;
  assignedRoom?: string;
  linkedContractId?: string;
  handledByUid?: string;
  handledByName?: string;
  deleted: boolean;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}
