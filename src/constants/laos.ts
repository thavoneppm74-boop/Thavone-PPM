import type { ModuleKey, PermissionMatrix, RoleName, TariffSettings } from '../types/rental';

export const BOOTSTRAPPED_OWNER_EMAIL = 'thaprovcoor@gmail.com';

export const ROOM_EQUIPMENT: string[] = [
  'ຕູ້ເບຣກເກີ້ / Electrical panel',
  'ດອກໄຟ / Light',
  'ພັດລົມ / Fan',
  'ກອນປະຕູ / Door lock',
  'ມິເຕີໄຟ / Electricity meter',
  'ມິເຕີນ້ຳ / Water meter',
  'ປະຕູ / Door',
];

export const OTHER_EQUIPMENT_LABEL = 'ອື່ນໆ / Other';
export const BUILDING_COMMON_ROOM_ID = 'COMMON';
export const BUILDING_COMMON_ROOM_LABEL = 'ອື່ນໆ (ທົ່ວອາຄານ)';
export const OTHER_LOCATION_OPTION = 'ອື່ນໆ';

export const DEFAULT_TARIFFS: TariffSettings = {
  id: 'tariffs',
  kind: 'tariffs',
  rentRate: 1200000,
  waterPrice: 5000,
  electricityPrice: 1500,
  garbageFee: 30000,
};

export const DEFAULT_RENTAL_RULES: string[] = [
  '1. ຜູ້ເຊົ່າຕ້ອງຊຳລະຄ່າເຊົ່າ ແລະ ຄ່ານ້ຳ-ຄ່າໄຟ-ຄ່າຂີ້ເຫຍື້ອ ໃຫ້ກົງຕາມກຳນົດເວລາໃນແຕ່ລະເດືອນ.',
  '2. ຫ້າມສົ່ງສຽງດັງລົບກວນຜູ້ຢູ່ອາໄສໃກ້ຄຽງ ໂດຍສະເພາະຫຼັງເວລາ 22:00 ໂມງ.',
  '3. ຫ້າມດັດແປງ ຫຼື ເຈາະຝາຫ້ອງໂດຍບໍ່ໄດ້ຮັບອະນຸຍາດຈາກເຈົ້າຂອງຫ້ອງ.',
  '4. ຜູ້ເຊົ່າຕ້ອງຮັກສາຄວາມສະອາດ ແລະ ອຸປະກອນພາຍໃນຫ້ອງໃຫ້ຢູ່ໃນສະພາບດີ; ຫາກມີການເປ່ເພເກີດຈາກການນຳໃຊ້ທີ່ບໍ່ຖືກຕ້ອງ ຜູ້ເຊົ່າຕ້ອງຮັບຜິດຊອບຄ່າສ້ອມແປງ.',
  '5. ຫາກຕ້ອງການຍົກເລີກສັນຍາກ່ອນກຳນົດ ຕ້ອງແຈ້ງເຈົ້າຂອງຫ້ອງລ່ວງໜ້າຢ່າງໜ້ອຍ 30 ວັນ; ເງິນມັດຈຳຈະກວດສອບຫັກຄ່ານ້ຳ-ໄຟ ແລະ ຄວາມເສຍຫາຍກ່ອນສົ່ງຄືນ.',
  '6. ຫ້າມເກັບຮັກສາວັດຖຸໄວໄຟ, ສິ່ງເສບຕິດ ຫຼື ດຳເນີນກິດຈະກຳຜິດກົດໝາຍພາຍໃນຫ້ອງເຊົ່າ.',
];

export const LAOS_PROVINCES: string[] = [
  'ນະຄອນຫຼວງວຽງຈັນ',
  'ແຂວງວຽງຈັນ',
  'ແຂວງບໍລິຄຳໄຊ',
  'ແຂວງຄຳມ່ວນ',
  'ແຂວງສະຫວັນນະເຂດ',
  'ແຂວງສາລະວັນ',
  'ແຂວງຈຳປາສັກ',
  'ແຂວງເຊກອງ',
  'ແຂວງອັດຕະປື',
  'ແຂວງຫຼວງພະບາງ',
  'ແຂວງໄຊຍະບູລີ',
  'ແຂວງຊຽງຂວາງ',
  'ແຂວງຫົວພັນ',
  'ແຂວງອຸດົມໄຊ',
  'ແຂວງບໍ່ແກ້ວ',
  'ແຂວງຫຼວງນ້ຳທາ',
  'ແຂວງຜົ້ງສາລີ',
  'ເຂດພິເສດໄຊສົມບູນ',
];

export const LAOS_DISTRICTS: Record<string, string[]> = {
  'ນະຄອນຫຼວງວຽງຈັນ': 'ຈັນທະບູລີ|ສີໂຄດຕະບອງ|ໄຊເສດຖາ|ສີສັດຕະນາກ|ນາຊາຍທອງ|ໄຊທານີ|ຫາດຊາຍຟອງ|ສັງທອງ|ປາກງື່ມ'.split('|'),
  'ແຂວງຜົ້ງສາລີ': 'ຜົ້ງສາລີ|ໃໝ່|ຂວາ|ສຳພັນ|ບຸນເໜືອ|ຍອດອູ|ບຸນໃຕ້'.split('|'),
  'ແຂວງຫຼວງນ້ຳທາ': 'ຫຼວງນ້ຳທາ|ສີງ|ລອງ|ວຽງພູຄາ|ນາແລ'.split('|'),
  'ແຂວງອຸດົມໄຊ': 'ໄຊ|ຫຼາ|ນາໝໍ້|ງາ|ແບ່ງ|ຮຸນ|ປາກແບ່ງ'.split('|'),
  'ແຂວງບໍ່ແກ້ວ': 'ຫ້ວຍຊາຍ|ຕົ້ນເຜິ້ງ|ເມິງ|ຜາອຸດົມ|ປາກທາ'.split('|'),
  'ແຂວງຫຼວງພະບາງ': 'ຫຼວງພະບາງ|ຊຽງເງິນ|ນານ|ປາກອູ|ນ້ຳບາກ|ງອຍ|ປາກແຊງ|ໂພນໄຊ|ຈອມເພັດ|ວຽງຄຳ|ພູຄູນ|ໂພນທອງ'.split('|'),
  'ແຂວງຫົວພັນ': 'ຊຳເໜືອ|ຊຽງຄໍ້|ວຽງທອງ|ວຽງໄຊ|ຫົວເມືອງ|ຊຳໃຕ້|ສົບເບົາ|ແອດ|ກອັນ|ຊ່ອນ'.split('|'),
  'ແຂວງໄຊຍະບູລີ': 'ໄຊຍະບູລີ|ຄອບ|ຫົງສາ|ເງິນ|ຊຽງຮ່ອນ|ພຽງ|ປາກລາຍ|ແກ່ນທ້າວ|ບໍ່ແຕນ|ທົ່ງມີໄຊ|ໄຊສະຖານ'.split('|'),
  'ແຂວງຊຽງຂວາງ': 'ແປກ|ຄຳ|ໜອງແຮດ|ຄູນ|ໝອກໃໝ່|ພູກູດ|ຜາໄຊ|ຄຳເກີດ|ໂພນສະຫວັນ'.split('|'),
  'ແຂວງວຽງຈັນ': 'ໂພນໂຮງ|ທຸລະຄົມ|ແກ້ວອຸດົມ|ກາສີ|ວັງວຽງ|ເຟືອງ|ຊະນະຄາມ|ແມດ|ວຽງຄຳ|ຫີນເຫີບ|ໝື່ນ'.split('|'),
  'ແຂວງບໍລິຄຳໄຊ': 'ປາກຊັນ|ທ່າພະບາດ|ປາກກະດິງ|ບໍລິຄັນ|ຄຳເກີດ|ວຽງທອງ|ໄຊຈຳພອນ'.split('|'),
  'ແຂວງຄຳມ່ວນ': 'ທ່າແຂກ|ມະຫາໄຊ|ໜອງບົກ|ຫີນບູນ|ຍົມມະລາດ|ບົວລະພາ|ນາກາຍ|ເຊບັ້ງໄຟ|ໄຊບົວທອງ|ຄູນຄຳ'.split('|'),
  'ແຂວງສະຫວັນນະເຂດ': 'ໄກສອນ ພົມວິຫານ|ອຸທຸມພອນ|ອາດສະພັງທອງ|ພີນ|ເຊໂປນ|ນອງ|ທ່າປາງທອງ|ສອງຄອນ|ຈຳພອນ|ຊົນນະບູລີ|ໄຊບູລີ|ວີລະບຸລີ|ອາດສະພອນ|ໄຊພູທອງ|ພະລານໄຊ'.split('|'),
  'ແຂວງສາລະວັນ': 'ສາລະວັນ|ຕະໂອ້ຍ|ຕຸ້ມລານ|ລະຄອນເພັງ|ວາປີ|ຄົງເຊໂດນ|ເລົ່າງາມ|ສະມ້ວຍ'.split('|'),
  'ແຂວງເຊກອງ': 'ລະມາມ|ກະເລິມ|ດາກຈຶງ|ທ່າແຕງ'.split('|'),
  'ແຂວງຈຳປາສັກ': 'ປາກເຊ|ຊະນະສົມບູນ|ບາຈຽງຈະເລີນສຸກ|ປາກຊ່ອງ|ປະທຸມພອນ|ໂພນທອງ|ຈຳປາສັກ|ສຸຂຸມາ|ມູນລະປະໂມກ|ໂຂງ'.split('|'),
  'ແຂວງອັດຕະປື': 'ໄຊເສດຖາ|ສາມັກຄີໄຊ|ສະໜາມໄຊ|ສານໄຊ|ພູວົງ'.split('|'),
  'ເຂດພິເສດໄຊສົມບູນ': 'ອະນຸວົງ|ລ້ອງແຈ້ງ|ລ້ອງຊານ|ເມືອງຮົ່ມ|ທ່າໂທມ'.split('|'),
};

export const MODULE_LABELS: { key: ModuleKey; label: string }[] = [
  { key: 'dashboard', label: 'ພາບລວມ (Dashboard)' },
  { key: 'rooms', label: 'ຫ້ອງ & ອຸປະກອນ' },
  { key: 'tenants', label: 'ຂໍ້ມູນຜູ້ເຊົ່າ' },
  { key: 'contracts', label: 'ສັນຍາເຊົ່າ' },
  { key: 'bills', label: 'ບິນ & ຮັບເງິນ' },
  { key: 'repairs', label: 'ສ້ອມແປງ' },
  { key: 'finance', label: 'ບັນຊີການເງິນ' },
  { key: 'notifications', label: 'ແຈ້ງເຕືອນຫ້ອງ' },
  { key: 'settings', label: 'ຕັ້ງຄ່າ & ຜູ້ໃຊ້' },
];

export const ACTION_LABELS: { key: 'view' | 'create' | 'edit' | 'delete' | 'approve'; label: string }[] = [
  { key: 'view', label: 'ເບິ່ງ' },
  { key: 'create', label: 'ເພີ່ມ' },
  { key: 'edit', label: 'ແກ້ໄຂ' },
  { key: 'delete', label: 'ລຶບ' },
  { key: 'approve', label: 'ອະນຸມັດ/ປິດງານ' },
];

const ALL_TRUE = { view: true, create: true, edit: true, delete: true, approve: true };
const ALL_FALSE = { view: false, create: false, edit: false, delete: false, approve: false };

export function buildDefaultPermissions(role: RoleName): PermissionMatrix {
  if (role === 'Owner') {
    return {
      dashboard: { ...ALL_TRUE },
      rooms: { ...ALL_TRUE },
      tenants: { ...ALL_TRUE },
      contracts: { ...ALL_TRUE },
      bills: { ...ALL_TRUE },
      repairs: { ...ALL_TRUE },
      finance: { ...ALL_TRUE },
      notifications: { ...ALL_TRUE },
      settings: { ...ALL_TRUE },
    };
  }
  if (role === 'Manager') {
    return {
      dashboard: { ...ALL_TRUE },
      rooms: { ...ALL_TRUE },
      tenants: { ...ALL_TRUE },
      contracts: { ...ALL_TRUE },
      bills: { ...ALL_TRUE },
      repairs: { ...ALL_TRUE },
      finance: { view: true, create: true, edit: true, delete: false, approve: true },
      notifications: { ...ALL_TRUE },
      settings: { view: true, create: false, edit: true, delete: false, approve: false },
    };
  }
  if (role === 'Accountant') {
    return {
      dashboard: { view: true, create: false, edit: false, delete: false, approve: false },
      rooms: { view: true, create: false, edit: false, delete: false, approve: false },
      tenants: { view: true, create: false, edit: false, delete: false, approve: false },
      contracts: { view: true, create: false, edit: false, delete: false, approve: false },
      bills: { view: true, create: true, edit: true, delete: false, approve: true },
      repairs: { view: true, create: false, edit: true, delete: false, approve: false },
      finance: { view: true, create: true, edit: true, delete: false, approve: true },
      notifications: { view: true, create: true, edit: true, delete: false, approve: false },
      settings: { view: false, create: false, edit: false, delete: false, approve: false },
    };
  }
  if (role === 'Technician') {
    return {
      dashboard: { view: true, create: false, edit: false, delete: false, approve: false },
      rooms: { view: true, create: false, edit: true, delete: false, approve: false },
      tenants: { view: false, create: false, edit: false, delete: false, approve: false },
      contracts: { view: false, create: false, edit: false, delete: false, approve: false },
      bills: { view: false, create: false, edit: false, delete: false, approve: false },
      repairs: { view: true, create: true, edit: true, delete: false, approve: true },
      finance: { view: false, create: false, edit: false, delete: false, approve: false },
      notifications: { view: true, create: true, edit: true, delete: false, approve: false },
      settings: { view: false, create: false, edit: false, delete: false, approve: false },
    };
  }
  // Staff
  return {
    dashboard: { view: true, create: false, edit: false, delete: false, approve: false },
    rooms: { view: true, create: true, edit: true, delete: false, approve: false },
    tenants: { view: true, create: true, edit: true, delete: false, approve: false },
    contracts: { view: true, create: true, edit: true, delete: false, approve: false },
    bills: { view: true, create: true, edit: true, delete: false, approve: true },
    repairs: { view: true, create: true, edit: true, delete: false, approve: false },
    finance: { ...ALL_FALSE },
    notifications: { view: true, create: true, edit: true, delete: false, approve: false },
    settings: { ...ALL_FALSE },
  };
}

export const ROLE_LABELS: Record<RoleName, string> = {
  Owner: 'ເຈົ້າຂອງ (Owner)',
  Manager: 'ຜູ້ຈັດການ (Manager)',
  Staff: 'ພະນັກງານຕ້ອນຮັບ (Staff)',
  Accountant: 'ພະນັກງານບັນຊີ (Accountant)',
  Technician: 'ຊ່າງສ້ອມແປງ (Technician)',
};

export const NOTIFICATION_TEMPLATES = [
  {
    category: 'overdue_bill' as const,
    priority: 'urgent' as const,
    title: 'ແຈ້ງເຕືອນບິນຄ້າງຊຳລະ',
    body: 'ສະບາຍດີທ່ານ {tenantName} (ຫ້ອງ {room}), ຂໍແຈ້ງເຕືອນບິນຄ່າເຊົ່າ/ນ້ຳ-ໄຟ ຍັງຄ້າງຊຳລະ. ກະລຸນາຊຳລະພາຍໃນກຳນົດ. ຂໍຂອບໃຈ.',
  },
  {
    category: 'bill_issued' as const,
    priority: 'normal' as const,
    title: 'ແຈ້ງໃບບິນປະຈຳເດືອນ',
    body: 'ສະບາຍດີທ່ານ {tenantName} (ຫ້ອງ {room}), ໃບບິນຄ່າເຊົ່າ ແລະ ຄ່ານ້ຳ-ຄ່າໄຟ ປະຈຳເດືອນອອກແລ້ວ. ສາມາດກວດສອບ ແລະ ຊຳລະໄດ້ເລີຍ.',
  },
  {
    category: 'contract_expiry' as const,
    priority: 'warning' as const,
    title: 'ແຈ້ງເຕືອນສັນຍາເຊົ່າໃກ້ໝົດອາຍຸ',
    body: 'ສະບາຍດີທ່ານ {tenantName} (ຫ້ອງ {room}), ສັນຍາເຊົ່າຂອງທ່ານໃກ້ຈະໝົດອາຍຸແລ້ວ. ກະລຸນາຕິດຕໍ່ຫ້ອງການເພື່ອຕໍ່ສັນຍາ ຫຼື ແຈ້ງຄືນຫ້ອງ.',
  },
  {
    category: 'repair_update' as const,
    priority: 'normal' as const,
    title: 'ແຈ້ງຄວາມຄືບໜ້າການສ້ອມແປງ',
    body: 'ສະບາຍດີທ່ານ {tenantName} (ຫ້ອງ {room}), ຊ່າງຈະເຂົ້າກວດສອບ/ສ້ອມແປງອຸປະກອນໃນຫ້ອງຂອງທ່ານ. ກະລຸນາສະດວກຕິດຕໍ່.',
  },
  {
    category: 'general_notice' as const,
    priority: 'normal' as const,
    title: 'ປະກາດແຈ້ງການທົ່ວໄປ',
    body: 'ແຈ້ງການເຖິງຫ້ອງ {room}: ກະລຸນາຮັກສາຄວາມສະອາດສ່ວນລວມ ແລະ ງົດສຽງດັງຫຼັງ 22:00 ໂມງ. ຂໍຂອບໃຈໃນຄວາມຮ່ວມມື.',
  },
];

export function resolveProvinceKey(rawProvince: string | undefined): string {
  const val = String(rawProvince || '').trim();
  if (!val) return '';
  if (LAOS_DISTRICTS[val]) return val;
  const normalized = val.replace(/^ແຂວງ\s*/, '');
  const matched = LAOS_PROVINCES.find(
    (p) => p === val || p.replace(/^ແຂວງ\s*/, '') === normalized,
  );
  return matched && LAOS_DISTRICTS[matched] ? matched : '';
}

export const PUBLIC_CATALOG_DOC_ID = 'thavone_grand';

export const THAVONE_HOTEL_INFO = {
  hotelName: 'ໂຮງແຮມ ຖາວອນ ແກລນ',
  englishName: 'Thavone Grand Hotel & Serviced Apartments',
  managementBrand: 'Rooms Rental Management',
  tagline:
    'ບ່ອນພັກອາໄສທີ່ອົບອຸ່ນ ສະອາດ ແລະ ປອດໄພ ໃຈກາງເມືອງໄຊ ແຂວງອຸດົມໄຊ. ຮອງຮັບທັງການພັກລາຍວັນ ແລະ ການເຊົ່າຢູ່ອາໄສລາຍເດືອນ ພ້ອມການບໍລິການທີ່ເປັນກັນເອງ.',
  location: 'ບ້ານນາຫວານນ້ອຍ, ເມືອງໄຊ, ແຂວງອຸດົມໄຊ, ສປປ ລາວ (ຕີນວັດພູທາດ)',
  phones: '+856 20 22248543-020 55676443',
  primaryPhoneTel: '+8562022248543',
  whatsappNumber: '8562022248543',
  email: 'thaprovcoor@gmail.com',
  checkInTime: '08:00 AM',
  checkOutTime: '12:00 PM',
  heroImage: '/src/assets/images/thavone_hero_exterior_1795845677772.jpg',
  lobbyImage: '/src/assets/images/thavone_lobby_atmosphere_1795845678786.jpg',
};

export interface RoomTierSpec {
  key: string;
  title: string;
  subtitle: string;
  defaultNightly: number;
  defaultMonthly: number;
  beds: string;
  sizeLabel: string;
  amenities: string[];
  imageUrl: string;
  matchTokens: string[];
}

export const ROOM_CATEGORY_SPECS: RoomTierSpec[] = [
  {
    key: 'Single Bed',
    title: 'Single Bed (ຫ້ອງຕຽງດ່ຽວ)',
    subtitle: 'ຫ້ອງພັກກະທັດຮັດ ສະອາດ ງຽບສະຫງົບ ສຳລັບຜູ້ເດີນທາງຄົນດຽວ ຫຼື ເຊົ່າລາຍເດືອນ',
    defaultNightly: 180000,
    defaultMonthly: 1200000,
    beds: '1 ຕຽງນອນ (3.5 ຟຸດ / 5 ຟຸດ)',
    sizeLabel: '22 ຕມ.',
    amenities: ['Wi-Fi ຄວາມໄວສູງ', 'ແອເຢັນ', 'ຕູ້ເຢັນ', 'ເຄື່ອງເຮັດນ້ຳອຸ່ນ'],
    imageUrl: '/src/assets/images/thavone_room_standard_1795845677907.jpg',
    matchTokens: ['single', 'ຕຽງດ່ຽວ', 'ດ່ຽວ'],
  },
  {
    key: 'Twin Beds',
    title: 'Twin Beds (ຫ້ອງຕຽງຄູ່)',
    subtitle: 'ພື້ນທີ່ກວ້າງຂວາງພ້ອມ 2 ຕຽງນອນ ສະດວກສຳລັບໝູ່ເພື່ອນ ຫຼື ເພື່ອນຮ່ວມງານ',
    defaultNightly: 220000,
    defaultMonthly: 1500000,
    beds: '2 ຕຽງນອນ',
    sizeLabel: '28 ຕມ.',
    amenities: ['Wi-Fi ຄວາມໄວສູງ', 'ແອເຢັນ', 'ລະບຽງສ່ວນຕົວ', 'ໂຕະເຮັດວຽກ'],
    imageUrl: '/src/assets/images/thavone_room_twin_deluxe_1795845677669.jpg',
    matchTokens: ['twin', 'ຕຽງຄູ່', '2 ຕຽງ'],
  },
  {
    key: 'Standard',
    title: 'Standard (ຫ້ອງມາດຕະຖານ)',
    subtitle: 'ຫ້ອງມາດຕະຖານຄົບຄັນ ສຳລັບພັກຜ່ອນໄລຍະສັ້ນ ແລະ ເຊົ່າຢູ່ອາໄສລາຍເດືອນ',
    defaultNightly: 200000,
    defaultMonthly: 1200000,
    beds: '1 ຕຽງໃຫຍ່ Queen',
    sizeLabel: '24 ຕມ.',
    amenities: ['Wi-Fi ຟຣີ', 'ແອເຢັນ', 'ທີວີ LED', 'ບ່ອນຈອດລົດຟຣີ'],
    imageUrl: '/src/assets/images/thavone_room_standard_1795845677907.jpg',
    matchTokens: ['standard', 'ທຳມະດາ', 'ມາດຕະຖານ'],
  },
  {
    key: 'Deluxe',
    title: 'Deluxe (ຫ້ອງດີລັກ)',
    subtitle: 'ຕົກແຕ່ງແບບໄມ້ສັກອົບອຸ່ນ ແສງທຳມະຊາດພ້ອມລະບຽງຊົມວິວສວນ',
    defaultNightly: 280000,
    defaultMonthly: 1800000,
    beds: '1 ຕຽງ King ຫຼື 2 ຕຽງຄູ່',
    sizeLabel: '32 ຕມ.',
    amenities: ['ລະບຽງຊົມວິວ', 'Wi-Fi ຄວາມໄວສູງ', 'ຕູ້ເຢັນ + ຊຸດຊາ', 'ຜ້າເຊັດຕົວ'],
    imageUrl: '/src/assets/images/thavone_room_twin_deluxe_1795845677669.jpg',
    matchTokens: ['deluxe', 'ດີລັກ'],
  },
  {
    key: 'Suite',
    title: 'Suite (ຫ້ອງສະວີດ)',
    subtitle: 'ຫ້ອງນອນແຍກມຸມຮັບແຂກ ກວ້າງຂວາງເປັນສ່ວນຕົວ ສຳລັບຄອບຄົວ ແລະ ແຂກພິເສດ',
    defaultNightly: 380000,
    defaultMonthly: 2400000,
    beds: '1 ຕຽງ King + ໂຊຟາຮັບແຂກ',
    sizeLabel: '42 ຕມ.',
    amenities: ['ມຸມຮັບແຂກແຍກສ່ວນ', 'ຕູ້ເຢັນໃຫຍ່', 'Wi-Fi ຟຣີ', 'ອ່າງລ້າງມືກວ້າງ'],
    imageUrl: '/src/assets/images/thavone_room_suite_1795845679091.jpg',
    matchTokens: ['suite', 'ສະວີດ'],
  },
  {
    key: 'VIP Penthouse',
    title: 'VIP Penthouse (ຫ້ອງ VIP ຊັ້ນເທິງ)',
    subtitle: 'ທີ່ພັກລະດັບພຣີມຽມ ວິວເມືອງໄຊ 180° ພ້ອມສິ່ງອຳນວຍຄວາມສະດວກຄົບຊຸດ',
    defaultNightly: 520000,
    defaultMonthly: 3200000,
    beds: '1 ຕຽງ King ພຣີມຽມ + ຫ້ອງນັ່ງຫຼິ້ນ',
    sizeLabel: '56 ຕມ.',
    amenities: ['ວິວພູເຂົາ-ຕົວເມືອງ', 'ຫ້ອງນັ່ງຫຼິ້ນ', 'ບໍລິການພິເສດ', 'ທີ່ຈອດລົດ VIP'],
    imageUrl: '/src/assets/images/thavone_room_suite_1795845679091.jpg',
    matchTokens: ['vip', 'penthouse', 'ພິເສດ'],
  },
];

