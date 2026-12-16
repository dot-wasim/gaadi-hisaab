export type TabId = 'Home' | 'Trip' | 'Kharch' | 'Months' | 'More';

export type TripStatus = 'Done' | 'Booked';
export type TripType = 'Local' | 'Outstation' | 'Self-drive';

export const TRIP_STATUSES: TripStatus[] = ['Done', 'Booked'];
export const TRIP_TYPES: TripType[] = ['Local', 'Outstation', 'Self-drive'];

export const PERSONAL_COST_TYPE = 'Ghar kharch (personal)' as const;

export const COST_TYPES = [
  'EMI',
  'Repair and maintenance',
  'Insurance, tax and permit',
  'Washing',
  'Other car expense',
  PERSONAL_COST_TYPE
] as const;

export type CostType = (typeof COST_TYPES)[number];

export const DOC_TYPES = [
  'Insurance',
  'PUC',
  'Service',
  'Permit',
  'Fitness',
  'Road tax',
  'EMI'
] as const;

export type DocType = (typeof DOC_TYPES)[number];

export interface Trip {
  id: string;
  date: string; // YYYY-MM-DD
  status: TripStatus;
  type: TripType;
  from: string;
  to: string;
  name: string;
  phone: string;
  charge: number;
  received: number;
  fuel: number;
  toll: number;
  driver: number;
  other: number;
}

export interface Cost {
  id: string;
  date: string; // YYYY-MM-DD
  type: CostType;
  amount: number;
  memo: string;
}

export interface DocReminder {
  id: string;
  type: DocType;
  date: string; // YYYY-MM-DD
  note?: string;
}

export type ThemeMode = 'auto' | 'light' | 'dark';

export interface AppSettings {
  id: string; // 'default'
  vehicleNumber: string;
  vehicleName: string;
  ownerName: string;
  theme: ThemeMode;
  lastBackupAt?: string;
  googleClientId?: string;
  driveAutoSync?: boolean;
  skippedLogin?: boolean;
  driveEmail?: string;
  driveFileId?: string;
  driveFolderId?: string;
  lastDriveSyncAt?: string;
  lastLocalChangeAt?: string;
}

export interface MonthlyStats {
  month: string; // YYYY-MM
  count: number;
  revenue: number;
  tripCost: number;
  otherCost: number;
  homeCost: number;
  profit: number;
  saved: number;
}

export interface GaadiBackupPayload {
  version?: string;
  exportedAt?: string;
  trips: Trip[];
  costs: Cost[];
  docs: DocReminder[];
  settings?: Partial<AppSettings>;
}
