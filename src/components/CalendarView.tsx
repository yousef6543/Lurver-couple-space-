import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import {
  buildMonthGrid,
  toIsoDate,
  type CalendarCategory,
} from '../utils/spaceLogic';
import { TopBar } from './TopBar';

const CATEGORY_LABELS: Record<CalendarCategory, string> = {
  date: 'Date night',
  bill: 'Bill due',
  study: 'Study block',
  anniversary: 'Anniversary',
  plan: 'Shared plan',
};

export function CalendarView() {
  const { state, addEvent, deleteEvent, activePartner, openPlanner } = useSpace();

  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedIso, setSelectedIso] = useState(toIsoDate(today));

  const [title, setTitle] = useState('');
  const [time, setTime] = useState('7:00 PM');
  const [category, setCategory] = useState<CalendarCategory>('date');
  const [notes, setNotes] = useState('');

  const grid = buildMonthGrid(viewYear, viewMonth, today);
  const monthHeading = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const eventsByDate = new Map<string, typeof state.events>();
  for (const ev of state.events) {
    const arr = eventsByDate.get(ev.date) ?? [];
    arr.push(ev);
    eventsByDate.set(ev.date, arr);
  }

  const selectedEvents = eventsByDate.get(selectedIso) ?? [];

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addEvent({
      title: title.trim(),
      date: selectedIso,
      time: time.trim() || '7:00 PM',
      category,
      notes: notes.trim() || undefined,
      createdBy: activePartner,
    });
    setTitle('');
    setNotes('');
  };

  return (
    <div className="space-y-[18px]">
      <TopBar subtitle="Shared Calendar" />

      <div className="grid grid-cols-1 lg:grid-cols-[1.45fr_1fr] gap-[18px] items-start">
        {/* Monthly Grid */}
        <section className="surface-card p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-extrabold">{monthHeading}</h2>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--mut)' }}>
                Click any date to inspect or add shared plans.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Previous month"
                className="w-9 h-9 rounded-full flex items-center justify-center"
                style={{ background: 'var(--hero)', color: 'var(--acc)' }}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewYear(today.getFullYear());
                  setViewMonth(today.getMonth());
                  setSelectedIso(toIsoDate(today));
                }}
                className="px-3.5 py-1.5 rounded-full text-xs font-bold"
                style={{ background: 'var(--hero)', color: 'var(--acc)' }}
              >
                Today
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Next month"
                className="w-9 h-9 rounded-full flex items-center justify-center"
                style={{ background: 'var(--hero)', color: 'var(--acc)' }}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center">
            {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((d) => (
              <div key={d} className="text-xs font-bold py-1" style={{ color: 'var(--mut)' }}>
                {d}
              </div>
            ))}
            {grid.map((cell) => {
              const dayEvents = eventsByDate.get(cell.isoDate) ?? [];
              const isSelected = cell.isoDate === selectedIso;
              return (
                <button
                  key={cell.isoDate}
                  type="button"
                  onClick={() => setSelectedIso(cell.isoDate)}
                  className="h-12 sm:h-14 rounded-2xl flex flex-col items-center justify-center gap-1 transition-colors"
                  style={{
                    background: isSelected
                      ? 'var(--soft)'
                      : dayEvents.length > 0
                        ? 'var(--hero)'
                        : 'transparent',
                    boxShadow: cell.isToday ? 'inset 0 0 0 2px var(--acc)' : undefined,
                    opacity: cell.inCurrentMonth ? 1 : 0.4,
                  }}
                >
                  <span className="text-sm sm:text-base font-bold tabular-nums">{cell.day}</span>
                  {dayEvents.length > 0 && (
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--acc)' }} />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Day Agenda & Event Composer */}
        <div className="space-y-[18px]">
          <section className="surface-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xl font-extrabold tabular-nums">{selectedIso}</h3>
                <p className="text-xs" style={{ color: 'var(--mut)' }}>
                  {selectedEvents.length} scheduled {selectedEvents.length === 1 ? 'event' : 'events'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openPlanner('calendar')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold"
                style={{ background: 'var(--hero)', color: 'var(--acc)' }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Plan date
              </button>
            </div>

            {selectedEvents.length === 0 ? (
              <p className="text-sm py-2" style={{ color: 'var(--mut)' }}>
                Nothing scheduled on this day yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {selectedEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3.5 rounded-2xl border flex items-start justify-between gap-3"
                    style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
                  >
                    <div className="min-w-0">
                      <span
                        className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold mb-1"
                        style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                      >
                        {CATEGORY_LABELS[ev.category]} · {ev.time}
                      </span>
                      <p className="font-bold text-sm">{ev.title}</p>
                      {ev.notes && (
                        <p className="text-xs mt-0.5" style={{ color: 'var(--mut)' }}>
                          {ev.notes}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteEvent(ev.id)}
                      aria-label={`Delete ${ev.title}`}
                      className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                      style={{ color: 'var(--mut)' }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAdd} className="pt-4 border-t space-y-2.5" style={{ borderColor: 'var(--line)' }}>
              <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                Add event on {selectedIso}
              </p>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                placeholder="Event title (e.g. Movie night, Flight booking)"
                className="w-full px-4 py-2.5 rounded-full text-sm border"
                style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  maxLength={24}
                  placeholder="7:00 PM"
                  className="px-4 py-2 rounded-full text-sm border"
                  style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
                />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CalendarCategory)}
                  className="px-4 py-2 rounded-full text-sm border"
                  style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
                >
                  <option value="date">Date night</option>
                  <option value="bill">Bill due</option>
                  <option value="study">Study block</option>
                  <option value="anniversary">Anniversary</option>
                  <option value="plan">Shared plan</option>
                </select>
              </div>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={160}
                placeholder="Optional note or time zone reminder"
                className="w-full px-4 py-2 rounded-full text-sm border"
                style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
              />
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full font-bold text-sm"
                style={{ background: 'var(--soft)', color: 'var(--acc)' }}
              >
                <Plus className="w-4 h-4" />
                Save to shared calendar
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
