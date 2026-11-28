import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Compass, MapPin, Moon, Sun, Sunrise, Sunset } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSpace } from '../context/SpaceContext';
import { useLanguage } from '../context/LanguageContext';
import {
  calculateDailyPrayerTimes,
  computeNextPrayerState,
  formatCountdownHms,
  formatMinutesClock,
  getRealTimeHijriDate,
  type PrayerSlotId,
  type PrayerWidgetStyleId,
} from '../utils/prayerLogic';
import {
  extractOffsetsMap,
  loadLocalPrayerPrefs,
  subscribeLocalPrayerPrefs,
  type LocalPrayerPrefs,
} from '../utils/prayerPrefsStorage';

interface PrayerWidgetPreviewProps {
  styleId: Exclude<PrayerWidgetStyleId, 'none'>;
  prefs: LocalPrayerPrefs;
  now: Date;
  onClick?: () => void;
}

export function PrayerWidgetCard({ styleId, prefs, now, onClick }: PrayerWidgetPreviewProps) {
  const { meta, t } = useLanguage();

  const times = useMemo(
    () =>
      calculateDailyPrayerTimes({
        year: now.getFullYear(),
        month: now.getMonth() + 1,
        day: now.getDate(),
        lat: prefs.location.lat,
        lon: prefs.location.lon,
        utcOffsetHours: prefs.location.utcOffsetHours,
        method: prefs.location.method,
        asrMethod: prefs.location.asrMethod,
        offsets: extractOffsetsMap(prefs.notifications),
      }),
    [now.getFullYear(), now.getMonth(), now.getDate(), prefs.location, prefs.notifications]
  );

  const nowMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const nextState = useMemo(() => computeNextPrayerState(times, nowMin), [times, nowMin]);
  const hijri = useMemo(() => getRealTimeHijriDate(now, meta.localeTag), [now.toDateString(), meta.localeTag]);
  const isFriday = now.getDay() === 5;

  const slotLabel = (id: PrayerSlotId) => {
    if (id === 'dhuhr' && isFriday) return t('prayers.jumuah');
    return t(`prayers.${id}` as Parameters<typeof t>[0]);
  };

  const slotIcon = (id: PrayerSlotId) => {
    if (id === 'fajr' || id === 'isha' || id === 'qiyam') return <Moon className="w-4 h-4 text-emerald-400" />;
    if (id === 'sunrise') return <Sunrise className="w-4 h-4 text-amber-400" />;
    if (id === 'maghrib') return <Sunset className="w-4 h-4 text-rose-400" />;
    return <Sun className="w-4 h-4 text-teal-400" />;
  };

  const formattedClock = now.toLocaleTimeString(meta.localeTag, {
    hour: 'numeric',
    minute: '2-digit',
  });
  const formattedGregorian = now.toLocaleDateString(meta.localeTag, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const interactiveClass = onClick
    ? 'cursor-pointer transition-transform hover:scale-[1.01] text-start w-full'
    : 'text-start w-full';

  if (styleId === 'compact') {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${interactiveClass} rounded-[22px] p-4 bg-[#171d1c]/95 text-white border border-emerald-500/25 shadow-lg`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-base font-extrabold">{slotLabel(nextState.nextPrayer)}</p>
            <p className="text-[11px] text-white/65 mt-0.5">{hijri.formatted}</p>
          </div>
          {slotIcon(nextState.nextPrayer)}
        </div>
        <div className="flex items-baseline justify-between gap-2 mt-4">
          <span className="text-2xl font-extrabold tabular-nums">
            {formatMinutesClock(nextState.nextPrayerTime, prefs.use24h)}
          </span>
          <span className="text-xs font-bold text-emerald-300 tabular-nums">
            -{formatCountdownHms(nextState.secondsUntilNext)}
          </span>
        </div>
      </button>
    );
  }

  if (styleId === 'progress') {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${interactiveClass} rounded-[22px] p-4 bg-[#171d1c]/95 text-white border border-emerald-500/25 shadow-lg`}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
          <div>
            <div className="flex items-center gap-2">
              {slotIcon(nextState.nextPrayer)}
              <span className="text-xs font-semibold text-white/75">{hijri.formatted}</span>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold tabular-nums mt-2 text-emerald-300">
              {formatCountdownHms(nextState.secondsUntilNext)}
            </p>
          </div>
          <div className="space-y-2">
            <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all"
                style={{ width: `${nextState.progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/70">{slotLabel(nextState.previousEvent)}</span>
              <span className="font-bold tabular-nums">
                {formatMinutesClock(nextState.previousEventTime, prefs.use24h)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-emerald-300 font-bold">{slotLabel(nextState.nextPrayer)}</span>
              <span className="font-extrabold tabular-nums text-emerald-300">
                {formatMinutesClock(nextState.nextPrayerTime, prefs.use24h)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-white/55 pt-1 border-t border-white/10">
              <span className="inline-flex items-center gap-1 truncate">
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate">{prefs.location.label}</span>
              </span>
              <span className="truncate">{formattedGregorian}</span>
            </div>
          </div>
        </div>
      </button>
    );
  }

  if (styleId === 'ring') {
    const r = 56;
    const circ = 2 * Math.PI * r;
    const dash = circ - (nextState.progressPercent / 100) * circ;
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${interactiveClass} rounded-[22px] p-4 bg-[#171d1c]/95 text-white border border-emerald-500/25 shadow-lg flex items-center justify-center gap-5`}
      >
        <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
          <svg className="w-32 h-32 -rotate-90" viewBox="0 0 128 128">
            <circle cx="64" cy="64" r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="7" />
            <circle
              cx="64"
              cy="64"
              r={r}
              fill="none"
              stroke="#10b981"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={dash}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
            {slotIcon(nextState.nextPrayer)}
            <span className="text-xs font-extrabold mt-1">{slotLabel(nextState.nextPrayer)}</span>
            <span className="text-[11px] text-emerald-300 font-bold tabular-nums">
              {formatCountdownHms(nextState.secondsUntilNext)}
            </span>
          </div>
        </div>
        <div className="space-y-1.5 text-xs min-w-0">
          <p className="text-[11px] font-bold text-emerald-300">{hijri.formatted}</p>
          <p className="font-semibold text-white/80">
            {slotLabel(nextState.previousEvent)} ·{' '}
            <span className="tabular-nums">{formatMinutesClock(nextState.previousEventTime, prefs.use24h)}</span>
          </p>
          <p className="font-extrabold text-white">
            {slotLabel(nextState.nextPrayer)} ·{' '}
            <span className="tabular-nums text-emerald-300">
              {formatMinutesClock(nextState.nextPrayerTime, prefs.use24h)}
            </span>
          </p>
          <p className="text-[11px] text-white/55 truncate">{prefs.location.label}</p>
        </div>
      </button>
    );
  }

  if (styleId === 'list') {
    const rows: PrayerSlotId[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha', 'qiyam'];
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${interactiveClass} rounded-[22px] p-4 bg-[#171d1c]/95 text-white border border-emerald-500/25 shadow-lg space-y-2.5`}
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
          <div>
            <p className="text-xl font-extrabold tabular-nums text-emerald-300">{formattedClock}</p>
            <p className="text-[11px] text-white/65">{hijri.formatted}</p>
          </div>
          <Compass className="w-5 h-5 text-emerald-400" />
        </div>
        <div className="space-y-1">
          {rows.map((id) => {
            const isNext = nextState.nextPrayer === id;
            return (
              <div
                key={id}
                className={`flex items-center justify-between text-xs py-1 px-2 rounded-lg ${
                  isNext ? 'bg-emerald-500/20 text-emerald-200 font-extrabold' : 'text-white/80'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${isNext ? 'bg-emerald-400' : 'bg-white/30'}`}
                  />
                  <span>{slotLabel(id)}</span>
                </span>
                <span className="tabular-nums font-bold">{formatMinutesClock(times[id], prefs.use24h)}</span>
              </div>
            );
          })}
        </div>
      </button>
    );
  }

  // 'strip' — 6-column horizontal strip matching bottom of Screenshot 2
  const stripSlots: PrayerSlotId[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${interactiveClass} rounded-[22px] p-3 bg-[#171d1c]/95 text-white border border-emerald-500/25 shadow-lg`}
    >
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
        {stripSlots.map((id) => {
          const isNext = nextState.nextPrayer === id;
          return (
            <div
              key={id}
              className={`rounded-2xl py-2.5 px-2 flex flex-col items-center justify-center gap-1.5 text-center ${
                isNext ? 'bg-emerald-600 text-white shadow-md' : 'bg-white/5 text-white/80'
              }`}
            >
              <span className="text-[11px] font-bold">{slotLabel(id)}</span>
              {slotIcon(id)}
              <span className="text-[11px] font-extrabold tabular-nums">
                {formatMinutesClock(times[id], prefs.use24h)}
              </span>
            </div>
          );
        })}
      </div>
    </button>
  );
}

/**
 * Renders the user's pinned Prayer Widget on the Home Dashboard ONLY when
 * Muslim Prayers is explicitly opted-in (`prayersEnabled === true`) and widgetStyle !== 'none'.
 */
export function PrayerHomeWidget() {
  const { user } = useAuth();
  const { prayersEnabled, viewerCurrency, setView } = useSpace();
  const { t } = useLanguage();
  const [prefs, setPrefs] = useState<LocalPrayerPrefs>(() =>
    loadLocalPrayerPrefs(user?.uid, viewerCurrency)
  );
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    setPrefs(loadLocalPrayerPrefs(user?.uid, viewerCurrency));
    return subscribeLocalPrayerPrefs(user?.uid, setPrefs);
  }, [user?.uid, viewerCurrency]);

  useEffect(() => {
    if (!prayersEnabled || prefs.widgetStyle === 'none') return;
    const iv = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(iv);
  }, [prayersEnabled, prefs.widgetStyle]);

  if (!prayersEnabled || prefs.widgetStyle === 'none') return null;

  return (
    <section data-testid="home-prayer-widget" className="space-y-2">
      <div className="flex items-center justify-between px-1 text-white [text-shadow:0_1px_10px_rgba(0,0,0,0.4)]">
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider">
          <Bell className="w-3.5 h-3.5 text-emerald-300" />
          <span>{t('prayers.title')}</span>
        </span>
        <button
          type="button"
          onClick={() => setView('prayers')}
          className="text-xs font-bold underline underline-offset-2 hover:text-emerald-200"
        >
          {t('notif.openPrayers')}
        </button>
      </div>
      <PrayerWidgetCard styleId={prefs.widgetStyle} prefs={prefs} now={now} onClick={() => setView('prayers')} />
    </section>
  );
}
