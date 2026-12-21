import { describe, expect, it } from 'vitest';
import {
  FAILURE_BUCKET_COUNT,
  LEGACY_RUN_HISTORY_KEY,
  RUN_HISTORY_KEY,
  appendRunRecord,
  clearRunHistory,
  loadRunHistory,
  normalizeRunRecordForTest,
  practiceBestRuns,
  summarizeHistory,
  type RunRecord,
} from './history';

const record = (overrides: Partial<RunRecord> = {}): RunRecord => ({
  id: 'practice:r1:1',
  runId: 'r1',
  mode: 'practice',
  playedAt: 1,
  filled: 7,
  won: false,
  multiplier: 1,
  reward: 0,
  failureNumber: 517,
  failureLevel: 7,
  failureReason: 'blocked',
  ...overrides,
});

describe('run history', () => {
  it('normalizes invalid records and never stores more than 200 runs', () => {
    expect(normalizeRunRecordForTest(null)).toBeNull();
    expect(normalizeRunRecordForTest({ ...record(), mode: 'other' })).toBeNull();
    expect(normalizeRunRecordForTest({ ...record(), filled: 99 })).toBeNull();
    expect(normalizeRunRecordForTest({ ...record(), won: true, failureReason: 'blocked' })).toBeNull();
  });

  it('summarizes win rate, averages and blocked failure buckets', () => {
    const summary = summarizeHistory([
      record({ id: 'a', filled: 18, won: true, failureNumber: null, failureLevel: null, failureReason: null, reward: 7.5 }),
      record({ id: 'b', filled: 9, won: false, failureLevel: 9, failureNumber: 280 }),
      record({ id: 'c', filled: 6, won: false, failureLevel: 6, failureReason: 'resigned', failureNumber: 300 }),
    ]);
    expect(summary.runs).toBe(3);
    expect(summary.wins).toBe(1);
    expect(summary.winRate).toBe(33);
    expect(summary.bestFilled).toBe(18);
    expect(summary.averageFilled).toBe(11);
    expect(summary.blocked).toBe(1);
    expect(summary.resigned).toBe(1);
    expect(summary.failures).toHaveLength(FAILURE_BUCKET_COUNT);
    expect(summary.failures[9]).toBe(1);
    expect(summary.lastFailureNumber).toBe(280);
    expect(summary.lastFailureLevel).toBe(9);
  });

  it('builds a local best-runs board without mixing in paid runs', () => {
    const rows = practiceBestRuns([
      record({ id: 'win', won: true, filled: 18, reward: 7 }),
      record({ id: 'blocked', filled: 12, reward: 4 }),
      record({ id: 'chain-win', mode: 'chain', won: true, filled: 18, reward: 7 }),
    ]);
    expect(rows.map((item) => item.id)).toEqual(['win', 'blocked']);
  });

  it('persists a new record, dedupes by id, and survives corrupt storage', () => {
    const store: Record<string, string> = {};
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { localStorage: {
        getItem: (key: string) => store[key] ?? null,
        setItem: (key: string, value: string) => { store[key] = value; },
        removeItem: (key: string) => { delete store[key]; },
      } },
    });
    const first = appendRunRecord({
      mode: 'practice', runId: 'seed-1', playedAt: 100, filled: 12, won: false, multiplier: 1, reward: 4,
      failureNumber: 700, failureLevel: 12, failureReason: 'blocked',
    });
    expect(first).toHaveLength(1);
    const again = appendRunRecord({
      mode: 'practice', runId: 'seed-1', playedAt: 100, filled: 12, won: false, multiplier: 1, reward: 4,
      failureNumber: 700, failureLevel: 12, failureReason: 'blocked',
    });
    expect(again).toHaveLength(1);
    expect(loadRunHistory()[0].failureLevel).toBe(12);
    store[RUN_HISTORY_KEY] = '{oops';
    expect(loadRunHistory()).toEqual([]);
    store[RUN_HISTORY_KEY] = JSON.stringify([null, 12, { bad: true }]);
    expect(loadRunHistory()).toEqual([]);
    store[LEGACY_RUN_HISTORY_KEY] = JSON.stringify([record({ id: 'legacy' })]);
    delete store[RUN_HISTORY_KEY];
    expect(loadRunHistory()[0].id).toBe('legacy');
    expect(store[RUN_HISTORY_KEY]).toBeTruthy();
    clearRunHistory();
    delete (globalThis as { window?: unknown }).window;
  });
});
