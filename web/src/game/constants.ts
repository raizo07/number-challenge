export const SLOT_COUNT = 18;
export const TRAP_COUNT = 5;
export const MAX_POWERS = 3;
export const MULTIPLIERS = [
  { id: 0, name: 'Solo', entries: 1, price: 0.5, multiplier: 1.0, tagline: 'One clean run' },
  { id: 1, name: 'Trio', entries: 3, price: 1.35, multiplier: 1.1, tagline: 'Three shots, +10% rewards' },
  { id: 2, name: 'Five', entries: 5, price: 2.0, multiplier: 1.25, tagline: 'Five runs, +25% rewards' },
  { id: 3, name: 'Ten', entries: 10, price: 3.5, multiplier: 1.5, tagline: 'Ten runs, +50% rewards' },
] as const;

export type BundleId = 0 | 1 | 2 | 3;

export const MILESTONES = [6, 12, 16] as const;

const POWER_META = {
  reroll: {
    id: 'reroll',
    name: 'Reroll',
    short: 'Fresh draw',
    description: 'Discard the current number and draw a new one.',
    glyph: '↻',
    color: 'sky',
  },
  doubleUp: {
    id: 'doubleUp',
    name: 'Double Up',
    short: '×2',
    description: 'Multiply the current number by two. Values cap at 999.',
    glyph: '×2',
    color: 'lime',
  },
  halve: {
    id: 'halve',
    name: 'Halve',
    short: '÷2',
    description: 'Halve the current number, rounded down.',
    glyph: '÷2',
    color: 'sand',
  },
  boostHigh: {
    id: 'boostHigh',
    name: 'Boost High',
    short: '↑',
    description: 'Discard and draw a number higher than the current one.',
    glyph: '↑',
    color: 'mint',
  },
  boostLow: {
    id: 'boostLow',
    name: 'Boost Low',
    short: '↓',
    description: 'Discard and draw a number lower than the current one.',
    glyph: '↓',
    color: 'peach',
  },
  mirror: {
    id: 'mirror',
    name: 'Mirror',
    short: '1000−n',
    description: 'Reflect the number across 500. Complementary value is 1000 − n.',
    glyph: '◇',
    color: 'violet',
  },
  swap: {
    id: 'swap',
    name: 'Swap',
    short: '⇄',
    description: 'Swap the current number with the upcoming number.',
    glyph: '⇄',
    color: 'gold',
  },
} as const;

export type PowerId = keyof typeof POWER_META;

export const POWERS = Object.values(POWER_META);
export const POWER_BY_ID = POWER_META;

const TRAP_META = {
  bomb: {
    id: 'bomb',
    name: 'Bomb',
    glyph: '✦',
    color: 'coral',
    description: 'Rerolls the closest set numbers on both sides. The number placed here stays.',
  },
  lucky: {
    id: 'lucky',
    name: 'Lucky',
    glyph: '✧',
    color: 'gold',
    description: 'Rerolls this tile immediately after a number lands here.',
  },
  magnet: {
    id: 'magnet',
    name: 'Magnet',
    glyph: '⌁',
    color: 'sky',
    description: 'Pulls the two nearest set numbers one step toward this tile. Chain reactions possible.',
  },
  ufo: {
    id: 'ufo',
    name: 'UFO',
    glyph: '◉',
    color: 'violet',
    description: 'After triggering, the trap teleports to a random empty slot. It cannot trigger twice.',
  },
  windy: {
    id: 'windy',
    name: 'Windy',
    glyph: '≋',
    color: 'mint',
    description: 'Pushes the two nearest set numbers one step away from this tile.',
  },
} as const;

export type TrapId = keyof typeof TRAP_META;
export const TRAPS = Object.values(TRAP_META);
export const TRAP_BY_ID = TRAP_META;

export const BASE_REWARDS = [
  0, 0.05, 0.1, 0.2, 0.3, 0.4, 0.6, 0.9, 1.2, 1.6, 2.2, 3, 4, 5.5, 8, 12, 18, 28, 50,
];

export function rewardFor(filled: number, multiplier = 1): number {
  const base = BASE_REWARDS[Math.min(18, Math.max(0, filled))] ?? 0;
  return base * multiplier;
}

export function formatOg(value: number): string {
  if (value === 0) return '0';
  if (value < 0.01) return value.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  if (value < 1) return value.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  if (Number.isInteger(value)) return value.toLocaleString('en-US');
  return value.toFixed(1).replace(/\.0$/, '');
}

export function shortAddress(address?: string | null): string {
  if (!address) return '';
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}
