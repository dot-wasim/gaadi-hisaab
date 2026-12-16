import { Cost, MonthlyStats, PERSONAL_COST_TYPE, Trip } from '../types';

export const num = (v: unknown): number => {
  const parsed = Number(v);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const formatRupees = (v: number): string => {
  const value = num(v);
  return `${value < 0 ? '−' : ''}₹${Math.abs(Math.round(value)).toLocaleString('en-IN')}`;
};

export const todayISO = (): string => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

export const currentMonthISO = (): string => todayISO().slice(0, 7);

export const shiftDaysISO = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

export const shiftMonthsISO = (months: number, day = 15): string => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, maxDay));
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

export const formatNiceDate = (iso: string): string => {
  if (!iso) return '—';
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

export const formatMonthName = (monthIso: string): string => {
  if (!monthIso) return '—';
  const parsed = new Date(`${monthIso}-01T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return monthIso;
  return parsed.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric'
  });
};

export const makeUid = (): string =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export const calcTripCost = (t: Pick<Trip, 'fuel' | 'toll' | 'driver' | 'other'>): number =>
  num(t.fuel) + num(t.toll) + num(t.driver) + num(t.other);

export const calcTripProfit = (t: Pick<Trip, 'charge' | 'fuel' | 'toll' | 'driver' | 'other'>): number =>
  num(t.charge) - calcTripCost(t);

export const calcTripDue = (t: Pick<Trip, 'charge' | 'received'>): number =>
  Math.max(0, num(t.charge) - num(t.received));

export const calcMonthlyStats = (
  month: string,
  trips: Trip[],
  costs: Cost[]
): MonthlyStats => {
  const doneTrips = trips.filter((x) => x.status === 'Done' && x.date.startsWith(month));
  const monthCosts = costs.filter((x) => x.date.startsWith(month));

  const revenue = doneTrips.reduce((s, x) => s + num(x.charge), 0);
  const tripCost = doneTrips.reduce((s, x) => s + calcTripCost(x), 0);
  const otherCost = monthCosts
    .filter((x) => x.type !== PERSONAL_COST_TYPE)
    .reduce((s, x) => s + num(x.amount), 0);
  const homeCost = monthCosts
    .filter((x) => x.type === PERSONAL_COST_TYPE)
    .reduce((s, x) => s + num(x.amount), 0);

  const profit = revenue - tripCost - otherCost;
  const saved = profit - homeCost;

  return {
    month,
    count: doneTrips.length,
    revenue,
    tripCost,
    otherCost,
    homeCost,
    profit,
    saved
  };
};

export const daysUntilDate = (isoDate: string): number => {
  const target = new Date(`${isoDate}T00:00:00`).getTime();
  const today = new Date(`${todayISO()}T00:00:00`).getTime();
  return Math.round((target - today) / 86_400_000);
};
