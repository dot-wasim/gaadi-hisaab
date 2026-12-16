import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Search, X } from 'lucide-react';
import { AppSettings, Trip, TRIP_STATUSES, TRIP_TYPES, TripStatus, TripType } from '../types';
import {
  calcTripCost,
  calcTripDue,
  calcTripProfit,
  formatRupees,
  makeUid,
  num,
  todayISO
} from '../utils/format';
import { TripCard } from './TripCard';

interface TripViewProps {
  trips: Trip[];
  editingTrip: Trip | null;
  settings?: AppSettings;
  onSaveTrip: (trip: Trip) => Promise<void>;
  onCancelEdit: () => void;
  onEditTrip: (trip: Trip) => void;
  onMarkTripDone: (id: string) => void;
  onMarkTripPaid: (id: string) => void;
  onDeleteTrip: (id: string) => void;
}

interface TripFormState {
  date: string;
  status: TripStatus;
  type: TripType;
  from: string;
  to: string;
  name: string;
  phone: string;
  charge: string;
  received: string;
  fuel: string;
  toll: string;
  driver: string;
  other: string;
}

const emptyForm = (): TripFormState => ({
  date: todayISO(),
  status: 'Done',
  type: 'Local',
  from: '',
  to: '',
  name: '',
  phone: '',
  charge: '',
  received: '',
  fuel: '',
  toll: '',
  driver: '',
  other: ''
});

const toFormState = (t: Trip): TripFormState => ({
  date: t.date,
  status: t.status,
  type: t.type,
  from: t.from,
  to: t.to,
  name: t.name,
  phone: t.phone,
  charge: t.charge ? String(t.charge) : '',
  received: t.received ? String(t.received) : '',
  fuel: t.fuel ? String(t.fuel) : '',
  toll: t.toll ? String(t.toll) : '',
  driver: t.driver ? String(t.driver) : '',
  other: t.other ? String(t.other) : ''
});

export const TripView: React.FC<TripViewProps> = ({
  trips,
  editingTrip,
  settings,
  onSaveTrip,
  onCancelEdit,
  onEditTrip,
  onMarkTripDone,
  onMarkTripPaid,
  onDeleteTrip
}) => {
  const [form, setForm] = useState<TripFormState>(() =>
    editingTrip ? toFormState(editingTrip) : emptyForm()
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [filter, setFilter] = useState<'All' | 'Done' | 'Booked' | 'Pending'>('All');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (editingTrip) {
      setForm(toFormState(editingTrip));
      setErrorMsg('');
    } else {
      setForm(emptyForm());
    }
  }, [editingTrip]);

  const setField = <K extends keyof TripFormState>(key: K, value: TripFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  // Live Trip Profit Calculator metrics
  const preview = useMemo(() => {
    const draft = {
      charge: num(form.charge),
      received: num(form.received),
      fuel: num(form.fuel),
      toll: num(form.toll),
      driver: num(form.driver),
      other: num(form.other)
    };
    const cost = calcTripCost(draft);
    const profit = calcTripProfit(draft);
    const due = calcTripDue(draft);
    const margin = draft.charge > 0 ? Math.round((profit / draft.charge) * 100) : 0;
    return { charge: draft.charge, cost, profit, due, margin };
  }, [form.charge, form.received, form.fuel, form.toll, form.driver, form.other]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.date || num(form.charge) <= 0) {
      setErrorMsg('Enter the date and charge amount');
      setTimeout(() => setErrorMsg(''), 2500);
      return;
    }

    const trip: Trip = {
      id: editingTrip ? editingTrip.id : makeUid(),
      date: form.date,
      status: form.status,
      type: form.type,
      from: form.from.trim(),
      to: form.to.trim(),
      name: form.name.trim(),
      phone: form.phone.trim(),
      charge: num(form.charge),
      received: num(form.received),
      fuel: num(form.fuel),
      toll: num(form.toll),
      driver: num(form.driver),
      other: num(form.other)
    };

    await onSaveTrip(trip);
    setForm(emptyForm());
  };

  const filteredTrips = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...trips]
      .filter((t) => {
        if (filter === 'Done' && t.status !== 'Done') return false;
        if (filter === 'Booked' && t.status !== 'Booked') return false;
        if (filter === 'Pending' && !(t.status === 'Done' && calcTripDue(t) > 0)) return false;
        if (!q) return true;
        return (
          t.from.toLowerCase().includes(q) ||
          t.to.toLowerCase().includes(q) ||
          t.name.toLowerCase().includes(q) ||
          t.phone.toLowerCase().includes(q) ||
          t.type.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [trips, filter, query]);

  return (
    <div>
      <h2 className="section-heading">{editingTrip ? 'Edit trip' : 'Add a trip'}</h2>

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="t-date">
              Date
            </label>
            <input
              id="t-date"
              type="date"
              className="gh-input"
              value={form.date}
              onChange={(e) => setField('date', e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="t-status">
              Status
            </label>
            <select
              id="t-status"
              className="gh-input"
              value={form.status}
              onChange={(e) => setField('status', e.target.value as TripStatus)}
            >
              {TRIP_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="t-type">
            Trip type
          </label>
          <select
            id="t-type"
            className="gh-input"
            value={form.type}
            onChange={(e) => setField('type', e.target.value as TripType)}
          >
            {TRIP_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="t-from">
              From
            </label>
            <input
              id="t-from"
              type="text"
              placeholder="e.g. Ranchi Station"
              className="gh-input"
              value={form.from}
              onChange={(e) => setField('from', e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="t-to">
              To
            </label>
            <input
              id="t-to"
              type="text"
              placeholder="e.g. Jamshedpur"
              className="gh-input"
              value={form.to}
              onChange={(e) => setField('to', e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="t-name">
              Customer name
            </label>
            <input
              id="t-name"
              type="text"
              placeholder="Optional"
              className="gh-input"
              value={form.name}
              onChange={(e) => setField('name', e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="t-phone">
              Customer phone
            </label>
            <input
              id="t-phone"
              type="tel"
              placeholder="10-digit WhatsApp/call"
              className="gh-input"
              value={form.phone}
              onChange={(e) => setField('phone', e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="t-charge">
              Charge (₹)
            </label>
            <input
              id="t-charge"
              type="number"
              min="0"
              inputMode="decimal"
              placeholder="0"
              className="gh-input"
              value={form.charge}
              onChange={(e) => setField('charge', e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="t-received">
              Money received so far, incl. advance (₹)
            </label>
            <input
              id="t-received"
              type="number"
              min="0"
              inputMode="decimal"
              placeholder="0"
              className="gh-input"
              value={form.received}
              onChange={(e) => setField('received', e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="t-fuel">
              Petrol / Diesel / CNG (₹)
            </label>
            <input
              id="t-fuel"
              type="number"
              min="0"
              inputMode="decimal"
              placeholder="0"
              className="gh-input"
              value={form.fuel}
              onChange={(e) => setField('fuel', e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="t-toll">
              Toll &amp; parking (₹)
            </label>
            <input
              id="t-toll"
              type="number"
              min="0"
              inputMode="decimal"
              placeholder="0"
              className="gh-input"
              value={form.toll}
              onChange={(e) => setField('toll', e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="t-driver">
              Driver pay (empty if self)
            </label>
            <input
              id="t-driver"
              type="number"
              min="0"
              inputMode="decimal"
              placeholder="0"
              className="gh-input"
              value={form.driver}
              onChange={(e) => setField('driver', e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="t-other">
              Other trip expense (₹)
            </label>
            <input
              id="t-other"
              type="number"
              min="0"
              inputMode="decimal"
              placeholder="0"
              className="gh-input"
              value={form.other}
              onChange={(e) => setField('other', e.target.value)}
            />
          </div>
        </div>

        {/* Live Cab Hisaab / Trip Profit Calculator */}
        {(preview.charge > 0 || preview.cost > 0) && (
          <div className="card-box" style={{ borderColor: 'var(--plate)' }}>
            <div className="text-xs font-bold uppercase tracking-wide flex items-center gap-1.5 mb-1.5" style={{ color: 'var(--mut)' }}>
              <Calculator size={14} /> Live Trip Profit Calculator
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-xs" style={{ color: 'var(--mut)' }}>
                  Trip Cost
                </div>
                <div className="font-display font-bold tabular-nums">
                  {formatRupees(preview.cost)}
                </div>
              </div>
              <div>
                <div className="text-xs" style={{ color: 'var(--mut)' }}>
                  Profit ({preview.margin}%)
                </div>
                <div
                  className="font-display font-bold tabular-nums"
                  style={{ color: preview.profit < 0 ? 'var(--bad)' : 'var(--good)' }}
                >
                  {formatRupees(preview.profit)}
                </div>
              </div>
              <div>
                <div className="text-xs" style={{ color: 'var(--mut)' }}>
                  Balance Due
                </div>
                <div
                  className="font-display font-bold tabular-nums"
                  style={{ color: preview.due > 0 ? 'var(--bad)' : 'var(--good)' }}
                >
                  {formatRupees(preview.due)}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button type="submit" className="gh-btn gh-btn-main">
            {errorMsg || (editingTrip ? 'Update trip' : 'Save trip')}
          </button>
          {editingTrip && (
            <button type="button" className="gh-btn" onClick={onCancelEdit}>
              Cancel
            </button>
          )}
        </div>
      </form>

      {/* All Trips Filter & Search */}
      <h2 className="section-heading">All trips ({trips.length})</h2>

      {trips.length > 0 && (
        <div className="space-y-2 mb-3">
          <div className="relative">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--mut)' }}
            />
            <input
              type="text"
              placeholder="Search route, customer, phone..."
              className="gh-input pl-9 pr-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 border-0 bg-transparent cursor-pointer"
                style={{ color: 'var(--mut)' }}
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['All', 'Done', 'Booked', 'Pending'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                className={`gh-btn text-xs py-1 px-3 ${filter === tab ? 'gh-btn-main' : ''}`}
                onClick={() => setFilter(tab)}
              >
                {tab === 'Pending' ? 'Pending Pay' : tab}
              </button>
            ))}
          </div>
        </div>
      )}

      {filteredTrips.length > 0 ? (
        filteredTrips.map((t) => (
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
          {trips.length === 0
            ? 'Your saved trips will show here.'
            : 'No trips match this filter.'}
        </p>
      )}
    </div>
  );
};
