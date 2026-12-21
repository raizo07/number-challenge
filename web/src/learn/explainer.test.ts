import { describe, expect, it } from 'vitest';
import { createGame, isPlaceable } from '../game/engine';
import { EXPLAINER_STEPS, PLACEMENT_EXAMPLE } from './explainer';

describe('visual How to Play explainer', () => {
  it('walks through the game in five ordered steps', () => {
    expect(EXPLAINER_STEPS.map((step) => step.id)).toEqual(['read', 'place', 'resolve', 'bank', 'lock']);
    expect(EXPLAINER_STEPS.every((step) => step.title && step.body && step.tip && step.eyebrow)).toBe(true);
  });

  it('teaches the important mechanics explicitly', () => {
    const text = EXPLAINER_STEPS.map((step) => `${step.title} ${step.body} ${step.tip}`).join(' ');
    expect(text).toMatch(/equal neighbours/i);
    expect(text).toMatch(/6, 12 and 16/);
    expect(text).toMatch(/power-up/i);
    expect(text).toMatch(/partial reward/i);
  });

  it('uses a legal example whose legal/invalid arrows match the engine', () => {
    const game = createGame({ seed: 1 });
    game.slots = Array.from({ length: 18 }, () => null);
    game.current = PLACEMENT_EXAMPLE.current;
    PLACEMENT_EXAMPLE.slots.forEach((value, index) => {
      game.slots[index] = value;
    });
    PLACEMENT_EXAMPLE.legal.forEach((slot) => expect(isPlaceable(game, slot)).toBe(true));
    PLACEMENT_EXAMPLE.invalid.forEach((slot) => expect(isPlaceable(game, slot)).toBe(false));
  });

  it('accepts equal neighbours', () => {
    const game = createGame({ seed: 2 });
    game.slots = Array.from({ length: 18 }, () => null);
    game.current = 400;
    game.slots[0] = 400;
    expect(isPlaceable(game, 1)).toBe(true);
    game.slots[1] = 500;
    game.current = 500;
    expect(isPlaceable(game, 2)).toBe(true);
  });
});
