const KEY = 'slotline:practice:v1';
const RUN_KEY = 'slotline:run:v1';
const LEGACY_KEY = 'number-challenge:practice:v1';
const LEGACY_RUN_KEY = 'number-challenge:run:v1';

export interface PracticeStats {
  runs: number;
  wins: number;
  bestFilled: number;
  totalFilled: number;
  streak: number;
  bestStreak: number;
  xp: number;
  lastPlayed?: number;
}

export const EMPTY_STATS: PracticeStats = {
  runs: 0,
  wins: 0,
  bestFilled: 0,
  totalFilled: 0,
  streak: 0,
  bestStreak: 0,
  xp: 0,
};

export function loadStats(): PracticeStats {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY);
    if (!raw) return { ...EMPTY_STATS };
    if (!localStorage.getItem(KEY)) localStorage.setItem(KEY, raw);
    return { ...EMPTY_STATS, ...(JSON.parse(raw) as Partial<PracticeStats>) };
  } catch {
    return { ...EMPTY_STATS };
  }
}

export function recordPractice(filled: number, won: boolean, multiplier: number): PracticeStats {
  const current = loadStats();
  const next: PracticeStats = {
    runs: current.runs + 1,
    wins: current.wins + (won ? 1 : 0),
    bestFilled: Math.max(current.bestFilled, filled),
    totalFilled: current.totalFilled + filled,
    streak: won ? current.streak + 1 : 0,
    bestStreak: won ? Math.max(current.bestStreak, current.streak + 1) : current.bestStreak,
    xp: current.xp + filled * 12 + (won ? 180 : 0) + Math.round(filled * multiplier * 2),
    lastPlayed: Date.now(),
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage is best-effort */
  }
  return next;
}

export function saveRun(run: unknown) {
  try {
    localStorage.setItem(RUN_KEY, JSON.stringify(run));
  } catch {
    /* storage is best-effort */
  }
}

export function loadRun<T>(): T | null {
  try {
    const raw = localStorage.getItem(RUN_KEY) ?? localStorage.getItem(LEGACY_RUN_KEY);
    if (!raw) return null;
    if (!localStorage.getItem(RUN_KEY)) localStorage.setItem(RUN_KEY, raw);
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function clearRun() {
  try {
    localStorage.removeItem(RUN_KEY);
    localStorage.removeItem(LEGACY_RUN_KEY);
  } catch {
    /* storage is best-effort */
  }
}
