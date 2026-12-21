export const RUN_HISTORY_KEY = 'slotline:runs:v1';
export const LEGACY_RUN_HISTORY_KEY = 'number-challenge:runs:v1';
export const MAX_RUN_HISTORY = 200;
export const FAILURE_BUCKET_COUNT = 19;

export type RunMode = 'practice' | 'chain';
export type RunFailureReason = 'blocked' | 'resigned';

export interface RunRecord {
  id: string;
  runId: string;
  mode: RunMode;
  playedAt: number;
  filled: number;
  won: boolean;
  multiplier: number;
  reward: number;
  failureNumber: number | null;
  failureLevel: number | null;
  failureReason: RunFailureReason | null;
}

export interface NewRunRecord extends Omit<RunRecord, 'id' | 'playedAt'> {
  playedAt?: number;
}

export interface RunSummary {
  runs: number;
  wins: number;
  winRate: number;
  bestFilled: number;
  totalFilled: number;
  averageFilled: number;
  earned: number;
  blocked: number;
  resigned: number;
  failures: number[];
  lastFailureNumber: number | null;
  lastFailureLevel: number | null;
}

function storage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}

function normalizeRecord(value: unknown): RunRecord | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Partial<RunRecord>;
  const filled = Number(item.filled);
  if (!Number.isFinite(filled) || filled < 0 || filled > 18) return null;
  if (item.mode !== 'practice' && item.mode !== 'chain') return null;
  const won = Boolean(item.won);
  const reason = item.failureReason === 'resigned' || item.failureReason === 'blocked'
    ? item.failureReason
    : null;
  if (won && reason) return null;
  return {
    id: String(item.id || `${item.mode}:${item.runId || 'run'}:${item.playedAt || 0}`),
    runId: String(item.runId || 'run'),
    mode: item.mode,
    playedAt: Number.isFinite(Number(item.playedAt)) ? Number(item.playedAt) : Date.now(),
    filled,
    won,
    multiplier: Number.isFinite(Number(item.multiplier)) ? Number(item.multiplier) : 1,
    reward: Number.isFinite(Number(item.reward)) ? Number(item.reward) : 0,
    failureNumber: item.failureNumber === null || item.failureNumber === undefined ? null : Number(item.failureNumber),
    failureLevel: item.failureLevel === null || item.failureLevel === undefined ? null : Number(item.failureLevel),
    failureReason: reason,
  };
}

export function normalizeRunRecordForTest(value: unknown): RunRecord | null {
  return normalizeRecord(value);
}

export function loadRunHistory(): RunRecord[] {
  try {
    const current = storage()?.getItem(RUN_HISTORY_KEY);
    const legacy = current === null || current === undefined ? storage()?.getItem(LEGACY_RUN_HISTORY_KEY) : null;
    const raw = current ?? legacy;
    if (legacy) storage()?.setItem(RUN_HISTORY_KEY, legacy);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeRecord)
      .filter((item): item is RunRecord => item !== null)
      .sort((a, b) => b.playedAt - a.playedAt);
  } catch {
    return [];
  }
}

function persist(records: RunRecord[]): void {
  try {
    storage()?.setItem(RUN_HISTORY_KEY, JSON.stringify(records.slice(0, MAX_RUN_HISTORY)));
  } catch {
    // History is a local convenience; game state is unaffected.
  }
}

export function appendRunRecord(input: NewRunRecord, existing?: RunRecord[]): RunRecord[] {
  const playedAt = input.playedAt ?? Date.now();
  const record: RunRecord = {
    ...input,
    playedAt,
    id: `${input.mode}:${input.runId}:${playedAt}`,
  };
  const base = existing ?? loadRunHistory();
  const next = [record, ...base.filter((item) => item.id !== record.id)].slice(0, MAX_RUN_HISTORY);
  persist(next);
  return next;
}

export function summarizeHistory(records: RunRecord[]): RunSummary {
  const summary: RunSummary = {
    runs: records.length,
    wins: 0,
    winRate: 0,
    bestFilled: 0,
    totalFilled: 0,
    averageFilled: 0,
    earned: 0,
    blocked: 0,
    resigned: 0,
    failures: Array.from({ length: FAILURE_BUCKET_COUNT }, () => 0),
    lastFailureNumber: null,
    lastFailureLevel: null,
  };
  for (const record of records) {
    if (record.won) summary.wins++;
    summary.bestFilled = Math.max(summary.bestFilled, record.filled);
    summary.totalFilled += record.filled;
    summary.earned += record.reward;
    if (!record.won) {
      if (record.failureReason === 'resigned') summary.resigned++;
      else {
        summary.blocked++;
        const bucket = Math.min(FAILURE_BUCKET_COUNT - 1, Math.max(0, record.failureLevel ?? record.filled));
        summary.failures[bucket]++;
        if (summary.lastFailureNumber === null && record.failureNumber !== null) {
          summary.lastFailureNumber = record.failureNumber;
          summary.lastFailureLevel = record.failureLevel ?? record.filled;
        }
      }
    }
  }
  summary.winRate = summary.runs ? Math.round((summary.wins / summary.runs) * 100) : 0;
  summary.averageFilled = summary.runs ? Number((summary.totalFilled / summary.runs).toFixed(1)) : 0;
  return summary;
}

export function clearRunHistory(): void {
  try {
    storage()?.removeItem(RUN_HISTORY_KEY);
  } catch {
    // no-op
  }
}

export interface StreakValue {
  current: number;
  best: number;
}

export interface Streaks {
  daily: StreakValue;
  win: StreakValue;
}

export function localDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function localDateFromDayKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function shiftLocalDay(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
}

/**
 * Daily play streak: at least one completed run per local calendar day.
 * A streak remains current through the whole day after the last play.
 */
export function calculateDailyStreak(records: Pick<RunRecord, 'playedAt'>[], now = new Date()): StreakValue {
  const days = [...new Set(records.map((record) => localDayKey(new Date(record.playedAt))))].sort();
  if (days.length === 0) return { current: 0, best: 0 };

  let best = 1;
  let run = 1;
  for (let index = 1; index < days.length; index++) {
    const previous = localDateFromDayKey(days[index - 1]);
    if (localDayKey(shiftLocalDay(previous, 1)) === days[index]) run++;
    else run = 1;
    best = Math.max(best, run);
  }

  const daySet = new Set(days);
  const today = localDayKey(now);
  const yesterday = localDayKey(shiftLocalDay(now, -1));
  let cursor: Date;
  if (daySet.has(today)) cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  else if (daySet.has(yesterday)) cursor = shiftLocalDay(now, -1);
  else return { current: 0, best };

  let current = 0;
  while (daySet.has(localDayKey(cursor))) {
    current++;
    cursor = shiftLocalDay(cursor, -1);
  }
  return { current, best: Math.max(best, current) };
}

/** Win streak: consecutive full clears in chronological run order. */
export function calculateWinStreak(records: Pick<RunRecord, 'won' | 'playedAt'>[]): StreakValue {
  const ordered = [...records].sort((a, b) => a.playedAt - b.playedAt);
  let current = 0;
  for (let index = ordered.length - 1; index >= 0; index--) {
    if (!ordered[index].won) break;
    current++;
  }
  let best = 0;
  let run = 0;
  for (const record of ordered) {
    run = record.won ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { current, best };
}

/** Compute both streak signals from the recorded run history. */
export function calculateStreaks(records: RunRecord[], now = new Date()): Streaks {
  const ordered = [...records].sort((a, b) => a.playedAt - b.playedAt);
  return {
    daily: calculateDailyStreak(ordered, now),
    win: calculateWinStreak(ordered),
  };
}

export function practiceBestRuns(records: RunRecord[], limit = 5): RunRecord[] {
  return records
    .filter((record) => record.mode === 'practice')
    .sort((a, b) => {
      if (a.won !== b.won) return a.won ? -1 : 1;
      if (a.filled !== b.filled) return b.filled - a.filled;
      if (a.reward !== b.reward) return b.reward - a.reward;
      return b.playedAt - a.playedAt;
    })
    .slice(0, limit);
}
