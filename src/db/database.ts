import Dexie, { type Table } from 'dexie';
import {
  AppSettings,
  Cost,
  COST_TYPES,
  CostType,
  DOC_TYPES,
  DocReminder,
  DocType,
  GaadiBackupPayload,
  Trip,
  TRIP_STATUSES,
  TRIP_TYPES,
  TripStatus,
  TripType
} from '../types';
import { makeUid, num, todayISO } from '../utils/format';

const LEGACY_LOCAL_STORAGE_KEY = 'gaadi-hisaab';
const MIGRATED_FLAG_KEY = 'gaadi-hisaab-migrated-v1';

export class GaadiHisaabDB extends Dexie {
  trips!: Table<Trip, string>;
  costs!: Table<Cost, string>;
  docs!: Table<DocReminder, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('GaadiHisaabDB');
    this.version(1).stores({
      trips: 'id, date, status, type, name',
      costs: 'id, date, type',
      docs: 'id, date, type',
      settings: 'id'
    });
  }
}

export const db = new GaadiHisaabDB();

export const BUILTIN_GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  '240717316066-rq50t6702gtus0ku5sq0ftmh1evt15fn.apps.googleusercontent.com';

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'default',
  vehicleNumber: 'JH 01 AB 4821',
  vehicleName: 'Swift Dzire Tour',
  ownerName: '',
  theme: 'auto',
  googleClientId: BUILTIN_GOOGLE_CLIENT_ID,
  driveAutoSync: false,
  skippedLogin: false
};

export function normalizeTrip(raw: Partial<Trip>): Trip {
  const status: TripStatus = TRIP_STATUSES.includes(raw.status as TripStatus)
    ? (raw.status as TripStatus)
    : 'Done';
  const type: TripType = TRIP_TYPES.includes(raw.type as TripType)
    ? (raw.type as TripType)
    : 'Local';

  return {
    id: raw.id ? String(raw.id) : makeUid(),
    date: raw.date ? String(raw.date).slice(0, 10) : todayISO(),
    status,
    type,
    from: String(raw.from ?? '').trim(),
    to: String(raw.to ?? '').trim(),
    name: String(raw.name ?? '').trim(),
    phone: String(raw.phone ?? '').trim(),
    charge: num(raw.charge),
    received: num(raw.received),
    fuel: num(raw.fuel),
    toll: num(raw.toll),
    driver: num(raw.driver),
    other: num(raw.other)
  };
}

export function normalizeCost(raw: Partial<Cost>): Cost {
  const type: CostType = (COST_TYPES as readonly string[]).includes(String(raw.type))
    ? (raw.type as CostType)
    : 'Other car expense';

  return {
    id: raw.id ? String(raw.id) : makeUid(),
    date: raw.date ? String(raw.date).slice(0, 10) : todayISO(),
    type,
    amount: num(raw.amount),
    memo: String(raw.memo ?? '').trim()
  };
}

export function normalizeDoc(raw: Partial<DocReminder>): DocReminder {
  const type: DocType = (DOC_TYPES as readonly string[]).includes(String(raw.type))
    ? (raw.type as DocType)
    : 'Service';

  return {
    id: raw.id ? String(raw.id) : makeUid(),
    type,
    date: raw.date ? String(raw.date).slice(0, 10) : todayISO(),
    note: raw.note ? String(raw.note).trim() : ''
  };
}

export async function initializeDatabase(): Promise<void> {
  const existingSettings = await db.settings.get('default');
  if (!existingSettings) {
    await db.settings.put(DEFAULT_SETTINGS);
  } else if (!existingSettings.googleClientId && BUILTIN_GOOGLE_CLIENT_ID) {
    await db.settings.update('default', { googleClientId: BUILTIN_GOOGLE_CLIENT_ID });
  }

  // Migrate any existing data saved by the standalone HTML mockup in localStorage
  if (localStorage.getItem(MIGRATED_FLAG_KEY)) return;

  try {
    const legacyRaw = localStorage.getItem(LEGACY_LOCAL_STORAGE_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as Partial<GaadiBackupPayload>;
      const count = (await db.trips.count()) + (await db.costs.count()) + (await db.docs.count());
      if (count === 0 && parsed && Array.isArray(parsed.trips) && Array.isArray(parsed.costs) && Array.isArray(parsed.docs)) {
        await db.transaction('rw', db.trips, db.costs, db.docs, async () => {
          if (parsed.trips!.length) await db.trips.bulkPut(parsed.trips!.map(normalizeTrip));
          if (parsed.costs!.length) await db.costs.bulkPut(parsed.costs!.map(normalizeCost));
          if (parsed.docs!.length) await db.docs.bulkPut(parsed.docs!.map(normalizeDoc));
        });
      }
    }
    localStorage.setItem(MIGRATED_FLAG_KEY, '1');
  } catch {
    // Ignore malformed legacy localStorage data so startup never breaks
  }
}
