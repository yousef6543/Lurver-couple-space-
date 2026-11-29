import { useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSpace } from '../context/SpaceContext';
import { toIsoDate } from '../utils/spaceLogic';
import {
  calculateDailyPrayerTimes,
  type FivePrayerId,
} from '../utils/prayerLogic';
import { extractOffsetsMap, loadLocalPrayerPrefs } from '../utils/prayerPrefsStorage';

const FIRED_STORAGE_KEY = 'ss-partner-reminders-fired-v1';

function loadFiredSet(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(FIRED_STORAGE_KEY) || '[]');
    if (Array.isArray(raw)) return new Set(raw.slice(-120).map(String));
  } catch {
    // Ignore
  }
  return new Set();
}

function saveFiredSet(set: Set<string>) {
  try {
    localStorage.setItem(FIRED_STORAGE_KEY, JSON.stringify(Array.from(set).slice(-120)));
  } catch {
    // Ignore
  }
}

function parseTimeToMinutes(raw: string): number | null {
  const m = String(raw || '').trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!m) return null;
  let hh = Number(m[1]);
  const mm = Number(m[2]);
  const ap = m[3]?.toUpperCase();
  if (ap === 'PM' && hh < 12) hh += 12;
  if (ap === 'AM' && hh === 12) hh = 0;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

/**
 * Checks once every 60 seconds for upcoming Prayers (when opted-in),
 * shared Calendar events, and incomplete Tasks due within 15 minutes,
 * firing a gentle browser Notification (if permitted) + in-app toast.
 */
export function usePartnerReminders() {
  const { user } = useAuth();
  const { state, prayersEnabled, browserNotifPermission, showToast } = useSpace();
  const firedRef = useRef<Set<string>>(loadFiredSet());

  useEffect(() => {
    const checkReminders = () => {
      const now = new Date();
      const todayIso = toIsoDate(now);
      const nowMins = now.getHours() * 60 + now.getMinutes();

      const fire = (key: string, title: string, body: string) => {
        if (firedRef.current.has(key)) return;
        firedRef.current.add(key);
        saveFiredSet(firedRef.current);
        showToast(`${title}: ${body}`);
        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          browserNotifPermission === 'granted'
        ) {
          try {
            new Notification(title, {
              body,
              icon: '/pwa-192x192.png',
              tag: key,
            });
          } catch {
            // Ignore notification API errors
          }
        }
      };

      // 1. Upcoming shared calendar events today (within 15 min)
      for (const ev of state.events) {
        if (ev.date !== todayIso || !ev.time) continue;
        const mins = parseTimeToMinutes(ev.time);
        if (mins === null) continue;
        const diff = mins - nowMins;
        if (diff >= 0 && diff <= 15) {
          fire(
            `ev:${ev.id}:${todayIso}`,
            'Upcoming Shared Event',
            `${ev.title} at ${ev.time}${diff > 0 ? ` (in ${diff} min)` : ' (now)'}`
          );
        }
      }

      // 2. Incomplete tasks with due time today (within 15 min)
      for (const task of state.tasks) {
        if (task.done || !task.dueTime) continue;
        const mins = parseTimeToMinutes(task.dueTime);
        if (mins === null) continue;
        const diff = mins - nowMins;
        if (diff >= 0 && diff <= 15) {
          fire(
            `task:${task.id}:${todayIso}`,
            'Shared Task Reminder',
            `${task.title} due at ${task.dueTime}`
          );
        }
      }

      // 3. Opt-in Muslim Prayers (within 10 min)
      if (prayersEnabled) {
        try {
          const prefs = loadLocalPrayerPrefs(user?.uid);
          const daily = calculateDailyPrayerTimes({
            year: now.getFullYear(),
            month: now.getMonth() + 1,
            day: now.getDate(),
            lat: prefs.location.lat,
            lon: prefs.location.lon,
            utcOffsetHours: prefs.location.utcOffsetHours,
            method: prefs.location.method,
            asrMethod: prefs.location.asrMethod,
            offsets: extractOffsetsMap(prefs.notifications),
          });
          const prayers: Array<[FivePrayerId, string, number]> = [
            ['fajr', 'Fajr', daily.fajr],
            ['dhuhr', 'Dhuhr', daily.dhuhr],
            ['asr', 'Asr', daily.asr],
            ['maghrib', 'Maghrib', daily.maghrib],
            ['isha', 'Isha', daily.isha],
          ];
          for (const [id, label, prayerMins] of prayers) {
            const diffMin = prayerMins - nowMins;
            if (diffMin >= 0 && diffMin <= 10) {
              fire(
                `prayer:${id}:${todayIso}`,
                `${label} Prayer Reminder`,
                diffMin === 0 ? `It is time for ${label} prayer.` : `${label} begins in ${diffMin} min.`
              );
            }
          }
        } catch {
          // Ignore prayer calculation errors
        }
      }
    };

    checkReminders();
    const iv = window.setInterval(checkReminders, 60000);
    return () => window.clearInterval(iv);
  }, [user?.uid, state.events, state.tasks, prayersEnabled, browserNotifPermission, showToast]);
}
