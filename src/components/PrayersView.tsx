import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  LayoutGrid,
  LocateFixed,
  MapPin,
  Moon,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Volume2,
} from 'lucide-react';
import { TopBar } from './TopBar';
import { PrayerWidgetCard } from './PrayerHomeWidget';
import { useAuth } from '../context/AuthContext';
import { useSpace } from '../context/SpaceContext';
import { useLanguage } from '../context/LanguageContext';
import { toIsoDate, formatScratchpadTimestamp } from '../utils/spaceLogic';
import {
  ALL_PRAYER_SLOTS_ORDER,
  bearingToCardinal,
  buildHijriMonthGrid,
  calculateDailyPrayerTimes,
  calculateDistanceToKaabaKm,
  calculateQiblaBearing,
  computeNextPrayerState,
  countCompletedPrayersForDate,
  FIVE_PRAYERS_ORDER,
  formatCountdownHms,
  formatMinutesClock,
  getRealTimeHijriDate,
  getUpcomingIslamicEvents,
  minutesToSolarDialDegrees,
  PRAYER_CITY_PRESETS,
  PRAYER_METHODS,
  type AdhanSoundId,
  type AsrJuristicMethod,
  type FivePrayerId,
  type IslamicOccasionKey,
  type PrayerCalculationMethodId,
  type PrayerNotificationRule,
  type PrayerSlotId,
  type PrayerWidgetStyleId,
} from '../utils/prayerLogic';
import {
  extractOffsetsMap,
  loadLocalPrayerPrefs,
  previewPrayerSound,
  saveLocalPrayerPrefs,
  setCustomAdhanFile,
  type LocalPrayerPrefs,
} from '../utils/prayerPrefsStorage';

type PrayersSubTab = 'times' | 'notifications' | 'qibla' | 'calendar' | 'widgets';

const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

const TASBIH_PHRASES = [
  { id: 'subhanallah', ar: 'سُبْحَانَ اللَّهِ', en: 'SubhanAllah', defaultTarget: 33 },
  { id: 'alhamdulillah', ar: 'الْحَمْدُ لِلَّهِ', en: 'Alhamdulillah', defaultTarget: 33 },
  { id: 'allahuakbar', ar: 'اللَّهُ أَكْبَرُ', en: 'Allahu Akbar', defaultTarget: 34 },
  { id: 'astaghfirullah', ar: 'أَسْتَغْفِرُ اللَّهَ', en: 'Astaghfirullah', defaultTarget: 99 },
] as const;

function polarToCartesian(cx: number, cy: number, r: number, degFromTop: number) {
  const rad = ((degFromTop - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, endDeg);
  let sweep = (endDeg - startDeg + 360) % 360;
  if (sweep === 0) sweep = 359.9;
  const largeArc = sweep > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

export function PrayersView() {
  const { user, accountProfile, updateAccountProfile } = useAuth();
  const {
    state,
    activePartner,
    peerPartner,
    activeDisplayName,
    pairedPartnerName,
    isPaired,
    viewerCurrency,
    partnerPrayersShared,
    togglePrayerCheckIn,
    sendPrayerReminder,
    updateTasbih,
    showToast,
  } = useSpace();
  const { meta, t } = useLanguage();

  const [tab, setTab] = useState<PrayersSubTab>('times');
  const [now, setNow] = useState(() => new Date());
  const [prefs, setPrefs] = useState<LocalPrayerPrefs>(() =>
    loadLocalPrayerPrefs(user?.uid, viewerCurrency)
  );
  const [selectedNotifSlot, setSelectedNotifSlot] = useState<PrayerSlotId>('dhuhr');
  const [reminderPrayer, setReminderPrayer] = useState<FivePrayerId>('fajr');
  const [reminderDraft, setReminderDraft] = useState('');
  const [citySearch, setCitySearch] = useState('');
  const [manualLat, setManualLat] = useState(String(prefs.location.lat));
  const [manualLon, setManualLon] = useState(String(prefs.location.lon));
  const [geoBusy, setGeoBusy] = useState(false);

  // Qibla live compass heading (if device sensor is available)
  const [deviceHeading, setDeviceHeading] = useState<number | null>(null);
  const [compassActive, setCompassActive] = useState(false);

  // Hijri calendar navigation
  const [calYear, setCalYear] = useState(() => now.getFullYear());
  const [calMonth, setCalMonth] = useState(() => now.getMonth());
  const [selectedIso, setSelectedIso] = useState(() => toIsoDate(now));

  const soundUploadRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const loaded = loadLocalPrayerPrefs(user?.uid, viewerCurrency);
    setPrefs(loaded);
    setManualLat(String(loaded.location.lat));
    setManualLon(String(loaded.location.lon));
  }, [user?.uid, viewerCurrency]);

  useEffect(() => {
    const iv = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(iv);
  }, []);

  const updatePrefs = (updater: (prev: LocalPrayerPrefs) => LocalPrayerPrefs) => {
    setPrefs((prev) => {
      const next = updater(prev);
      saveLocalPrayerPrefs(user?.uid, next);
      return next;
    });
  };

  // Device orientation listener when user enables Live Compass
  useEffect(() => {
    if (!compassActive || typeof window === 'undefined') return;
    const onOrientation = (ev: DeviceOrientationEvent) => {
      const webkitHeading = (ev as unknown as { webkitCompassHeading?: number }).webkitCompassHeading;
      if (typeof webkitHeading === 'number' && Number.isFinite(webkitHeading)) {
        setDeviceHeading(Math.round(webkitHeading));
      } else if (typeof ev.alpha === 'number' && Number.isFinite(ev.alpha)) {
        setDeviceHeading(Math.round((360 - ev.alpha) % 360));
      }
    };
    window.addEventListener('deviceorientation', onOrientation);
    return () => window.removeEventListener('deviceorientation', onOrientation);
  }, [compassActive]);

  const todayIso = toIsoDate(now);
  const isFriday = now.getDay() === 5;
  const todayDow = now.getDay();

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

  const nowMinWithSec = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const nextState = useMemo(() => computeNextPrayerState(times, nowMinWithSec), [times, nowMinWithSec]);
  const todayHijri = useMemo(
    () => getRealTimeHijriDate(now, meta.localeTag),
    [todayIso, meta.localeTag]
  );

  const qiblaBearing = useMemo(
    () => calculateQiblaBearing(prefs.location.lat, prefs.location.lon),
    [prefs.location.lat, prefs.location.lon]
  );
  const kaabaDistanceKm = useMemo(
    () => calculateDistanceToKaabaKm(prefs.location.lat, prefs.location.lon),
    [prefs.location.lat, prefs.location.lon]
  );
  const qiblaCardinal = bearingToCardinal(qiblaBearing);

  const calendarCells = useMemo(
    () => buildHijriMonthGrid(calYear, calMonth, now, meta.localeTag),
    [calYear, calMonth, todayIso, meta.localeTag]
  );
  const upcomingEvents = useMemo(
    () => getUpcomingIslamicEvents(now, meta.localeTag, 5),
    [todayIso, meta.localeTag]
  );
  const selectedCell = useMemo(
    () => calendarCells.find((c) => c.isoDate === selectedIso) ?? calendarCells.find((c) => c.isToday) ?? calendarCells[0],
    [calendarCells, selectedIso]
  );

  const slotLabel = (id: PrayerSlotId) => {
    if (id === 'dhuhr' && isFriday) return t('prayers.jumuah');
    return t(`prayers.${id}` as Parameters<typeof t>[0]);
  };

  const occasionLabel = (key: IslamicOccasionKey | null) => {
    if (!key) return null;
    return t(`prayers.occasion.${key}` as Parameters<typeof t>[0]);
  };

  const myCompletedMap = state.prayers?.bySlot?.[activePartner]?.[todayIso]?.completed ?? {};
  const partnerCompletedMap = partnerPrayersShared
    ? state.prayers?.bySlot?.[peerPartner]?.[todayIso]?.completed ?? {}
    : {};
  const myCompletedCount = countCompletedPrayersForDate(state.prayers, activePartner, todayIso);
  const reminders = state.prayers?.reminders ?? [];

  const tasbihState = state.prayers?.tasbihBySlot?.[activePartner] ?? {
    phraseId: 'subhanallah',
    count: 0,
    target: 33,
  };
  const currentPhrase =
    TASBIH_PHRASES.find((p) => p.id === tasbihState.phraseId) ?? TASBIH_PHRASES[0];

  const handleUseDeviceLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('Location services are unavailable in this browser');
      return;
    }
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 10000) / 10000;
        const lon = Math.round(pos.coords.longitude * 10000) / 10000;
        const utcOffsetHours = Math.round((-new Date().getTimezoneOffset() / 60) * 2) / 2;
        updatePrefs((p) => ({
          ...p,
          location: {
            ...p.location,
            cityId: 'gps',
            label: 'Current Location',
            country: `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`,
            lat,
            lon,
            utcOffsetHours,
            autoTimezone: true,
            tzLabel: `Local Time (GMT ${utcOffsetHours >= 0 ? '+' : ''}${utcOffsetHours}:00)`,
          },
        }));
        setManualLat(String(lat));
        setManualLon(String(lon));
        setGeoBusy(false);
        showToast('Updated prayer times for your GPS location');
      },
      () => {
        setGeoBusy(false);
        showToast('Could not read GPS location — pick a city or enter coordinates');
      },
      { timeout: 8000 }
    );
  };

  const handleApplyManualCoords = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(manualLat);
    const lon = Number(manualLon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -85 || lat > 85 || lon < -180 || lon > 180) {
      showToast('Enter valid latitude (-85..85) and longitude (-180..180)');
      return;
    }
    const tzOffset = prefs.location.autoTimezone
      ? Math.round((-new Date().getTimezoneOffset() / 60) * 2) / 2
      : Math.round(lon / 15);
    updatePrefs((p) => ({
      ...p,
      location: {
        ...p.location,
        cityId: 'manual',
        label: 'Custom Coordinates',
        country: `${lat.toFixed(3)}°, ${lon.toFixed(3)}°`,
        lat,
        lon,
        utcOffsetHours: tzOffset,
        tzLabel: `GMT ${tzOffset >= 0 ? '+' : ''}${tzOffset}:00`,
      },
    }));
    showToast('Coordinates updated');
  };

  const handleSendReminder = (prayerId: FivePrayerId, customMsg?: string) => {
    const label = slotLabel(prayerId);
    sendPrayerReminder(prayerId, label, customMsg);
    showToast(t('prayers.reminderSentToast', { name: isPaired ? pairedPartnerName : activeDisplayName }));
  };

  const handleCustomSoundImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const name = setCustomAdhanFile(file);
    updateNotifRule(selectedNotifSlot, { adhanSound: 'custom', customSoundName: name });
    previewPrayerSound('custom');
    showToast(`Imported sound: ${name}`);
    e.target.value = '';
  };

  const updateNotifRule = (slot: PrayerSlotId, patch: Partial<PrayerNotificationRule>) => {
    updatePrefs((p) => ({
      ...p,
      notifications: {
        ...p.notifications,
        [slot]: {
          ...p.notifications[slot],
          ...patch,
        },
      },
    }));
  };

  const activeRule = prefs.notifications[selectedNotifSlot];

  // Solar dial angles (12 noon top = 0°, 18 right = 90°, 0 midnight bottom = 180°, 6 left = 270°)
  const nowDialDeg = minutesToSolarDialDegrees(nowMinWithSec);
  const sunriseDeg = minutesToSolarDialDegrees(times.sunrise);
  const maghribDeg = minutesToSolarDialDegrees(times.maghrib);
  const dialMarkers: Array<{ id: PrayerSlotId; deg: number }> = [
    { id: 'fajr', deg: minutesToSolarDialDegrees(times.fajr) },
    { id: 'sunrise', deg: sunriseDeg },
    { id: 'dhuhr', deg: minutesToSolarDialDegrees(times.dhuhr) },
    { id: 'asr', deg: minutesToSolarDialDegrees(times.asr) },
    { id: 'maghrib', deg: maghribDeg },
    { id: 'isha', deg: minutesToSolarDialDegrees(times.isha) },
    { id: 'qiyam', deg: minutesToSolarDialDegrees(times.qiyam) },
  ];

  const filteredCities = useMemo(() => {
    const q = citySearch.trim().toLowerCase();
    if (!q) return PRAYER_CITY_PRESETS;
    return PRAYER_CITY_PRESETS.filter(
      (c) => c.name.toLowerCase().includes(q) || c.country.toLowerCase().includes(q)
    );
  }, [citySearch]);

  const subTabs: Array<{ id: PrayersSubTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'times', label: t('prayers.tabTimes'), icon: Clock },
    { id: 'notifications', label: t('prayers.tabNotifications'), icon: Bell },
    { id: 'qibla', label: t('prayers.tabQibla'), icon: Compass },
    { id: 'calendar', label: t('prayers.tabCalendar'), icon: CalendarIcon },
    { id: 'widgets', label: t('prayers.tabWidgets'), icon: LayoutGrid },
  ];

  const formattedGregorianToday = now.toLocaleDateString(meta.localeTag, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const calMonthTitle = new Date(calYear, calMonth, 1).toLocaleDateString(meta.localeTag, {
    month: 'long',
    year: 'numeric',
  });

  const compassDialRotation = deviceHeading !== null ? -deviceHeading : 0;
  const qiblaRelativeAngle = deviceHeading !== null ? (qiblaBearing - deviceHeading + 360) % 360 : qiblaBearing;

  return (
    <div data-testid="prayers-view" className="space-y-5">
      <TopBar subtitle={t('prayers.title')} />

      {/* Emerald 5-Tab Bar inspired directly by the Prayer Times / Qibla & Salah app */}
      <div
        className="surface-card p-2 flex items-center justify-between gap-1.5 overflow-x-auto"
        role="tablist"
        aria-label={t('prayers.title')}
      >
        <div className="flex items-center gap-1.5">
          {subTabs.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`prayers-tab-${id}`}
                onClick={() => setTab(id)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold whitespace-nowrap transition-all"
                style={{
                  background: active ? '#116955' : 'transparent',
                  color: active ? '#ffffff' : 'var(--ink)',
                }}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setTab('qibla')}
          className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border shrink-0"
          style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
        >
          <MapPin className="w-3.5 h-3.5 text-emerald-600" />
          <span>
            {prefs.location.label} · {PRAYER_METHODS[prefs.location.method].name.split(' ')[0]}
          </span>
        </button>
      </div>

      {/* =====================================================================
          TAB 1: 24-HOUR SOLAR PRAYER DIAL + CHECK-INS + PARTNER REMINDERS
         ===================================================================== */}
      {tab === 'times' && (
        <div className="grid grid-cols-1 xl:grid-cols-[430px_1fr] gap-5 items-start">
          {/* Left: 24-Hour Solar Dial Card (Screenshot 3) */}
          <section className="surface-card overflow-hidden">
            <div className="p-6 flex flex-col items-center">
              {/* 24-Hour Circular Prayer Clock SVG */}
              <div className="relative w-[300px] h-[300px] sm:w-[330px] sm:h-[330px] select-none">
                <svg viewBox="-20 -16 360 352" className="w-full h-full drop-shadow-sm">
                  {/* Outer plate */}
                  <circle cx="160" cy="160" r="154" fill="var(--wall)" stroke="var(--line)" strokeWidth="1.5" />

                  {/* Night ring (full circle background) */}
                  <circle cx="160" cy="160" r="98" fill="none" stroke="rgba(100,116,139,0.28)" strokeWidth="22" />

                  {/* Daytime arc (Sunrise -> Maghrib in soft emerald-teal) */}
                  <path
                    d={describeArc(160, 160, 98, sunriseDeg, maghribDeg)}
                    fill="none"
                    stroke="rgba(17, 105, 85, 0.34)"
                    strokeWidth="22"
                  />

                  {/* Tick marks around 24 hours */}
                  {Array.from({ length: 48 }).map((_, idx) => {
                    const deg = idx * 7.5;
                    const isMajor = idx % 2 === 0;
                    const p1 = polarToCartesian(160, 160, isMajor ? 87 : 91, deg);
                    const p2 = polarToCartesian(160, 160, 97, deg);
                    return (
                      <line
                        key={idx}
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        stroke="currentColor"
                        strokeOpacity={isMajor ? 0.38 : 0.18}
                        strokeWidth={isMajor ? 1.4 : 1}
                      />
                    );
                  })}

                  {/* Cardinal 24h numbers (12 top, 6 right, 0 bottom, 6 left) */}
                  <text x="160" y="83" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="currentColor" opacity="0.65">
                    12
                  </text>
                  <text x="235" y="164" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="currentColor" opacity="0.65">
                    6
                  </text>
                  <text x="160" y="242" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="currentColor" opacity="0.65">
                    0
                  </text>
                  <text x="85" y="164" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="currentColor" opacity="0.65">
                    6
                  </text>

                  {/* Prayer dots & labels positioned cleanly outside the ring */}
                  {dialMarkers.map((m) => {
                    const dot = polarToCartesian(160, 160, 114, m.deg);
                    const lbl = polarToCartesian(160, 160, 126, m.deg);
                    const isNext = nextState.nextPrayer === m.id;
                    const anchor = lbl.x < 130 ? 'end' : lbl.x > 190 ? 'start' : 'middle';
                    const dy = lbl.y < 60 ? -3 : lbl.y > 260 ? 8 : 3;
                    return (
                      <g key={m.id}>
                        <circle
                          cx={dot.x}
                          cy={dot.y}
                          r={isNext ? 4.8 : 3.2}
                          fill={isNext ? '#10b981' : '#116955'}
                          stroke={isNext ? '#ffffff' : 'none'}
                          strokeWidth={isNext ? 1.5 : 0}
                        />
                        <text
                          x={lbl.x}
                          y={lbl.y + dy}
                          textAnchor={anchor}
                          fontSize="9.5"
                          fontWeight={isNext ? '800' : '700'}
                          fill={isNext ? '#0d9488' : 'currentColor'}
                          opacity={isNext ? 1 : 0.82}
                        >
                          {slotLabel(m.id)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Live clock hand */}
                  {(() => {
                    const tip = polarToCartesian(160, 160, 92, nowDialDeg);
                    const tail = polarToCartesian(160, 160, 16, (nowDialDeg + 180) % 360);
                    return (
                      <g>
                        <line
                          x1={tail.x}
                          y1={tail.y}
                          x2={tip.x}
                          y2={tip.y}
                          stroke="#116955"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                        />
                        <circle cx="160" cy="160" r="4.5" fill="#116955" />
                      </g>
                    );
                  })()}
                </svg>
              </div>

              {/* Gregorian + Real-Time Hijri Date */}
              <div className="text-center mt-2 space-y-1">
                <p className="text-xs font-semibold" style={{ color: 'var(--mut)' }}>
                  {formattedGregorianToday}
                </p>
                <p data-testid="hijri-date-readout" className="text-lg font-extrabold tracking-tight">
                  {todayHijri.formatted}
                </p>
                {todayHijri.occasionKey && (
                  <p className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{occasionLabel(todayHijri.occasionKey)}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Deep Emerald Bottom Countdown Sheet (matching Screenshot 3) */}
            <div className="bg-[#116955] text-white px-6 py-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-white/70">{t('prayers.previousEvent')}</p>
                  <p className="text-base font-extrabold">{slotLabel(nextState.previousEvent)}</p>
                </div>
                <span className="text-lg font-extrabold tabular-nums">
                  {formatMinutesClock(nextState.previousEventTime, prefs.use24h)}
                </span>
              </div>

              <div className="py-1 text-center border-y border-white/15">
                <span
                  data-testid="prayer-countdown"
                  className="text-3xl font-extrabold tracking-wide tabular-nums"
                >
                  {formatCountdownHms(nextState.secondsUntilNext)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-emerald-200">{t('prayers.nextPrayer')}</p>
                  <p className="text-base font-extrabold">{slotLabel(nextState.nextPrayer)}</p>
                </div>
                <span className="text-lg font-extrabold tabular-nums text-emerald-200">
                  {formatMinutesClock(nextState.nextPrayerTime, prefs.use24h)}
                </span>
              </div>
            </div>
          </section>

          {/* Right Column: Today's 5 Prayers Check-ins + Partner Reminders */}
          <div className="space-y-5">
            <section className="surface-card p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold">{t('prayers.tabTimes')}</h2>
                  <p className="text-xs font-semibold" style={{ color: 'var(--mut)' }}>
                    {t('prayers.completedToday', { count: myCompletedCount })}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs font-bold" style={{ color: 'var(--mut)' }}>
                  <span>{prefs.location.label}</span>
                  <span>·</span>
                  <span>{qiblaBearing}° {qiblaCardinal}</span>
                </div>
              </div>

              <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                {ALL_PRAYER_SLOTS_ORDER.map((slotId) => {
                  const isMainFive = (FIVE_PRAYERS_ORDER as readonly string[]).includes(slotId);
                  const isNext = nextState.nextPrayer === slotId;
                  const myDone = isMainFive ? Boolean(myCompletedMap[slotId as FivePrayerId]) : false;
                  const partnerDone = isMainFive ? Boolean(partnerCompletedMap[slotId as FivePrayerId]) : false;

                  return (
                    <div
                      key={slotId}
                      data-testid={`prayer-row-${slotId}`}
                      className="py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{
                            background: isNext ? '#10b981' : myDone ? '#116955' : 'var(--line)',
                          }}
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm sm:text-base font-extrabold">{slotLabel(slotId)}</span>
                            {isNext && (
                              <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                                · {t('prayers.nextPrayer')}
                              </span>
                            )}
                          </div>
                          {isMainFive && isPaired && partnerPrayersShared && (
                            <p className="text-[11px] font-semibold" style={{ color: 'var(--mut)' }}>
                              {partnerDone
                                ? t('prayers.partnerPrayed', { name: pairedPartnerName })
                                : t('prayers.partnerPending', { name: pairedPartnerName })}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-sm sm:text-base font-extrabold tabular-nums me-1">
                          {formatMinutesClock(times[slotId], prefs.use24h)}
                        </span>

                        {isMainFive && (
                          <>
                            <button
                              type="button"
                              data-testid={`prayer-checkin-${slotId}`}
                              onClick={() => togglePrayerCheckIn(todayIso, slotId as FivePrayerId)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors"
                              style={{
                                background: myDone ? '#116955' : 'var(--wall)',
                                borderColor: myDone ? '#116955' : 'var(--line)',
                                color: myDone ? '#ffffff' : 'var(--ink)',
                              }}
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{myDone ? t('prayers.prayed') : t('prayers.markPrayed')}</span>
                            </button>

                            <button
                              type="button"
                              data-testid={`prayer-remind-${slotId}`}
                              onClick={() => handleSendReminder(slotId as FivePrayerId)}
                              title={t('prayers.remindPartner', { name: isPaired ? pairedPartnerName : 'Partner' })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border hover:bg-[var(--soft)] transition-colors"
                              style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
                            >
                              <BellRing className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span className="hidden sm:inline">
                                {t('prayers.remindPartner', { name: isPaired ? pairedPartnerName : 'Partner' })}
                              </span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Partner Prayer Reminder Composer & Synced Feed */}
            <section className="surface-card p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{t('prayers.remindersFeed')}</span>
                </h2>
                <span className="text-xs font-semibold" style={{ color: 'var(--mut)' }}>
                  {reminders.length}
                </span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendReminder(reminderPrayer, reminderDraft);
                  setReminderDraft('');
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <select
                  value={reminderPrayer}
                  onChange={(e) => setReminderPrayer(e.target.value as FivePrayerId)}
                  aria-label="Prayer to remind"
                  className="px-3.5 py-2.5 rounded-2xl text-xs font-bold border"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                >
                  {FIVE_PRAYERS_ORDER.map((id) => (
                    <option key={id} value={id}>
                      {slotLabel(id)}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  data-testid="prayer-reminder-input"
                  value={reminderDraft}
                  onChange={(e) => setReminderDraft(e.target.value)}
                  placeholder={t('prayers.remindPlaceholder', {
                    name: isPaired ? pairedPartnerName : 'Partner',
                  })}
                  className="flex-1 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold border outline-none"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
                <button
                  type="submit"
                  data-testid="prayer-reminder-send-btn"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-extrabold text-white shrink-0"
                  style={{ background: '#116955' }}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{t('prayers.sendReminder')}</span>
                </button>
              </form>

              <div className="space-y-2 max-h-64 overflow-y-auto">
                {reminders.length === 0 ? (
                  <p className="text-xs py-3" style={{ color: 'var(--mut)' }}>
                    {t('prayers.noReminders')}
                  </p>
                ) : (
                  reminders.slice(0, 10).map((r) => (
                    <div
                      key={r.id}
                      data-testid="prayer-reminder-item"
                      className="p-3 rounded-2xl border flex items-start justify-between gap-3"
                      style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold">
                          {r.fromName} ·{' '}
                          <span className="text-emerald-600 dark:text-emerald-400">{slotLabel(r.prayerId)}</span>
                        </p>
                        <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--mut)' }}>
                          {r.message}
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold shrink-0" style={{ color: 'var(--mut)' }}>
                        {formatScratchpadTimestamp(r.createdAt)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: PER-PRAYER WEEKDAY NOTIFICATIONS, ADHAN, SNOOZE, DND & OFFSET
          (Matching Screenshots 5 & 6)
         ===================================================================== */}
      {tab === 'notifications' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr] gap-5 items-start">
          {/* Left: Overview List with S M T W T F S weekday schedule */}
          <section className="surface-card p-5 space-y-2.5">
            <h2 className="text-base font-extrabold mb-2">{t('prayers.tabNotifications')}</h2>
            {ALL_PRAYER_SLOTS_ORDER.map((slotId) => {
              const rule = prefs.notifications[slotId];
              const activeToday = rule.enabled && (!rule.customizeWeekdays || rule.weekdays[todayDow]);
              const selected = selectedNotifSlot === slotId;
              return (
                <div
                  key={slotId}
                  onClick={() => setSelectedNotifSlot(slotId)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSelectedNotifSlot(slotId);
                  }}
                  className="p-4 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition-all"
                  style={{
                    background: selected ? 'var(--soft)' : 'var(--wall)',
                    borderColor: selected ? '#116955' : 'var(--line)',
                  }}
                >
                  <div>
                    <p className="text-xs font-bold" style={{ color: 'var(--mut)' }}>
                      {slotLabel(slotId)}
                    </p>
                    <p className="text-xl font-extrabold tabular-nums mt-0.5">
                      {formatMinutesClock(times[slotId], prefs.use24h)}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-end">
                      {!activeToday ? (
                        <p className="text-[11px] font-bold" style={{ color: 'var(--mut)' }}>
                          {t('prayers.offToday')}
                        </p>
                      ) : rule.offsetMinutes !== 0 ? (
                        <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {rule.offsetMinutes > 0 ? `+${rule.offsetMinutes}m` : `${rule.offsetMinutes}m`}
                        </p>
                      ) : null}
                      <div className="flex items-center gap-1 mt-1">
                        {WEEKDAY_LETTERS.map((ltr, idx) => {
                          const on = rule.enabled && (!rule.customizeWeekdays || rule.weekdays[idx]);
                          return (
                            <span
                              key={idx}
                              className="text-[11px] font-extrabold"
                              style={{ color: on ? '#10b981' : 'var(--mut)', opacity: on ? 1 : 0.35 }}
                            >
                              {ltr}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      aria-label={`Toggle ${slotLabel(slotId)} notification`}
                      onClick={(e) => {
                        e.stopPropagation();
                        updateNotifRule(slotId, { enabled: !rule.enabled });
                      }}
                      className="w-9 h-9 rounded-full flex items-center justify-center border"
                      style={{
                        background: rule.enabled ? '#116955' : 'transparent',
                        borderColor: rule.enabled ? '#116955' : 'var(--line)',
                        color: rule.enabled ? '#ffffff' : 'var(--mut)',
                      }}
                    >
                      {rule.enabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </section>

          {/* Right: Detailed Per-Prayer Notification Editor (Screenshot 5) */}
          <section className="surface-card p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--line)' }}>
              <div>
                <h3 className="text-xl font-extrabold">{slotLabel(selectedNotifSlot)}</h3>
                <p className="text-xs font-semibold tabular-nums" style={{ color: 'var(--mut)' }}>
                  {formatMinutesClock(times[selectedNotifSlot], prefs.use24h)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => previewPrayerSound(activeRule.adhanSound)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold text-white"
                style={{ background: '#116955' }}
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{t('prayers.previewSound')}</span>
              </button>
            </div>

            {/* Customize each weekday */}
            <div className="space-y-3">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-sm font-bold">{t('prayers.customizeWeekday')}</span>
                <input
                  type="checkbox"
                  checked={activeRule.customizeWeekdays}
                  onChange={(e) => updateNotifRule(selectedNotifSlot, { customizeWeekdays: e.target.checked })}
                  className="accent-[#116955] w-4 h-4"
                />
              </label>

              <div className="flex items-center justify-between gap-1.5">
                {WEEKDAY_LETTERS.map((ltr, idx) => {
                  const activeDay = activeRule.weekdays[idx];
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        const nextDays = [...activeRule.weekdays] as PrayerNotificationRule['weekdays'];
                        nextDays[idx] = !nextDays[idx];
                        updateNotifRule(selectedNotifSlot, {
                          customizeWeekdays: true,
                          weekdays: nextDays,
                        });
                      }}
                      className="w-10 h-10 rounded-full text-xs font-extrabold border transition-all"
                      style={{
                        background: activeDay ? '#116955' : 'var(--wall)',
                        borderColor: activeDay ? '#116955' : 'var(--line)',
                        color: activeDay ? '#ffffff' : 'var(--ink)',
                      }}
                    >
                      {ltr}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Adhan Sound / Import Custom Audio */}
            <div className="p-4 rounded-2xl border space-y-3" style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}>
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <p className="text-sm font-bold">{t('prayers.notificationSound')}</p>
                  <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {activeRule.adhanSound === 'custom'
                      ? activeRule.customSoundName || 'Custom Sound'
                      : `${t('prayers.adhan')} · ${activeRule.adhanSound}`}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={activeRule.enabled}
                  onChange={(e) => updateNotifRule(selectedNotifSlot, { enabled: e.target.checked })}
                  className="accent-[#116955] w-4 h-4"
                />
              </label>

              <div className="flex flex-wrap gap-2">
                <select
                  value={activeRule.adhanSound}
                  onChange={(e) =>
                    updateNotifRule(selectedNotifSlot, { adhanSound: e.target.value as AdhanSoundId })
                  }
                  aria-label="Adhan sound"
                  className="flex-1 min-w-[160px] px-3 py-2 rounded-xl text-xs font-bold border"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                >
                  <option value="makkah">Makkah Adhan Chime</option>
                  <option value="madinah">Madinah Adhan Chime</option>
                  <option value="mishary">Mishary Alafasy Tone</option>
                  <option value="soft_chime">Soft Chime</option>
                  <option value="silent">Silent Notification</option>
                  <option value="custom">Custom Audio File</option>
                </select>
                <button
                  type="button"
                  onClick={() => soundUploadRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border"
                  style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t('prayers.importSound')}</span>
                </button>
                <input
                  ref={soundUploadRef}
                  type="file"
                  accept="audio/*"
                  hidden
                  onChange={handleCustomSoundImport}
                />
              </div>
            </div>

            {/* Pre-Prayer Reminder, Snooze, Do Not Disturb */}
            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl border flex items-center justify-between gap-3" style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}>
                <div>
                  <p className="text-sm font-bold">{t('prayers.reminderBefore')}</p>
                  <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {t('prayers.minutesBefore', { m: activeRule.reminderMinutesBefore })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={activeRule.reminderMinutesBefore}
                    onChange={(e) =>
                      updateNotifRule(selectedNotifSlot, { reminderMinutesBefore: Number(e.target.value) })
                    }
                    className="px-2.5 py-1.5 rounded-xl text-xs font-bold border"
                    style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  >
                    {[5, 10, 15, 20, 30].map((m) => (
                      <option key={m} value={m}>
                        {m} min
                      </option>
                    ))}
                  </select>
                  <input
                    type="checkbox"
                    checked={activeRule.reminderEnabled}
                    onChange={(e) => updateNotifRule(selectedNotifSlot, { reminderEnabled: e.target.checked })}
                    className="accent-[#116955] w-4 h-4"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-2xl border flex items-center justify-between gap-3" style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}>
                <div>
                  <p className="text-sm font-bold">{t('prayers.snooze')}</p>
                  <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {t('prayers.minutes', { m: activeRule.snoozeMinutes })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={activeRule.snoozeMinutes}
                    onChange={(e) =>
                      updateNotifRule(selectedNotifSlot, { snoozeMinutes: Number(e.target.value) })
                    }
                    className="px-2.5 py-1.5 rounded-xl text-xs font-bold border"
                    style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  >
                    {[5, 10, 15, 30].map((m) => (
                      <option key={m} value={m}>
                        {m} min
                      </option>
                    ))}
                  </select>
                  <input
                    type="checkbox"
                    checked={activeRule.snoozeEnabled}
                    onChange={(e) => updateNotifRule(selectedNotifSlot, { snoozeEnabled: e.target.checked })}
                    className="accent-[#116955] w-4 h-4"
                  />
                </div>
              </div>

              <label className="p-3.5 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer" style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}>
                <div>
                  <p className="text-sm font-bold">{t('prayers.dnd')}</p>
                  <p className="text-xs font-semibold" style={{ color: 'var(--mut)' }}>
                    {activeRule.dndEnabled ? t('common.active') : 'Off'}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={activeRule.dndEnabled}
                  onChange={(e) => updateNotifRule(selectedNotifSlot, { dndEnabled: e.target.checked })}
                  className="accent-[#116955] w-4 h-4"
                />
              </label>

              {/* Adjust Time Offset */}
              <div className="p-4 rounded-2xl border space-y-2.5" style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold">{t('prayers.adjustTime')}</p>
                    <p className="text-xs" style={{ color: 'var(--mut)' }}>
                      {t('prayers.adjustTimeHint')}
                    </p>
                  </div>
                  <span className="text-sm font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {activeRule.offsetMinutes > 0 ? `+${activeRule.offsetMinutes}m` : `${activeRule.offsetMinutes}m`}
                  </span>
                </div>
                <input
                  type="range"
                  min={-30}
                  max={30}
                  step={1}
                  value={activeRule.offsetMinutes}
                  onChange={(e) =>
                    updateNotifRule(selectedNotifSlot, { offsetMinutes: Number(e.target.value) })
                  }
                  className="w-full accent-[#116955]"
                />
              </div>
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          TAB 3: QIBLA COMPASS & LOCATION SETTINGS (Matching Screenshot 1)
         ===================================================================== */}
      {tab === 'qibla' && (
        <div className="grid grid-cols-1 xl:grid-cols-[440px_1fr] gap-5 items-start">
          {/* Qibla Compass Dial */}
          <section className="surface-card overflow-hidden">
            <div className="p-6 flex flex-col items-center space-y-4">
              <div className="relative w-[290px] h-[290px] sm:w-[310px] sm:h-[310px] select-none">
                <svg viewBox="0 0 320 320" className="w-full h-full">
                  <g transform={`rotate(${compassDialRotation} 160 160)`}>
                    <circle cx="160" cy="160" r="144" fill="var(--wall)" stroke="var(--line)" strokeWidth="2" />
                    <circle cx="160" cy="160" r="120" fill="none" stroke="rgba(17,105,85,0.22)" strokeWidth="28" />

                    {/* 360 degree ticks */}
                    {Array.from({ length: 72 }).map((_, idx) => {
                      const deg = idx * 5;
                      const isMajor = deg % 30 === 0;
                      const p1 = polarToCartesian(160, 160, isMajor ? 108 : 114, deg);
                      const p2 = polarToCartesian(160, 160, 122, deg);
                      return (
                        <line
                          key={idx}
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          stroke="currentColor"
                          strokeOpacity={isMajor ? 0.55 : 0.22}
                          strokeWidth={isMajor ? 1.5 : 1}
                        />
                      );
                    })}

                    {/* Degree numbers */}
                    {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
                      const pos = polarToCartesian(160, 160, 133, deg);
                      return (
                        <text
                          key={deg}
                          x={pos.x}
                          y={pos.y + 3.5}
                          textAnchor="middle"
                          fontSize="9.5"
                          fontWeight="700"
                          fill="currentColor"
                          opacity="0.7"
                        >
                          {deg === 0 ? 'N' : deg}
                        </text>
                      );
                    })}
                  </g>

                  {/* Qibla direction triangle pointer */}
                  <g transform={`rotate(${qiblaRelativeAngle} 160 160)`}>
                    <polygon points="160,40 151,60 169,60" fill="#116955" />
                  </g>

                  {/* Center Kaaba medallion */}
                  <circle cx="160" cy="160" r="66" fill="var(--hero)" stroke="var(--line)" strokeWidth="1.5" />
                  <rect x="148" y="148" width="24" height="24" rx="4" fill="#1f2937" stroke="#f59e0b" strokeWidth="1.6" />
                  <line x1="148" y1="156" x2="172" y2="156" stroke="#f59e0b" strokeWidth="1.8" />
                </svg>

                <div className="pointer-events-none absolute inset-x-0 top-[76px] text-center">
                  <span className="text-xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {qiblaBearing}°
                  </span>
                </div>
                <div className="pointer-events-none absolute inset-x-0 bottom-[76px] text-center">
                  <span className="text-sm font-extrabold tabular-nums" style={{ color: 'var(--mut)' }}>
                    {qiblaCardinal}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCompassActive((v) => !v)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold border"
                style={{
                  background: compassActive ? '#116955' : 'var(--wall)',
                  borderColor: compassActive ? '#116955' : 'var(--line)',
                  color: compassActive ? '#ffffff' : 'var(--ink)',
                }}
              >
                <Compass className="w-4 h-4" />
                <span>{compassActive ? t('prayers.liveCompass') : t('prayers.enableCompass')}</span>
              </button>
            </div>

            {/* Deep Emerald Telemetry Bar (Screenshot 1) */}
            <div className="bg-[#116955] text-white px-6 py-5 grid grid-cols-3 gap-3 items-center">
              <div>
                <p className="text-[11px] text-white/70">{t('prayers.distanceToKaaba')}</p>
                <p data-testid="kaaba-distance" className="text-base font-extrabold tabular-nums mt-0.5">
                  {kaabaDistanceKm.toLocaleString()} km
                </p>
              </div>
              <div className="text-center">
                <p className="text-[11px] text-white/70">{t('prayers.sensorAccuracy')}</p>
                <p className="text-sm font-extrabold text-emerald-200 mt-0.5">
                  {deviceHeading !== null ? t('prayers.liveCompass') : t('prayers.manualPreview')}
                </p>
              </div>
              <div className="text-end">
                <p className="text-[11px] text-white/70">{t('prayers.bearing')}</p>
                <p data-testid="qibla-bearing" className="text-base font-extrabold tabular-nums mt-0.5">
                  {qiblaBearing}° {qiblaCardinal}
                </p>
              </div>
            </div>
          </section>

          {/* Location Settings Panel (Screenshot 1 left side) */}
          <section className="surface-card p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold">{t('prayers.locationTitle')}</h2>
                <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                  {prefs.location.label}, {prefs.location.country}
                </p>
                <p className="text-xs tabular-nums" style={{ color: 'var(--mut)' }}>
                  {prefs.location.lat.toFixed(4)}° · {prefs.location.lon.toFixed(4)}° · {prefs.location.tzLabel}
                </p>
              </div>
              <button
                type="button"
                disabled={geoBusy}
                onClick={handleUseDeviceLocation}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold text-white shrink-0 disabled:opacity-60"
                style={{ background: '#116955' }}
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>{geoBusy ? 'Locating…' : t('prayers.deviceLocation')}</span>
              </button>
            </div>

            {/* Search & Pick City */}
            <div className="space-y-2.5">
              <label className="block text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                {t('prayers.searchCity')}
              </label>
              <input
                type="text"
                value={citySearch}
                onChange={(e) => setCitySearch(e.target.value)}
                placeholder="Makkah, Cairo, Kuala Lumpur, Berlin, Paris, Moscow…"
                className="w-full px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold border outline-none"
                style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              />
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                {filteredCities.map((c) => {
                  const active = prefs.location.cityId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        updatePrefs((p) => ({
                          ...p,
                          location: {
                            ...p.location,
                            cityId: c.id,
                            label: c.name,
                            country: c.country,
                            lat: c.lat,
                            lon: c.lon,
                            utcOffsetHours: c.utcOffsetHours,
                            tzLabel: c.tzLabel,
                            method: c.defaultMethod,
                          },
                        }));
                        setManualLat(String(c.lat));
                        setManualLon(String(c.lon));
                        showToast(`${c.name}, ${c.country}`);
                      }}
                      className="p-2.5 rounded-xl border text-start transition-colors"
                      style={{
                        background: active ? '#116955' : 'var(--wall)',
                        borderColor: active ? '#116955' : 'var(--line)',
                        color: active ? '#ffffff' : 'var(--ink)',
                      }}
                    >
                      <p className="text-xs font-extrabold truncate">{c.name}</p>
                      <p className="text-[10px] opacity-75 truncate">{c.country}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Manual Lat / Lon + Auto Timezone */}
            <form onSubmit={handleApplyManualCoords} className="space-y-3 pt-3 border-t" style={{ borderColor: 'var(--line)' }}>
              <label className="block text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                {t('prayers.manualCoords')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="number"
                  step="0.0001"
                  value={manualLat}
                  onChange={(e) => setManualLat(e.target.value)}
                  placeholder="Latitude"
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold border"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
                <input
                  type="number"
                  step="0.0001"
                  value={manualLon}
                  onChange={(e) => setManualLon(e.target.value)}
                  placeholder="Longitude"
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold border"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-extrabold text-white"
                  style={{ background: '#116955' }}
                >
                  {t('common.save')}
                </button>
              </div>
              <label className="flex items-center justify-between gap-2 cursor-pointer text-xs font-bold pt-1">
                <span>{t('prayers.autoTimezone')}</span>
                <input
                  type="checkbox"
                  checked={prefs.location.autoTimezone}
                  onChange={(e) => {
                    const auto = e.target.checked;
                    const browserTz = Math.round((-new Date().getTimezoneOffset() / 60) * 2) / 2;
                    updatePrefs((p) => ({
                      ...p,
                      location: {
                        ...p.location,
                        autoTimezone: auto,
                        utcOffsetHours: auto ? browserTz : p.location.utcOffsetHours,
                      },
                    }));
                  }}
                  className="accent-[#116955] w-4 h-4"
                />
              </label>
            </form>
          </section>
        </div>
      )}

      {/* =====================================================================
          TAB 4: DUAL GREGORIAN + HIJRI CALENDAR & UPCOMING EVENTS (Screenshot 4)
         ===================================================================== */}
      {tab === 'calendar' && (
        <div className="grid grid-cols-1 xl:grid-cols-[1.15fr_0.85fr] gap-5 items-start">
          {/* Dual Month Calendar Grid */}
          <section className="surface-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-extrabold">{calMonthTitle}</h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => {
                    if (calMonth === 0) {
                      setCalYear((y) => y - 1);
                      setCalMonth(11);
                    } else {
                      setCalMonth((m) => m - 1);
                    }
                  }}
                  className="w-9 h-9 rounded-full flex items-center justify-center border hover:bg-[var(--soft)]"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCalYear(now.getFullYear());
                    setCalMonth(now.getMonth());
                    setSelectedIso(todayIso);
                  }}
                  className="px-3 py-1.5 rounded-full text-xs font-extrabold border hover:bg-[var(--soft)]"
                  style={{ borderColor: 'var(--line)' }}
                >
                  Today
                </button>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => {
                    if (calMonth === 11) {
                      setCalYear((y) => y + 1);
                      setCalMonth(0);
                    } else {
                      setCalMonth((m) => m + 1);
                    }
                  }}
                  className="w-9 h-9 rounded-full flex items-center justify-center border hover:bg-[var(--soft)]"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-extrabold" style={{ color: 'var(--mut)' }}>
              {WEEKDAY_LETTERS.map((l, idx) => (
                <div key={idx} className="py-1">
                  {l}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell) => {
                const isSelected = selectedCell?.isoDate === cell.isoDate;
                return (
                  <button
                    key={cell.isoDate}
                    type="button"
                    onClick={() => setSelectedIso(cell.isoDate)}
                    className="rounded-2xl py-2 px-1 flex flex-col items-center justify-center gap-0.5 transition-all border"
                    style={{
                      background: isSelected
                        ? '#116955'
                        : cell.isToday
                          ? 'rgba(17,105,85,0.14)'
                          : 'transparent',
                      borderColor: isSelected
                        ? '#116955'
                        : cell.isToday
                          ? '#116955'
                          : 'transparent',
                      color: isSelected ? '#ffffff' : 'var(--ink)',
                      opacity: cell.inCurrentMonth ? 1 : 0.4,
                    }}
                  >
                    <span className="text-sm font-extrabold tabular-nums">{cell.gregorianDay}</span>
                    <span
                      className="text-[10px] font-bold tabular-nums inline-flex items-center gap-0.5"
                      style={{ color: isSelected ? '#a7f3d0' : '#0f766e' }}
                    >
                      <span>{cell.hijri.day}</span>
                      {cell.hasEventDot && (
                        <span
                          className="w-1.5 h-1.5 rounded-full inline-block"
                          style={{ background: isSelected ? '#6ee7b7' : '#10b981' }}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Emerald Selected Day + Upcoming Islamic Events Panel (Screenshot 4 bottom) */}
          <section className="rounded-[26px] overflow-hidden bg-[#116955] text-white p-6 space-y-5 shadow-xl">
            {selectedCell && (
              <div className="space-y-2">
                <p className="text-lg font-extrabold">
                  {new Date(`${selectedCell.isoDate}T12:00:00`).toLocaleDateString(meta.localeTag, {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </p>
                <p className="text-sm font-semibold text-emerald-200">{selectedCell.hijri.formatted}</p>
                {selectedCell.hijri.occasionKey && (
                  <div className="mt-2 p-3.5 rounded-2xl bg-white/15 border-s-4 border-emerald-300 text-sm font-extrabold">
                    {occasionLabel(selectedCell.hijri.occasionKey)}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-3 pt-2 border-t border-white/15">
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-200">
                {t('prayers.upcomingEvents')}
              </p>
              <div className="space-y-2.5">
                {upcomingEvents.map((ev) => (
                  <div
                    key={`${ev.occasionKey}-${ev.isoDate}`}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-white/10"
                  >
                    <div className="w-14 text-center shrink-0">
                      <p className="text-xl font-extrabold tabular-nums leading-none">{ev.daysUntil}</p>
                      <p className="text-[10px] font-semibold text-emerald-200 mt-1">
                        {t('prayers.daysLabel')}
                      </p>
                    </div>
                    <div className="min-w-0 flex-1 border-s border-white/15 ps-3">
                      <p className="text-sm font-extrabold truncate">{occasionLabel(ev.occasionKey)}</p>
                      <p className="text-xs text-white/75 truncate">
                        {ev.gregorianDate.toLocaleDateString(meta.localeTag, {
                          weekday: 'long',
                          month: 'long',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          TAB 5: CUSTOMIZABLE WIDGETS, CALCULATION METHOD & TASBIH (Screenshot 2)
         ===================================================================== */}
      {tab === 'widgets' && (
        <div className="grid grid-cols-1 xl:grid-cols-[1.2fr_0.8fr] gap-5 items-start">
          {/* Widget Style Picker */}
          <section className="surface-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold">{t('prayers.widgetsTitle')}</h2>
                <p className="text-xs" style={{ color: 'var(--mut)' }}>
                  {t('prayers.widgetsHint')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => updatePrefs((p) => ({ ...p, widgetStyle: 'none' }))}
                className="px-3 py-1.5 rounded-full text-xs font-bold border"
                style={{
                  background: prefs.widgetStyle === 'none' ? '#116955' : 'transparent',
                  borderColor: prefs.widgetStyle === 'none' ? '#116955' : 'var(--line)',
                  color: prefs.widgetStyle === 'none' ? '#ffffff' : 'var(--mut)',
                }}
              >
                {t('prayers.widgetNone')}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(
                [
                  { id: 'compact', label: t('prayers.widgetCompact') },
                  { id: 'progress', label: t('prayers.widgetProgress') },
                  { id: 'ring', label: t('prayers.widgetRing') },
                  { id: 'list', label: t('prayers.widgetList') },
                  { id: 'strip', label: t('prayers.widgetStrip') },
                ] as Array<{ id: Exclude<PrayerWidgetStyleId, 'none'>; label: string }>
              ).map((w) => {
                const selected = prefs.widgetStyle === w.id;
                return (
                  <div
                    key={w.id}
                    className={`space-y-2 p-2.5 rounded-[26px] border-2 transition-all ${
                      w.id === 'strip' ? 'md:col-span-2' : ''
                    }`}
                    style={{
                      borderColor: selected ? '#10b981' : 'transparent',
                      background: selected ? 'rgba(16, 185, 129, 0.08)' : 'transparent',
                    }}
                  >
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-extrabold">{w.label}</span>
                      {selected && (
                        <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                          ✓ {t('common.active')}
                        </span>
                      )}
                    </div>
                    <PrayerWidgetCard
                      styleId={w.id}
                      prefs={prefs}
                      now={now}
                      onClick={() => {
                        updatePrefs((p) => ({ ...p, widgetStyle: w.id }));
                        showToast(`Home widget: ${w.label}`);
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right Column: Calculation Settings + Tasbih Counter */}
          <div className="space-y-5">
            <section className="surface-card p-5 sm:p-6 space-y-4">
              <h3 className="text-base font-extrabold flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>{t('prayers.calcMethod')}</span>
              </h3>

              <div className="space-y-3">
                <select
                  value={prefs.location.method}
                  onChange={(e) =>
                    updatePrefs((p) => ({
                      ...p,
                      location: { ...p.location, method: e.target.value as PrayerCalculationMethodId },
                    }))
                  }
                  aria-label={t('prayers.calcMethod')}
                  className="w-full px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold border"
                  style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                >
                  {(Object.keys(PRAYER_METHODS) as PrayerCalculationMethodId[]).map((mKey) => (
                    <option key={mKey} value={mKey}>
                      {PRAYER_METHODS[mKey].name}
                    </option>
                  ))}
                </select>

                <div>
                  <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--mut)' }}>
                    {t('prayers.asrSchool')}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['shafi', 'hanafi'] as AsrJuristicMethod[]).map((asrM) => (
                      <button
                        key={asrM}
                        type="button"
                        onClick={() =>
                          updatePrefs((p) => ({
                            ...p,
                            location: { ...p.location, asrMethod: asrM },
                          }))
                        }
                        className="py-2 rounded-xl text-xs font-extrabold border"
                        style={{
                          background: prefs.location.asrMethod === asrM ? '#116955' : 'var(--wall)',
                          borderColor: prefs.location.asrMethod === asrM ? '#116955' : 'var(--line)',
                          color: prefs.location.asrMethod === asrM ? '#ffffff' : 'var(--ink)',
                        }}
                      >
                        {asrM === 'shafi' ? 'Shafi’i / Standard' : 'Hanafi'}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between gap-2 text-xs font-bold pt-2 border-t cursor-pointer" style={{ borderColor: 'var(--line)' }}>
                  <span>24-hour clock format</span>
                  <input
                    type="checkbox"
                    checked={prefs.use24h}
                    onChange={(e) => updatePrefs((p) => ({ ...p, use24h: e.target.checked }))}
                    className="accent-[#116955] w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs font-bold cursor-pointer">
                  <span>{t('settings.prayersShare')}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(accountProfile?.preferences?.sharePrayersWithPartner)}
                    onChange={(e) =>
                      void updateAccountProfile({
                        preferences: {
                          prayersEnabled: true,
                          sharePrayersWithPartner: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#116955] w-4 h-4"
                  />
                </label>
              </div>
            </section>

            {/* Calm Tasbih / Dhikr Counter */}
            <section className="surface-card p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold flex items-center gap-2">
                  <Moon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{t('prayers.tasbihTitle')}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => updateTasbih(currentPhrase.id, 0, currentPhrase.defaultTarget)}
                  className="inline-flex items-center gap-1 text-xs font-bold"
                  style={{ color: 'var(--mut)' }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t('prayers.tasbihReset')}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {TASBIH_PHRASES.map((p) => {
                  const selected = p.id === currentPhrase.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => updateTasbih(p.id, 0, p.defaultTarget)}
                      className="px-2.5 py-2 rounded-xl text-xs font-bold border text-center"
                      style={{
                        background: selected ? '#116955' : 'var(--wall)',
                        borderColor: selected ? '#116955' : 'var(--line)',
                        color: selected ? '#ffffff' : 'var(--ink)',
                      }}
                    >
                      {p.en}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="tasbih-tap-btn"
                onClick={() => {
                  const nextCount = tasbihState.count + 1;
                  updateTasbih(currentPhrase.id, nextCount, tasbihState.target || currentPhrase.defaultTarget);
                }}
                className="w-full py-6 rounded-[24px] bg-[#116955] hover:bg-[#0d5746] active:scale-[0.98] transition-all text-white flex flex-col items-center justify-center gap-1 shadow-lg"
              >
                <span className="text-2xl font-bold">{currentPhrase.ar}</span>
                <span className="text-xs text-emerald-200 font-semibold">{currentPhrase.en}</span>
                <span className="text-4xl font-extrabold tabular-nums mt-2">
                  {tasbihState.count}{' '}
                  <span className="text-base text-emerald-200 font-bold">
                    / {tasbihState.target || currentPhrase.defaultTarget}
                  </span>
                </span>
              </button>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
