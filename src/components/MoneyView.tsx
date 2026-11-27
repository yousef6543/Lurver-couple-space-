import React, { useState } from 'react';
import { CheckCircle2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import {
  computeMoneySummary,
  toIsoDate,
  type PartnerName,
  type SharedExpense,
} from '../utils/spaceLogic';
import { TopBar } from './TopBar';

export function MoneyView() {
  const {
    state,
    addGoal,
    contributeGoal,
    deleteGoal,
    addExpense,
    deleteExpense,
    settleAllExpenses,
    activePartner,
    openPlanner,
  } = useSpace();

  const summary = computeMoneySummary(state.goals, state.expenses);

  // New goal state
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('500');

  // New expense state
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expPaidBy, setExpPaidBy] = useState<PartnerName>(activePartner);
  const [expSplit, setExpSplit] = useState<SharedExpense['splitMode']>('50-50');
  const [expCategory, setExpCategory] = useState<SharedExpense['category']>('Date Night');

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(goalTarget);
    if (!goalTitle.trim() || !Number.isFinite(target) || target <= 0) return;
    addGoal({ title: goalTitle.trim(), targetAmount: target, savedAmount: 0 });
    setGoalTitle('');
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (!expTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;
    addExpense({
      title: expTitle.trim(),
      amount: amt,
      paidBy: expPaidBy,
      splitMode: expSplit,
      category: expCategory,
      date: toIsoDate(new Date()),
    });
    setExpTitle('');
    setExpAmount('');
  };

  return (
    <div className="space-y-[18px]">
      <TopBar subtitle="Shared Money" />

      {/* Top Financial Summary */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="surface-hero p-6 space-y-1">
          <small className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
            Saved together
          </small>
          <strong className="block text-4xl font-extrabold tabular-nums" style={{ color: 'var(--acc)' }}>
            ${summary.totalSaved.toFixed(0)}
          </strong>
          <p className="text-xs" style={{ color: 'var(--mut)' }}>
            of ${summary.totalGoalTarget.toFixed(0)} total goal target
          </p>
        </div>

        <div className="surface-card p-6 space-y-2">
          <small className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
            Shared balance
          </small>
          <p className="text-xl font-extrabold tabular-nums">{summary.settlementText}</p>
          {Math.abs(summary.netBalance) > 0.01 && (
            <button
              type="button"
              onClick={settleAllExpenses}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold"
              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Mark settled up
            </button>
          )}
        </div>

        <div className="surface-warm p-6 flex flex-col justify-between gap-3">
          <div>
            <small className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
              Total logged spend
            </small>
            <strong className="block text-3xl font-extrabold tabular-nums mt-1">
              ${summary.totalExpenses.toFixed(2)}
            </strong>
          </div>
          <button
            type="button"
            onClick={() => openPlanner('money')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold self-start"
            style={{ background: 'var(--card)', color: 'var(--acc)' }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Plan savings with Deep Thinking
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-[18px] items-start">
        {/* Shared Savings Goals */}
        <section className="surface-card p-6 space-y-5">
          <div>
            <h2 className="text-2xl font-extrabold">Shared savings goals</h2>
            <p className="text-sm" style={{ color: 'var(--mut)' }}>
              Contributions update your Home “Saved together” card automatically.
            </p>
          </div>

          <div className="space-y-4">
            {state.goals.map((g) => {
              const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.savedAmount / g.targetAmount) * 100)) : 0;
              return (
                <div
                  key={g.id}
                  className="p-4 rounded-2xl border space-y-3"
                  style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-base">{g.title}</p>
                      <p className="text-xs tabular-nums" style={{ color: 'var(--mut)' }}>
                        ${g.savedAmount.toFixed(0)} saved of ${g.targetAmount.toFixed(0)} ({pct}%)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteGoal(g.id)}
                      aria-label={`Delete ${g.title}`}
                      className="w-7 h-7 rounded-full flex items-center justify-center"
                      style={{ color: 'var(--mut)' }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="w-full h-2.5 rounded-full overflow-hidden" style={{ background: 'var(--hero)' }}>
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, background: 'var(--acc)' }}
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {[10, 25, 50].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => contributeGoal(g.id, amt)}
                        className="px-3.5 py-1.5 rounded-full text-xs font-bold tabular-nums"
                        style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                      >
                        +${amt}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAddGoal} className="pt-4 border-t flex flex-wrap gap-2" style={{ borderColor: 'var(--line)' }}>
            <input
              type="text"
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              placeholder="New goal (e.g. Summer getaway)"
              className="flex-1 min-w-[160px] px-4 py-2 rounded-full text-sm border"
              style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
            />
            <input
              type="number"
              min={10}
              value={goalTarget}
              onChange={(e) => setGoalTarget(e.target.value)}
              aria-label="Target amount"
              className="w-24 px-3 py-2 rounded-full text-sm tabular-nums border"
              style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-4 py-2 rounded-full text-sm font-bold"
              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
            >
              <Plus className="w-4 h-4" />
              Add goal
            </button>
          </form>
        </section>

        {/* Shared Expenses & Split */}
        <section className="surface-card p-6 space-y-5">
          <div>
            <h2 className="text-2xl font-extrabold">Shared expenses</h2>
            <p className="text-sm" style={{ color: 'var(--mut)' }}>
              Log bills, groceries, or treats and track who owes whom.
            </p>
          </div>

          <form onSubmit={handleAddExpense} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-2">
              <input
                type="text"
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="Expense (e.g. Dinner delivery)"
                className="px-4 py-2.5 rounded-full text-sm border"
                style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
              />
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="$0.00"
                className="px-4 py-2.5 rounded-full text-sm tabular-nums border"
                style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <select
                value={expPaidBy}
                onChange={(e) => setExpPaidBy(e.target.value as PartnerName)}
                className="px-3.5 py-2 rounded-full text-xs font-semibold border"
                style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
              >
                <option value="Syasya">Paid by Syasya</option>
                <option value="Yousef">Paid by Yousef</option>
              </select>
              <select
                value={expSplit}
                onChange={(e) => setExpSplit(e.target.value as SharedExpense['splitMode'])}
                className="px-3.5 py-2 rounded-full text-xs font-semibold border"
                style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
              >
                <option value="50-50">Split 50/50</option>
                <option value="yousef-full">For Yousef</option>
                <option value="syasya-full">For Syasya</option>
              </select>
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value as SharedExpense['category'])}
                className="col-span-2 sm:col-span-1 px-3.5 py-2 rounded-full text-xs font-semibold border"
                style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
              >
                <option value="Date Night">Date Night</option>
                <option value="Groceries">Groceries</option>
                <option value="Bills">Bills</option>
                <option value="Travel">Travel</option>
                <option value="Home">Home</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-full font-bold text-sm"
              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
            >
              + Log expense
            </button>
          </form>

          <div className="divide-y max-h-[340px] overflow-y-auto" style={{ borderColor: 'var(--line)' }}>
            {state.expenses.map((exp) => (
              <div key={exp.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">
                    {exp.title}
                    {exp.settled && (
                      <span className="ml-2 text-[11px] font-semibold" style={{ color: 'var(--ok)' }}>
                        (Settled)
                      </span>
                    )}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--mut)' }}>
                    {exp.category} · Paid by {exp.paidBy} · {exp.splitMode}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <strong className="text-sm tabular-nums">${exp.amount.toFixed(2)}</strong>
                  <button
                    type="button"
                    onClick={() => deleteExpense(exp.id)}
                    aria-label={`Delete ${exp.title}`}
                    className="w-7 h-7 rounded-full flex items-center justify-center"
                    style={{ color: 'var(--mut)' }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
