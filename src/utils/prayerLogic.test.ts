import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendPrayerReminder,
  bearingToCardinal,
  buildHijriMonthGrid,
  calculateDailyPrayerTimes,
  calculateDistanceToKaabaKm,
  calculateQiblaBearing,
  computeNextPrayerState,
  countCompletedPrayersForDate,
  createDefaultNotificationMap,
  createEmptyPrayersState,
  formatCountdownHms,
  formatMinutesClock,
  getRealTimeHijriDate,
  getUpcomingIslamicEvents,
  minutesToSolarDialDegrees,
  togglePrayerCompletion,
} from './prayerLogic.ts';

test('calculateDailyPrayerTimes computes valid ordered times including Qiyam for Cairo', () => {
  const times = calculateDailyPrayerTimes({
    year: 2026,
    month: 11,
    day: 28,
    lat: 30.0444,
    lon: 31.2357,
    utcOffsetHours: 2,
    method: 'EGYPT',
    asrMethod: 'shafi',
  });
  assert.ok(times.fajr < times.sunrise, 'Fajr before Sunrise');
  assert.ok(times.sunrise < times.dhuhr, 'Sunrise before Dhuhr');
  assert.ok(times.dhuhr < times.asr, 'Dhuhr before Asr');
  assert.ok(times.asr < times.maghrib, 'Asr before Maghrib');
  assert.ok(times.maghrib < times.isha, 'Maghrib before Isha');
  assert.ok(times.qiyam >= 0 && times.qiyam < times.fajr, 'Qiyam occurs in last third of night before Fajr');
});

test('calculateDailyPrayerTimes applies per-prayer custom minute offsets', () => {
  const base = calculateDailyPrayerTimes({
    year: 2026,
    month: 11,
    day: 28,
    lat: 21.4225,
    lon: 39.8262,
    utcOffsetHours: 3,
    method: 'MAKKAH',
  });
  const shifted = calculateDailyPrayerTimes({
    year: 2026,
    month: 11,
    day: 28,
    lat: 21.4225,
    lon: 39.8262,
    utcOffsetHours: 3,
    method: 'MAKKAH',
    offsets: { dhuhr: -10, isha: 5 },
  });
  assert.equal(shifted.dhuhr, (base.dhuhr - 10 + 1440) % 1440);
  assert.equal(shifted.isha, (base.isha + 5) % 1440);
});

test('Qibla bearing, cardinal direction, and Kaaba distance are geographically accurate', () => {
  const klBearing = calculateQiblaBearing(3.139, 101.6869);
  assert.ok(klBearing >= 288 && klBearing <= 296, `Expected KL Qibla ~292°, got ${klBearing}`);
  assert.equal(bearingToCardinal(klBearing), 'WNW');

  const klDist = calculateDistanceToKaabaKm(3.139, 101.6869);
  assert.ok(klDist >= 6900 && klDist <= 7100, `Expected KL distance ~6975 km, got ${klDist}`);

  const nyBearing = calculateQiblaBearing(40.7128, -74.006);
  assert.ok(nyBearing >= 54 && nyBearing <= 62, `Expected NY Qibla ~58°, got ${nyBearing}`);
  assert.equal(bearingToCardinal(nyBearing), 'ENE');
});

test('computeNextPrayerState tracks previous event, next prayer, countdown, and solar dial degrees', () => {
  const times = {
    fajr: 300, // 05:00
    sunrise: 380, // 06:20
    dhuhr: 735, // 12:15
    asr: 930, // 15:30
    maghrib: 1080, // 18:00
    isha: 1170, // 19:30
    qiyam: 120, // 02:00
  };
  const midMorning = computeNextPrayerState(times, 500); // 08:20
  assert.equal(midMorning.previousEvent, 'sunrise');
  assert.equal(midMorning.nextPrayer, 'dhuhr');
  assert.equal(midMorning.secondsUntilNext, (735 - 500) * 60);
  assert.equal(formatCountdownHms(midMorning.secondsUntilNext), '3:55:00');
  assert.equal(formatMinutesClock(735, false), '12:15 PM');
  assert.equal(minutesToSolarDialDegrees(720), 0); // Noon at top
  assert.equal(minutesToSolarDialDegrees(0), 180); // Midnight at bottom
});

test('Real-time Hijri calendar, month grid, and upcoming events work deterministically', () => {
  const sampleDate = new Date(2026, 10, 28);
  const hijri = getRealTimeHijriDate(sampleDate, 'en-US');
  assert.ok(hijri.year >= 1447 && hijri.year <= 1449);
  assert.ok(hijri.month >= 1 && hijri.month <= 12);
  assert.ok(hijri.day >= 1 && hijri.day <= 30);

  const grid = buildHijriMonthGrid(2026, 10, sampleDate, 'en-US');
  assert.equal(grid.length, 42);
  assert.equal(grid.filter((c) => c.isToday).length, 1);

  const upcoming = getUpcomingIslamicEvents(sampleDate, 'en-US', 5);
  assert.equal(upcoming.length, 5);
  assert.ok(upcoming[0].daysUntil >= 1);
  assert.ok(upcoming[0].daysUntil <= upcoming[1].daysUntil);
});

test('Prayer check-ins, reminders, and notification rule defaults behave cleanly', () => {
  const empty = createEmptyPrayersState();
  const r1 = togglePrayerCompletion(empty, 'Syasya', '2026-11-28', 'fajr', 1000);
  assert.equal(r1.completedNow, true);
  assert.equal(countCompletedPrayersForDate(r1.next, 'Syasya', '2026-11-28'), 1);

  const r2 = appendPrayerReminder(
    r1.next,
    { prayerId: 'asr', fromSlot: 'Yousef', fromName: 'Yousef', message: 'Time for Asr!' },
    2000
  );
  assert.equal(r2.next.reminders.length, 1);
  assert.equal(r2.next.reminders[0].prayerId, 'asr');

  const notifDefaults = createDefaultNotificationMap();
  assert.equal(notifDefaults.fajr.enabled, true);
  assert.equal(notifDefaults.sunrise.enabled, false);
  assert.equal(notifDefaults.dhuhr.weekdays.length, 7);
});
