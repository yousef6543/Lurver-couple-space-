import React from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock,
  Disc3,
  Music2,
  Sparkles,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import {
  SCRATCHPAD_MAX_LENGTH,
  aggregateWeeklyStudyMinutes,
  buildThreeWeekPreview,
  computeDaysTogether,
  computeMoneySummary,
  formatClockSeconds,
  formatMinutesCompact,
  formatScratchpadTimestamp,
  toIsoDate,
} from '../utils/spaceLogic';
import { formatSingleCurrency } from '../utils/currencyLogic';
import { TopBar } from './TopBar';
import { PrayerHomeWidget } from './PrayerHomeWidget';
import { WeatherWidget } from './WeatherWidget';
import { CoupleHomeWidgets } from './CoupleHomeWidgets';

export function HomeView() {
  const {
    state,
    activeDisplayName,
    viewerCurrency,
    resolveSlotLabel,
    toggleTask,
    updateScratchpad,
    clearScratchpad,
    setView,
    openRooms,
    setSettingsOpen,
    studySecondsLeft,
    studyRunning,
    studyLabel,
    startPauseStudy,
    openPlanner,
  } = useSpace();

  const now = new Date();
  const hasAnniversary = Boolean(state.anniversaryDate && state.anniversaryDate.trim());
  const daysCount = hasAnniversary ? computeDaysTogether(state.anniversaryDate, now) : 0;
  const completedTasksCount = state.tasks.filter((t) => t.done).length;
  const todayIso = toIsoDate(now);
  const upcomingEvents = state.events
    .filter((ev) => ev.date >= todayIso)
    .sort((a, b) => a.date.localeCompare(b.date));
  const nextEvent = upcomingEvents[0];

  const moneySummary = computeMoneySummary(state.goals, state.expenses, viewerCurrency, {
    Syasya: resolveSlotLabel('Syasya'),
    Yousef: resolveSlotLabel('Yousef'),
  });
  const weeklyStudyMins = aggregateWeeklyStudyMinutes(state.studySessions, now.getTime());

  const previewCells = buildThreeWeekPreview(now);
  const eventDates = new Set(state.events.map((e) => e.date));
  const monthLabel = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-[18px]">
      <TopBar />

      {/* Hero Section + Local Weather Glassmorphic Card */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.65fr_1fr] gap-[18px] items-stretch">
        <section className="surface-hero p-6 sm:p-9 lg:px-10 lg:py-9 flex flex-col justify-between">
          <div>
            <h2 className="text-[28px] sm:text-[34px] lg:text-[40px] font-extrabold tracking-[-0.02em] leading-[1.15]">
              A little more in sync.
            </h2>
            <p className="text-[17px] sm:text-[19px] mt-1.5" style={{ color: 'var(--mut)' }}>
              Your shared life, one calm space at a time.
            </p>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-3 mt-7 mb-3.5">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex items-center gap-2 font-bold rounded-full px-5 py-2.5 tabular-nums transition-opacity hover:opacity-90"
                style={{ background: 'var(--soft)', color: 'var(--acc)' }}
              >
                <span>✦</span>
                <span>{hasAnniversary ? `${daysCount.toLocaleString('en-US')} days` : 'Set anniversary date'}</span>
              </button>
              <button
                type="button"
                onClick={() => openRooms('music')}
                className="inline-flex items-center gap-2 font-bold rounded-full px-5 py-2.5 transition-opacity hover:opacity-90"
                style={{ background: 'var(--card)', color: 'var(--acc)' }}
              >
                <Music2 className="w-4 h-4" />
                <span>Open Music Room</span>
              </button>
            </div>
            <p className="text-[15px]" style={{ color: 'var(--mut)' }}>
              Today is better when planned together.
            </p>
          </div>
        </section>

        <WeatherWidget />
      </div>

      {/* Strictly opt-in Muslim Prayer Widget (renders null unless user enabled Prayers) */}
      <PrayerHomeWidget />

      {/* Mood & Heartbeat Strip + Daily Couple Question + Time-Capsule Letters */}
      <CoupleHomeWidgets />

      {/* 4 Live KPI Stat Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <button
          type="button"
          onClick={() => setView('tasks')}
          className="surface-card relative p-5 sm:px-[26px] sm:py-[22px] text-left hover:translate-y-[-1px] transition-transform"
        >
          <small className="text-[12px] sm:text-[13px] tracking-[0.06em] uppercase font-semibold" style={{ color: 'var(--mut)' }}>
            Today’s tasks
          </small>
          <strong className="block text-[32px] sm:text-[40px] font-extrabold tracking-[-0.02em] my-1.5 leading-[1.15] tabular-nums">
            {String(state.tasks.length).padStart(2, '0')}
          </strong>
          <span className="text-sm" style={{ color: 'var(--mut)' }}>
            {completedTasksCount} completed
          </span>
          <Check className="w-5 h-5 absolute right-4 sm:right-6 top-6 sm:top-8" style={{ color: 'var(--acc)' }} />
        </button>

        <button
          type="button"
          onClick={() => setView('calendar')}
          className="surface-card relative p-5 sm:px-[26px] sm:py-[22px] text-left hover:translate-y-[-1px] transition-transform"
        >
          <small className="text-[12px] sm:text-[13px] tracking-[0.06em] uppercase font-semibold" style={{ color: 'var(--mut)' }}>
            Upcoming
          </small>
          <strong className="block text-[32px] sm:text-[40px] font-extrabold tracking-[-0.02em] my-1.5 leading-[1.15] tabular-nums">
            {String(upcomingEvents.length).padStart(2, '0')}
          </strong>
          <span className="text-sm truncate block" style={{ color: 'var(--mut)' }}>
            {nextEvent ? `Next: ${nextEvent.time}` : 'No events yet'}
          </span>
          <Clock className="w-5 h-5 absolute right-4 sm:right-6 top-6 sm:top-8" style={{ color: 'var(--acc)' }} />
        </button>

        <button
          type="button"
          onClick={() => setView('money')}
          className="surface-card relative p-5 sm:px-[26px] sm:py-[22px] text-left hover:translate-y-[-1px] transition-transform"
        >
          <small className="text-[12px] sm:text-[13px] tracking-[0.06em] uppercase font-semibold" style={{ color: 'var(--mut)' }}>
            Saved together
          </small>
          <strong className="block text-[26px] sm:text-[34px] font-extrabold tracking-[-0.02em] my-1.5 leading-[1.15] tabular-nums truncate">
            {formatSingleCurrency(moneySummary.totalSaved, viewerCurrency)}
          </strong>
          <span className="text-sm" style={{ color: 'var(--mut)' }}>
            {state.goals.length > 0 ? `${state.goals.length} shared ${state.goals.length === 1 ? 'goal' : 'goals'}` : 'No goals yet'}
          </span>
          <ArrowUpRight className="w-5 h-5 absolute right-4 sm:right-6 top-6 sm:top-8" style={{ color: 'var(--acc)' }} />
        </button>

        <button
          type="button"
          onClick={() => openRooms('study')}
          className="surface-card relative p-5 sm:px-[26px] sm:py-[22px] text-left hover:translate-y-[-1px] transition-transform"
        >
          <small className="text-[12px] sm:text-[13px] tracking-[0.06em] uppercase font-semibold" style={{ color: 'var(--mut)' }}>
            Focus time
          </small>
          <strong className="block text-[32px] sm:text-[40px] font-extrabold tracking-[-0.02em] my-1.5 leading-[1.15] tabular-nums">
            {formatMinutesCompact(weeklyStudyMins)}
          </strong>
          <span className="text-sm" style={{ color: 'var(--mut)' }}>
            This week
          </span>
          <Disc3 className="w-5 h-5 absolute right-4 sm:right-6 top-6 sm:top-8" style={{ color: 'var(--acc)' }} />
        </button>
      </section>

      {/* Row 1: Tasks Preview + Calendar Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.65fr_1fr] gap-[18px]">
        <section className="surface-card p-6 sm:px-7 sm:py-[26px]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[24px] sm:text-[26px] font-extrabold tracking-[-0.01em] leading-[1.2]">
                Today’s shared tasks
              </h3>
              <p className="text-[15px] mt-1" style={{ color: 'var(--mut)' }}>
                A short list you can both keep moving.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setView('tasks')}
              className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold whitespace-nowrap shrink-0"
              style={{ background: 'var(--pill)', color: 'var(--acc)' }}
            >
              <span>View all</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {state.tasks.length === 0 ? (
            <div className="mt-5 p-5 rounded-2xl text-center space-y-1.5" style={{ background: 'var(--hero)' }}>
              <p className="text-sm font-extrabold">No tasks yet</p>
              <p className="text-xs" style={{ color: 'var(--mut)' }}>
                Add your first shared task to get started together.
              </p>
            </div>
          ) : (
            <div className="mt-5 divide-y" style={{ borderColor: 'var(--line)' }}>
              {state.tasks.slice(0, 4).map((t) => (
                <div
                  key={t.id}
                  className="grid grid-cols-[34px_1fr_auto] items-center gap-3.5 py-3.5"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <button
                    type="button"
                    onClick={() => toggleTask(t.id)}
                    aria-label={`Toggle: ${t.title}`}
                    className="w-[26px] h-[26px] rounded-full flex items-center justify-center transition-colors"
                    style={{
                      border: t.done ? '2px solid transparent' : '2px solid var(--mut)',
                      color: 'var(--acc)',
                      background: t.done ? 'var(--soft)' : 'transparent',
                    }}
                  >
                    {t.done && <Check className="w-4 h-4 stroke-[2.8]" />}
                  </button>
                  <div className="min-w-0">
                    <strong className={`block text-[17px] sm:text-[18px] font-bold truncate ${t.done ? 'line-through opacity-70' : ''}`}>
                      {t.title}
                    </strong>
                    <small className="text-[14px]" style={{ color: 'var(--mut)' }}>
                      {t.assignee === 'Both' ? 'Both' : resolveSlotLabel(t.assignee)} · {t.done ? 'completed' : t.statusLabel}
                    </small>
                  </div>
                  <time className="text-sm tabular-nums whitespace-nowrap" style={{ color: 'var(--mut)' }}>
                    {t.dueTime}
                  </time>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="surface-card p-6 sm:px-7 sm:py-[26px] flex flex-col">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-[24px] sm:text-[26px] font-extrabold tracking-[-0.01em] leading-[1.2]">
                Shared calendar
              </h3>
              <p className="text-[15px] mt-1" style={{ color: 'var(--mut)' }}>
                {monthLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setView('calendar')}
              className="text-sm font-bold px-3 py-1.5 rounded-full"
              style={{ background: 'var(--hero)', color: 'var(--acc)' }}
            >
              Open
            </button>
          </div>

          <div className="grid grid-cols-7 gap-y-2.5 text-center mt-6 font-semibold">
            {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((w) => (
              <div key={w} className="text-[12px] tracking-[0.04em] pb-1" style={{ color: 'var(--mut)' }}>
                {w}
              </div>
            ))}
            {previewCells.map((cell) => {
              const hasEvent = eventDates.has(cell.isoDate);
              return (
                <button
                  key={cell.isoDate}
                  type="button"
                  onClick={() => setView('calendar')}
                  className="w-[38px] h-[38px] rounded-full mx-auto grid place-items-center text-[16px] tabular-nums transition-transform hover:scale-105"
                  style={{
                    background: hasEvent ? 'var(--soft)' : 'transparent',
                    boxShadow: cell.isToday ? 'inset 0 0 0 2px var(--acc)' : undefined,
                    fontWeight: cell.isToday ? 800 : 600,
                    opacity: cell.inCurrentMonth ? 1 : 0.45,
                  }}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-4 mt-auto pt-6 text-sm" style={{ color: 'var(--mut)' }}>
            {upcomingEvents.length === 0 ? (
              <span>No upcoming events scheduled yet.</span>
            ) : (
              upcomingEvents.slice(0, 2).map((ev, idx) => (
                <span key={ev.id} className="inline-flex items-center gap-2 truncate max-w-full">
                  <i
                    className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                    style={{ background: idx === 0 ? 'var(--acc)' : 'var(--mut)' }}
                  />
                  <span className="truncate">
                    {ev.date.slice(8)} {ev.title}
                  </span>
                </span>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Quick Scratchpad */}
      <section className="surface-card p-6 sm:px-7 sm:py-[24px]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-2xl grid place-items-center shrink-0 mt-0.5"
              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
            >
              <StickyNote className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[22px] sm:text-[24px] font-extrabold tracking-[-0.01em] leading-[1.2]">
                Quick scratchpad
              </h3>
              <p className="text-[14px] sm:text-[15px] mt-0.5" style={{ color: 'var(--mut)' }}>
                Leave a short note, reminder, or little message for each other.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {state.scratchpad.updatedAt > 0 && (
              <span
                className="text-xs font-semibold px-3 py-1.5 rounded-full whitespace-nowrap"
                style={{ background: 'var(--hero)', color: 'var(--mut)' }}
              >
                {resolveSlotLabel(state.scratchpad.updatedBy)} ·{' '}
                {formatScratchpadTimestamp(state.scratchpad.updatedAt, now.getTime())}
              </span>
            )}
            {state.scratchpad.content.length > 0 && (
              <button
                type="button"
                onClick={clearScratchpad}
                aria-label="Clear scratchpad"
                className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full transition-opacity hover:opacity-85"
                style={{ background: 'var(--hero)', color: 'var(--acc)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-4">
          <label htmlFor="home-scratchpad" className="sr-only">
            Shared scratchpad note
          </label>
          <textarea
            id="home-scratchpad"
            data-testid="home-scratchpad"
            aria-label="Shared scratchpad note"
            rows={3}
            maxLength={SCRATCHPAD_MAX_LENGTH}
            value={state.scratchpad.content}
            onChange={(e) => updateScratchpad(e.target.value)}
            placeholder="Write a quick note for each other (e.g. groceries, call time, sweet reminder)…"
            className="w-full rounded-2xl px-4 py-3 text-[15px] sm:text-[16px] leading-relaxed border resize-y min-h-[96px] focus:outline-none focus:ring-2"
            style={{
              background: 'var(--hero)',
              color: 'var(--ink)',
              borderColor: 'var(--line)',
            }}
          />
          <div className="flex items-center justify-between gap-2 mt-2 text-xs font-medium" style={{ color: 'var(--mut)' }}>
            <span>
              Writing as <strong style={{ color: 'var(--ink)' }}>{activeDisplayName}</strong> · Auto-saved
            </span>
            <span className="tabular-nums">
              {state.scratchpad.content.length} / {SCRATCHPAD_MAX_LENGTH}
            </span>
          </div>
        </div>
      </section>

      {/* Row 2: Shared Updates + Study Room / Music Room Quick Card */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.65fr_1fr] gap-[18px]">
        <section className="surface-card p-6 sm:px-7 sm:py-[26px] flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[24px] sm:text-[26px] font-extrabold tracking-[-0.01em] leading-[1.2]">
                A shared little update
              </h3>
              <button
                type="button"
                onClick={() => openPlanner('home')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap"
                style={{ background: 'var(--hero)', color: 'var(--acc)' }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Plan together
              </button>
            </div>

            {state.activities.length === 0 ? (
              <div className="mt-4 p-5 rounded-2xl text-center space-y-1.5" style={{ background: 'var(--hero)' }}>
                <p className="text-sm font-extrabold">Nothing logged yet</p>
                <p className="text-xs" style={{ color: 'var(--mut)' }}>
                  Your recent tasks, calendar plans, expenses, and memories will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-4 mt-4">
                {state.activities.slice(0, 3).map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => setView(act.targetView)}
                    className="block w-full text-left group"
                  >
                    <p className="text-[17px] sm:text-[18px] font-bold group-hover:underline">{act.headline}</p>
                    <small className="block text-[15px] font-medium mt-0.5" style={{ color: 'var(--mut)' }}>
                      {act.detail}
                    </small>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="surface-warm p-6 sm:px-7 sm:py-[26px]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[24px] sm:text-[26px] font-extrabold tracking-[-0.01em] leading-[1.2]">
              Study room
            </h3>
            <button
              type="button"
              onClick={() => openRooms('study')}
              className="text-xs font-bold px-3 py-1.5 rounded-full"
              style={{ background: 'var(--card)', color: 'var(--acc)' }}
            >
              Open rooms →
            </button>
          </div>
          <p className="text-[19px] font-bold mt-4">{studyLabel}</p>
          <div className="flex items-baseline gap-5 my-1 mb-4 flex-wrap">
            <strong className="text-[46px] sm:text-[50px] font-extrabold tracking-[-0.02em] tabular-nums" style={{ color: 'var(--acc)' }}>
              {formatClockSeconds(studySecondsLeft)}
            </strong>
            <span className="text-[15px]" style={{ color: 'var(--mut)' }}>
              Pomodoro · {studyRunning ? 'Focusing' : studySecondsLeft < 1500 ? 'Paused' : 'Ready'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={startPauseStudy}
              className="rounded-full px-6 py-3.5 font-bold whitespace-nowrap"
              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
            >
              {studyRunning ? 'Pause' : studySecondsLeft < 1500 ? 'Resume' : 'Start session'}
            </button>
            <button
              type="button"
              onClick={() => openRooms('music')}
              className="inline-flex items-center gap-1.5 rounded-full px-5 py-3.5 font-bold whitespace-nowrap"
              style={{ background: 'var(--card)', color: 'var(--ink)' }}
            >
              <Music2 className="w-4 h-4" style={{ color: 'var(--acc)' }} />
              Music Room
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
