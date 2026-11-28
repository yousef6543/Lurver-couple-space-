import { convertCurrencyAmount, formatSingleCurrency, normalizeCurrencyCode } from './currencyLogic.ts';

export type PartnerName = 'Syasya' | 'Yousef';
export type Assignee = PartnerName | 'Both';
export type TaskPriority = 'low' | 'medium' | 'high';
export type CalendarCategory = 'date' | 'bill' | 'study' | 'anniversary' | 'plan';

export interface SharedTask {
  id: string;
  title: string;
  assignee: Assignee;
  dueTime: string;
  dueDate: string;
  done: boolean;
  statusLabel: string;
  priority: TaskPriority;
  category: string;
  notes?: string;
}

export interface SharedEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string;
  category: CalendarCategory;
  notes?: string;
  createdBy: PartnerName;
}

export interface SavingsGoal {
  id: string;
  title: string;
  targetAmount: number;
  savedAmount: number;
  currency?: string;
  deadline?: string;
  notes?: string;
}

export interface SharedExpense {
  id: string;
  title: string;
  amount: number;
  currency?: string;
  paidBy: PartnerName;
  splitMode: '50-50' | 'syasya-full' | 'yousef-full';
  category: 'Groceries' | 'Date Night' | 'Bills' | 'Travel' | 'Home' | 'Other';
  date: string;
  settled?: boolean;
}

export interface StudySessionLog {
  id: string;
  title: string;
  minutes: number;
  mode: 'pomodoro' | 'deep' | 'custom';
  participant: Assignee;
  completedAt: number;
}

export interface SharedMemory {
  id: string;
  title: string;
  date: string;
  author: PartnerName;
  caption: string;
  location: string;
  tag: 'Date' | 'Travel' | 'Milestone' | 'Everyday' | 'Food';
  favorite: boolean;
  imageUrl?: string;
  paletteSeed: number;
  createdAt: number;
}

export interface ActivityUpdate {
  id: string;
  actor: PartnerName;
  headline: string;
  detail: string;
  timestamp: number;
  targetView: 'home' | 'chat' | 'tasks' | 'calendar' | 'rooms' | 'money' | 'memories' | 'health' | 'prayers';
}

export interface ScratchpadState {
  content: string;
  updatedBy: PartnerName;
  updatedAt: number;
}

export const SCRATCHPAD_MAX_LENGTH = 500;

export function normalizeScratchpadText(input: string, maxLength = SCRATCHPAD_MAX_LENGTH): string {
  const safeLimit = Math.max(1, Math.floor(maxLength));
  return input.replace(/\r\n/g, '\n').slice(0, safeLimit);
}

export function formatScratchpadTimestamp(timestamp: number, now: number = Date.now()): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return 'Not edited yet';
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const d = new Date(timestamp);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computeDaysTogether(anniversaryIso: string, now: Date = new Date()): number {
  const [y, m, d] = anniversaryIso.split('-').map(Number);
  if (!y || !m || !d) return 0;
  const start = new Date(y, m - 1, d);
  const diffMs = now.getTime() - start.getTime();
  return Math.max(0, Math.floor(diffMs / 86400000));
}

export function getGreeting(now: Date = new Date()): string {
  const hr = now.getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 18) return 'Good afternoon';
  return 'Good evening';
}

export function formatClockSeconds(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatMinutesCompact(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function aggregateWeeklyStudyMinutes(sessions: StudySessionLog[], now: number = Date.now()): number {
  const weekAgo = now - 7 * 86400000;
  return sessions
    .filter((s) => s.completedAt >= weekAgo)
    .reduce((acc, s) => acc + Math.max(0, s.minutes), 0);
}

export interface CalendarCell {
  isoDate: string;
  day: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

export function buildThreeWeekPreview(now: Date = new Date()): CalendarCell[] {
  const todayIso = toIsoDate(now);
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7) - 7);
  const cells: CalendarCell[] = [];
  for (let i = 0; i < 21; i++) {
    const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i);
    const isoDate = toIsoDate(d);
    cells.push({
      isoDate,
      day: d.getDate(),
      inCurrentMonth: d.getMonth() === now.getMonth(),
      isToday: isoDate === todayIso,
    });
  }
  return cells;
}

export function buildMonthGrid(year: number, monthIndex: number, now: Date = new Date()): CalendarCell[] {
  const todayIso = toIsoDate(now);
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const startDate = new Date(year, monthIndex, 1 - startOffset);

  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    const isoDate = toIsoDate(d);
    cells.push({
      isoDate,
      day: d.getDate(),
      inCurrentMonth: d.getMonth() === monthIndex,
      isToday: isoDate === todayIso,
    });
  }
  return cells;
}

export interface MoneySummary {
  totalSaved: number;
  totalGoalTarget: number;
  totalExpenses: number;
  syasyaPaid: number;
  yousefPaid: number;
  netBalance: number; // positive => Yousef owes Syasya; negative => Syasya owes Yousef
  settlementText: string;
  byCategory: Record<string, number>;
}

export function computeMoneySummary(
  goals: SavingsGoal[],
  expenses: SharedExpense[],
  viewerCurrency = 'USD',
  slotNames?: { Syasya: string; Yousef: string }
): MoneySummary {
  const targetCur = normalizeCurrencyCode(viewerCurrency);
  const nameA = slotNames?.Syasya || 'Syasya';
  const nameB = slotNames?.Yousef || 'Yousef';

  const totalSaved = goals.reduce(
    (acc, g) => acc + convertCurrencyAmount(Math.max(0, g.savedAmount), g.currency ?? 'USD', targetCur),
    0
  );
  const totalGoalTarget = goals.reduce(
    (acc, g) => acc + convertCurrencyAmount(Math.max(0, g.targetAmount), g.currency ?? 'USD', targetCur),
    0
  );

  let totalExpenses = 0;
  let syasyaPaid = 0;
  let yousefPaid = 0;
  let netBalance = 0; // positive means Yousef-slot owes Syasya-slot
  const byCategory: Record<string, number> = {};

  for (const exp of expenses) {
    const amt = convertCurrencyAmount(Math.max(0, exp.amount), exp.currency ?? 'USD', targetCur);
    totalExpenses += amt;
    byCategory[exp.category] = (byCategory[exp.category] ?? 0) + amt;

    if (exp.paidBy === 'Syasya') syasyaPaid += amt;
    else yousefPaid += amt;

    if (exp.settled) continue;

    if (exp.splitMode === '50-50') {
      netBalance += exp.paidBy === 'Syasya' ? amt / 2 : -amt / 2;
    } else if (exp.splitMode === 'yousef-full' && exp.paidBy === 'Syasya') {
      netBalance += amt;
    } else if (exp.splitMode === 'syasya-full' && exp.paidBy === 'Yousef') {
      netBalance -= amt;
    }
  }

  const roundedNet = Math.round(netBalance * 100) / 100;
  let settlementText = 'All settled up';
  if (roundedNet > 0.01) {
    settlementText = `${nameB} owes ${nameA} ${formatSingleCurrency(roundedNet, targetCur)}`;
  } else if (roundedNet < -0.01) {
    settlementText = `${nameA} owes ${nameB} ${formatSingleCurrency(Math.abs(roundedNet), targetCur)}`;
  }

  return {
    totalSaved: Math.round(totalSaved * 100) / 100,
    totalGoalTarget: Math.round(totalGoalTarget * 100) / 100,
    totalExpenses: Math.round(totalExpenses * 100) / 100,
    syasyaPaid: Math.round(syasyaPaid * 100) / 100,
    yousefPaid: Math.round(yousefPaid * 100) / 100,
    netBalance: roundedNet,
    settlementText,
    byCategory,
  };
}

export function filterTasks(
  tasks: SharedTask[],
  filter: 'all' | 'Syasya' | 'Yousef' | 'Both' | 'done' | 'open',
  query: string
): SharedTask[] {
  const q = query.trim().toLowerCase();
  return tasks.filter((t) => {
    if (filter === 'done' && !t.done) return false;
    if (filter === 'open' && t.done) return false;
    if ((filter === 'Syasya' || filter === 'Yousef' || filter === 'Both') && t.assignee !== filter) {
      return false;
    }
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      (t.notes ?? '').toLowerCase().includes(q)
    );
  });
}

export interface RichTextToken {
  type: 'text' | 'bold' | 'italic' | 'strike' | 'code' | 'spoiler' | 'br';
  value: string;
}

export function tokenizeChatText(input: string): RichTextToken[] {
  const tokens: RichTextToken[] = [];
  const lines = input.split('\n');
  const pattern = /(`[^`]+`|\*[^*]+\*|_[^_]+_|~[^~]+~|\|\|[^|]+\|\|)/g;

  lines.forEach((line, lineIdx) => {
    if (lineIdx > 0) tokens.push({ type: 'br', value: '\n' });
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    pattern.lastIndex = 0;
    while ((match = pattern.exec(line)) !== null) {
      if (match.index > lastIndex) {
        tokens.push({ type: 'text', value: line.slice(lastIndex, match.index) });
      }
      const raw = match[0];
      if (raw.startsWith('`')) tokens.push({ type: 'code', value: raw.slice(1, -1) });
      else if (raw.startsWith('*')) tokens.push({ type: 'bold', value: raw.slice(1, -1) });
      else if (raw.startsWith('_')) tokens.push({ type: 'italic', value: raw.slice(1, -1) });
      else if (raw.startsWith('~')) tokens.push({ type: 'strike', value: raw.slice(1, -1) });
      else if (raw.startsWith('||')) tokens.push({ type: 'spoiler', value: raw.slice(2, -2) });
      lastIndex = match.index + raw.length;
    }
    if (lastIndex < line.length) {
      tokens.push({ type: 'text', value: line.slice(lastIndex) });
    }
  });
  return tokens;
}

export interface SearchHit {
  id: string;
  section: 'tasks' | 'calendar' | 'money' | 'memories' | 'rooms';
  title: string;
  subtitle: string;
}

export function searchAcrossSpace(
  data: {
    tasks: SharedTask[];
    events: SharedEvent[];
    goals: SavingsGoal[];
    expenses: SharedExpense[];
    memories: SharedMemory[];
  },
  query: string
): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: SearchHit[] = [];

  for (const t of data.tasks) {
    if (t.title.toLowerCase().includes(q) || t.category.toLowerCase().includes(q)) {
      hits.push({
        id: `task-${t.id}`,
        section: 'tasks',
        title: t.title,
        subtitle: `${t.assignee} · ${t.done ? 'Completed' : t.dueTime}`,
      });
    }
  }
  for (const ev of data.events) {
    if (ev.title.toLowerCase().includes(q) || ev.category.toLowerCase().includes(q)) {
      hits.push({
        id: `ev-${ev.id}`,
        section: 'calendar',
        title: ev.title,
        subtitle: `${ev.date} · ${ev.time}`,
      });
    }
  }
  for (const g of data.goals) {
    if (g.title.toLowerCase().includes(q)) {
      hits.push({
        id: `goal-${g.id}`,
        section: 'money',
        title: g.title,
        subtitle: `$${g.savedAmount} / $${g.targetAmount} saved`,
      });
    }
  }
  for (const e of data.expenses) {
    if (e.title.toLowerCase().includes(q) || e.category.toLowerCase().includes(q)) {
      hits.push({
        id: `exp-${e.id}`,
        section: 'money',
        title: e.title,
        subtitle: `$${e.amount.toFixed(2)} paid by ${e.paidBy}`,
      });
    }
  }
  for (const m of data.memories) {
    if (
      m.title.toLowerCase().includes(q) ||
      m.caption.toLowerCase().includes(q) ||
      m.location.toLowerCase().includes(q)
    ) {
      hits.push({
        id: `mem-${m.id}`,
        section: 'memories',
        title: m.title,
        subtitle: `${m.author} · ${m.date}`,
      });
    }
  }

  return hits.slice(0, 16);
}
