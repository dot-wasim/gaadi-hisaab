import React, { useMemo } from 'react';
import { Download, Printer } from 'lucide-react';
import { AppSettings, Cost, Trip } from '../types';
import { calcMonthlyStats, currentMonthISO, formatMonthName, formatRupees } from '../utils/format';
import { exportTripsCSV, openPrintableStatement } from '../services/backupService';

interface MonthsViewProps {
  trips: Trip[];
  costs: Cost[];
  settings?: AppSettings;
}

export const MonthsView: React.FC<MonthsViewProps> = ({ trips, costs, settings }) => {
  const nowMonth = currentMonthISO();

  const { allStats, pastStats, avgProfit, topProfit, rankedPast } = useMemo(() => {
    const monthSet = new Set<string>();
    trips.filter((t) => t.status === 'Done').forEach((t) => monthSet.add(t.date.slice(0, 7)));
    costs.forEach((c) => monthSet.add(c.date.slice(0, 7)));

    const months = [...monthSet].sort().reverse();
    const all = months.map((m) => calcMonthlyStats(m, trips, costs));
    const past = all.filter((x) => x.month < nowMonth);
    const avg = past.length ? past.reduce((sum, x) => sum + x.profit, 0) / past.length : 0;
    const top = Math.max(1, ...all.map((x) => x.profit));
    const ranked = [...past].sort((a, b) => b.profit - a.profit);

    return { allStats: all, pastStats: past, avgProfit: avg, topProfit: top, rankedPast: ranked };
  }, [trips, costs, nowMonth]);

  return (
    <div>
      <h2 className="section-heading">Good and weak months</h2>

      {pastStats.length > 1 ? (
        <div className="card-box space-y-1">
          <div className="flex justify-between">
            <span>Best month</span>
            <span className="font-bold" style={{ color: 'var(--good)' }}>
              {formatMonthName(rankedPast[0].month)} ({formatRupees(rankedPast[0].profit)})
            </span>
          </div>
          <div className="flex justify-between">
            <span>Weakest month</span>
            <span className="font-bold" style={{ color: 'var(--bad)' }}>
              {formatMonthName(rankedPast[rankedPast.length - 1].month)} (
              {formatRupees(rankedPast[rankedPast.length - 1].profit)})
            </span>
          </div>
          <div className="flex justify-between">
            <span>Average monthly profit</span>
            <span className="tabular-nums font-bold">{formatRupees(avgProfit)}</span>
          </div>
        </div>
      ) : (
        <p className="text-sm mb-3" style={{ color: 'var(--mut)' }}>
          Comparison starts after two completed months of entries.
        </p>
      )}

      {allStats.length > 0 ? (
        allStats.map((x) => {
          const isCurrentOrFuture = x.month >= nowMonth;
          const isBad = x.profit < 0 || (pastStats.length > 1 && x.month < nowMonth && x.profit < avgProfit);
          const badgeText = isCurrentOrFuture
            ? 'In progress'
            : x.profit < 0
              ? 'Loss'
              : pastStats.length < 2
                ? ''
                : x.profit >= avgProfit
                  ? 'Good'
                  : 'Weak';

          const barWidth = Math.max(0, (x.profit / topProfit) * 100);

          return (
            <div key={x.month} className="card-box">
              <div className="flex items-center justify-between gap-2">
                <strong className="font-display text-lg">{formatMonthName(x.month)}</strong>
                {badgeText && (
                  <span
                    className="text-sm font-bold"
                    style={{ color: isBad ? 'var(--bad)' : 'var(--good)' }}
                  >
                    {badgeText}
                  </span>
                )}
              </div>

              <div className="month-bar" style={{ width: `${barWidth}%` }} />

              <div className="space-y-0.5 text-[0.95rem]">
                <div className="flex justify-between">
                  <span>Trips</span>
                  <span className="tabular-nums">{x.count}</span>
                </div>
                <div className="flex justify-between">
                  <span>Revenue</span>
                  <span className="tabular-nums">{formatRupees(x.revenue)}</span>
                </div>
                <div className="flex justify-between">
                  <span>All car costs</span>
                  <span className="tabular-nums">{formatRupees(x.tripCost + x.otherCost)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Profit</span>
                  <span
                    className="tabular-nums font-bold"
                    style={{ color: x.profit < 0 ? 'var(--bad)' : 'var(--good)' }}
                  >
                    {formatRupees(x.profit)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Saved after ghar kharch</span>
                  <span
                    className="tabular-nums font-bold"
                    style={{ color: x.saved < 0 ? 'var(--bad)' : 'var(--good)' }}
                  >
                    {formatRupees(x.saved)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 mt-3">
                <button
                  type="button"
                  className="gh-btn text-xs py-1 px-3"
                  onClick={() =>
                    openPrintableStatement({
                      month: x.month,
                      trips,
                      costs,
                      settings
                    })
                  }
                >
                  <Printer size={13} /> Print / PDF
                </button>
                <button
                  type="button"
                  className="gh-btn text-xs py-1 px-3"
                  onClick={() => exportTripsCSV(trips, x.month)}
                >
                  <Download size={13} /> Trips CSV
                </button>
              </div>
            </div>
          );
        })
      ) : (
        <p className="text-sm" style={{ color: 'var(--mut)' }}>
          Add trips or expenses to see your monthly breakdown here.
        </p>
      )}
    </div>
  );
};
