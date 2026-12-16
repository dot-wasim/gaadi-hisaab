import { Trip } from '../types';
import { calcTripDue, formatNiceDate, formatRupees } from '../utils/format';

export function buildWhatsAppLink(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  const formatted = digits.length === 10 ? `91${digits}` : digits;
  const encoded = encodeURIComponent(message);
  return formatted ? `https://wa.me/${formatted}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildPaymentReminderMessage(trip: Trip, vehicleNumber?: string): string {
  const due = calcTripDue(trip);
  const route = `${trip.from || 'Pickup'} to ${trip.to || 'Drop'}`;
  const carLabel = vehicleNumber ? ` (${vehicleNumber})` : '';
  return [
    `Namaste${trip.name ? ` ${trip.name}` : ''},`,
    `Reminder for your cab trip${carLabel} on ${formatNiceDate(trip.date)} (${route}).`,
    `Total Fare: ${formatRupees(trip.charge)}`,
    `Received: ${formatRupees(trip.received)}`,
    `Pending Balance: ${formatRupees(due)}`,
    `Thank you!`
  ].join('\n');
}

export function buildBookingConfirmationMessage(trip: Trip, vehicleNumber?: string): string {
  const due = calcTripDue(trip);
  const route = `${trip.from || 'Pickup'} to ${trip.to || 'Drop'}`;
  const carLabel = vehicleNumber ? `Vehicle: ${vehicleNumber}\n` : '';
  return [
    `Booking Confirmed — Gaadi Hisaab`,
    `Date: ${formatNiceDate(trip.date)}`,
    `Route: ${route} (${trip.type})`,
    carLabel + `Total Fare: ${formatRupees(trip.charge)}`,
    trip.received > 0 ? `Advance Paid: ${formatRupees(trip.received)}` : '',
    `Balance on Trip: ${formatRupees(due)}`
  ]
    .filter(Boolean)
    .join('\n');
}
