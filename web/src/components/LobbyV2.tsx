import {
  ArrowLeftRight,
  ArrowUpRight,
  ChevronRight,
  CircleHelp,
  MousePointerClick,
  Play,
  Trophy,
} from 'lucide-react';
import { Logo, CeloMark } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import { SoundToggle } from './SoundToggle';
import type { PracticeStats } from '../game/storage';

export function LobbyV2({
  practiceStats,
  savedRun,
  onPractice,
  onResume,
  onHowTo,
  onStats,
  onShowV1,
  onOpenArena,
}: {
  practiceStats: PracticeStats;
  savedRun: boolean;
  onPractice: () => void;
  onResume: () => void;
  onHowTo: () => void;
  onStats: () => void;
  onShowV1: () => void;
  onOpenArena: () => void;
}) {
  const hasStats = practiceStats.runs > 0;

  return (
    <div className="v2-shell" id="top">
      <header className="v2-header">
        <div className="v2-header__inner">
          <a className="brand-link" href="#top" aria-label="Slotline home">
            <Logo />
          </a>
          <div className="v2-header__actions">
            <button className="v2-header__link" onClick={onHowTo}>How to play</button>
            {hasStats && (
              <button className="v2-header__link v2-header__link--stats" onClick={onStats}>My stats</button>
            )}
            <ThemeToggle />
            <SoundToggle />
            <button className="v2-help-icon icon-btn" onClick={onHowTo} aria-label="How to play">
              <CircleHelp size={17} />
            </button>
            <button
              className="v2-version-btn"
              onClick={onShowV1}
              aria-label="Open the V1 classic page"
              title="Open the V1 classic page"
            >
              V1
            </button>
          </div>
        </div>
      </header>

      <main className="v2-main">
        <section className="v2-hero">
          <span className="v2-kicker"><i /> FREE TO PLAY · NO WALLET</span>
          <h1 className="v2-title">
            <span className="v2-title__top">LUCK HAS</span>
            <span className="v2-title__bottom">no <em>slots.</em></span>
          </h1>
          <p className="v2-lede">
            Tap a glowing slot. Keep the numbers in order.
            <br className="v2-lede__break" /> That&apos;s the whole game.
          </p>
          <div className="v2-actions">
            <button className="btn btn--yellow v2-cta" onClick={savedRun ? onResume : onPractice}>
              <Play size={17} fill="currentColor" />
              {savedRun ? 'CONTINUE YOUR RUN' : 'PLAY FREE NOW'}
              <span className="v2-cta__arrow">→</span>
            </button>
            <button className="v2-quiet-btn" onClick={onHowTo}>
              HOW IT WORKS <ChevronRight size={15} />
            </button>
          </div>
          {savedRun && (
            <button className="v2-new-run" onClick={onPractice}>Start a new run</button>
          )}
          <p className="v2-fine">18 numbers · 18 slots · no timer · no sign-up</p>
          {hasStats && (
            <p className="v2-record">
              Your best board is <strong>{practiceStats.bestFilled}/18</strong> after{' '}
              {practiceStats.runs} practice run{practiceStats.runs === 1 ? '' : 's'}.
            </p>
          )}
        </section>

        <section className="v2-steps" aria-label="How Slotline works">
          <article className="v2-step">
            <div className="v2-step__top">
              <span className="v2-step__number">01</span>
              <span className="v2-step__icon"><MousePointerClick size={20} /></span>
            </div>
            <div className="v2-visual v2-tapdemo" aria-hidden="true">
              <span className="v2-tapdemo__number">67</span>
              <span className="v2-tapdemo__label">tap a<br />glowing slot</span>
            </div>
            <h2>Tap a glowing slot.</h2>
            <p>The board shows you exactly where the current number fits. No timer, no rush.</p>
          </article>
          <article className="v2-step">
            <div className="v2-step__top">
              <span className="v2-step__number">02</span>
              <span className="v2-step__icon"><ArrowLeftRight size={20} /></span>
            </div>
            <div className="v2-visual v2-relation" aria-hidden="true">
              <span>24</span><i>&lt;</i><span>67</span><i>&lt;</i><span>131</span>
            </div>
            <h2>Keep the line in order.</h2>
            <p>Smaller numbers go left. Larger numbers go right. Equal neighbours are legal.</p>
          </article>
          <article className="v2-step">
            <div className="v2-step__top">
              <span className="v2-step__number">03</span>
              <span className="v2-step__icon"><Trophy size={20} /></span>
            </div>
            <div className="v2-visual v2-finish" aria-hidden="true">
              <strong>18/18</strong><span>FULL BOARD</span>
            </div>
            <h2>Fill the line to finish.</h2>
            <p>Every filled slot counts, so a closed board still earns partial credit.</p>
          </article>
        </section>

        <section className="v2-advanced">
          <div>
            <span className="micro-label">WANT MORE?</span>
            <h2>The full arena lives in <em>V1.</em></h2>
            <p>
              Play paid runs for $OG, see the on-chain leaderboard, and explore every trap and power-up
              on the classic page.
            </p>
          </div>
          <button className="btn btn--outline v2-arena-btn" onClick={onOpenArena}>
            OPEN V1 ARENA <ArrowUpRight size={15} />
          </button>
        </section>
      </main>

      <footer className="v2-footer">
        <div className="v2-footer__top">
          <div className="v2-footer__brand">
            <Logo />
            <p>A skill-based number placement game built on Celo.</p>
            <span className="v2-footer__chain"><CeloMark style={{ width: 13, height: 13 }} /> Built on Celo</span>
          </div>
          <div className="v2-footer__links">
            <button onClick={onHowTo}>How to play</button>
            {hasStats && <button onClick={onStats}>My stats</button>}
            <button onClick={onShowV1}>V1 classic</button>
          </div>
        </div>
        <div className="v2-footer__bottom">
          <span>© {new Date().getFullYear()} SLOTLINE</span>
          <span>V2 · SIMPLE MODE</span>
        </div>
      </footer>
    </div>
  );
}
