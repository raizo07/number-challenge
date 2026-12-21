import {
  BASE_REWARDS,
  MAX_POWERS,
  MILESTONES,
  POWERS,
  POWER_BY_ID,
  SLOT_COUNT,
  TRAPS,
  TRAP_BY_ID,
  TRAP_COUNT,
  rewardFor,
  type PowerId,
  type TrapId,
} from './constants';

export type EventTone = 'neutral' | 'good' | 'bad' | 'trap' | 'power' | 'milestone';

export interface GameEvent {
  id: number;
  tone: EventTone;
  title: string;
  detail?: string;
  slot?: number;
  turn?: number;
}

export interface PowerSlot {
  id: PowerId;
  used: boolean;
}

export type GameFailureReason = 'blocked' | 'resigned';

export interface GameFailure {
  number: number;
  level: number;
  reason: GameFailureReason;
}

export interface GameFlash {
  kind: 'place' | 'trap' | 'power' | 'finish' | 'draw';
  slot?: number;
  trap?: TrapId;
  nonce: number;
}

export interface GameState {
  runId: string;
  seed: number;
  rng: number;
  source: 'practice' | 'chain';
  slots: (number | null)[];
  traps: (TrapId | null)[];
  trapUsed: boolean[];
  deck: number[];
  cursor: number;
  current: number;
  next: number;
  placed: number;
  powers: (PowerSlot | null)[];
  pendingDraw: PowerId[] | null;
  milestonesClaimed: number;
  multiplier: number;
  active: boolean;
  won: boolean;
  blocked: boolean;
  reward: number;
  log: GameEvent[];
  flash: GameFlash | null;
  failure: GameFailure | null;
  startedAt: number;
  finishedAt?: number;
  nextEventId: number;
}

export interface CreateGameOptions {
  seed?: number;
  multiplier?: number;
  source?: 'practice' | 'chain';
  trapCount?: number;
}

export type GameAction =
  | { type: 'place'; slot: number }
  | { type: 'choosePower'; index: number }
  | { type: 'usePower'; index: number }
  | { type: 'resign' };

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function randomSeed(): number {
  if (typeof crypto !== 'undefined' && 'getRandomValues' in crypto) {
    return crypto.getRandomValues(new Uint32Array(1))[0] || 1;
  }
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0 || 1;
}

export function seedFromWords(words: string): number {
  return hashSeed(words.trim().toLowerCase());
}

function nextRandom(g: GameState): number {
  g.rng = (g.rng + 0x6d2b79f5) >>> 0;
  let t = g.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
}

function randomInt(g: GameState, maxExclusive: number): number {
  return nextRandom(g) % maxExclusive;
}

function clone(g: GameState): GameState {
  return {
    ...g,
    slots: [...g.slots],
    traps: [...g.traps],
    trapUsed: [...g.trapUsed],
    deck: [...g.deck],
    powers: g.powers.map((p) => (p ? { ...p } : null)),
    pendingDraw: g.pendingDraw ? [...g.pendingDraw] : null,
    log: [...g.log],
    flash: g.flash ? { ...g.flash } : null,
  };
}

function addEvent(
  g: GameState,
  tone: EventTone,
  title: string,
  detail?: string,
  slot?: number,
): GameEvent {
  const event: GameEvent = {
    id: g.nextEventId++,
    tone,
    title,
    detail,
    slot,
    turn: g.placed,
  };
  g.log = [event, ...g.log].slice(0, 50);
  return event;
}

export function createGame(options: CreateGameOptions = {}): GameState {
  const seed = options.seed || randomSeed();
  const g: GameState = {
    runId: `NC-${seed.toString(36).toUpperCase().slice(-6)}`,
    seed,
    rng: seed || 1,
    source: options.source ?? 'practice',
    slots: Array.from({ length: SLOT_COUNT }, () => null),
    traps: Array.from({ length: SLOT_COUNT }, () => null),
    trapUsed: Array.from({ length: SLOT_COUNT }, () => false),
    deck: [],
    cursor: 2,
    current: 0,
    next: 0,
    placed: 0,
    powers: Array.from({ length: MAX_POWERS }, () => null),
    pendingDraw: null,
    milestonesClaimed: 0,
    multiplier: options.multiplier ?? 1,
    active: true,
    won: false,
    blocked: false,
    reward: 0,
    log: [],
    flash: null,
    failure: null,
    startedAt: Date.now(),
    nextEventId: 1,
  };

  drawDeck(g);
  drawTraps(g, options.trapCount ?? TRAP_COUNT);
  g.current = g.deck[0];
  g.next = g.deck[1];

  addEvent(g, 'neutral', 'Run live', '18 unique numbers drawn · five traps are visible from the start');
  return g;
}

function drawDeck(g: GameState) {
  const used = new Set<number>();
  for (let i = 0; i < SLOT_COUNT; i++) {
    let n = 0;
    do {
      n = randomInt(g, 999) + 1;
    } while (used.has(n));
    used.add(n);
    g.deck.push(n);
  }
}

function drawTraps(g: GameState, count: number) {
  const usedSlots = new Set<number>();
  const max = Math.max(0, Math.min(SLOT_COUNT, count));
  for (let i = 0; i < max; i++) {
    let slot = 0;
    do {
      slot = randomInt(g, SLOT_COUNT);
    } while (usedSlots.has(slot));
    usedSlots.add(slot);
    g.traps[slot] = TRAPS[randomInt(g, TRAPS.length)].id;
  }
}

export function validSlots(g: GameState): boolean[] {
  return g.slots.map((value, index) => value === null && isPlaceable(g, index, g.current));
}

export function isPlaceable(g: GameState, slot: number, value = g.current): boolean {
  if (slot < 0 || slot >= SLOT_COUNT || g.slots[slot] !== null) return false;
  for (let i = slot - 1; i >= 0; i--) {
    const left = g.slots[i];
    if (left !== null) {
      if (left > value) return false;
      break;
    }
  }
  for (let i = slot + 1; i < SLOT_COUNT; i++) {
    const right = g.slots[i];
    if (right !== null) {
      if (right < value) return false;
      break;
    }
  }
  return true;
}

export function canPlaceAnywhere(g: GameState, value = g.current): boolean {
  return g.slots.some((v, index) => v === null && isPlaceable(g, index, value));
}

export function unusedPowerCount(g: GameState): number {
  return g.powers.filter((p) => p && !p.used).length;
}

export function usablePowerCount(g: GameState): number {
  return g.powers.filter((_, index) => canUsePower(g, index)).length;
}

export function projectedReward(g: GameState): number {
  return rewardFor(g.placed, g.multiplier);
}

export function finishReward(g: GameState): number {
  return g.active ? projectedReward(g) : g.reward;
}

export function placeNumber(state: GameState, slot: number): GameState {
  if (!state.active || state.pendingDraw) throw new Error('The run is not accepting placements.');
  if (!isPlaceable(state, slot)) throw new Error('That slot would break ascending order.');

  const g = clone(state);
  g.flash = null;
  const number = g.current;
  g.slots[slot] = number;
  g.placed++;
  g.blocked = false;
  g.flash = { kind: 'place', slot, nonce: g.nextEventId };
  addEvent(g, 'good', `Placed ${number}`, `Slot ${slot + 1} · ${g.placed} of 18 filled`, slot);

  if (g.traps[slot] && !g.trapUsed[slot]) {
    activateTrap(g, slot, 0);
  }

  if (g.placed < SLOT_COUNT) {
    g.current = g.next;
    if (g.cursor < SLOT_COUNT) {
      g.next = g.deck[g.cursor];
      g.cursor++;
    } else {
      g.next = 0;
    }
  }

  if (g.placed >= SLOT_COUNT) {
    finish(g, true, 'won');
    return g;
  }

  offerMilestone(g);
  if (!g.pendingDraw) evaluate(g);
  return g;
}

export function choosePower(state: GameState, index: number): GameState {
  if (!state.pendingDraw) throw new Error('No power-up draw is pending.');
  if (index < 0 || index > 1) throw new Error('Invalid draw choice.');

  const g = clone(state);
  const chosen = g.pendingDraw![index];
  const free = g.powers.findIndex((p) => p === null);
  if (free < 0) throw new Error('All power slots are full.');

  g.powers[free] = { id: chosen, used: false };
  g.pendingDraw = null;
  g.flash = { kind: 'power', nonce: g.nextEventId };
  addEvent(
    g,
    'power',
    `${POWER_BY_ID[chosen].name} banked`,
    `${POWER_BY_ID[chosen].description} Slot ${free + 1} is armed.`,
  );
  evaluate(g);
  return g;
}

export function canUsePower(g: GameState, index: number): boolean {
  const power = g.powers[index];
  if (!power || power.used || !g.active || g.pendingDraw) return false;
  switch (power.id) {
    case 'boostHigh':
      return g.current < 999;
    case 'boostLow':
      return g.current > 1;
    case 'swap':
      return g.next > 0;
    case 'doubleUp':
      return g.current !== 999;
    case 'halve':
      return g.current !== 1;
    case 'mirror':
      return g.current !== 500;
    default:
      return true;
  }
}

export function usePower(state: GameState, index: number): GameState {
  if (!canUsePower(state, index)) throw new Error('That power-up cannot be used right now.');
  const g = clone(state);
  const power = g.powers[index]!;
  const before = g.current;
  let updated = g.current;

  switch (power.id) {
    case 'reroll': {
      do {
        updated = randomInt(g, 999) + 1;
      } while (updated === before);
      break;
    }
    case 'doubleUp':
      updated = Math.min(999, before * 2);
      break;
    case 'halve':
      updated = Math.max(1, Math.floor(before / 2));
      break;
    case 'boostHigh': {
      const span = 999 - before;
      updated = before + 1 + randomInt(g, span);
      break;
    }
    case 'boostLow':
      updated = 1 + randomInt(g, before - 1);
      break;
    case 'mirror':
      updated = 1000 - before;
      break;
    case 'swap': {
      const oldNext = g.next;
      g.current = oldNext;
      g.next = before;
      updated = g.current;
      break;
    }
  }

  if (power.id !== 'swap') g.current = updated;
  power.used = true;
  g.flash = { kind: 'power', nonce: g.nextEventId };
  addEvent(
    g,
    'power',
    `${POWER_BY_ID[power.id].name} deployed`,
    power.id === 'swap' ? `Up next is now ${g.next}` : `${before} → ${updated}`,
  );

  evaluate(g);
  return g;
}

export function resign(state: GameState): GameState {
  if (!state.active) return state;
  const g = clone(state);
  addEvent(g, 'neutral', 'Run banked', 'You ended the run and claimed the partial reward.');
  finish(g, false, 'resigned');
  return g;
}

function offerMilestone(g: GameState) {
  let bit = 0;
  let milestone = 0;
  if (g.placed >= MILESTONES[0] && (g.milestonesClaimed & 1) === 0) {
    bit = 1;
    milestone = MILESTONES[0];
  } else if (g.placed >= MILESTONES[1] && (g.milestonesClaimed & 2) === 0) {
    bit = 2;
    milestone = MILESTONES[1];
  } else if (g.placed >= MILESTONES[2] && (g.milestonesClaimed & 4) === 0) {
    bit = 4;
    milestone = MILESTONES[2];
  } else {
    return;
  }

  g.milestonesClaimed |= bit;
  const first = POWERS[randomInt(g, POWERS.length)].id;
  let second = first;
  while (second === first) second = POWERS[randomInt(g, POWERS.length)].id;
  g.pendingDraw = [first, second];
  g.flash = { kind: 'draw', nonce: g.nextEventId };
  addEvent(g, 'milestone', `Gem unlocked at ${milestone}`, 'Choose one of two power-ups to bank', undefined);
}

function evaluate(g: GameState) {
  if (!g.active) return;
  if (g.placed >= SLOT_COUNT) {
    finish(g, true, 'won');
    return;
  }
  if (g.pendingDraw) return;

  if (canPlaceAnywhere(g, g.current)) {
    g.blocked = false;
    return;
  }

  g.blocked = true;
  if (usablePowerCount(g) === 0) {
    finish(g, false, 'blocked');
  } else {
    addEvent(g, 'bad', 'Board locked', 'No legal slot for this number. Spend a power-up to break the deadlock.');
  }
}

function finish(g: GameState, won: boolean, reason: 'won' | GameFailureReason) {
  if (!g.active) return;
  g.active = false;
  g.won = won;
  g.blocked = false;
  g.failure = won
    ? null
    : { number: g.current, level: g.placed, reason: reason === 'resigned' ? 'resigned' : 'blocked' };
  g.reward = rewardFor(g.placed, g.multiplier);
  g.finishedAt = Date.now();
  g.flash = { kind: 'finish', nonce: g.nextEventId };
  addEvent(
    g,
    won ? 'good' : 'bad',
    won ? 'Full board. Run complete.' : 'The board closed.',
    `${g.placed}/18 filled · ${g.reward} OG ${won ? 'unlocked' : 'banked'}`,
  );
}

function activateTrap(g: GameState, slot: number, depth: number) {
  if (depth > 8) return;
  const trap = g.traps[slot];
  if (!trap || g.trapUsed[slot]) return;

  g.trapUsed[slot] = true;
  g.flash = { kind: 'trap', slot, trap, nonce: g.nextEventId };
  addEvent(g, 'trap', `${TRAP_BY_ID[trap].name} triggered`, TRAP_BY_ID[trap].description, slot);

  if (trap === 'bomb') {
    const { left, right } = neighbours(g, slot);
    if (left >= 0) rerollSlot(g, left, 'bomb');
    if (right >= 0) rerollSlot(g, right, 'bomb');
  } else if (trap === 'lucky') {
    rerollSlot(g, slot, 'lucky');
  } else if (trap === 'magnet') {
    const first = neighbours(g, slot);
    if (first.left >= 0) {
      const target = slot - 1;
      if (target > first.left && g.slots[target] === null) moveNumber(g, first.left, target, depth);
    }
    const second = neighbours(g, slot);
    if (second.right >= 0) {
      const target = slot + 1;
      if (target < second.right && g.slots[target] === null) moveNumber(g, second.right, target, depth);
    }
  } else if (trap === 'ufo') {
    const destination = randomEmptySlot(g, slot);
    if (destination !== -1) {
      g.traps[slot] = null;
      g.traps[destination] = 'ufo';
      g.trapUsed[destination] = true;
      addEvent(g, 'trap', 'UFO relocated', `The spent trap drifted to slot ${destination + 1}.`, destination);
    }
  } else if (trap === 'windy') {
    const { left, right } = neighbours(g, slot);
    if (left > 0 && g.slots[left - 1] === null) moveNumber(g, left, left - 1, depth);
    if (right >= 0 && right < SLOT_COUNT - 1 && g.slots[right + 1] === null) {
      moveNumber(g, right, right + 1, depth);
    }
  }
}

function rerollSlot(g: GameState, slot: number, source: 'bomb' | 'lucky') {
  const previous = g.slots[slot];
  if (previous === null) return;

  let low = 1;
  let high = 999;
  for (let i = slot - 1; i >= 0; i--) {
    if (g.slots[i] !== null) {
      low = g.slots[i]!;
      break;
    }
  }
  for (let i = slot + 1; i < SLOT_COUNT; i++) {
    if (g.slots[i] !== null) {
      high = g.slots[i]!;
      break;
    }
  }
  if (high < low) return;

  const updated = high === low ? low : low + randomInt(g, high - low + 1);
  g.slots[slot] = updated;
  addEvent(
    g,
    'trap',
    source === 'bomb' ? `Bomb reroll · slot ${slot + 1}` : `Lucky reroll · slot ${slot + 1}`,
    updated === previous ? `${previous} landed on the same value` : `${previous} → ${updated}`,
    slot,
  );
}

function moveNumber(g: GameState, from: number, to: number, depth: number) {
  if (g.slots[from] === null || g.slots[to] !== null) return;
  const number = g.slots[from]!;
  g.slots[from] = null;
  g.slots[to] = number;
  addEvent(g, 'trap', 'Number pulled', `${number} moved from slot ${from + 1} to ${to + 1}`, to);

  if (g.traps[to] && !g.trapUsed[to]) {
    activateTrap(g, to, depth + 1);
  }
}

function neighbours(g: GameState, slot: number): { left: number; right: number } {
  let left = -1;
  let right = -1;
  for (let i = slot - 1; i >= 0; i--) {
    if (g.slots[i] !== null) {
      left = i;
      break;
    }
  }
  for (let i = slot + 1; i < SLOT_COUNT; i++) {
    if (g.slots[i] !== null) {
      right = i;
      break;
    }
  }
  return { left, right };
}

function randomEmptySlot(g: GameState, exclude: number): number {
  const start = randomInt(g, SLOT_COUNT);
  for (let n = 0; n < SLOT_COUNT; n++) {
    const i = (start + n) % SLOT_COUNT;
    if (i !== exclude && g.slots[i] === null && !g.traps[i]) return i;
  }
  return -1;
}

export function applyAction(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'place':
      return placeNumber(state, action.slot);
    case 'choosePower':
      return choosePower(state, action.index);
    case 'usePower':
      return usePower(state, action.index);
    case 'resign':
      return resign(state);
    default:
      return state;
  }
}

export function powerPreview(g: GameState, power: PowerId): string {
  switch (power) {
    case 'reroll':
      return 'New random number, never the same';
    case 'doubleUp':
      return `${g.current} → ${Math.min(999, g.current * 2)}`;
    case 'halve':
      return `${g.current} → ${Math.max(1, Math.floor(g.current / 2))}`;
    case 'boostHigh':
      return g.current >= 999 ? 'Unavailable at 999' : `Draw ${g.current + 1}–999`;
    case 'boostLow':
      return g.current <= 1 ? 'Unavailable at 1' : `Draw 1–${g.current - 1}`;
    case 'mirror':
      return `${g.current} → ${1000 - g.current}`;
    case 'swap':
      return g.next ? `${g.current} ⇄ ${g.next}` : 'No upcoming number';
    default:
      return '';
  }
}

export function nextMilestone(g: GameState): number | null {
  if ((g.milestonesClaimed & 1) === 0) return MILESTONES[0];
  if ((g.milestonesClaimed & 2) === 0) return MILESTONES[1];
  if ((g.milestonesClaimed & 4) === 0) return MILESTONES[2];
  return null;
}

export { BASE_REWARDS };
