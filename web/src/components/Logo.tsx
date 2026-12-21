import { type CSSProperties } from 'react';

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`logo ${compact ? 'logo--compact' : ''}`}>
      <span className="logo-mark" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
      </span>
      <span className="logo-type">
        <span className="logo-number">SLOTLINE</span>
        <span className="logo-subtitle">SKILL GAME</span>
      </span>
    </span>
  );
}

export function CeloMark({ style }: { style?: CSSProperties }) {
  return (
    <svg
      className="celo-mark"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      style={style}
    >
      <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="3" />
      <path d="M22.5 10.5a8.2 8.2 0 1 0 0 11" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}
