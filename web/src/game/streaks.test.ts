import { describe, expect, it } from 'vitest';
import { calculateDailyStreak, calculateStreaks, calculateWinStreak, localDayKey, type RunRecord } from './history';

function at(year: number, month: number, day: number, hour = 12): number {
  return new Date(year, month - 1, day, hour).getTime();
}

function record(playedAt: number, won = false): RunRecord {
  return {
    id: `r-${playedAt}`,
    runId: `run-${playedAt}`,
    mode: 'practice',
    playedAt,
    filled: won ? 18 : 9,
    won,
    multiplier: 1,
    reward: 0,
    failureNumber: won ? null : 500,
    failureLevel: won ? null : 9,
    failureReason: won ? null : 'blocked',
  };
}

describe('daily streak', () => {
  const now = new Date(2026, 11, 21, 15, 0);

  it('stays current when the player played yesterday', () => {
    const records = [record(at(2026, 12, 19)), record(at(2026, 12, 20))];
    expect(calculateDailyStreak(records, now)).toEqual({ current: 2, best: 2 });
  });

  it('breaks when a day is missed but keeps the best streak', () => {
    const records = [record(at(2026, 12, 17)), record(at(2026, 12, 18)), record(at(2026, 12, 21))];
    const streak = calculateDailyStreak(records, now);
    expect(streak.current).toBe(1);
    expect(streak.best).toBe(2);
  });

  it('returns zero current for an old record', () => {
    expect(calculateDailyStreak([record(at(2026, 12, 1))], now)).toEqual({ current: 0, best: 1 });
  });

  it('handles month and year boundaries', () => {
    const records = [record(at(2025, 12, 31)), record(at(2026, 1, 1))];
    expect(localDayKey(new Date(2026, 0, 1))).toBe('2026-01-01');
    expect(calculateDailyStreak(records, new Date(2026, 0, 1, 9)).current).toBe(2);
  });
});

describe('win streak', () => {
  it('counts consecutive full clears from the latest run', () => {
    const records = [record(at(2026, 1, 1), true), record(at(2026, 1, 2), true), record(at(2026, 1, 3), false), record(at(2026, 1, 4), true)];
    expect(calculateWinStreak(records)).toEqual({ current: 1, best: 2 });
  });

  it('returns zeros for an empty history', () => {
    expect(calculateWinStreak([])).toEqual({ current: 0, best: 0 });
  });
});

describe('combined streaks', () => {
  it('sorts win streaks chronologically before calculating', () => {
    const records = [record(at(2026, 1, 3), false), record(at(2026, 1, 1), true), record(at(2026, 1, 2), true)];
    const streaks = calculateStreaks(records, new Date(2026, 0, 3, 15));
    expect(streaks.win.current).toBe(0);
    expect(streaks.win.best).toBe(2);
    expect(streaks.daily.current).toBe(3);
  });
});
