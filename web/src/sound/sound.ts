import type { GameState } from '../game/engine';

export const SOUND_STORAGE_KEY = 'slotline:sound:v1';
export const LEGACY_SOUND_STORAGE_KEY = 'number-challenge:sound:v1';

export type SoundCue = 'place' | 'trap' | 'gem' | 'power' | 'blocked' | 'win' | 'lose';

export interface SoundSettings {
  enabled: boolean;
  volume: number;
}

export const DEFAULT_SOUND_SETTINGS: SoundSettings = {
  enabled: true,
  volume: 0.6,
};

export function clampVolume(value: unknown): number {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return DEFAULT_SOUND_SETTINGS.volume;
  return Math.min(1, Math.max(0, number));
}

export function normalizeSoundSettings(value: unknown): SoundSettings {
  if (!value || typeof value !== 'object') return { ...DEFAULT_SOUND_SETTINGS };
  const candidate = value as Partial<SoundSettings>;
  return {
    enabled: candidate.enabled !== false,
    volume: clampVolume(candidate.volume ?? DEFAULT_SOUND_SETTINGS.volume),
  };
}

export function readSoundSettings(storage?: Pick<Storage, 'getItem'> & Partial<Pick<Storage, 'setItem'>>): SoundSettings {
  try {
    const raw = storage?.getItem(SOUND_STORAGE_KEY) ?? storage?.getItem(LEGACY_SOUND_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SOUND_SETTINGS };
    const settings = normalizeSoundSettings(JSON.parse(raw));
    if (!storage?.getItem(SOUND_STORAGE_KEY)) storage?.setItem?.(SOUND_STORAGE_KEY, JSON.stringify(settings));
    return settings;
  } catch {
    return { ...DEFAULT_SOUND_SETTINGS };
  }
}

export function writeSoundSettings(
  storage: Pick<Storage, 'setItem'> | undefined,
  settings: SoundSettings,
): void {
  try {
    storage?.setItem(SOUND_STORAGE_KEY, JSON.stringify(normalizeSoundSettings(settings)));
  } catch {
    // Private browsing or blocked storage: keep working in memory.
  }
}

function usedPowerCount(game: GameState): number {
  return game.powers.filter((power) => power?.used).length;
}

function newLog(game: GameState, previous: GameState) {
  const seen = new Set(previous.log.map((entry) => entry.id));
  return game.log.filter((entry) => !seen.has(entry.id));
}

/**
 * Turn a state transition into the cues a player should hear. This is pure so
 * the sound layer never has to know about game rules or React rendering.
 */
export function cuesForTransition(previous: GameState | null, game: GameState): SoundCue[] {
  if (!previous) return [];
  if (previous.runId !== game.runId) return [];
  if (!previous.active && game.active) return [];
  if (!previous.active && !game.active) return [];
  if (game.placed < previous.placed) return [];

  if (previous.active && !game.active) return [game.won ? 'win' : 'lose'];

  const cues: SoundCue[] = [];
  const freshLogs = newLog(game, previous);

  if (game.placed > previous.placed) cues.push('place');
  if (freshLogs.some((entry) => entry.tone === 'trap')) cues.push('trap');
  if (!previous.pendingDraw && game.pendingDraw) cues.push('gem');
  if (previous.pendingDraw && !game.pendingDraw && game.powers.filter(Boolean).length > previous.powers.filter(Boolean).length) {
    cues.push('power');
  }
  if (usedPowerCount(game) > usedPowerCount(previous)) cues.push('power');
  if (game.blocked && !previous.blocked) cues.push('blocked');

  return [...new Set(cues)];
}

/* -------------------------------------------------------------------------- */
/*                              Web Audio engine                              */
/* -------------------------------------------------------------------------- */

type AudioContextConstructor = typeof AudioContext;

interface SoundEngine {
  unlock(): void;
  play(cue: SoundCue, volume: number): void;
}

export function createSoundEngine(): SoundEngine | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
  if (!Ctor) return null;

  let context: AudioContext | null = null;

  function getContext(): AudioContext {
    context ??= new Ctor();
    return context;
  }

  function tone(
    ctx: AudioContext,
    destination: AudioNode,
    frequency: number,
    start: number,
    duration: number,
    options: { type?: OscillatorType; gain?: number; endFrequency?: number } = {},
  ) {
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = options.type ?? 'sine';
    oscillator.frequency.setValueAtTime(frequency, start);
    if (options.endFrequency) {
      oscillator.frequency.exponentialRampToValueAtTime(options.endFrequency, start + duration);
    }
    const peak = Math.max(0.0001, options.gain ?? 0.18);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }

  const patterns: Record<SoundCue, (ctx: AudioContext, bus: AudioNode, now: number) => void> = {
    place: (ctx, bus, now) => {
      tone(ctx, bus, 620, now, 0.13, { type: 'triangle', gain: 0.16 });
      tone(ctx, bus, 930, now + 0.055, 0.14, { type: 'sine', gain: 0.1 });
    },
    trap: (ctx, bus, now) => {
      tone(ctx, bus, 145, now, 0.32, { type: 'sawtooth', gain: 0.16, endFrequency: 72 });
      tone(ctx, bus, 96, now + 0.07, 0.24, { type: 'square', gain: 0.06, endFrequency: 54 });
    },
    gem: (ctx, bus, now) => {
      [659, 880, 1319].forEach((frequency, index) => {
        tone(ctx, bus, frequency, now + index * 0.075, 0.22, { type: 'sine', gain: 0.13 });
      });
    },
    power: (ctx, bus, now) => {
      tone(ctx, bus, 260, now, 0.26, { type: 'triangle', gain: 0.14, endFrequency: 920 });
    },
    blocked: (ctx, bus, now) => {
      tone(ctx, bus, 170, now, 0.16, { type: 'square', gain: 0.09, endFrequency: 110 });
      tone(ctx, bus, 140, now + 0.12, 0.22, { type: 'sawtooth', gain: 0.08, endFrequency: 78 });
    },
    win: (ctx, bus, now) => {
      [523, 659, 784, 1047, 1319].forEach((frequency, index) => {
        tone(ctx, bus, frequency, now + index * 0.095, 0.35, { type: 'triangle', gain: 0.15 });
      });
    },
    lose: (ctx, bus, now) => {
      [392, 294, 196].forEach((frequency, index) => {
        tone(ctx, bus, frequency, now + index * 0.16, 0.34, { type: 'triangle', gain: 0.14 });
      });
    },
  };

  return {
    unlock() {
      try {
        const ctx = getContext();
        if (ctx.state === 'suspended') void ctx.resume();
      } catch {
        // Audio is an enhancement; ignore failures.
      }
    },
    play(cue, volume) {
      if (volume <= 0) return;
      try {
        const ctx = getContext();
        if (ctx.state === 'suspended') void ctx.resume();
        const bus = ctx.createGain();
        bus.gain.value = Math.min(1, Math.max(0, volume)) * 0.45;
        bus.connect(ctx.destination);
        patterns[cue](ctx, bus, ctx.currentTime + 0.01);
      } catch {
        // Audio is an enhancement; ignore failures.
      }
    },
  };
}
