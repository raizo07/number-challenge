import { useEffect, useRef, useState } from 'react';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../theme/ThemeProvider';
import { THEME_PREFERENCES, themeLabel, type ThemePreference } from '../theme/theme';

const META: Record<ThemePreference, { label: string; hint: string; Icon: typeof Sun }> = {
  system: { label: 'System', hint: 'Follow your device', Icon: Monitor },
  light: { label: 'Light', hint: 'Daylight board', Icon: Sun },
  dark: { label: 'Dark', hint: 'Midnight board', Icon: Moon },
};

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { preference, resolved, setPreference } = useTheme();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const CurrentIcon = preference === 'system' ? (resolved === 'dark' ? Moon : Sun) : preference === 'dark' ? Moon : Sun;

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

  return (
    <div className="theme-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`theme-toggle ${compact ? 'theme-toggle--compact' : ''}`}
        onClick={() => setOpen((value) => !value)}
        aria-label={`Color theme: ${themeLabel(preference)}. Open theme menu`}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`Theme: ${themeLabel(preference)}`}
      >
        <CurrentIcon size={compact ? 15 : 16} strokeWidth={2.1} aria-hidden="true" />
      </button>
      {open && (
        <div className="theme-menu" role="menu" aria-label="Color theme">
          <span className="theme-menu__label">APPEARANCE</span>
          {THEME_PREFERENCES.map((value) => {
            const { label, hint, Icon } = META[value];
            const selected = preference === value;
            return (
              <button
                role="menuitemradio"
                aria-checked={selected}
                className={`theme-menu__item ${selected ? 'is-selected' : ''}`}
                key={value}
                onClick={() => {
                  setPreference(value);
                  setOpen(false);
                }}
              >
                <span className="theme-menu__icon"><Icon size={15} /></span>
                <span className="theme-menu__copy"><strong>{label}</strong><small>{hint}</small></span>
                {selected && <Check size={14} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
