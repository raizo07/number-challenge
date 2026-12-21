import { useEffect, useRef } from 'react';
import type { GameState } from '../game/engine';
import { useSound } from './SoundProvider';
import { cuesForTransition } from './sound';

/** Converts the visible game-state transitions into sound cues. */
export function useGameSounds(game: GameState | null): void {
  const previous = useRef<GameState | null>(null);
  const { play } = useSound();

  useEffect(() => {
    if (!game) {
      previous.current = null;
      return;
    }
    const cues = cuesForTransition(previous.current, game);
    previous.current = game;
    if (cues.length > 0) play(cues);
  }, [game, play]);
}
