import { db, normalizeCost, normalizeDoc, normalizeTrip } from '../db/database';
import { AppSettings, Cost, GaadiBackupPayload, MonthlyStats, Trip } from '../types';
import {
  calcMonthlyStats,
  calcTripCost,
  calcTripDue,
  calcTripProfit,
  formatMonthName,
  formatNiceDate,
  formatRupees,
  todayISO
} from '../utils/format';

export async function buildBackupPayload(): Promise<GaadiBackupPayload> {
  const [trips, costs, docs, settings] = await Promise.all([
    db.trips.toArray(),
    db.costs.toArray(),
    db.docs.toArray(),
    db.settings.get('default')
  ]);

  return {
    version: '2.0',
    exportedAt: new Date().toISOString(),
    trips,
    costs,
    docs,
    settings: settings
      ? {
          vehicleNumber: settings.vehicleNumber,
          vehicleName: settings.vehicleName,
          ownerName: settings.ownerName,
          theme: settings.theme
        }
      : undefined
  };
}

export async function restoreFromBackupText(
  rawText: string
): Promise<{ ok: boolean; message: string }> {
  try {
    const parsed = JSON.parse(rawText) as Partial<GaadiBackupPayload>;
    if (!parsed || !Array.isArray(parsed.trips) || !Array.isArray(parsed.costs) || !Array.isArray(parsed.docs)) {
      return {
        ok: false,
        message: 'That text is not a valid Gaadi Hisaab backup (missing trips, costs, or docs).'
      };
    }

    const trips = parsed.trips.map(normalizeTrip);
    const costs = parsed.costs.map(normalizeCost);
    const docs = parsed.docs.map(normalizeDoc);

    await db.transaction('rw', db.trips, db.costs, db.docs, db.settings, async () => {
      await db.trips.clear();
      await db.costs.clear();
      await db.docs.clear();
      if (trips.length) await db.trips.bulkPut(trips);
      if (costs.length) await db.costs.bulkPut(costs);
      if (docs.length) await db.docs.bulkPut(docs);

      if (parsed.settings) {
        const current = await db.settings.get('default');
        await db.settings.put({
          id: 'default',
          vehicleNumber: parsed.settings.vehicleNumber ?? current?.vehicleNumber ?? 'JH 01 AB 4821',
          vehicleName: parsed.settings.vehicleName ?? current?.vehicleName ?? '',
          ownerName: parsed.settings.ownerName ?? current?.ownerName ?? '',
          theme: parsed.settings.theme ?? current?.theme ?? 'auto',
          lastBackupAt: new Date().toISOString()
        });
      }
    });

    return {
      ok: true,
      message: `Restored ${trips.length} trips, ${costs.length} expenses, and ${docs.length} reminders.`
    };
  } catch {
    return {
      ok: false,
      message: 'Could not read backup JSON. Please paste the full backup text or choose a valid .json file.'
    };
  }
}

export async function markLastBackupNow(): Promise<void> {
  const current = await db.settings.get('default');
  if (current) {
    await db.settings.update('default', { lastBackupAt: new Date().toISOString() });
  }
}

export function downloadFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Uses the File System Access API when available (e.g. Chrome/Edge on desktop) so the user
 * can save directly into their synced Google Drive folder on Mac/Windows, and falls back to
 * standard browser file download on mobile / Safari.
 */
export async function saveBackupToDriveOrDownload(): Promise<{
  ok: boolean;
  mode: 'picker' | 'download' | 'cancelled';
  filename: string;
}> {
  const payload = await buildBackupPayload();
  const json = JSON.stringify(payload, null, 2);
  const filename = `gaadi-hisaab-backup-${todayISO()}.json`;

  const win = window as unknown as {
    showSaveFilePicker?: (opts: unknown) => Promise<{
      createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }>;
    }>;
  };

  if (typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: filename,
        types: [
          {
            description: 'Gaadi Hisaab Backup JSON',
            accept: { 'application/json': ['.json'] }
          }
        ]
      });
      const writable = await handle.createWritable();
      await writable.write(json);
      await writable.close();
      await markLastBackupNow();
      return { ok: true, mode: 'picker', filename };
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') {
        return { ok: false, mode: 'cancelled', filename };
      }
      // Fallback to standard download if picker fails in embedded view
    }
  }

  downloadFile(filename, json, 'application/json;charset=utf-8');
  await markLastBackupNow();
  return { ok: true, mode: 'download', filename };
}

const csvEscape = (value: string | number): string => {
  const s = String(value ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function exportTripsCSV(trips: Trip[], monthFilter?: string): void {
  const filtered = monthFilter ? trips.filter((t) => t.date.startsWith(monthFilter)) : trips;
  const sorted = [...filtered].sort((a, b) => b.date.localeCompare(a.date));

  const headers = [
    'Date',
    'Status',
    'Trip Type',
    'From',
    'To',
    'Customer',
    'Phone',
    'Charge (INR)',
    'Received (INR)',
    'Pending (INR)',
    'Fuel (INR)',
    'Toll/Parking (INR)',
    'Driver Pay (INR)',
    'Other Cost (INR)',
    'Total Trip Cost (INR)',
    'Trip Profit (INR)'
  ];

  const rows = sorted.map((t) => [
    t.date,
    t.status,
    t.type,
    t.from,
    t.to,
    t.name,
    t.phone,
    t.charge,
    t.received,
    calcTripDue(t),
    t.fuel,
    t.toll,
    t.driver,
    t.other,
    calcTripCost(t),
    calcTripProfit(t)
  ]);

  const csv = [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n');
  const suffix = monthFilter || 'all-time';
  downloadFile(`gaadi-hisaab-trips-${suffix}.csv`, csv, 'text/csv;charset=utf-8');
}

export function exportCostsCSV(costs: Cost[], monthFilter?: string): void {
  const filtered = monthFilter ? costs.filter((c) => c.date.startsWith(monthFilter)) : costs;
  const sorted = [...filtered].sort((a, b) => b.date.localeCompare(a.date));

  const headers = ['Date', 'Category', 'Amount (INR)', 'Note'];
  const rows = sorted.map((c) => [c.date, c.type, c.amount, c.memo]);

  const csv = [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n');
  const suffix = monthFilter || 'all-time';
  downloadFile(`gaadi-hisaab-kharch-${suffix}.csv`, csv, 'text/csv;charset=utf-8');
}

export function openPrintableStatement(opts: {
  month: string;
  trips: Trip[];
  costs: Cost[];
  settings?: AppSettings;
}): void {
  const { month, trips, costs, settings } = opts;
  const stats: MonthlyStats = calcMonthlyStats(month, trips, costs);
  const monthTrips = trips
    .filter((t) => t.date.startsWith(month))
    .sort((a, b) => a.date.localeCompare(b.date));
  const monthCosts = costs
    .filter((c) => c.date.startsWith(month))
    .sort((a, b) => a.date.localeCompare(b.date));

  const esc = (s: string) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Gaadi Hisaab — ${esc(formatMonthName(month))}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #17211f; margin: 28px; line-height: 1.45; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #17211f; padding-bottom: 12px; margin-bottom: 18px; }
  .plate { background: #f5c400; color: #17211f; border: 2px solid #17211f; border-radius: 6px; padding: 4px 10px; font-weight: 800; display: inline-block; margin-top: 4px; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 20px; }
  .card { border: 1px solid #d5dcda; border-radius: 8px; padding: 10px 12px; }
  .card small { color: #5b6865; display: block; }
  .card strong { font-size: 1.15rem; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 0.9rem; }
  th, td { border-bottom: 1px solid #d5dcda; padding: 7px 6px; text-align: left; }
  th { background: #f3f5f4; font-weight: 700; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .good { color: #0f7a4f; font-weight: 700; }
  .bad { color: #b3261e; font-weight: 700; }
  @media print { body { margin: 12mm; } button { display: none; } }
</style>
</head>
<body>
  <div class="head">
    <div style="display:flex;align-items:center;gap:12px">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="48" height="48" style="flex-shrink:0">
        <rect width="128" height="128" rx="28" fill="#202a30"/>
        <rect x="14" y="15" width="100" height="80" rx="18" fill="#f5c400" stroke="#111817" stroke-width="4"/>
        <path d="M31 65v-9c0-5 5-8 11-9l8-11c2-3 5-4 9-4h16c4 0 7 1 9 4l8 11c6 1 11 4 11 9v9c0 3-2 5-5 5H36c-3 0-5-2-5-5z" fill="#17211f"/>
        <path d="M46 46l6-8h24l6 8H46z" fill="#f5c400"/>
        <circle cx="42" cy="58" r="4.5" fill="#ffffff"/>
        <circle cx="86" cy="58" r="4.5" fill="#ffffff"/>
        <circle cx="64" cy="59" r="14.5" fill="#0f7a4f" stroke="#f5c400" stroke-width="3"/>
        <g transform="translate(56.5 51)" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M1.5 2h11M1.5 5.8h11M4.2 2c5.2 0 5.6 6.8 0 6.8l6.8 6.8"/>
        </g>
      </svg>
      <div>
        <h1 style="margin:0;font-size:1.5rem">Gaadi Hisaab — Monthly Statement</h1>
        <div>${esc(formatMonthName(month))}${settings?.ownerName ? ' • ' + esc(settings.ownerName) : ''}</div>
        ${settings?.vehicleNumber ? `<div class="plate">${esc(settings.vehicleNumber)}${settings.vehicleName ? ' (' + esc(settings.vehicleName) + ')' : ''}</div>` : ''}
      </div>
    </div>
    <button onclick="window.print()" style="padding:8px 14px;border-radius:6px;border:1px solid #17211f;background:#f5c400;font-weight:700;cursor:pointer">Print / Save PDF</button>
  </div>

  <div class="grid">
    <div class="card"><small>Completed Trips</small><strong>${stats.count}</strong></div>
    <div class="card"><small>Total Revenue</small><strong>${formatRupees(stats.revenue)}</strong></div>
    <div class="card"><small>Trip Fuel/Toll/Driver</small><strong>${formatRupees(stats.tripCost)}</strong></div>
    <div class="card"><small>EMI, Repair &amp; Car Costs</small><strong>${formatRupees(stats.otherCost)}</strong></div>
    <div class="card"><small>Net Car Profit</small><strong class="${stats.profit < 0 ? 'bad' : 'good'}">${formatRupees(stats.profit)}</strong></div>
    <div class="card"><small>Saved After Ghar Kharch (${formatRupees(stats.homeCost)})</small><strong class="${stats.saved < 0 ? 'bad' : 'good'}">${formatRupees(stats.saved)}</strong></div>
  </div>

  <h2 style="font-size:1.1rem;margin-bottom:8px">Trips (${monthTrips.length})</h2>
  <table>
    <thead>
      <tr><th>Date</th><th>Route</th><th>Customer</th><th>Status</th><th class="num">Charge</th><th class="num">Cost</th><th class="num">Profit</th><th class="num">Due</th></tr>
    </thead>
    <tbody>
      ${monthTrips
        .map((t) => {
          const cost = calcTripCost(t);
          const profit = calcTripProfit(t);
          const due = calcTripDue(t);
          return `<tr>
            <td>${esc(formatNiceDate(t.date))}</td>
            <td>${esc(t.from || '?')} → ${esc(t.to || '?')} <small>(${esc(t.type)})</small></td>
            <td>${esc(t.name || '—')} ${esc(t.phone)}</td>
            <td>${esc(t.status)}</td>
            <td class="num">${formatRupees(t.charge)}</td>
            <td class="num">${formatRupees(cost)}</td>
            <td class="num ${profit < 0 ? 'bad' : 'good'}">${formatRupees(profit)}</td>
            <td class="num ${due > 0 ? 'bad' : ''}">${due > 0 ? formatRupees(due) : '—'}</td>
          </tr>`;
        })
        .join('') || '<tr><td colspan="8">No trips recorded for this month.</td></tr>'}
    </tbody>
  </table>

  <h2 style="font-size:1.1rem;margin-bottom:8px">Other Expenses &amp; Ghar Kharch (${monthCosts.length})</h2>
  <table>
    <thead>
      <tr><th>Date</th><th>Category</th><th>Note</th><th class="num">Amount</th></tr>
    </thead>
    <tbody>
      ${monthCosts
        .map(
          (c) => `<tr>
            <td>${esc(formatNiceDate(c.date))}</td>
            <td>${esc(c.type)}</td>
            <td>${esc(c.memo || '—')}</td>
            <td class="num">${formatRupees(c.amount)}</td>
          </tr>`
        )
        .join('') || '<tr><td colspan="4">No non-trip expenses recorded for this month.</td></tr>'}
    </tbody>
  </table>
</body>
</html>`;

  const w = window.open('', '_blank');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  }
}
