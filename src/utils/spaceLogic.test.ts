import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SCRATCHPAD_MAX_LENGTH,
  aggregateWeeklyStudyMinutes,
  buildMonthGrid,
  buildThreeWeekPreview,
  computeDaysTogether,
  computeMoneySummary,
  filterTasks,
  formatClockSeconds,
  formatMinutesCompact,
  formatScratchpadTimestamp,
  normalizeScratchpadText,
  searchAcrossSpace,
  tokenizeChatText,
  type SavingsGoal,
  type SharedExpense,
  type SharedTask,
} from './spaceLogic.ts';

describe('Shared Space Pure Domain Logic', () => {
  it('computes days together since July 24, 2022 accurately', () => {
    const ref = new Date(2026, 6, 24);
    assert.equal(computeDaysTogether('2022-07-24', ref), 1461);
  });

  it('builds 21-day preview and 42-cell month grids cleanly', () => {
    const ref = new Date(2026, 10, 24);
    const preview = buildThreeWeekPreview(ref);
    assert.equal(preview.length, 21);
    assert.equal(preview.filter((c) => c.isToday).length, 1);

    const month = buildMonthGrid(2026, 10, ref);
    assert.equal(month.length, 42);
    assert.equal(month.filter((c) => c.inCurrentMonth).length, 30);
  });

  it('calculates shared money savings and split settlement accurately', () => {
    const goals: SavingsGoal[] = [
      { id: 'g1', title: 'KL ↔ Cairo Flight Fund', targetAmount: 1200, savedAmount: 240 },
    ];
    const expenses: SharedExpense[] = [
      { id: 'e1', title: 'Groceries', amount: 80, paidBy: 'Syasya', splitMode: '50-50', category: 'Groceries', date: '2026-11-20' },
      { id: 'e2', title: 'Coffee & Dessert', amount: 30, paidBy: 'Yousef', splitMode: '50-50', category: 'Date Night', date: '2026-11-22' },
    ];
    const summary = computeMoneySummary(goals, expenses);
    assert.equal(summary.totalSaved, 240);
    assert.equal(summary.totalExpenses, 110);
    assert.equal(summary.netBalance, 25);
    assert.equal(summary.settlementText, 'Yousef owes Syasya $25.00');
  });

  it('filters tasks, formats clocks, and aggregates weekly study time', () => {
    const tasks: SharedTask[] = [
      { id: '1', title: 'Review budget', assignee: 'Syasya', dueTime: '09:15', dueDate: '2026-11-24', done: true, statusLabel: 'today', priority: 'high', category: 'Finance' },
      { id: '2', title: 'Pick up groceries', assignee: 'Yousef', dueTime: '4:30 PM', dueDate: '2026-11-24', done: false, statusLabel: 'due today', priority: 'medium', category: 'Home' },
    ];
    assert.equal(filterTasks(tasks, 'open', '').length, 1);
    assert.equal(filterTasks(tasks, 'Syasya', 'budget').length, 1);
    assert.equal(formatClockSeconds(1500), '25:00');
    assert.equal(formatMinutesCompact(85), '1h 25m');

    const now = Date.now();
    const mins = aggregateWeeklyStudyMinutes(
      [
        { id: 's1', title: 'Deep work', minutes: 50, mode: 'deep', participant: 'Both', completedAt: now - 3600_000 },
        { id: 's2', title: 'Old session', minutes: 60, mode: 'deep', participant: 'Syasya', completedAt: now - 10 * 86400_000 },
      ],
      now
    );
    assert.equal(mins, 50);
  });

  it('tokenizes chat formatting safely without HTML injection and searches across modules', () => {
    const tokens = tokenizeChatText('Hi *bold* `code` ||secret|| <script>');
    assert.ok(tokens.some((t) => t.type === 'bold' && t.value === 'bold'));
    assert.ok(tokens.some((t) => t.type === 'code' && t.value === 'code'));
    assert.ok(tokens.some((t) => t.type === 'spoiler' && t.value === 'secret'));
    assert.ok(tokens.some((t) => t.type === 'text' && t.value.includes('<script>')));

    const hits = searchAcrossSpace(
      {
        tasks: [{ id: '1', title: 'Sunday groceries', assignee: 'Both', dueTime: '4:00 PM', dueDate: '2026-11-24', done: false, statusLabel: 'today', priority: 'medium', category: 'Home' }],
        events: [],
        goals: [],
        expenses: [],
        memories: [{ id: 'm1', title: 'Sunday breakfast', date: '2026-11-24', author: 'Syasya', caption: 'Pancakes', location: 'Home', tag: 'Food', favorite: true, paletteSeed: 1, createdAt: 1 }],
      },
      'sunday'
    );
    assert.equal(hits.length, 2);
  });

  it('normalizes scratchpad text length/newlines and formats relative timestamps', () => {
    assert.equal(normalizeScratchpadText('Line 1\r\nLine 2'), 'Line 1\nLine 2');
    const oversized = 'a'.repeat(SCRATCHPAD_MAX_LENGTH + 75);
    assert.equal(normalizeScratchpadText(oversized).length, SCRATCHPAD_MAX_LENGTH);

    const now = new Date(2026, 10, 26, 16, 0, 0).getTime();
    assert.equal(formatScratchpadTimestamp(now - 10_000, now), 'Just now');
    assert.equal(formatScratchpadTimestamp(now - 15 * 60_000, now), '15m ago');
    assert.equal(formatScratchpadTimestamp(now - 3 * 3600_000, now), '3h ago');
    assert.equal(formatScratchpadTimestamp(0, now), 'Not edited yet');
  });
});
