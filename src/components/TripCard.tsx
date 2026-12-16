import React, { useState } from 'react';
import { CheckCircle2, Edit3, MessageCircle, Trash2 } from 'lucide-react';
import { Trip } from '../types';
import { calcTripCost, calcTripDue, calcTripProfit, formatNiceDate, formatRupees } from '../utils/format';
import { buildBookingConfirmationMessage, buildPaymentReminderMessage, buildWhatsAppLink } from '../services/whatsappService';

interface TripCardProps {
  trip: Trip;
  vehicleNumber?: string;
  onEdit: (trip: Trip) => void;
  onMarkDone: (id: string) => void;
  onMarkPaid: (id: string) => void;
  onDelete: (id: string) => void;
}

export const TripCard: React.FC<TripCardProps> = ({
  trip,
  vehicleNumber,
  onEdit,
  onMarkDone,
  onMarkPaid,
  onDelete
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);

  const cost = calcTripCost(trip);
  const profit = calcTripProfit(trip);
  const due = calcTripDue(trip);

  const waMessage =
    trip.status === 'Booked'
      ? buildBookingConfirmationMessage(trip, vehicleNumber)
      : buildPaymentReminderMessage(trip, vehicleNumber);
  const waHref = buildWhatsAppLink(trip.phone, waMessage);

  return (
    <div
      className={`card-box ${
        trip.status === 'Booked' ? 'trip-card-booked' : 'trip-card-done'
      }`}
    >
      <div className="route-line">
        <span className="route-point route-point-from">{trip.from || '?'}</span>
        <span className="route-point route-point-to">{trip.to || '?'}</span>
      </div>

      <div className="text-sm mb-2" style={{ color: 'var(--mut)' }}>
        {formatNiceDate(trip.date)} • {trip.type} •{' '}
        <span
          className="font-semibold"
          style={{
            color: trip.status === 'Booked' ? 'var(--ink)' : 'var(--good)'
          }}
        >
          {trip.status}
        </span>
        {trip.name ? ` • ${trip.name}` : ''}
        {trip.phone ? ` (${trip.phone})` : ''}
      </div>

      <div className="space-y-0.5 text-[0.96rem]">
        <div className="flex justify-between gap-2">
          <span>Charge</span>
          <span className="tabular-nums font-semibold">{formatRupees(trip.charge)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Trip cost</span>
          <span className="tabular-nums">{formatRupees(cost)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Trip profit</span>
          <span
            className="tabular-nums font-bold"
            style={{ color: profit < 0 ? 'var(--bad)' : 'var(--good)' }}
          >
            {formatRupees(profit)}
          </span>
        </div>
        {due > 0 && (
          <div className="flex justify-between gap-2">
            <span>{trip.status === 'Done' ? 'Payment pending' : 'Balance to collect'}</span>
            <span className="tabular-nums font-bold" style={{ color: 'var(--bad)' }}>
              {formatRupees(due)}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2 mt-3">
        <button type="button" className="gh-btn" onClick={() => onEdit(trip)}>
          <Edit3 size={14} /> Edit
        </button>

        {trip.status === 'Booked' && (
          <button type="button" className="gh-btn gh-btn-main" onClick={() => onMarkDone(trip.id)}>
            <CheckCircle2 size={14} /> Mark trip done
          </button>
        )}

        {due > 0 && trip.status === 'Done' && (
          <button type="button" className="gh-btn gh-btn-main" onClick={() => onMarkPaid(trip.id)}>
            <CheckCircle2 size={14} /> Mark fully paid
          </button>
        )}

        {(trip.phone || due > 0 || trip.status === 'Booked') && (
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="gh-btn no-underline"
          >
            <MessageCircle size={14} /> WhatsApp
          </a>
        )}

        <button
          type="button"
          className="gh-btn"
          style={confirmDelete ? { borderColor: 'var(--bad)', color: 'var(--bad)' } : undefined}
          onClick={() => {
            if (!confirmDelete) {
              setConfirmDelete(true);
              setTimeout(() => setConfirmDelete(false), 3000);
              return;
            }
            onDelete(trip.id);
          }}
        >
          <Trash2 size={14} /> {confirmDelete ? 'Tap again to delete' : 'Delete'}
        </button>
      </div>
    </div>
  );
};
