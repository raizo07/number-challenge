export const RUN_HISTORY_KEY = 'number-challenge:runs:v1';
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
    const raw = storage()?.getItem(RUN_HISTORY_KEY);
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
