import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Droplets,
  HeartHandshake,
  Plus,
  Sparkles,
  Thermometer,
  Trash2,
  Volume2,
  VolumeX,
  Weight,
} from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import { ambientAudio, type AmbientTrackId } from '../utils/ambientAudio';
import {
  buildMonthGrid,
  formatScratchpadTimestamp,
  toIsoDate,
} from '../utils/spaceLogic';
import {
  PERIOD_MOMENT_OPTIONS,
  PERIOD_SYMPTOM_OPTIONS,
  annotateCycleCalendarDay,
  clampNumericVital,
  computeCycleStatus,
  logPeriodStartRange,
  togglePeriodDateInList,
  type FlowIntensity,
} from '../utils/healthCareLogic';

type PeriodSubTab = 'today' | 'calendar' | 'selfcare' | 'analysis';
type ViewRole = 'tracker' | 'partner';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const FLOW_OPTIONS: Array<{ id: FlowIntensity; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'spotting', label: 'Spotting' },
  { id: 'light', label: 'Light' },
  { id: 'medium', label: 'Medium' },
  { id: 'heavy', label: 'Heavy' },
];

const SOUNDSCAPES: Array<{ id: Exclude<AmbientTrackId, 'off'>; title: string; desc: string }> = [
  { id: 'rain', title: 'Forest Rain', desc: 'Soft rhythmic rain for cramps & evening rest' },
  { id: 'brown', title: 'Warm Comfort Hum', desc: 'Deep gentle brown noise to ease tension' },
  { id: 'wind', title: 'Peaceful Night Breeze', desc: 'Calm night air for winding down together' },
];

const SELF_CARE_ROUTINES = [
  {
    title: 'Menstrual cramps relief',
    duration: '10 min · Warmth & breath',
    steps: [
      'Place a warm heating pad or hot water bottle gently over the lower belly.',
      'Inhale slowly for 4 seconds, hold for 2, exhale softly for 6 seconds (6 rounds).',
      'Sip warm ginger, chamomile, or peppermint tea slowly.',
    ],
  },
  {
    title: 'Gentle lower-back stretch',
    duration: '5 min · Floor or bed',
    steps: [
      'Child’s pose with knees wide and pillow under the chest for 60 seconds.',
      'Knees-to-chest gentle rock side to side to release pelvic tension.',
      'Reclined butterfly stretch with cushions under both knees.',
    ],
  },
  {
    title: 'Partner care ideas for Yousef',
    duration: 'Anytime · Long-distance friendly',
    steps: [
      'Leave a soft voice note or floating stationery sticker she can open when resting.',
      'Offer a no-pressure quiet call or put on her comfort playlist in the Music Room.',
      'Ask “do you want distraction, quiet company, or just a hug over call today?”',
    ],
  },
];

function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3) return iso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function PeriodCareTab() {
  const { state, activePartner, updateHealth, showToast } = useSpace();
  const period = state.health.period;
  const todayIso = toIsoDate(new Date());

  const [subTab, setSubTab] = useState<PeriodSubTab>('today');
  const [roleView, setRoleView] = useState<ViewRole>(activePartner === 'Yousef' ? 'partner' : 'tracker');

  // Auto-sync role when user switches Light (Syasya) ↔ Dark (Yousef)
  useEffect(() => {
    setRoleView(activePartner === 'Yousef' ? 'partner' : 'tracker');
  }, [activePartner]);

  const summary = useMemo(() => computeCycleStatus(period, todayIso), [period, todayIso]);

  // Calendar state
  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayIso);

  const monthCells = useMemo(() => buildMonthGrid(calYear, calMonth), [calYear, calMonth]);
  const monthLabel = useMemo(
    () => new Date(calYear, calMonth, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    [calYear, calMonth]
  );

  // Today / Selected day log draft
  const todayLog = period.dailyLogs[todayIso];
  const [todayNoteDraft, setTodayNoteDraft] = useState(todayLog?.note ?? '');
  const [partnerNoteDraft, setPartnerNoteDraft] = useState(period.partnerSupportNote);

  useEffect(() => {
    setTodayNoteDraft(period.dailyLogs[todayIso]?.note ?? '');
  }, [period.dailyLogs, todayIso]);

  useEffect(() => {
    setPartnerNoteDraft(period.partnerSupportNote);
  }, [period.partnerSupportNote]);

  // Selected calendar day note draft
  const selectedLog = period.dailyLogs[selectedDate];
  const [calNoteDraft, setCalNoteDraft] = useState(selectedLog?.note ?? '');
  useEffect(() => {
    setCalNoteDraft(period.dailyLogs[selectedDate]?.note ?? '');
  }, [period.dailyLogs, selectedDate]);

  // Soundscape state
  const [activeSound, setActiveSound] = useState<AmbientTrackId>(() => ambientAudio.getTrack());
  const [soundVol, setSoundVol] = useState(0.35);

  // Vitals draft state (Analysis)
  const [weightInput, setWeightInput] = useState('');
  const [tempInput, setTempInput] = useState('');
  const [vitalError, setVitalError] = useState<string | null>(null);

  const handleLogPeriodStartToday = () => {
    const emoji = activePartner === 'Syasya' ? '🍓' : '🌵';
    updateHealth(
      (prev) => ({
        ...prev,
        period: {
          ...prev.period,
          loggedPeriodDates: logPeriodStartRange(
            prev.period.loggedPeriodDates,
            todayIso,
            prev.period.periodLengthDays
          ),
          dailyLogs: {
            ...prev.period.dailyLogs,
            [todayIso]: {
              date: todayIso,
              flow: prev.period.dailyLogs[todayIso]?.flow && prev.period.dailyLogs[todayIso].flow !== 'none'
                ? prev.period.dailyLogs[todayIso].flow
                : 'medium',
              symptoms: prev.period.dailyLogs[todayIso]?.symptoms ?? [],
              mood: prev.period.dailyLogs[todayIso]?.mood,
              note: prev.period.dailyLogs[todayIso]?.note,
              updatedBy: activePartner,
              updatedAt: Date.now(),
            },
          },
        },
      }),
      {
        hub: 'period',
        headline: `${emoji} ${activePartner} logged period start`,
        detail: `Predicted ${period.periodLengthDays}-day window starting ${formatShortDate(todayIso)}`,
      }
    );
    showToast('Period start logged & predictions updated');
  };

  const handleToggleDatePeriod = (isoDate: string) => {
    const wasLogged = period.loggedPeriodDates.includes(isoDate);
    const emoji = activePartner === 'Syasya' ? '🍓' : '🌵';
    updateHealth(
      (prev) => {
        const nextDates = togglePeriodDateInList(prev.period.loggedPeriodDates, isoDate);
        const existing = prev.period.dailyLogs[isoDate];
        const nextFlow: FlowIntensity = wasLogged
          ? 'none'
          : existing?.flow && existing.flow !== 'none'
            ? existing.flow
            : 'medium';
        return {
          ...prev,
          period: {
            ...prev.period,
            loggedPeriodDates: nextDates,
            dailyLogs: {
              ...prev.period.dailyLogs,
              [isoDate]: {
                date: isoDate,
                flow: nextFlow,
                symptoms: existing?.symptoms ?? [],
                mood: existing?.mood,
                note: existing?.note,
                updatedBy: activePartner,
                updatedAt: Date.now(),
              },
            },
          },
        };
      },
      {
        hub: 'period',
        headline: `${emoji} ${activePartner} ${wasLogged ? 'removed' : 'marked'} a period day`,
        detail: `${formatShortDate(isoDate)} in Period & Cycle calendar`,
      }
    );
    showToast(wasLogged ? `Removed period mark for ${formatShortDate(isoDate)}` : `Marked ${formatShortDate(isoDate)} as period day`);
  };

  const handleSetDayFlow = (isoDate: string, flow: FlowIntensity) => {
    const emoji = activePartner === 'Syasya' ? '🍓' : '🌵';
    updateHealth(
      (prev) => {
        const existing = prev.period.dailyLogs[isoDate];
        const hasDate = prev.period.loggedPeriodDates.includes(isoDate);
        let nextDates = prev.period.loggedPeriodDates;
        if (flow !== 'none' && !hasDate) {
          nextDates = togglePeriodDateInList(nextDates, isoDate);
        } else if (flow === 'none' && hasDate) {
          nextDates = togglePeriodDateInList(nextDates, isoDate);
        }
        return {
          ...prev,
          period: {
            ...prev.period,
            loggedPeriodDates: nextDates,
            dailyLogs: {
              ...prev.period.dailyLogs,
              [isoDate]: {
                date: isoDate,
                flow,
                symptoms: existing?.symptoms ?? [],
                mood: existing?.mood,
                note: existing?.note,
                updatedBy: activePartner,
                updatedAt: Date.now(),
              },
            },
          },
        };
      },
      {
        hub: 'period',
        headline: `${emoji} ${activePartner} updated flow intensity`,
        detail: `${formatShortDate(isoDate)} · Flow set to ${flow}`,
      }
    );
  };

  const handleToggleSymptom = (isoDate: string, symptom: string) => {
    const emoji = activePartner === 'Syasya' ? '🍓' : '🌵';
    const wasSelected = (period.dailyLogs[isoDate]?.symptoms ?? []).includes(symptom);
    updateHealth(
      (prev) => {
        const existing = prev.period.dailyLogs[isoDate];
        const prevSymptoms = existing?.symptoms ?? [];
        const nextSymptoms = prevSymptoms.includes(symptom)
          ? prevSymptoms.filter((s) => s !== symptom)
          : [...prevSymptoms, symptom];
        return {
          ...prev,
          period: {
            ...prev.period,
            dailyLogs: {
              ...prev.period.dailyLogs,
              [isoDate]: {
                date: isoDate,
                flow: existing?.flow ?? (prev.period.loggedPeriodDates.includes(isoDate) ? 'medium' : 'none'),
                symptoms: nextSymptoms,
                mood: existing?.mood,
                note: existing?.note,
                updatedBy: activePartner,
                updatedAt: Date.now(),
              },
            },
          },
        };
      },
      {
        hub: 'period',
        headline: `${emoji} ${activePartner} ${wasSelected ? 'cleared' : 'logged'} symptom “${symptom}”`,
        detail: `${formatShortDate(isoDate)} in Period & Cycle`,
      }
    );
  };

  const handleSaveDayNote = (isoDate: string, note: string) => {
    const trimmed = note.trim();
    const emoji = activePartner === 'Syasya' ? '🍓' : '🌵';
    updateHealth(
      (prev) => {
        const existing = prev.period.dailyLogs[isoDate];
        return {
          ...prev,
          period: {
            ...prev.period,
            dailyLogs: {
              ...prev.period.dailyLogs,
              [isoDate]: {
                date: isoDate,
                flow: existing?.flow ?? (prev.period.loggedPeriodDates.includes(isoDate) ? 'medium' : 'none'),
                symptoms: existing?.symptoms ?? [],
                mood: existing?.mood,
                note: trimmed,
                updatedBy: activePartner,
                updatedAt: Date.now(),
              },
            },
          },
        };
      },
      {
        hub: 'period',
        headline: `${emoji} ${activePartner} updated daily cycle note`,
        detail: trimmed ? `${formatShortDate(isoDate)}: ${trimmed.slice(0, 80)}` : `Cleared note for ${formatShortDate(isoDate)}`,
      }
    );
    showToast(`Saved note for ${formatShortDate(isoDate)}`);
  };

  const handleSelectMoment = (moment: string) => {
    const emoji = activePartner === 'Syasya' ? '🍓' : '🌵';
    updateHealth(
      (prev) => ({
        ...prev,
        period: {
          ...prev.period,
          currentMoment: moment,
          currentMomentBy: activePartner,
          currentMomentUpdatedAt: Date.now(),
        },
      }),
      {
        hub: 'period',
        headline: `${emoji} ${activePartner} shared a moment`,
        detail: `“${moment}” in Period & Cycle`,
      }
    );
    showToast(`Shared moment: ${moment}`);
  };

  const handleSetComfort = (level: 'low' | 'neutral' | 'high') => {
    const emoji = activePartner === 'Syasya' ? '🍓' : '🌵';
    const label = level === 'low' ? 'Extra tender' : level === 'high' ? 'Feeling good' : 'Steady';
    updateHealth(
      (prev) => ({
        ...prev,
        period: { ...prev.period, comfortLevel: level },
      }),
      {
        hub: 'period',
        headline: `${emoji} ${activePartner} updated comfort level`,
        detail: `Feeling ${label} today`,
      }
    );
  };

  const handleSavePartnerNote = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = partnerNoteDraft.trim();
    if (!trimmed) return;
    const emoji = activePartner === 'Syasya' ? '🍓' : '🌵';
    updateHealth(
      (prev) => ({
        ...prev,
        period: {
          ...prev.period,
          partnerSupportNote: trimmed,
          partnerSupportUpdatedAt: Date.now(),
        },
      }),
      {
        hub: 'period',
        headline: `${emoji} ${activePartner} left a care note`,
        detail: trimmed.slice(0, 70),
      }
    );
    showToast('Partner support note updated');
  };

  const handleToggleSoundscape = (track: Exclude<AmbientTrackId, 'off'>) => {
    if (activeSound === track) {
      ambientAudio.stop();
      setActiveSound('off');
    } else {
      ambientAudio.start(track, soundVol);
      setActiveSound(track);
    }
  };

  const handleAddWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(weightInput);
    const clamped = clampNumericVital(parsed, 25, 250);
    if (clamped === null) {
      setVitalError('Enter a valid weight between 25 and 250 kg.');
      return;
    }
    setVitalError(null);
    const emoji = activePartner === 'Syasya' ? '🍓' : '🌵';
    updateHealth(
      (prev) => ({
        ...prev,
        period: {
          ...prev.period,
          weightLogs: [
            { id: `wt_${Date.now().toString(36)}`, date: todayIso, value: clamped },
            ...prev.period.weightLogs,
          ].slice(0, 30),
        },
      }),
      {
        hub: 'period',
        headline: `${emoji} ${activePartner} logged weight (${clamped} kg)`,
        detail: `${formatShortDate(todayIso)} in Body Vitals`,
      }
    );
    setWeightInput('');
    showToast(`Weight logged: ${clamped} kg`);
  };

  const handleAddTemp = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(tempInput);
    const clamped = clampNumericVital(parsed, 34, 42);
    if (clamped === null) {
      setVitalError('Enter a valid temperature between 34.0 and 42.0 °C.');
      return;
    }
    setVitalError(null);
    const emoji = activePartner === 'Syasya' ? '🍓' : '🌵';
    updateHealth(
      (prev) => ({
        ...prev,
        period: {
          ...prev.period,
          temperatureLogs: [
            { id: `tmp_${Date.now().toString(36)}`, date: todayIso, value: clamped },
            ...prev.period.temperatureLogs,
          ].slice(0, 30),
        },
      }),
      {
        hub: 'period',
        headline: `${emoji} ${activePartner} logged temperature (${clamped} °C)`,
        detail: `${formatShortDate(todayIso)} in Body Vitals`,
      }
    );
    setTempInput('');
    showToast(`Temperature logged: ${clamped} °C`);
  };

  const handleCycleSetting = (field: 'cycleLengthDays' | 'periodLengthDays', delta: number) => {
    const current = period[field];
    const min = field === 'cycleLengthDays' ? 21 : 2;
    const max = field === 'cycleLengthDays' ? 45 : 10;
    const nextVal = Math.max(min, Math.min(max, current + delta));
    if (nextVal === current) return;
    const emoji = activePartner === 'Syasya' ? '🍓' : '🌵';
    const label = field === 'cycleLengthDays' ? 'cycle length' : 'period length';
    updateHealth(
      (prev) => ({
        ...prev,
        period: { ...prev.period, [field]: nextVal },
      }),
      {
        hub: 'period',
        headline: `${emoji} ${activePartner} adjusted ${label}`,
        detail: `Set default ${label} to ${nextVal} days`,
      }
    );
  };

  // Phase bar math
  const cycleSpanLen = Math.max(21, summary.averageCycleDays);
  const periodPct = Math.min(35, Math.round((summary.averagePeriodDays / cycleSpanLen) * 100));
  const ovulationDayIdx = Math.max(summary.averagePeriodDays + 2, cycleSpanLen - 14);
  const fertileStartPct = Math.max(periodPct + 2, Math.round(((ovulationDayIdx - 5) / cycleSpanLen) * 100));
  const fertileWidthPct = Math.max(14, Math.round((7 / cycleSpanLen) * 100));
  const todayMarkerPct = summary.hasData
    ? Math.max(3, Math.min(97, Math.round((Math.min(summary.cycleDay, cycleSpanLen) / cycleSpanLen) * 100)))
    : 10;

  const selectedDayInfo = useMemo(
    () => annotateCycleCalendarDay(period, summary, selectedDate),
    [period, summary, selectedDate]
  );

  return (
    <div className="space-y-5">
      {/* Sub-navigation + Role Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div
          role="tablist"
          aria-label="Period tracker sections"
          className="glass-pill inline-flex flex-wrap items-center gap-1 p-1 rounded-full"
        >
          {(
            [
              { id: 'today', label: 'Today' },
              { id: 'calendar', label: 'Calendar' },
              { id: 'selfcare', label: 'Self Care' },
              { id: 'analysis', label: 'Analysis' },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className="px-4 py-2 rounded-full text-sm font-bold transition-all min-h-[38px] border"
                style={{
                  background: active ? 'var(--soft)' : 'transparent',
                  color: active ? 'var(--ink)' : 'var(--mut)',
                  borderColor: active ? 'var(--line)' : 'transparent',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div
          className="glass-pill inline-flex items-center gap-1 p-1 rounded-full self-start sm:self-auto"
          aria-label="Perspective mode"
        >
          <button
            type="button"
            onClick={() => setRoleView('tracker')}
            className="px-3.5 py-1.5 rounded-full text-xs font-bold transition-all min-h-[36px]"
            style={{
              background: roleView === 'tracker' ? 'var(--acc)' : 'transparent',
              color: roleView === 'tracker' ? 'var(--acc-ink)' : 'var(--ink)',
            }}
          >
            Syasya · Tracker
          </button>
          <button
            type="button"
            onClick={() => setRoleView('partner')}
            className="px-3.5 py-1.5 rounded-full text-xs font-bold transition-all min-h-[36px]"
            style={{
              background: roleView === 'partner' ? 'var(--acc)' : 'transparent',
              color: roleView === 'partner' ? 'var(--acc-ink)' : 'var(--ink)',
            }}
          >
            Yousef · Partner View
          </button>
        </div>
      </div>

      {/* ============================ TODAY TAB ============================ */}
      {subTab === 'today' && (
        <div className="space-y-5">
          <section className="surface-hero p-6 sm:p-7">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-[0.09em]" style={{ color: 'var(--mut)' }}>
                  {roleView === 'partner' ? 'Paired with Syasya · Live Cycle Sync' : 'Personal Cycle Tracker · Shared with Yousef'}
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums">
                  {!summary.hasData
                    ? 'Log your period to start predictions'
                    : summary.isOnPeriod
                      ? `Period · Day ${summary.periodDayNumber}`
                      : summary.daysUntilNextPeriod === 0
                        ? 'Period expected today'
                        : `Period in ${summary.daysUntilNextPeriod} ${summary.daysUntilNextPeriod === 1 ? 'day' : 'days'}`}
                </h2>
                <p className="text-sm font-medium tabular-nums" style={{ color: 'var(--mut)' }}>
                  {summary.hasData ? (
                    <>
                      Cycle Day {summary.cycleDay} · {summary.phaseLabel} · Next period {formatShortDate(summary.nextPeriodDate)} · Ovulation in{' '}
                      {summary.daysUntilOvulation}d · Pregnancy chance: {summary.conceptionChance}
                    </>
                  ) : (
                    'Tap Period Starts once to see cycle phase, ovulation window, and partner care tips.'
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {roleView === 'tracker' ? (
                  <button
                    type="button"
                    onClick={handleLogPeriodStartToday}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-[18px] text-sm font-extrabold shadow-sm min-h-[44px] transition-opacity hover:opacity-95"
                    style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                  >
                    <Droplets className="w-4 h-4" />
                    <span>{summary.isOnPeriod ? 'Update Period Start' : 'Period Starts'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSubTab('selfcare')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-[18px] text-sm font-extrabold shadow-sm min-h-[44px]"
                    style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                  >
                    <HeartHandshake className="w-4 h-4" />
                    <span>Open Relief & Care Ideas</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSubTab('calendar')}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-[18px] text-sm font-bold border min-h-[44px]"
                  style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                >
                  <CalendarIcon className="w-4 h-4" />
                  <span>Open Calendar</span>
                </button>
              </div>
            </div>

            {/* Visual Cycle Phase Progress Bar */}
            <div className="mt-6 pt-5 border-t" style={{ borderColor: 'var(--line)' }}>
              <div className="flex items-center justify-between text-xs font-bold mb-2.5" style={{ color: 'var(--mut)' }}>
                <span>Cycle Day 1</span>
                <span>Cycle Phase Timeline ({cycleSpanLen}-day cycle)</span>
                <span>Day {cycleSpanLen}</span>
              </div>
              <div className="relative pt-6 pb-2">
                {/* Today indicator */}
                {summary.hasData && (
                  <div
                    className="absolute top-0 -translate-x-1/2 flex flex-col items-center pointer-events-none"
                    style={{ left: `${todayMarkerPct}%` }}
                  >
                    <span
                      className="text-[11px] font-extrabold px-2 py-0.5 rounded-md whitespace-nowrap"
                      style={{ background: 'var(--ink)', color: 'var(--acc-ink)' }}
                    >
                      Today · D{summary.cycleDay}
                    </span>
                  </div>
                )}
                <div
                  className="relative h-3.5 w-full rounded-full overflow-hidden border"
                  style={{ background: 'var(--card)', borderColor: 'var(--line)' }}
                >
                  {/* Period segment */}
                  <div
                    className="absolute top-0 bottom-0 left-0"
                    style={{ width: `${periodPct}%`, background: '#e11d48' }}
                    title="Period window"
                  />
                  {/* Fertile & ovulation segment */}
                  <div
                    className="absolute top-0 bottom-0"
                    style={{
                      left: `${fertileStartPct}%`,
                      width: `${Math.min(100 - fertileStartPct, fertileWidthPct)}%`,
                      background: '#d97706',
                    }}
                    title="Fertile & ovulation window"
                  />
                  {/* Marker tick */}
                  {summary.hasData && (
                    <div
                      className="absolute top-0 bottom-0 w-1 -translate-x-1/2"
                      style={{ left: `${todayMarkerPct}%`, background: 'var(--ink)' }}
                    />
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs font-medium mt-1" style={{ color: 'var(--mut)' }}>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: '#e11d48' }} />
                  Period ({summary.averagePeriodDays}d)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: '#d97706' }} />
                  Fertile & Ovulation ({formatShortDate(summary.fertileStartDate)} – {formatShortDate(summary.fertileEndDate)})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full inline-block border" style={{ background: 'var(--card)', borderColor: 'var(--line)' }} />
                  Follicular / Luteal rest
                </span>
              </div>
            </div>

            {/* Gentle Partner Tip */}
            <div
              className="mt-5 p-4 rounded-[18px] border flex items-start gap-3"
              style={{ background: 'var(--card)', borderColor: 'var(--line)' }}
            >
              <Sparkles className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--acc)' }} />
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                  {roleView === 'partner' ? 'How Yousef can support today' : 'Partner care cue shown to Yousef'}
                </p>
                <p className="text-sm font-medium mt-0.5 leading-relaxed">{summary.partnerTip}</p>
              </div>
            </div>
          </section>

          {/* Sharing with Partner + Daily Symptoms */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Sharing with Partner ("My Moment" + Partner Note) */}
            <section className="surface-card p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-extrabold tracking-tight">Sharing with partner</h3>
                  <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--mut)' }}>
                    {period.currentMomentBy} shared “{period.currentMoment}” · {formatScratchpadTimestamp(period.currentMomentUpdatedAt)}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                  My moment
                </p>
                <div className="flex flex-wrap gap-2">
                  {PERIOD_MOMENT_OPTIONS.map((moment) => {
                    const active = period.currentMoment === moment;
                    return (
                      <button
                        key={moment}
                        type="button"
                        onClick={() => handleSelectMoment(moment)}
                        aria-pressed={active}
                        className="px-3.5 py-2 rounded-[14px] text-xs font-bold border transition-colors min-h-[38px]"
                        style={{
                          background: active ? 'var(--soft)' : 'transparent',
                          borderColor: active ? 'var(--acc)' : 'var(--line)',
                          color: active ? 'var(--acc)' : 'var(--ink)',
                        }}
                      >
                        {active && <Check className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />}
                        {moment}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                  Today’s overall comfort
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'low', label: 'Extra tender' },
                      { id: 'neutral', label: 'Steady' },
                      { id: 'high', label: 'Feeling good' },
                    ] as const
                  ).map((item) => {
                    const active = period.comfortLevel === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSetComfort(item.id)}
                        aria-pressed={active}
                        className="py-2.5 px-3 rounded-[14px] text-xs font-bold border transition-colors min-h-[42px]"
                        style={{
                          background: active ? 'var(--soft)' : 'transparent',
                          borderColor: active ? 'var(--acc)' : 'var(--line)',
                          color: active ? 'var(--acc)' : 'var(--ink)',
                        }}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <form onSubmit={handleSavePartnerNote} className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--line)' }}>
                <label htmlFor="period-partner-note" className="block text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                  Care note for each other
                </label>
                <textarea
                  id="period-partner-note"
                  rows={2}
                  value={partnerNoteDraft}
                  onChange={(e) => setPartnerNoteDraft(e.target.value)}
                  placeholder="Leave a gentle comfort message or reminder..."
                  className="w-full px-3.5 py-2.5 rounded-[14px] border text-sm resize-none"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs" style={{ color: 'var(--mut)' }}>
                    Updated {formatScratchpadTimestamp(period.partnerSupportUpdatedAt)}
                  </span>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-[12px] text-xs font-bold min-h-[36px]"
                    style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                  >
                    Save care note
                  </button>
                </div>
              </form>
            </section>

            {/* Today's Flow & Symptoms */}
            <section className="surface-card p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-extrabold tracking-tight">Today’s symptoms & flow</h3>
                  <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--mut)' }}>
                    {formatShortDate(todayIso)} · visible to both partners in real time
                  </p>
                </div>
              </div>

              {roleView === 'partner' ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-[18px] border space-y-2" style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}>
                    <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                      Syasya’s log for {formatShortDate(todayIso)}
                    </p>
                    <p className="text-sm font-bold">
                      Flow: <span className="capitalize">{todayLog?.flow ?? (period.loggedPeriodDates.includes(todayIso) ? 'medium' : 'none')}</span>
                    </p>
                    <p className="text-sm" style={{ color: 'var(--mut)' }}>
                      Symptoms:{' '}
                      {todayLog?.symptoms && todayLog.symptoms.length > 0
                        ? todayLog.symptoms.join(' · ')
                        : 'No symptoms logged yet today.'}
                    </p>
                    {todayLog?.note && <p className="text-sm italic pt-1">“{todayLog.note}”</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setRoleView('tracker')}
                    className="text-xs font-bold underline underline-offset-4"
                    style={{ color: 'var(--acc)' }}
                  >
                    Switch to Tracker View to log or edit entries
                  </button>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                      Flow intensity
                    </p>
                    <div className="grid grid-cols-5 gap-1.5">
                      {FLOW_OPTIONS.map((opt) => {
                        const currentFlow: FlowIntensity =
                          todayLog?.flow ?? (period.loggedPeriodDates.includes(todayIso) ? 'medium' : 'none');
                        const active = currentFlow === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSetDayFlow(todayIso, opt.id)}
                            aria-pressed={active}
                            className="py-2 px-1 rounded-[12px] text-xs font-bold border transition-colors min-h-[40px]"
                            style={{
                              background: active ? 'var(--soft)' : 'transparent',
                              borderColor: active ? 'var(--acc)' : 'var(--line)',
                              color: active ? 'var(--acc)' : 'var(--ink)',
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                      Symptoms
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {PERIOD_SYMPTOM_OPTIONS.map((sym) => {
                        const active = (todayLog?.symptoms ?? []).includes(sym);
                        return (
                          <button
                            key={sym}
                            type="button"
                            onClick={() => handleToggleSymptom(todayIso, sym)}
                            aria-pressed={active}
                            className="px-3 py-1.5 rounded-[12px] text-xs font-bold border transition-colors min-h-[36px]"
                            style={{
                              background: active ? 'var(--soft)' : 'transparent',
                              borderColor: active ? 'var(--acc)' : 'var(--line)',
                              color: active ? 'var(--acc)' : 'var(--ink)',
                            }}
                          >
                            {sym}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="today-cycle-note" className="block text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                      Daily note
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="today-cycle-note"
                        type="text"
                        value={todayNoteDraft}
                        onChange={(e) => setTodayNoteDraft(e.target.value)}
                        placeholder="How does your body feel today?"
                        className="flex-1 min-w-0 px-3.5 py-2.5 rounded-[14px] border text-sm"
                        style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveDayNote(todayIso, todayNoteDraft)}
                        className="px-4 py-2 rounded-[14px] text-xs font-bold min-h-[42px] shrink-0"
                        style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                      >
                        Save
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ============================ CALENDAR TAB ============================ */}
      {subTab === 'calendar' && (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-5">
          <section className="surface-card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (calMonth === 0) {
                      setCalMonth(11);
                      setCalYear((y) => y - 1);
                    } else {
                      setCalMonth((m) => m - 1);
                    }
                  }}
                  aria-label="Previous month"
                  className="p-2 rounded-[12px] border min-h-[40px] min-w-[40px] flex items-center justify-center"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <h3 className="text-lg font-extrabold tracking-tight min-w-[160px] text-center">{monthLabel}</h3>
                <button
                  type="button"
                  onClick={() => {
                    if (calMonth === 11) {
                      setCalMonth(0);
                      setCalYear((y) => y + 1);
                    } else {
                      setCalMonth((m) => m + 1);
                    }
                  }}
                  aria-label="Next month"
                  className="p-2 rounded-[12px] border min-h-[40px] min-w-[40px] flex items-center justify-center"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const d = new Date();
                  setCalYear(d.getFullYear());
                  setCalMonth(d.getMonth());
                  setSelectedDate(todayIso);
                }}
                className="px-3.5 py-2 rounded-[12px] text-xs font-bold border min-h-[38px]"
                style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                Jump to Today
              </button>
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium mb-4" style={{ color: 'var(--mut)' }}>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm inline-block" style={{ background: '#e11d48' }} />
                Logged Period
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm inline-block border-2 border-dashed" style={{ borderColor: '#e11d48' }} />
                Predicted Period
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm inline-block" style={{ background: 'rgba(217, 119, 6, 0.28)' }} />
                Fertile Window
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: '#d97706' }} />
                Ovulation
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5 mb-1.5">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="text-center text-xs font-bold py-1" style={{ color: 'var(--mut)' }}>
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {monthCells.map((cell) => {
                const info = annotateCycleCalendarDay(period, summary, cell.isoDate);
                const isSelected = cell.isoDate === selectedDate;

                let cellBg = 'var(--wall)';
                let cellText = 'var(--ink)';
                let borderStyle = '1px solid var(--line)';

                if (info.isLoggedPeriod) {
                  cellBg = '#e11d48';
                  cellText = '#ffffff';
                  borderStyle = '1px solid #be123c';
                } else if (info.isPredictedPeriod) {
                  cellBg = 'rgba(225, 29, 72, 0.14)';
                  borderStyle = '1.5px dashed #e11d48';
                } else if (info.isFertile) {
                  cellBg = 'rgba(217, 119, 6, 0.18)';
                  borderStyle = '1px solid rgba(217, 119, 6, 0.45)';
                }

                if (isSelected) {
                  borderStyle = '2px solid var(--acc)';
                }

                return (
                  <button
                    key={cell.isoDate}
                    type="button"
                    onClick={() => setSelectedDate(cell.isoDate)}
                    aria-label={`${cell.isoDate}${info.isLoggedPeriod ? ', logged period day' : info.isPredictedPeriod ? ', predicted period' : info.isOvulation ? ', ovulation day' : info.isFertile ? ', fertile window' : ''}`}
                    aria-pressed={isSelected}
                    className="relative flex flex-col justify-between p-1.5 sm:p-2 rounded-[14px] min-h-[54px] sm:min-h-[64px] text-left transition-transform active:scale-[0.98]"
                    style={{
                      background: cellBg,
                      color: cellText,
                      border: borderStyle,
                      opacity: cell.inCurrentMonth ? 1 : 0.42,
                    }}
                  >
                    <div className="flex items-start justify-between gap-1 w-full">
                      <span className={`text-sm font-extrabold tabular-nums leading-none ${cell.isToday ? 'underline decoration-2 underline-offset-2' : ''}`}>
                        {cell.day}
                      </span>
                      {info.cycleDayNumber !== null && (
                        <span
                          className="text-[10px] font-bold tabular-nums leading-none"
                          style={{ opacity: info.isLoggedPeriod ? 0.9 : 0.6 }}
                        >
                          D{info.cycleDayNumber}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 mt-auto">
                      {info.isOvulation && (
                        <span
                          className="w-2 h-2 rounded-full inline-block"
                          style={{ background: info.isLoggedPeriod ? '#ffffff' : '#d97706' }}
                          title="Ovulation day"
                        />
                      )}
                      {info.hasSymptomsOrNote && (
                        <span
                          className="w-1.5 h-1.5 rounded-full inline-block"
                          style={{ background: info.isLoggedPeriod ? '#fde68a' : 'var(--acc)' }}
                          title="Has logged symptoms or note"
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Selected Day Inspector */}
          <section className="surface-card p-5 sm:p-6 space-y-4 h-fit">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.08em]" style={{ color: 'var(--mut)' }}>
                Selected Day
              </p>
              <h3 className="text-xl font-extrabold tracking-tight mt-0.5">{formatShortDate(selectedDate)}</h3>
              <p className="text-xs font-semibold mt-0.5 tabular-nums" style={{ color: 'var(--mut)' }}>
                {selectedDayInfo.cycleDayNumber ? `Cycle Day ${selectedDayInfo.cycleDayNumber}` : 'No cycle baseline yet'}
                {selectedDayInfo.isLoggedPeriod
                  ? ' · Period logged'
                  : selectedDayInfo.isPredictedPeriod
                    ? ' · Predicted period'
                    : selectedDayInfo.isOvulation
                      ? ' · Estimated ovulation'
                      : selectedDayInfo.isFertile
                        ? ' · Fertile window'
                        : ''}
              </p>
            </div>

            {roleView === 'tracker' ? (
              <>
                <button
                  type="button"
                  onClick={() => handleToggleDatePeriod(selectedDate)}
                  className="w-full py-3 px-4 rounded-[16px] text-sm font-extrabold flex items-center justify-center gap-2 min-h-[44px]"
                  style={{
                    background: selectedDayInfo.isLoggedPeriod ? 'var(--soft)' : 'var(--acc)',
                    color: selectedDayInfo.isLoggedPeriod ? 'var(--acc)' : 'var(--acc-ink)',
                  }}
                >
                  <Droplets className="w-4 h-4" />
                  <span>{selectedDayInfo.isLoggedPeriod ? 'Remove Period Day' : 'Mark as Period Day'}</span>
                </button>

                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                    Symptoms on {formatShortDate(selectedDate)}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {PERIOD_SYMPTOM_OPTIONS.slice(0, 8).map((sym) => {
                      const active = (selectedLog?.symptoms ?? []).includes(sym);
                      return (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => handleToggleSymptom(selectedDate, sym)}
                          aria-pressed={active}
                          className="px-2.5 py-1.5 rounded-[10px] text-xs font-bold border min-h-[34px]"
                          style={{
                            background: active ? 'var(--soft)' : 'transparent',
                            borderColor: active ? 'var(--acc)' : 'var(--line)',
                            color: active ? 'var(--acc)' : 'var(--ink)',
                          }}
                        >
                          {sym}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="calendar-day-note" className="block text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                    Day note
                  </label>
                  <textarea
                    id="calendar-day-note"
                    rows={3}
                    value={calNoteDraft}
                    onChange={(e) => setCalNoteDraft(e.target.value)}
                    placeholder="Add cramps, mood, or care note..."
                    className="w-full px-3 py-2 rounded-[14px] border text-sm resize-none"
                    style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveDayNote(selectedDate, calNoteDraft)}
                    className="w-full py-2.5 rounded-[14px] text-xs font-bold min-h-[40px]"
                    style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                  >
                    Save Day Note
                  </button>
                </div>
              </>
            ) : (
              <div className="p-4 rounded-[18px] border space-y-2.5" style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}>
                {selectedLog && (selectedLog.symptoms.length > 0 || selectedLog.note || selectedLog.flow !== 'none') ? (
                  <>
                    <p className="text-sm font-bold capitalize">Flow: {selectedLog.flow}</p>
                    {selectedLog.symptoms.length > 0 && (
                      <p className="text-xs font-medium" style={{ color: 'var(--mut)' }}>
                        Symptoms: {selectedLog.symptoms.join(' · ')}
                      </p>
                    )}
                    {selectedLog.note && <p className="text-sm italic">“{selectedLog.note}”</p>}
                  </>
                ) : (
                  <p className="text-sm" style={{ color: 'var(--mut)' }}>
                    Syasya hasn’t logged extra symptoms or notes for {formatShortDate(selectedDate)} yet.
                  </p>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ============================ SELF CARE TAB ============================ */}
      {subTab === 'selfcare' && (
        <div className="space-y-5">
          <section className="surface-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold tracking-tight">Calming Soundscapes</h3>
                <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--mut)' }}>
                  Play soft background audio while resting or winding down together
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                {activeSound === 'off' ? (
                  <VolumeX className="w-4 h-4" style={{ color: 'var(--mut)' }} />
                ) : (
                  <Volume2 className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                )}
                <label htmlFor="selfcare-sound-volume" className="sr-only">
                  Soundscape volume
                </label>
                <input
                  id="selfcare-sound-volume"
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={soundVol}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    setSoundVol(v);
                    ambientAudio.setVolume(v);
                  }}
                  className="w-24 accent-[var(--acc)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {SOUNDSCAPES.map((s) => {
                const playing = activeSound === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleToggleSoundscape(s.id)}
                    aria-pressed={playing}
                    className="p-4 rounded-[20px] border text-left transition-colors space-y-1.5 min-h-[88px]"
                    style={{
                      background: playing ? 'var(--soft)' : 'var(--wall)',
                      borderColor: playing ? 'var(--acc)' : 'var(--line)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold" style={{ color: playing ? 'var(--acc)' : 'var(--ink)' }}>
                        {s.title}
                      </span>
                      <span
                        className="text-xs font-bold"
                        style={{ color: playing ? 'var(--acc)' : 'var(--mut)' }}
                      >
                        {playing ? 'Playing · Stop' : 'Play'}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--mut)' }}>
                      {s.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {SELF_CARE_ROUTINES.map((routine) => (
              <article key={routine.title} className="surface-card p-5 space-y-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--acc)' }}>
                    {routine.duration}
                  </p>
                  <h3 className="text-base font-extrabold tracking-tight mt-0.5">{routine.title}</h3>
                </div>
                <ol className="space-y-2 text-sm list-decimal list-inside" style={{ color: 'var(--mut)' }}>
                  {routine.steps.map((step) => (
                    <li key={step} className="leading-relaxed">
                      <span style={{ color: 'var(--ink)' }}>{step}</span>
                    </li>
                  ))}
                </ol>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* ============================ ANALYSIS TAB ============================ */}
      {subTab === 'analysis' && (
        <div className="space-y-5">
          {/* Averages & Settings */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="surface-card p-5">
              <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                Average Period
              </p>
              <p className="text-3xl font-extrabold tabular-nums mt-1" style={{ color: 'var(--acc)' }}>
                {summary.averagePeriodDays} days
              </p>
              <p className="text-xs mt-1" style={{ color: 'var(--mut)' }}>
                Typical bleeding window
              </p>
            </div>
            <div className="surface-card p-5">
              <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                Average Cycle
              </p>
              <p className="text-3xl font-extrabold tabular-nums mt-1" style={{ color: 'var(--ink)' }}>
                {summary.averageCycleDays} days
              </p>
              <p className="text-xs mt-1" style={{ color: 'var(--mut)' }}>
                Start-to-start cadence
              </p>
            </div>
            <div className="surface-card p-5">
              <p className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                Cycles Recorded
              </p>
              <p className="text-3xl font-extrabold tabular-nums mt-1" style={{ color: 'var(--ok)' }}>
                {summary.history.length}
              </p>
              <p className="text-xs mt-1" style={{ color: 'var(--mut)' }}>
                {summary.lastPeriodStart ? `Latest started ${formatShortDate(summary.lastPeriodStart)}` : 'None logged yet'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Cycle History */}
            <section className="surface-card p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                <h3 className="text-base font-extrabold tracking-tight">Cycle History</h3>
              </div>
              {summary.history.length === 0 ? (
                <p className="text-sm" style={{ color: 'var(--mut)' }}>
                  Log period dates on the Calendar or Today tab to build cycle history.
                </p>
              ) : (
                <div className="space-y-3">
                  {summary.history.slice(0, 6).map((span) => {
                    const totalLen = span.cycleLength ?? summary.averageCycleDays;
                    const pWidth = Math.max(10, Math.min(45, Math.round((span.periodDays / Math.max(20, totalLen)) * 100)));
                    return (
                      <div key={span.startDate} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                          <span>
                            {formatShortDate(span.startDate)} – {formatShortDate(span.endDate)}
                          </span>
                          <span style={{ color: 'var(--mut)' }}>
                            {span.periodDays}d period · {span.cycleLength ? `${span.cycleLength}d cycle` : 'Current cycle'}
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full overflow-hidden border" style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}>
                          <div className="h-full rounded-full" style={{ width: `${pWidth}%`, background: '#e11d48' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Prediction Settings */}
              <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--line)' }}>
                <h4 className="text-xs font-bold uppercase tracking-[0.07em]" style={{ color: 'var(--mut)' }}>
                  Prediction Settings
                </h4>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold">Default cycle length</span>
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCycleSetting('cycleLengthDays', -1)}
                      aria-label="Decrease cycle length"
                      className="w-9 h-9 rounded-[10px] border font-bold"
                      style={{ borderColor: 'var(--line)' }}
                    >
                      −
                    </button>
                    <span className="text-sm font-extrabold tabular-nums w-14 text-center">{period.cycleLengthDays}d</span>
                    <button
                      type="button"
                      onClick={() => handleCycleSetting('cycleLengthDays', 1)}
                      aria-label="Increase cycle length"
                      className="w-9 h-9 rounded-[10px] border font-bold"
                      style={{ borderColor: 'var(--line)' }}
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold">Default period length</span>
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCycleSetting('periodLengthDays', -1)}
                      aria-label="Decrease period length"
                      className="w-9 h-9 rounded-[10px] border font-bold"
                      style={{ borderColor: 'var(--line)' }}
                    >
                      −
                    </button>
                    <span className="text-sm font-extrabold tabular-nums w-14 text-center">{period.periodLengthDays}d</span>
                    <button
                      type="button"
                      onClick={() => handleCycleSetting('periodLengthDays', 1)}
                      aria-label="Increase period length"
                      className="w-9 h-9 rounded-[10px] border font-bold"
                      style={{ borderColor: 'var(--line)' }}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Weight & Temperature Logs */}
            <section className="surface-card p-5 sm:p-6 space-y-5">
              <h3 className="text-base font-extrabold tracking-tight">Body Vitals (Weight & Temperature)</h3>
              {vitalError && (
                <p role="alert" className="text-xs font-bold" style={{ color: 'var(--danger)' }}>
                  {vitalError}
                </p>
              )}

              {/* Weight */}
              <div className="space-y-2.5">
                <form onSubmit={handleAddWeight} className="flex items-end gap-2">
                  <div className="flex-1 min-w-0">
                    <label htmlFor="period-weight-input" className="flex items-center gap-1.5 text-xs font-bold mb-1" style={{ color: 'var(--mut)' }}>
                      <Weight className="w-3.5 h-3.5" /> Weight (kg)
                    </label>
                    <input
                      id="period-weight-input"
                      type="number"
                      step="0.1"
                      min="25"
                      max="250"
                      value={weightInput}
                      onChange={(e) => setWeightInput(e.target.value)}
                      placeholder="e.g. 54.5"
                      className="w-full px-3.5 py-2.5 rounded-[14px] border text-sm tabular-nums"
                      style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[14px] text-xs font-bold min-h-[42px]"
                    style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Log kg</span>
                  </button>
                </form>

                {period.weightLogs.length > 0 && (
                  <ul className="space-y-1.5">
                    {period.weightLogs.slice(0, 4).map((entry) => (
                      <li
                        key={entry.id}
                        className="flex items-center justify-between px-3 py-2 rounded-[12px] border text-xs tabular-nums"
                        style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                      >
                        <span className="font-bold">{entry.value} kg</span>
                        <div className="flex items-center gap-2">
                          <span style={{ color: 'var(--mut)' }}>{formatShortDate(entry.date)}</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateHealth(
                                (prev) => ({
                                  ...prev,
                                  period: {
                                    ...prev.period,
                                    weightLogs: prev.period.weightLogs.filter((w) => w.id !== entry.id),
                                  },
                                }),
                                {
                                  hub: 'period',
                                  headline: `${activePartner === 'Syasya' ? '🍓' : '🌵'} ${activePartner} removed a weight entry`,
                                  detail: `${entry.value} kg (${formatShortDate(entry.date)})`,
                                }
                              )
                            }
                            aria-label={`Delete weight log ${entry.value} kg`}
                            className="p-1 rounded hover:opacity-75"
                            style={{ color: 'var(--mut)' }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Temperature */}
              <div className="space-y-2.5 pt-3 border-t" style={{ borderColor: 'var(--line)' }}>
                <form onSubmit={handleAddTemp} className="flex items-end gap-2">
                  <div className="flex-1 min-w-0">
                    <label htmlFor="period-temp-input" className="flex items-center gap-1.5 text-xs font-bold mb-1" style={{ color: 'var(--mut)' }}>
                      <Thermometer className="w-3.5 h-3.5" /> Basal Temperature (°C)
                    </label>
                    <input
                      id="period-temp-input"
                      type="number"
                      step="0.1"
                      min="34"
                      max="42"
                      value={tempInput}
                      onChange={(e) => setTempInput(e.target.value)}
                      placeholder="e.g. 36.8"
                      className="w-full px-3.5 py-2.5 rounded-[14px] border text-sm tabular-nums"
                      style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[14px] text-xs font-bold min-h-[42px]"
                    style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Log °C</span>
                  </button>
                </form>

                {period.temperatureLogs.length > 0 && (
                  <ul className="space-y-1.5">
                    {period.temperatureLogs.slice(0, 4).map((entry) => (
                      <li
                        key={entry.id}
                        className="flex items-center justify-between px-3 py-2 rounded-[12px] border text-xs tabular-nums"
                        style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                      >
                        <span className="font-bold">{entry.value} °C</span>
                        <div className="flex items-center gap-2">
                          <span style={{ color: 'var(--mut)' }}>{formatShortDate(entry.date)}</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateHealth(
                                (prev) => ({
                                  ...prev,
                                  period: {
                                    ...prev.period,
                                    temperatureLogs: prev.period.temperatureLogs.filter((t) => t.id !== entry.id),
                                  },
                                }),
                                {
                                  hub: 'period',
                                  headline: `${activePartner === 'Syasya' ? '🍓' : '🌵'} ${activePartner} removed a temperature entry`,
                                  detail: `${entry.value} °C (${formatShortDate(entry.date)})`,
                                }
                              )
                            }
                            aria-label={`Delete temperature log ${entry.value} °C`}
                            className="p-1 rounded hover:opacity-75"
                            style={{ color: 'var(--mut)' }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
