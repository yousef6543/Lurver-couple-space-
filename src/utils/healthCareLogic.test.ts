import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysIso,
  annotateCycleCalendarDay,
  clampNumericVital,
  computeCycleStatus,
  computeMedicationProgressForDate,
  createSeedHealthState,
  diffDaysIso,
  groupPeriodCycles,
  logPeriodStartRange,
  toggleMedicationTakenForDate,
  togglePeriodDateInList,
} from './healthCareLogic.ts';

describe('Health & Care Domain Logic (Period Tracking & Cancer Care)', () => {
  it('computes accurate cycle day, next period countdown, fertile window, and partner tip', () => {
    const refDate = new Date(2026, 10, 27); // Nov 27, 2026
    const seed = createSeedHealthState(refDate);
    const status = computeCycleStatus(seed.period, '2026-11-27');

    assert.equal(status.hasData, true);
    assert.equal(status.cycleDay, 23);
    assert.equal(status.daysUntilNextPeriod, 6);
    assert.equal(status.averagePeriodDays, 4);
    assert.equal(status.averageCycleDays, 28);
    assert.equal(status.phase, 'luteal');
    assert.equal(status.conceptionChance, 'Low');
    assert.ok(status.partnerTip.includes('coming to an end'));

    // Check calendar annotations for logged period day vs ovulation day
    const loggedDay = annotateCycleCalendarDay(seed.period, status, status.lastPeriodStart!);
    assert.equal(loggedDay.isLoggedPeriod, true);
    assert.equal(loggedDay.cycleDayNumber, 1);

    const nextPred = annotateCycleCalendarDay(seed.period, status, status.nextPeriodDate!);
    assert.equal(nextPred.isPredictedPeriod, true);
  });

  it('groups multi-month period logs into distinct cycle spans and toggles period dates cleanly', () => {
    const dates = [
      ...logPeriodStartRange([], '2026-09-01', 4),
      ...logPeriodStartRange([], '2026-09-29', 5),
      ...logPeriodStartRange([], '2026-10-27', 4),
    ];
    const spans = groupPeriodCycles(dates);
    assert.equal(spans.length, 3);
    assert.equal(spans[0].startDate, '2026-10-27');
    assert.equal(spans[1].cycleLength, 28);
    assert.equal(spans[2].cycleLength, 28);

    const toggledOff = togglePeriodDateInList(dates, '2026-10-27');
    assert.equal(toggledOff.includes('2026-10-27'), false);
    const toggledOn = togglePeriodDateInList(toggledOff, '2026-10-27');
    assert.equal(toggledOn.includes('2026-10-27'), true);
    assert.equal(diffDaysIso('2026-11-01', addDaysIso('2026-11-01', 6)), 6);
  });

  it('tracks cancer care medication daily adherence and clamps vital readings safely', () => {
    const seed = createSeedHealthState(new Date(2026, 10, 27));
    const progressBefore = computeMedicationProgressForDate(seed.cancerCare.medications, '2026-11-27');
    assert.equal(progressBefore.taken, 1);
    assert.equal(progressBefore.total, 3);
    assert.equal(progressBefore.percent, 33);

    const updatedMeds = seed.cancerCare.medications.map((m, i) =>
      i === 1 ? toggleMedicationTakenForDate(m, '2026-11-27') : m
    );
    const progressAfter = computeMedicationProgressForDate(updatedMeds, '2026-11-27');
    assert.equal(progressAfter.taken, 2);
    assert.equal(progressAfter.percent, 67);

    assert.equal(clampNumericVital(36.74, 34, 43), 36.7);
    assert.equal(clampNumericVital(999, 34, 43), 43);
    assert.equal(clampNumericVital(Number.NaN, 34, 43), null);
  });
});
