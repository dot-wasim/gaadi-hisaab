import React from 'react';
import { CalendarClock, Database, PlusCircle, Sparkles } from 'lucide-react';
import { AppSettings, Cost, DocReminder, TabId, Trip } from '../types';
import {
  calcMonthlyStats,
  calcTripDue,
  currentMonthISO,
  daysUntilDate,
  formatMonthName,
  formatNiceDate,
  formatRupees,
  todayISO
} from '../utils/format';
import { TripCard } from './TripCard';

interface HomeViewProps {
  trips: Trip[];
  costs: Cost[];
  docs: DocReminder[];
  settings?: AppSettings;
  onNavigate: (tab: TabId) => void;
  onEditTrip: (trip: Trip) => void;
  onMarkTripDone: (id: string) => void;
  onMarkTripPaid: (id: string) => void;
  onDeleteTrip: (id: string) => void;
  onRenewDoc: (doc: DocReminder) => void;
  onLoadSample: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  trips,
  costs,
  docs,
  settings,
  onNavigate,
  onEditTrip,
  onMarkTripDone,
  onMarkTripPaid,
  onDeleteTrip,
  onRenewDoc,
  onLoadSample
}) => {
  const month = currentMonthISO();
  const today = todayISO();
  const stats = calcMonthlyStats(month, trips, costs);

  const keepRatio = stats.revenue
    ? Math.max(0, Math.min(100, (stats.profit / stats.revenue) * 100))
    : 0;
  const keepPer100 = stats.revenue ? Math.round((stats.profit / stats.revenue) * 100) : 0;

  const bookedTrips = trips
    .filter((t) => t.status === 'Booked')
    .sort((a, b) => a.date.localeCompare(b.date));

  const pendingTrips = trips
    .filter((t) => t.status === 'Done' && calcTripDue(t) > 0)
    .sort((a, b) => b.date.localeCompare(a.date));

  const totalPending = pendingTrips.reduce((sum, t) => sum + calcTripDue(t), 0);

  const dueDocs = docs
    .filter((d) => daysUntilDate(d.date) <= 30)
    .sort((a, b) => a.date.localeCompare(b.date));

  const isEmpty = trips.length === 0 && costs.length === 0 && docs.length === 0;

  return (
    <div>
      {/* Taxi Number Plate Hero */}
      <div className="hero">
        <div className="text-sm opacity-90">
          Profit in {formatMonthName(month)}
          {settings?.vehicleNumber ? ` • ${settings.vehicleNumber}` : ''}
        </div>
        <div className="plate">
          <span className="plate-amount">{formatRupees(stats.profit)}</span>
          {settings?.vehicleName ? (
            <span className="text-xs font-bold tracking-wide uppercase opacity-80">
              {settings.vehicleName}
            </span>
          ) : null}
        </div>

        <div className="meter" aria-label="Profit margin meter">
          <i className="meter-fill" style={{ width: `${keepRatio}%` }} />
        </div>

        <p className="mt-2 mx-4 mb-0 text-[0.94rem]">
          {stats.revenue > 0
            ? stats.profit < 0
              ? 'Costs are higher than earnings this month'
              : `You keep ₹${keepPer100} from every ₹100 earned`
            : 'Add a completed trip to start the meter'}
        </p>

        <div className="road">
          <svg viewBox="0 0 90 42" aria-hidden="true">
            <path
              fill="#f5c400"
              d="M4 32V23q1-5 9-6l12-12q3-3 8-3h23q5 0 9 4l10 11q11 2 11 9v6z"
            />
            <path fill="#202a30" d="M24 17l8-9h12v9zM49 8h8l9 9H49z" />
            <g fill="#111" stroke="#fff" strokeWidth="3">
              <circle cx="23" cy="32" r="7" />
              <circle cx="68" cy="32" r="7" />
            </g>
          </svg>
        </div>
      </div>

      {/* Empty state quick starter */}
      {isEmpty && (
        <div className="card-box mt-3 flex flex-col gap-2">
          <div className="font-display font-bold text-base flex items-center gap-2">
            <Sparkles size={18} /> Ready to start your Gaadi Hisaab
          </div>
          <p className="text-sm m-0" style={{ color: 'var(--mut)' }}>
            Add your first trip or load realistic sample entries to test-drive the profit meter,
            bookings, and Good vs Weak months comparison.
          </p>
          <div className="flex flex-wrap gap-2 mt-1">
            <button type="button" className="gh-btn gh-btn-main" onClick={() => onNavigate('Trip')}>
              <PlusCircle size={15} /> Add first trip
            </button>
            <button type="button" className="gh-btn" onClick={onLoadSample}>
              <Database size={15} /> Load sample data
            </button>
          </div>
        </div>
      )}

      {/* Monthly Summary Card */}
      <div className="card-box mt-3 space-y-1">
        <div className="flex justify-between">
          <span>Trips done</span>
          <span className="tabular-nums">{stats.count}</span>
        </div>
        <div className="flex justify-between">
          <span>Revenue</span>
          <span className="tabular-nums">{formatRupees(stats.revenue)}</span>
        </div>
        <div className="flex justify-between">
          <span>Trip costs</span>
          <span className="tabular-nums">{formatRupees(stats.tripCost)}</span>
        </div>
        <div className="flex justify-between">
          <span>EMI, repair and other</span>
          <span className="tabular-nums">{formatRupees(stats.otherCost)}</span>
        </div>
        <div className="flex justify-between">
          <span>Ghar kharch</span>
          <span className="tabular-nums">{formatRupees(stats.homeCost)}</span>
        </div>
        <div className="flex justify-between pt-1 border-t" style={{ borderColor: 'var(--line)' }}>
          <strong>Saved</strong>
          <strong
            className="tabular-nums"
            style={{ color: stats.saved < 0 ? 'var(--bad)' : 'var(--good)' }}
          >
            {formatRupees(stats.saved)}
          </strong>
        </div>
      </div>

      {/* Documents & Service Due */}
      {dueDocs.length > 0 && (
        <>
          <h2 className="section-heading">Documents and service due</h2>
          {dueDocs.map((d) => {
            const daysLeft = daysUntilDate(d.date);
            const overdue = daysLeft <= 0;
            return (
              <div key={d.id} className="card-box flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold flex items-center gap-1.5">
                    <CalendarClock size={15} /> {d.type}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--mut)' }}>
                    {d.note ? `${d.note} • ` : ''}
                    {overdue
                      ? daysLeft === 0
                        ? 'Due today'
                        : `Overdue by ${Math.abs(daysLeft)}d`
                      : `In ${daysLeft} day${daysLeft === 1 ? '' : 's'}`}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="text-sm font-bold tabular-nums"
                    style={{ color: overdue ? 'var(--bad)' : 'var(--ink)' }}
                  >
                    {formatNiceDate(d.date)}
                  </span>
                  <button
                    type="button"
                    className="gh-btn text-xs py-1 px-2.5"
                    onClick={() => onRenewDoc(d)}
                    title="Move reminder to next cycle"
                  >
                    Renewed
                  </button>
                </div>
              </div>
            );
          })}
        </>
      )}

      {/* Upcoming Bookings */}
      <h2 className="section-heading">Upcoming bookings</h2>
      {bookedTrips.length > 0 ? (
        bookedTrips.map((t) => (
          <div key={t.id}>
            {t.date < today && (
              <div className="text-sm font-bold mb-1" style={{ color: 'var(--bad)' }}>
                Date has passed. Mark done or delete.
              </div>
            )}
            {t.date === today && (
              <div className="text-sm font-bold mb-1" style={{ color: 'var(--good)' }}>
                Today&apos;s Booking
              </div>
            )}
            <TripCard
              trip={t}
              vehicleNumber={settings?.vehicleNumber}
              onEdit={onEditTrip}
              onMarkDone={onMarkTripDone}
              onMarkPaid={onMarkTripPaid}
              onDelete={onDeleteTrip}
            />
          </div>
        ))
      ) : (
        <p className="text-sm" style={{ color: 'var(--mut)' }}>
          No bookings yet. Add one from the Trip tab.
        </p>
      )}

      {/* Pending Payments */}
      <h2 className="section-heading">Pending payments: {formatRupees(totalPending)}</h2>
      {pendingTrips.length > 0 ? (
        pendingTrips.map((t) => (
          <TripCard
            key={t.id}
            trip={t}
            vehicleNumber={settings?.vehicleNumber}
            onEdit={onEditTrip}
            onMarkDone={onMarkTripDone}
            onMarkPaid={onMarkTripPaid}
            onDelete={onDeleteTrip}
          />
        ))
      ) : (
        <p className="text-sm" style={{ color: 'var(--mut)' }}>
          Nothing to collect.
        </p>
      )}
    </div>
  );
};
