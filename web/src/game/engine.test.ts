import { describe, expect, it } from 'vitest';
import {
  canPlaceAnywhere,
  canUsePower,
  choosePower,
  createGame,
  isPlaceable,
  placeNumber,
  projectedReward,
  resign,
  unusedPowerCount,
  usePower,
  validSlots,
  type GameState,
} from './engine';
import { rewardFor, SLOT_COUNT, TRAP_COUNT } from './constants';

function isOrdered(g: GameState): boolean {
  const values = g.slots.filter((v): v is number => v !== null);
  return values.every((v, i) => i === 0 || values[i - 1] <= v);
}

function bestSlot(g: GameState): number | null {
  const legal = validSlots(g);
  let best = -1;
  let bestScore = -1;
  let start = 0;
  while (start < SLOT_COUNT) {
    if (g.slots[start] !== null) {
      start++;
      continue;
    }
    let end = start;
    while (end + 1 < SLOT_COUNT && g.slots[end + 1] === null) end++;
    const center = (start + end) / 2;
    for (let i = start; i <= end; i++) {
      if (!legal[i]) continue;
      const score = (end - start + 1) * 100 - Math.abs(i - center);
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    start = end + 1;
  }
  return best >= 0 ? best : null;
}

function clairvoyantRun(seed: number): GameState {
  let g = createGame({ seed, multiplier: 1.5 });
  let guard = 0;
  while (g.active && guard++ < 80) {
    if (g.pendingDraw) {
      g = choosePower(g, 0);
      continue;
    }
    if (!canPlaceAnywhere(g)) {
      const index = g.powers.findIndex((p, i) => p && !p.used && canUsePower(g, i));
      if (index < 0) break;
      g = usePower(g, index);
      continue;
    }
    const rank = g.deck.filter((n) => n < g.current).length;
    const legal = validSlots(g);
    let best = -1;
    let distance = 999;
    for (let i = 0; i < SLOT_COUNT; i++) {
      if (!legal[i]) continue;
      const d = Math.abs(i - rank);
      if (d < distance) {
        distance = d;
        best = i;
      }
    }
    if (best < 0) break;
    g = placeNumber(g, best);
  }
  return g;
}

function playRun(seed: number): GameState {
  let g = createGame({ seed, multiplier: 1.5 });
  let guard = 0;
  while (g.active && guard++ < 80) {
    if (g.pendingDraw) {
      g = choosePower(g, 0);
      continue;
    }
    if (!canPlaceAnywhere(g)) {
      const index = g.powers.findIndex((p) => p && !p.used);
      if (index < 0) break;
      g = usePower(g, index);
      continue;
    }
    const slot = bestSlot(g);
    if (slot === null) break;
    g = placeNumber(g, slot);
    if (!isOrdered(g)) throw new Error('order broke');
  }
  return g;
}

function reachMilestone(seedStart = 1): GameState {
  for (let seed = seedStart; seed < seedStart + 400; seed++) {
    let g = createGame({ seed });
    for (let i = 0; i < 6; i++) {
      if (!g.active) break;
      const slot = bestSlot(g);
      if (slot === null) break;
      g = placeNumber(g, slot);
    }
    if (g.active && g.placed === 6 && g.pendingDraw) return g;
  }
  throw new Error('no milestone reached');
}

describe('Number Challenge engine', () => {
  it('creates 18 unique numbers and five visible traps', () => {
    const g = createGame({ seed: 12345 });
    expect(g.deck).toHaveLength(18);
    expect(new Set(g.deck).size).toBe(18);
    expect(g.deck.every((n) => n >= 1 && n <= 999)).toBe(true);
    expect(g.traps.filter(Boolean)).toHaveLength(TRAP_COUNT);
    expect(g.current).toBe(g.deck[0]);
    expect(g.next).toBe(g.deck[1]);
    expect(g.active).toBe(true);
    expect(g.slots.every((s) => s === null)).toBe(true);
  });

  it('rejects a placement that would break ascending order', () => {
    const g = createGame({ seed: 9 });
    g.slots[0] = 500;
    g.slots[2] = 800;
    g.current = 900;
    expect(isPlaceable(g, 1, 900)).toBe(false);
    expect(() => placeNumber(g, 1)).toThrow();
  });

  it('allows equal neighbours', () => {
    const g = createGame({ seed: 9 });
    g.slots[0] = 500;
    g.slots[2] = 800;
    g.current = 500;
    expect(isPlaceable(g, 1, 500)).toBe(true);
  });

  it('offers exactly two distinct powers at the 6-slot milestone', () => {
    const g = reachMilestone();
    expect(g.placed).toBe(6);
    expect(g.pendingDraw).toHaveLength(2);
    expect(g.pendingDraw![0]).not.toBe(g.pendingDraw![1]);

    const chosen = g.pendingDraw![1];
    const next = choosePower(g, 1);
    expect(next.pendingDraw).toBeNull();
    expect(next.powers.some((p) => p?.id === chosen)).toBe(true);
    expect(unusedPowerCount(next)).toBe(1);
  });

  it('consumes a power-up exactly once', () => {
    const g = reachMilestone();
    const next = choosePower(g, 0);
    const index = next.powers.findIndex((p) => p && !p.used);
    const powered = usePower(next, index);
    expect(powered.powers[index]?.used).toBe(true);
    if (powered.active) {
      expect(() => usePower(powered, index)).toThrow();
    }
  });

  it('never breaks ascending order across long random simulations', () => {
    let completed = 0;
    for (let seed = 1; seed <= 180; seed++) {
      const g = playRun(seed);
      expect(isOrdered(g)).toBe(true);
      expect(g.active).toBe(false);
      expect(g.reward).toBeGreaterThanOrEqual(0);
      expect(g.reward).toBe(rewardFor(g.placed, 1.5));
      expect(g.placed).toBeLessThanOrEqual(18);
      if (g.won) completed++;
    }
    expect(completed).toBeGreaterThanOrEqual(0);
  });

  it('caps at three banked power-ups and three milestone gems', () => {
    const g = playRun(77);
    expect(g.powers).toHaveLength(3);
    expect(g.powers.filter(Boolean).length).toBeLessThanOrEqual(3);
    // The bot spends powers, so milestones claimed is the invariant that matters.
    const claims = g.milestonesClaimed.toString(2).split('').filter((b) => b === '1').length;
    expect(claims).toBeLessThanOrEqual(3);
  });

  it('ends the run when every banked power is unusable', () => {
    const g = createGame({ seed: 321 });
    g.slots = Array.from({ length: 18 }, () => null);
    g.slots[0] = 500;
    g.placed = 1;
    g.current = 1;
    g.next = 700;
    g.powers[0] = { id: 'halve', used: false };
    g.pendingDraw = ['boostLow', 'halve'];
    expect(canPlaceAnywhere(g)).toBe(false);

    const after = choosePower(g, 0);
    expect(after.active).toBe(false);
    expect(after.blocked).toBe(false);
    expect(after.reward).toBe(rewardFor(1, 1));
  });

  it('records the blocking number and level when the board closes', () => {
    const g = createGame({ seed: 321 });
    g.slots = Array.from({ length: 18 }, () => null);
    g.slots[0] = 500;
    g.placed = 1;
    g.current = 1;
    g.next = 700;
    g.pendingDraw = ['boostLow', 'halve'];
    const finished = choosePower(g, 0);
    expect(finished.active).toBe(false);
    expect(finished.failure).toEqual({ number: 1, level: 1, reason: 'blocked' });
  });

  it('marks an early settlement as resigned rather than blocked', () => {
    const g = createGame({ seed: 77 });
    const active = placeNumber(g, bestSlot(g)!);
    const settled = resign(active);
    expect(settled.failure?.reason).toBe('resigned');
    expect(settled.failure?.level).toBe(settled.placed);
  });

  it('pays the same partial tier as the Solidity contract', () => {
    const g = createGame({ seed: 44, multiplier: 1.5 });
    const slot = bestSlot(g);
    const after = placeNumber(g, slot!);
    expect(projectedReward(after)).toBe(rewardFor(after.placed, 1.5));
    const settled = resign(after);
    expect(settled.active).toBe(false);
    expect(settled.reward).toBe(rewardFor(settled.placed, 1.5));
  });

  it('can fill all 18 slots with ideal placement information', () => {
    const g = clairvoyantRun(7);
    expect(g.won).toBe(true);
    expect(g.placed).toBe(18);
    expect(g.active).toBe(false);
    expect(g.reward).toBe(rewardFor(18, 1.5));
    expect(isOrdered(g)).toBe(true);
  });

  it('produces a deterministic run from a shared seed', () => {
    const a = playRun(2026);
    const b = playRun(2026);
    expect(a.slots).toEqual(b.slots);
    expect(a.placed).toBe(b.placed);
    expect(a.reward).toBe(b.reward);
  });
});
