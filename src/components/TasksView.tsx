import React, { useState } from 'react';
import { Check, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import {
  filterTasks,
  toIsoDate,
  type Assignee,
  type TaskPriority,
} from '../utils/spaceLogic';
import { TopBar } from './TopBar';

export function TasksView() {
  const { state, toggleTask, addTask, deleteTask, openPlanner, resolveSlotLabel } = useSpace();
  const slotAName = resolveSlotLabel('Syasya');
  const slotBName = resolveSlotLabel('Yousef');

  const [filter, setFilter] = useState<'all' | 'Syasya' | 'Yousef' | 'Both' | 'open' | 'done'>('all');
  const [query, setQuery] = useState('');

  // New task form
  const [title, setTitle] = useState('');
  const [assignee, setAssignee] = useState<Assignee>('Both');
  const [dueTime, setDueTime] = useState('6:00 PM');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [category, setCategory] = useState('Together');

  const visibleTasks = filterTasks(state.tasks, filter, query);
  const completedCount = state.tasks.filter((t) => t.done).length;
  const pct = state.tasks.length ? Math.round((completedCount / state.tasks.length) * 100) : 0;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addTask({
      title: title.trim(),
      assignee,
      dueTime: dueTime.trim() || 'Today',
      dueDate: toIsoDate(new Date()),
      done: false,
      statusLabel: 'today',
      priority,
      category,
    });
    setTitle('');
  };

  return (
    <div className="space-y-[18px]">
      <TopBar subtitle="Shared Tasks" />

      {/* Progress & Deep Planner Bar */}
      <section className="surface-hero p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <h2 className="text-2xl sm:text-3xl font-extrabold">Keep life moving together</h2>
          <p className="text-sm sm:text-base" style={{ color: 'var(--mut)' }}>
            {completedCount} of {state.tasks.length} completed ({pct}%)
          </p>
        </div>
        <button
          type="button"
          onClick={() => openPlanner('tasks')}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-full font-bold text-sm whitespace-nowrap"
          style={{ background: 'var(--soft)', color: 'var(--acc)' }}
        >
          <Sparkles className="w-4 h-4" />
          Rebalance week with Deep Thinking
        </button>
      </section>

      {/* Add New Task Card */}
      <section className="surface-card p-5 sm:p-6">
        <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-[1.6fr_auto_auto_auto_auto] gap-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            placeholder="Add a shared task (e.g. Book train tickets, Send voice note…)"
            className="px-4 py-2.5 rounded-full text-sm border"
            style={{ background: 'var(--side)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
          <select
            value={assignee}
            onChange={(e) => setAssignee(e.target.value as Assignee)}
            aria-label="Assignee"
            className="px-4 py-2.5 rounded-full text-sm border"
            style={{ background: 'var(--side)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <option value="Both">Both</option>
            <option value="Syasya">{slotAName}</option>
            <option value="Yousef">{slotBName}</option>
          </select>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            aria-label="Priority"
            className="px-4 py-2.5 rounded-full text-sm border"
            style={{ background: 'var(--side)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <option value="high">High priority</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <input
            type="text"
            value={dueTime}
            onChange={(e) => setDueTime(e.target.value)}
            maxLength={24}
            aria-label="Due time"
            placeholder="Time"
            className="w-full md:w-28 px-4 py-2.5 rounded-full text-sm border"
            style={{ background: 'var(--side)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full font-bold text-sm whitespace-nowrap"
            style={{ background: 'var(--soft)', color: 'var(--acc)' }}
          >
            <Plus className="w-4 h-4" />
            Add task
          </button>
        </form>
      </section>

      {/* Filter & List */}
      <section className="surface-card p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All'],
                ['open', 'Open'],
                ['done', 'Completed'],
                ['Syasya', slotAName],
                ['Yousef', slotBName],
                ['Both', 'Both'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className="px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors"
                style={{
                  background: filter === k ? 'var(--soft)' : 'var(--hero)',
                  color: filter === k ? 'var(--acc)' : 'var(--ink)',
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--mut)' }} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter tasks…"
              className="w-full pl-9 pr-4 py-2 rounded-full text-sm border"
              style={{ background: 'var(--side)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
          </div>
        </div>

        {visibleTasks.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="font-bold text-lg">No matching tasks</p>
            <p className="text-sm" style={{ color: 'var(--mut)' }}>
              Add a new task above or switch filters to see everything.
            </p>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
            {visibleTasks.map((t) => (
              <div
                key={t.id}
                className="grid grid-cols-[34px_1fr_auto] items-center gap-3.5 py-3.5"
                style={{ borderColor: 'var(--line)' }}
              >
                <button
                  type="button"
                  onClick={() => toggleTask(t.id)}
                  aria-label={`Toggle ${t.title}`}
                  className="w-7 h-7 rounded-full flex items-center justify-center"
                  style={{
                    border: t.done ? '2px solid transparent' : '2px solid var(--mut)',
                    background: t.done ? 'var(--soft)' : 'transparent',
                    color: 'var(--acc)',
                  }}
                >
                  {t.done && <Check className="w-4 h-4 stroke-[2.8]" />}
                </button>
                <div className="min-w-0">
                  <p className={`text-[17px] font-bold truncate ${t.done ? 'line-through opacity-65' : ''}`}>
                    {t.title}
                  </p>
                  <p className="text-xs sm:text-sm" style={{ color: 'var(--mut)' }}>
                    {t.assignee === 'Both' ? 'Both' : resolveSlotLabel(t.assignee)} · {t.category} · {t.priority} priority
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs sm:text-sm tabular-nums" style={{ color: 'var(--mut)' }}>
                    {t.dueTime}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteTask(t.id)}
                    aria-label={`Delete ${t.title}`}
                    className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--hero)]"
                    style={{ color: 'var(--mut)' }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
