export type ExplainerStepId = 'read' | 'place' | 'resolve' | 'bank' | 'lock';

export interface ExplainerStep {
  id: ExplainerStepId;
  eyebrow: string;
  title: string;
  body: string;
  tip: string;
}

export const EXPLAINER_STEPS: ExplainerStep[] = [
  {
    id: 'read',
    eyebrow: 'STEP 1 · READ',
    title: 'You always see two numbers.',
    body: 'The big yellow card is the number you must place now. The small card is a one-card peek at what comes next—use it to choose which gap to keep open.',
    tip: 'Every run uses 18 unique numbers from 1 to 999.',
  },
  {
    id: 'place',
    eyebrow: 'STEP 2 · PLACE',
    title: 'Low goes left. High goes right.',
    body: 'Tap any empty slot where the number fits between its nearest filled neighbours. Equal neighbours are legal. A number that is too small for a gap simply cannot go there.',
    tip: 'Leave at least one open slot on both sides of your first placement.',
  },
  {
    id: 'resolve',
    eyebrow: 'STEP 3 · RESOLVE',
    title: 'Then the trap fires.',
    body: 'Some slots carry one-use traps, visible from turn one. A Bomb rerolls its neighbours, Windy pushes them away, and a Magnet can pull one number onto another trap for a chain reaction.',
    tip: 'The number you placed stays put when a Bomb fires. Only its neighbours change.',
  },
  {
    id: 'bank',
    eyebrow: 'STEP 4 · BANK',
    title: 'A gem gives you two tools. Keep one.',
    body: 'At 6, 12 and 16 filled slots, a gem opens. Two power-ups are offered and you bank exactly one. You can hold three, and every power-up is consumed after one use.',
    tip: 'Power-ups change the draw; they never place the number for you.',
  },
  {
    id: 'lock',
    eyebrow: 'STEP 5 · BREAK THE LOCK',
    title: 'Blocked? A power-up is your last slot.',
    body: 'When the current number fits nowhere, spend a power-up to change it. If no usable power-up remains, the board closes and the run pays its partial reward automatically.',
    tip: 'The win is 18/18 in order. The safety net is partial credit for every filled slot.',
  },
];

export const PLACEMENT_EXAMPLE: {
  current: number;
  slots: (number | null)[];
  legal: number[];
  invalid: number[];
} = {
  current: 88,
  slots: [12, 67, null, null, 246, null],
  legal: [2, 3],
  invalid: [5],
};
