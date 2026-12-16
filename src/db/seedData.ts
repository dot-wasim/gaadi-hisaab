import { db } from './database';
import { Cost, DocReminder, Trip } from '../types';
import { shiftDaysISO, shiftMonthsISO, todayISO } from '../utils/format';

export function buildSampleData(): {
  trips: Trip[];
  costs: Cost[];
  docs: DocReminder[];
} {
  const trips: Trip[] = [
    {
      id: 'sample-t1',
      date: todayISO(),
      status: 'Booked',
      type: 'Outstation',
      from: 'Ranchi Station',
      to: 'Jamshedpur',
      name: 'Amit Verma',
      phone: '9835112233',
      charge: 3200,
      received: 500,
      fuel: 0,
      toll: 0,
      driver: 0,
      other: 0
    },
    {
      id: 'sample-t2',
      date: shiftDaysISO(3),
      status: 'Booked',
      type: 'Local',
      from: 'Birsa Munda Airport',
      to: 'Kanke Road',
      name: 'Priya Singh',
      phone: '9431145678',
      charge: 1400,
      received: 0,
      fuel: 0,
      toll: 0,
      driver: 0,
      other: 0
    },
    {
      id: 'sample-t3',
      date: shiftDaysISO(-1),
      status: 'Done',
      type: 'Outstation',
      from: 'Ranchi',
      to: 'Hazaribagh',
      name: 'Rajesh Travels',
      phone: '9934098765',
      charge: 2800,
      received: 1500,
      fuel: 850,
      toll: 160,
      driver: 0,
      other: 50
    },
    {
      id: 'sample-t4',
      date: shiftDaysISO(-4),
      status: 'Done',
      type: 'Local',
      from: 'Lalpur',
      to: 'Airport Drop + Wait',
      name: 'Suresh Gupta',
      phone: '9835022334',
      charge: 1850,
      received: 1850,
      fuel: 420,
      toll: 40,
      driver: 0,
      other: 0
    },
    {
      id: 'sample-t5',
      date: shiftDaysISO(-7),
      status: 'Done',
      type: 'Outstation',
      from: 'Ranchi',
      to: 'Dhanbad',
      name: 'Neha Enterprises',
      phone: '9123456780',
      charge: 4600,
      received: 4600,
      fuel: 1350,
      toll: 280,
      driver: 500,
      other: 100
    },
    // Previous month (-1): Good month
    {
      id: 'sample-t6',
      date: shiftMonthsISO(-1, 6),
      status: 'Done',
      type: 'Outstation',
      from: 'Ranchi',
      to: 'Patna',
      name: 'Karan Mehta',
      phone: '9801234567',
      charge: 8500,
      received: 8500,
      fuel: 2600,
      toll: 520,
      driver: 900,
      other: 200
    },
    {
      id: 'sample-t7',
      date: shiftMonthsISO(-1, 14),
      status: 'Done',
      type: 'Self-drive',
      from: 'Main Road',
      to: 'Netarhat Weekend (3 days)',
      name: 'Rohan Sharma',
      phone: '9771122334',
      charge: 7500,
      received: 7500,
      fuel: 0,
      toll: 0,
      driver: 0,
      other: 250
    },
    {
      id: 'sample-t8',
      date: shiftMonthsISO(-1, 22),
      status: 'Done',
      type: 'Outstation',
      from: 'Ranchi',
      to: 'Bokaro',
      name: 'Anita Devi',
      phone: '9931188990',
      charge: 3600,
      received: 3600,
      fuel: 980,
      toll: 180,
      driver: 0,
      other: 0
    },
    // Two months ago (-2): Weak month (higher repair + fewer trips)
    {
      id: 'sample-t9',
      date: shiftMonthsISO(-2, 10),
      status: 'Done',
      type: 'Local',
      from: 'Hatia Station',
      to: 'Harmu Housing',
      name: 'Deepak Kumar',
      phone: '9835566778',
      charge: 1200,
      received: 1200,
      fuel: 320,
      toll: 0,
      driver: 0,
      other: 0
    },
    {
      id: 'sample-t10',
      date: shiftMonthsISO(-2, 19),
      status: 'Done',
      type: 'Outstation',
      from: 'Ranchi',
      to: 'Deoghar',
      name: 'Manoj Tiwari',
      phone: '9431234512',
      charge: 5800,
      received: 5800,
      fuel: 1850,
      toll: 340,
      driver: 600,
      other: 120
    }
  ];

  const costs: Cost[] = [
    {
      id: 'sample-c1',
      date: shiftDaysISO(-2),
      type: 'Washing',
      amount: 350,
      memo: 'Full foam wash & interior vacuum'
    },
    {
      id: 'sample-c2',
      date: shiftDaysISO(-5),
      type: 'Ghar kharch (personal)',
      amount: 2500,
      memo: 'Home groceries & electricity'
    },
    {
      id: 'sample-c3',
      date: shiftMonthsISO(-1, 5),
      type: 'EMI',
      amount: 9200,
      memo: 'Monthly car loan EMI'
    },
    {
      id: 'sample-c4',
      date: shiftMonthsISO(-1, 18),
      type: 'Ghar kharch (personal)',
      amount: 4000,
      memo: 'Home expenses'
    },
    {
      id: 'sample-c5',
      date: shiftMonthsISO(-2, 5),
      type: 'EMI',
      amount: 9200,
      memo: 'Monthly car loan EMI'
    },
    {
      id: 'sample-c6',
      date: shiftMonthsISO(-2, 12),
      type: 'Repair and maintenance',
      amount: 3400,
      memo: 'Brake pads & wheel alignment'
    }
  ];

  const docs: DocReminder[] = [
    {
      id: 'sample-d1',
      type: 'PUC',
      date: shiftDaysISO(12),
      note: 'Pollution check renewal'
    },
    {
      id: 'sample-d2',
      type: 'EMI',
      date: shiftDaysISO(5),
      note: 'Monthly HDFC car EMI'
    },
    {
      id: 'sample-d3',
      type: 'Insurance',
      date: shiftDaysISO(95),
      note: 'Comprehensive policy'
    }
  ];

  return { trips, costs, docs };
}

export async function loadSampleData(): Promise<void> {
  const { trips, costs, docs } = buildSampleData();
  await db.transaction('rw', db.trips, db.costs, db.docs, async () => {
    await db.trips.clear();
    await db.costs.clear();
    await db.docs.clear();
    await db.trips.bulkPut(trips);
    await db.costs.bulkPut(costs);
    await db.docs.bulkPut(docs);
  });
}

export async function clearAllData(): Promise<void> {
  await db.transaction('rw', db.trips, db.costs, db.docs, async () => {
    await db.trips.clear();
    await db.costs.clear();
    await db.docs.clear();
  });
}
