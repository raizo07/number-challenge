import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createSoundEngine,
  readSoundSettings,
  writeSoundSettings,
  type SoundCue,
  type SoundSettings,
} from './sound';

interface SoundContextValue extends SoundSettings {
  setEnabled: (enabled: boolean) => void;
  setVolume: (volume: number) => void;
  toggle: () => void;
  play: (cues: SoundCue | SoundCue[]) => void;
  unlock: () => void;
}

const SoundContext = createContext<SoundContextValue | null>(null);

export function SoundProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<SoundSettings>(() =>
    readSoundSettings(typeof window !== 'undefined' ? window.localStorage : undefined),
  );
  const engineRef = useRef<ReturnType<typeof createSoundEngine>>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  if (!engineRef.current && typeof window !== 'undefined') {
    engineRef.current = createSoundEngine();
  }

  const persist = useCallback((next: SoundSettings) => {
    setSettings(next);
    writeSoundSettings(typeof window !== 'undefined' ? window.localStorage : undefined, next);
  }, []);

  const setEnabled = useCallback(
    (enabled: boolean) => persist({ ...settingsRef.current, enabled }),
    [persist],
  );

  const setVolume = useCallback(
    (volume: number) => {
      const normalized = Math.min(1, Math.max(0, Number.isFinite(volume) ? volume : 0));
      persist({ ...settingsRef.current, volume: normalized });
    },
    [persist],
  );

  const toggle = useCallback(() => {
    const next = { ...settingsRef.current, enabled: !settingsRef.current.enabled };
    persist(next);
    if (next.enabled) engineRef.current?.unlock();
  }, [persist]);

  const unlock = useCallback(() => {
    engineRef.current?.unlock();
  }, []);

  const play = useCallback((cues: SoundCue | SoundCue[]) => {
    const current = settingsRef.current;
    if (!current.enabled || current.volume <= 0) return;
    const list = Array.isArray(cues) ? cues : [cues];
    list.forEach((cue, index) => {
      if (index === 0) engineRef.current?.play(cue, current.volume);
      else {
        window.setTimeout(() => {
          const latest = settingsRef.current;
          if (latest.enabled && latest.volume > 0) engineRef.current?.play(cue, latest.volume);
        }, index * 180);
      }
    });
  }, []);

  useEffect(() => {
    const handle = () => engineRef.current?.unlock();
    window.addEventListener('pointerdown', handle, { once: true, capture: true });
    window.addEventListener('keydown', handle, { once: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', handle, { capture: true });
      window.removeEventListener('keydown', handle, { capture: true });
    };
  }, []);

  const value = useMemo(
    () => ({
      ...settings,
      setEnabled,
      setVolume,
      toggle,
      play,
      unlock,
    }),
    [play, setEnabled, setVolume, settings, toggle, unlock],
  );

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
}

export function useSound(): SoundContextValue {
  const context = useContext(SoundContext);
  if (!context) throw new Error('useSound must be used inside SoundProvider');
  return context;
}
