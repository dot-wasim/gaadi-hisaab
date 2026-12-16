import React, { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Cost, COST_TYPES, CostType, PERSONAL_COST_TYPE } from '../types';
import { currentMonthISO, formatNiceDate, formatRupees, makeUid, num, todayISO } from '../utils/format';

interface KharchViewProps {
  costs: Cost[];
  onAddCost: (cost: Cost) => Promise<void>;
  onDeleteCost: (id: string) => Promise<void>;
}

export const KharchView: React.FC<KharchViewProps> = ({ costs, onAddCost, onDeleteCost }) => {
  const [date, setDate] = useState(todayISO());
  const [type, setType] = useState<CostType>('EMI');
  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const month = currentMonthISO();
  const monthSummary = useMemo(() => {
    const thisMonth = costs.filter((c) => c.date.startsWith(month));
    const carTotal = thisMonth
      .filter((c) => c.type !== PERSONAL_COST_TYPE)
      .reduce((s, c) => s + num(c.amount), 0);
    const homeTotal = thisMonth
      .filter((c) => c.type === PERSONAL_COST_TYPE)
      .reduce((s, c) => s + num(c.amount), 0);
    return { carTotal, homeTotal };
  }, [costs, month]);

  const sortedCosts = useMemo(
    () => [...costs].sort((a, b) => b.date.localeCompare(a.date)),
    [costs]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || num(amount) <= 0) {
      setErrorMsg('Enter the date and amount');
      setTimeout(() => setErrorMsg(''), 2200);
      return;
    }

    await onAddCost({
      id: makeUid(),
      date,
      type,
      amount: num(amount),
      memo: memo.trim()
    });
    setAmount('');
    setMemo('');
  };

  return (
    <div>
      <h2 className="section-heading">Add an expense that is not tied to one trip</h2>

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="c-date">
              Date
            </label>
            <input
              id="c-date"
              type="date"
              className="gh-input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="c-type">
              Type
            </label>
            <select
              id="c-type"
              className="gh-input"
              value={type}
              onChange={(e) => setType(e.target.value as CostType)}
            >
              {COST_TYPES.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="c-amount">
              Amount (₹)
            </label>
            <input
              id="c-amount"
              type="number"
              min="0"
              inputMode="decimal"
              placeholder="0"
              className="gh-input"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--mut)' }} htmlFor="c-memo">
              Note
            </label>
            <input
              id="c-memo"
              type="text"
              placeholder="Optional details"
              className="gh-input"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
            />
          </div>
        </div>

        <button type="submit" className="gh-btn gh-btn-main mt-1">
          {errorMsg || 'Save expense'}
        </button>
      </form>

      <div className="card-box mt-4 flex justify-between text-sm">
        <span>
          This month car kharch: <strong className="tabular-nums">{formatRupees(monthSummary.carTotal)}</strong>
        </span>
        <span>
          Ghar kharch: <strong className="tabular-nums">{formatRupees(monthSummary.homeTotal)}</strong>
        </span>
      </div>

      <h2 className="section-heading">Saved expenses ({sortedCosts.length})</h2>
      {sortedCosts.length > 0 ? (
        sortedCosts.map((c) => {
          const confirming = confirmId === c.id;
          return (
            <div key={c.id} className="card-box">
              <div className="flex justify-between gap-2">
                <span className="font-semibold">{c.type}</span>
                <span className="tabular-nums font-bold">{formatRupees(c.amount)}</span>
              </div>
              <div className="text-sm mb-2" style={{ color: 'var(--mut)' }}>
                {formatNiceDate(c.date)}
                {c.memo ? ` • ${c.memo}` : ''}
              </div>
              <button
                type="button"
                className="gh-btn"
                style={confirming ? { borderColor: 'var(--bad)', color: 'var(--bad)' } : undefined}
                onClick={() => {
                  if (!confirming) {
                    setConfirmId(c.id);
                    setTimeout(() => setConfirmId((prev) => (prev === c.id ? null : prev)), 3000);
                    return;
                  }
                  setConfirmId(null);
                  void onDeleteCost(c.id);
                }}
              >
                <Trash2 size={14} /> {confirming ? 'Tap again to delete' : 'Delete'}
              </button>
            </div>
          );
        })
      ) : (
        <p className="text-sm" style={{ color: 'var(--mut)' }}>
          No expenses yet.
        </p>
      )}
    </div>
  );
};
