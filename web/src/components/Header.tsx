import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, Copy, LogOut, Wallet } from 'lucide-react';
import { Logo, CeloMark } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import { SoundToggle } from './SoundToggle';
import { shortAddress } from '../game/constants';
import type { WalletApi } from '../chain/useWallet';
import { EXPLORER_URL, HAS_EXPLORER, TARGET_CHAIN } from '../chain/config';

export function WalletButton({ wallet, compact = false }: { wallet: WalletApi; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const listener = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', listener);
    return () => document.removeEventListener('mousedown', listener);
  }, []);

  if (!wallet.address) {
    return (
      <button
        className={`wallet-btn ${compact ? 'wallet-btn--compact' : ''}`}
        onClick={wallet.connect}
        disabled={wallet.connecting}
      >
        <span className="wallet-dot" />
        <span className="wallet-btn__text">{wallet.connecting ? 'CONNECTING' : compact ? 'CONNECT' : 'CONNECT WALLET'}</span>
        <Wallet size={15} className="wallet-btn__wallet-icon" />
      </button>
    );
  }

  return (
    <div className="wallet-wrap" ref={ref}>
      <button className={`wallet-btn wallet-btn--connected ${compact ? 'wallet-btn--compact' : ''}`} onClick={() => setOpen((v) => !v)}>
        <span className={`wallet-dot ${wallet.isWrongNetwork ? 'wallet-dot--warn' : ''}`} />
        <span className="wallet-btn__text wallet-address">{shortAddress(wallet.address)}</span>
        <Wallet size={15} className="wallet-btn__wallet-icon" />
        <ChevronDown size={14} className={`wallet-btn__chevron ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="wallet-menu">
          <div className="wallet-menu__head">
            <span className="micro-label">CONNECTED</span>
            <span className="network-pill">
              <CeloMark style={{ width: 12, height: 12 }} />
              {TARGET_CHAIN.name}
            </span>
          </div>
          <div className="wallet-menu__address">
            <code>{wallet.address}</code>
            <button
              aria-label="Copy wallet address"
              onClick={async () => {
                await navigator.clipboard.writeText(wallet.address!);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1200);
              }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </button>
          </div>
          {wallet.isWrongNetwork && (
            <button className="wallet-menu__item wallet-menu__item--warn" onClick={() => wallet.connect()}>
              Switch to {TARGET_CHAIN.name}
            </button>
          )}
          {HAS_EXPLORER && (
            <a className="wallet-menu__item" href={`${EXPLORER_URL}/address/${wallet.address}`} target="_blank" rel="noreferrer">
              View on explorer <ArrowUpRight size={14} />
            </a>
          )}
          <button className="wallet-menu__item" onClick={() => { wallet.disconnect(); setOpen(false); }}>
            Disconnect <LogOut size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

export function Header({
  wallet,
  onHowTo,
  onPractice,
  onStats,
}: {
  wallet: WalletApi;
  onHowTo: () => void;
  onPractice: () => void;
  onStats: () => void;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`site-header ${scrolled ? 'site-header--scrolled' : ''}`}>
      <div className="site-header__inner">
        <a className="brand-link" href="#top" aria-label="Number Challenge home">
          <Logo />
        </a>
        <nav className={`site-nav ${mobileOpen ? 'site-nav--open' : ''}`}>
          <a href="#arena" onClick={() => setMobileOpen(false)}>Arena</a>
          <a href="#leaderboard" onClick={() => setMobileOpen(false)}>Leaderboard</a>
          <a href="#mechanics" onClick={() => setMobileOpen(false)}>Power-ups</a>
          <a href="#proof" onClick={() => setMobileOpen(false)}>Fairness</a>
          <button onClick={() => { onStats(); setMobileOpen(false); }}>My stats</button>
          <button onClick={() => { onHowTo(); setMobileOpen(false); }}>How to play</button>
        </nav>
        <div className="site-header__actions">
          <button className="header-practice" onClick={onPractice}>
            Practice <ArrowUpRight size={14} />
          </button>
          <ThemeToggle />
          <SoundToggle />
          <WalletButton wallet={wallet} />
          <button className="mobile-menu-btn" aria-label="Toggle menu" onClick={() => setMobileOpen((v) => !v)}>
            <span />
            <span />
          </button>
        </div>
      </div>
    </header>
  );
}
