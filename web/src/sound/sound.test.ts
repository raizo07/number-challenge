import { describe, expect, it } from 'vitest';
import { createGame, placeNumber } from '../game/engine';
import {
  LEGACY_SOUND_STORAGE_KEY,
  SOUND_STORAGE_KEY,
  clampVolume,
  createSoundEngine,
  cuesForTransition,
  normalizeSoundSettings,
  readSoundSettings,
  writeSoundSettings,
  type SoundSettings,
} from './sound';

const settings: SoundSettings = { enabled: true, volume: 0.6 };

describe('sound settings', () => {
  it('clamps volume into the useful range', () => {
    expect(clampVolume(2)).toBe(1);
    expect(clampVolume(-1)).toBe(0);
    expect(clampVolume('0.35')).toBe(0.35);
    expect(clampVolume(Number.NaN)).toBe(0.6);
  });

  it('normalizes missing or malformed settings', () => {
    expect(normalizeSoundSettings(null)).toEqual(settings);
    expect(normalizeSoundSettings({ enabled: false, volume: 4 })).toEqual({ enabled: false, volume: 1 });
    expect(normalizeSoundSettings({ enabled: 'nope', volume: 'oops' })).toEqual(settings);
  });

  it('persists and restores settings, while tolerating blocked storage', () => {
    const store: Record<string, string> = {};
    writeSoundSettings(
      {
        setItem: (key, value) => {
          store[key] = value;
        },
      },
      { enabled: false, volume: 0.25 },
    );
    expect(JSON.parse(store[SOUND_STORAGE_KEY])).toEqual({ enabled: false, volume: 0.25 });
    expect(readSoundSettings({ getItem: (key) => store[key] ?? null })).toEqual({ enabled: false, volume: 0.25 });
    expect(readSoundSettings({ getItem: () => 'not json' })).toEqual(settings);
    expect(() => writeSoundSettings({ setItem: () => { throw new Error('blocked'); } }, settings)).not.toThrow();
  });

  it('migrates previous sound settings to the Slotline key', () => {
    const data: Record<string, string> = { [LEGACY_SOUND_STORAGE_KEY]: JSON.stringify({ enabled: false, volume: 0.2 }) };
    const storage = {
      getItem: (key: string) => data[key] ?? null,
      setItem: (key: string, value: string) => { data[key] = value; },
    };
    expect(readSoundSettings(storage)).toEqual({ enabled: false, volume: 0.2 });
    expect(JSON.parse(data[SOUND_STORAGE_KEY])).toEqual({ enabled: false, volume: 0.2 });
  });

  it('returns no audio engine in a non-browser environment', () => {
    expect(createSoundEngine()).toBeNull();
  });
});

describe('game sound cues', () => {
  const make = () => createGame({ seed: 1234 });

  it('is quiet for mounting, identical states, and new runs', () => {
    const game = make();
    expect(cuesForTransition(null, game)).toEqual([]);
    expect(cuesForTransition(game, { ...game })).toEqual([]);
    expect(cuesForTransition({ ...game, active: false }, game)).toEqual([]);
    expect(cuesForTransition(game, { ...game, runId: 'different', placed: 1 })).toEqual([]);
  });

  it('sounds a placement and a trap when a trap fires', () => {
    const game = make();
    const placed = { ...game, placed: 1, log: [...game.log, { id: 999, tone: 'good' as const, title: 'Placed' }] };
    expect(cuesForTransition(game, placed)).toContain('place');
    const trapped = { ...placed, log: [...placed.log, { id: 1000, tone: 'trap' as const, title: 'Trap' }] };
    expect(cuesForTransition(placed, trapped)).toContain('trap');
  });

  it('sounds gem offers, power banking, deadlocks, and settlement', () => {
    const game = make();
    expect(cuesForTransition(game, { ...game, pendingDraw: ['reroll', 'mirror'] })).toContain('gem');

    const offered = { ...game, pendingDraw: ['reroll', 'mirror'] as ['reroll', 'mirror'], powers: [null, null, null] };
    const banked = { ...offered, pendingDraw: null, powers: [{ id: 'mirror' as const, used: false }, null, null] };
    expect(cuesForTransition(offered, banked)).toContain('power');
    expect(cuesForTransition({ ...game, blocked: false }, { ...game, blocked: true })).toContain('blocked');
    expect(cuesForTransition(game, { ...game, active: false, won: true })).toEqual(['win']);
    expect(cuesForTransition(game, { ...game, active: false, won: false })).toEqual(['lose']);
  });

  it('sounds a power-up when it is consumed', () => {
    const game = make();
    const powered = {
      ...game,
      powers: [{ id: 'reroll' as const, used: true }, null, null],
    };
    expect(cuesForTransition(game, powered)).toContain('power');
  });
});
