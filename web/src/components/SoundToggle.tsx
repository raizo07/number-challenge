import { useEffect, useRef, useState } from 'react';
import { Volume1, Volume2, VolumeX } from 'lucide-react';
import { useSound } from '../sound/SoundProvider';

export function SoundToggle({ compact = false }: { compact?: boolean }) {
  const { enabled, volume, setEnabled, setVolume, unlock } = useSound();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const muted = !enabled || volume <= 0;
  const Icon = muted ? VolumeX : volume < 0.55 ? Volume1 : Volume2;

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggleOpen = () => {
    unlock();
    setOpen((value) => !value);
  };

  return (
    <div className="sound-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`sound-toggle ${compact ? 'sound-toggle--compact' : ''}`}
        onClick={toggleOpen}
        aria-label={muted ? 'Sound is muted. Open sound controls' : `Sound at ${Math.round(volume * 100)}%. Open sound controls`}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={muted ? 'Sound off' : `Sound ${Math.round(volume * 100)}%`}
      >
        <Icon size={compact ? 16 : 17} strokeWidth={2.1} aria-hidden="true" />
      </button>
      {open && (
        <div className="sound-menu" role="dialog" aria-label="Sound controls">
          <div className="sound-menu__head">
            <span className="sound-menu__label">SOUND</span>
            <button
              type="button"
              className={`sound-switch ${enabled ? 'is-on' : ''}`}
              role="switch"
              aria-checked={enabled}
              aria-label="Sound effects"
              onClick={() => {
                unlock();
                setEnabled(!enabled);
              }}
            >
              <span />
            </button>
          </div>
          <div className="sound-menu__row">
            <span>{enabled ? 'Effects on' : 'Effects muted'}</span>
            <span className="sound-menu__value">{Math.round(volume * 100)}%</span>
          </div>
          <input
            className="sound-slider"
            aria-label="Sound volume"
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={volume}
            disabled={!enabled}
            onChange={(event) => setVolume(Number(event.target.value))}
          />
          <div className="sound-menu__foot">
            {enabled ? 'Short cues for placements, traps, gems and settlement.' : 'Turn effects back on to hear the board.'}
          </div>
        </div>
      )}
    </div>
  );
}
