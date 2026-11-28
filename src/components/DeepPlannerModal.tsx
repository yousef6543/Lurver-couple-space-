import React, { useState } from 'react';
import { CalendarPlus, CheckSquare, Loader2, Sparkles, X } from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import { computeMoneySummary, toIsoDate, type Assignee, type CalendarCategory } from '../utils/spaceLogic';

import { formatSingleCurrency } from '../utils/currencyLogic';

interface PlannerResponse {
  summary: string;
  planSteps: string[];
  suggestedTasks: Array<{ title: string; assignee: Assignee; dueTime: string }>;
  suggestedEvent: { title: string; time: string; category: CalendarCategory } | null;
}

export function DeepPlannerModal() {
  const {
    plannerOpen,
    plannerContext,
    closePlanner,
    state,
    addTask,
    addEvent,
    activePartner,
    viewerCurrency,
    resolveSlotLabel,
    showToast,
  } = useSpace();

  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PlannerResponse | null>(null);

  if (!plannerOpen) return null;

  const slotAName = resolveSlotLabel('Syasya');
  const slotBName = resolveSlotLabel('Yousef');

  const presets: Array<{ label: string; prompt: string }> = [
    {
      label: 'Budget & trip fund roadmap',
      prompt: 'Analyze our current savings goals and shared expenses and suggest a realistic 4-week plan to grow our shared goals without stress.',
    },
    {
      label: 'Cozy weekend date plan',
      prompt: 'Design a cozy weekend date plan that combines dinner, our shared Music Room, and a calm memory together.',
    },
    {
      label: 'Rebalance weekly tasks',
      prompt: `Look at our current tasks and suggest a balanced, calm schedule for ${slotAName} and ${slotBName} for the rest of the week.`,
    },
    {
      label: 'Study focus rhythm',
      prompt: 'Create a sustainable Pomodoro & Deep Work study schedule we can run together in our Study Room this week.',
    },
  ];

  const buildSnapshot = () => {
    const money = computeMoneySummary(state.goals, state.expenses, viewerCurrency, {
      Syasya: slotAName,
      Yousef: slotBName,
    });
    const openTasks = state.tasks
      .filter((t) => !t.done)
      .map((t) => `${t.title} (${t.assignee === 'Both' ? 'Both' : resolveSlotLabel(t.assignee)}, ${t.dueTime})`);
    const upcoming = state.events.slice(0, 5).map((e) => `${e.date} ${e.time}: ${e.title}`);
    return [
      `Open tasks (${openTasks.length}): ${openTasks.join('; ') || 'None'}`,
      `Upcoming events: ${upcoming.join('; ') || 'None'}`,
      `Saved together: ${formatSingleCurrency(money.totalSaved, viewerCurrency)} / ${formatSingleCurrency(money.totalGoalTarget, viewerCurrency)}; Balance: ${money.settlementText}`,
      `Weekly study sessions: ${state.studySessions.length}`,
    ].join('\n');
  };

  const runThink = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const resp = await fetch('/api/think', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: clean,
          section: plannerContext,
          summary: buildSnapshot(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Could not reach the deep-thinking planner.');
        return;
      }
      setResult(data.result as PlannerResponse);
    } catch {
      setError('Network error while contacting the planning service.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={closePlanner}
    >
      <div
        className="surface-card max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 sm:p-7 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold mb-2"
              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Deep Thinking Planner
            </div>
            <h2 className="text-2xl font-extrabold">Think together</h2>
            <p className="text-sm mt-0.5" style={{ color: 'var(--mut)' }}>
              Ask complex planning questions about your budget, long-distance schedule, dates, or study goals.
            </p>
          </div>
          <button
            type="button"
            onClick={closePlanner}
            aria-label="Close planner"
            className="w-9 h-9 rounded-full grid place-items-center shrink-0"
            style={{ background: 'var(--hero)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setQuery(p.prompt);
                void runThink(p.prompt);
              }}
              className="px-3.5 py-2 rounded-full text-xs font-bold transition-colors"
              style={{ background: 'var(--hero)', color: 'var(--acc)' }}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Custom Query Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runThink(query);
          }}
          className="space-y-3"
        >
          <textarea
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            rows={3}
            maxLength={1500}
            placeholder="Ask anything complex — e.g. How can we reach our shared savings goal faster while keeping Friday date nights?"
            className="w-full px-4 py-3 rounded-2xl text-sm border resize-none"
            style={{ background: 'var(--side)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full font-bold text-sm disabled:opacity-50"
            style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{loading ? 'Thinking deeply…' : 'Plan together'}</span>
          </button>
        </form>

        {error && (
          <div
            className="p-4 rounded-2xl text-sm font-semibold border"
            style={{ background: 'var(--hero)', borderColor: 'var(--danger)', color: 'var(--danger)' }}
            role="alert"
          >
            {error}
          </div>
        )}

        {result && (
          <div className="space-y-4 pt-3 border-t" style={{ borderColor: 'var(--line)' }}>
            <p className="text-base font-medium leading-relaxed">{result.summary}</p>

            {Array.isArray(result.planSteps) && result.planSteps.length > 0 && (
              <ol className="space-y-1.5 list-decimal pl-5 text-sm">
                {result.planSteps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            )}

            {Array.isArray(result.suggestedTasks) && result.suggestedTasks.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                  Add suggested tasks
                </p>
                {result.suggestedTasks.map((t, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-3 p-3 rounded-2xl border"
                    style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-sm truncate">{t.title}</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        {t.assignee === 'Both' ? 'Both' : resolveSlotLabel(t.assignee)} · {t.dueTime}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        addTask({
                          title: t.title,
                          assignee: t.assignee === 'Syasya' || t.assignee === 'Yousef' ? t.assignee : 'Both',
                          dueTime: t.dueTime || 'Today',
                          dueDate: toIsoDate(new Date()),
                          done: false,
                          statusLabel: 'planned',
                          priority: 'medium',
                          category: 'Planned',
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold shrink-0"
                      style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                ))}
              </div>
            )}

            {result.suggestedEvent && (
              <div
                className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
              >
                <div>
                  <p className="text-xs font-bold uppercase" style={{ color: 'var(--mut)' }}>
                    Suggested calendar event
                  </p>
                  <p className="font-bold text-sm">
                    {result.suggestedEvent.title} · {result.suggestedEvent.time}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!result.suggestedEvent) return;
                    addEvent({
                      title: result.suggestedEvent.title,
                      date: toIsoDate(new Date()),
                      time: result.suggestedEvent.time || '7:00 PM',
                      category: result.suggestedEvent.category || 'plan',
                      createdBy: activePartner,
                    });
                    showToast('Event added from planner');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0"
                  style={{ background: 'var(--card)', color: 'var(--acc)' }}
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  Add event
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
