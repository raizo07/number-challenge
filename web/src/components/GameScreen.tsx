import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  CircleHelp,
  Coins,
  Flame,
  Gem,
  ShieldCheck,
  Sparkles,
  Trophy,
  Wallet,
} from 'lucide-react';
import { Logo } from './Logo';
import { WalletButton } from './Header';
import { ThemeToggle } from './ThemeToggle';
import { SoundToggle } from './SoundToggle';
import { Board } from './Board';
import { CurrentDraw, PowerRail, RunIntel } from './GameRails';
import { PowerConfirmModal, PowerDrawModal, ResignModal } from './Modals';
import { nextMilestone, projectedReward, validSlots, type GameState } from '../game/engine';
import { formatOg } from '../game/constants';
import { TARGET_CHAIN } from '../chain/config';
import type { WalletApi } from '../chain/useWallet';

function FieldReadout({ game }: { game: GameState }) {
  const legal = validSlots(game).filter(Boolean).length;
  const emptyRuns = game.slots.reduce<number>((runs, value, index) => {
    if (value !== null) return runs;
    if (index === 0 || game.slots[index - 1] !== null) return runs + 1;
    return runs;
  }, 0);
  const armedTraps = game.traps.filter((trap, index) => trap && !game.trapUsed[index]).length;
  const gem = nextMilestone(game);
  const armedPowers = game.powers.filter((p) => p && !p.used).length;

  return (
    <div className="field-readout">
      <div className="field-cell">
        <span>LEGAL SLOTS</span>
        <strong>{legal}<i>/18</i></strong>
        <p>{legal === 0 ? 'the board is locked' : 'open corridors right now'}</p>
      </div>
      <div className="field-cell">
        <span>OPEN CORRIDORS</span>
        <strong>{emptyRuns}</strong>
        <p>gaps between locked numbers</p>
      </div>
      <div className="field-cell">
        <span>NEXT GEM</span>
        <strong>{gem ?? '—'}</strong>
        <p>{gem ? `${Math.max(0, gem - game.placed)} placements away` : 'all gems claimed'}</p>
      </div>
      <div className="field-cell">
        <span>FIELD PRESSURE</span>
        <strong>{armedTraps}<i> traps</i></strong>
        <p>{armedPowers} power{armedPowers === 1 ? '' : 's'} in reserve</p>
      </div>
    </div>
  );
}

export function GameScreen({
  game,
  mode,
  busy,
  wallet,
  onPlace,
  onUsePower,
  onChoosePower,
  onResign,
  onExit,
  onHowTo,
  onPlayAgain,
  onStats,
  focus = false,
}: {
  game: GameState;
  mode: 'practice' | 'chain';
  busy?: string | null;
  wallet: WalletApi;
  onPlace: (slot: number) => void | Promise<void>;
  onUsePower: (index: number) => void | Promise<void>;
  onChoosePower: (index: number) => void | Promise<void>;
  onResign: () => void | Promise<void>;
  onExit: () => void;
  onHowTo: () => void;
  onPlayAgain: () => void;
  onStats: () => void;
  focus?: boolean;
}) {
  const [powerConfirm, setPowerConfirm] = useState<number | null>(null);
  const [resignConfirm, setResignConfirm] = useState(false);

  useEffect(() => {
    setPowerConfirm(null);
    setResignConfirm(false);
  }, [game.runId]);

  const usedPowers = game.powers.filter((p) => p?.used).length;
  const armedPowers = game.powers.filter((p) => p && !p.used).length;

  return (
    <div className={`game-shell ${focus ? 'game-shell--focus' : ''}`}>
      <header className="game-header">
        <div className="game-header__left">
          <button className="icon-btn" onClick={onExit} aria-label="Leave game">
            <ArrowLeft size={17} />
          </button>
          <button className="brand-link brand-link--game" onClick={onExit} aria-label="Slotline home">
            <Logo compact />
          </button>
          <span className={`mode-chip ${mode === 'practice' ? 'mode-chip--practice' : 'mode-chip--chain'}`}>
            <span className="mode-dot" />
            {mode === 'practice' ? 'PRACTICE' : 'ON-CHAIN'}
          </span>
        </div>
        <div className="game-header__run">
          <span className="run-label">RUN</span>
          <span className="run-id">{game.runId}</span>
          <span className="run-divider">/</span>
          <span className="run-status">{game.active ? 'LIVE' : 'SETTLED'}</span>
        </div>
        <div className="game-header__right">
          <div className="mini-stat">
            <span>FILLED</span>
            <strong>{String(game.placed).padStart(2, '0')}<i>/18</i></strong>
          </div>
          <div className="mini-stat">
            <span>MULTIPLIER</span>
            <strong>{game.multiplier.toFixed(2)}<i>×</i></strong>
          </div>
          <div className="mini-stat mini-stat--reward">
            <span>{game.active ? 'PROJECTED' : 'CLAIMED'}</span>
            <strong>{formatOg(game.active ? projectedReward(game) : game.reward)}<i> OG</i></strong>
          </div>
          <button className="icon-btn" onClick={onStats} aria-label="Player stats"><Trophy size={16} /></button>
          <ThemeToggle compact />
          <SoundToggle compact />
          {mode === 'practice' ? (
            <button className="icon-btn" onClick={onHowTo} aria-label="How to play"><CircleHelp size={17} /></button>
          ) : (
            <WalletButton wallet={wallet} compact />
          )}
        </div>
      </header>

      <div className="game-protocol-bar">
        <div className="game-protocol-bar__left">
          <span><ShieldCheck size={12} /> SKILL-BASED · NO TIMER</span>
          <span className="protocol-sep" />
          <span><Gem size={12} /> GEMS AT 6 / 12 / 16</span>
          <span className="protocol-sep" />
          <span><Flame size={12} /> 5 TRAPS PUBLISHED</span>
        </div>
        <div className="game-protocol-bar__right">
          <span className="chain-indicator"><i /> {mode === 'practice' ? 'LOCAL PRACTICE' : TARGET_CHAIN.name.toUpperCase()}</span>
          <span className="chain-id">{mode === 'practice' ? 'OFF-CHAIN' : `CHAIN ${TARGET_CHAIN.id}`}</span>
        </div>
      </div>

      {!game.active && (
        <div className="run-ended-banner">
          <span className="run-ended-banner__icon">{game.won ? <Trophy size={16} /> : <Sparkles size={16} />}</span>
          <span>
            <strong>{game.won ? 'Full board.' : 'Run settled.'}</strong>{' '}
            {game.placed}/18 filled · {formatOg(game.reward)} OG {mode === 'practice' ? 'practice score' : 'auto-claimed'}
          </span>
          <button className="btn btn--yellow btn--sm" onClick={onPlayAgain}>
            NEW RUN <ArrowUpRight size={14} />
          </button>
        </div>
      )}

      <main className="game-main">
        <aside className="game-rail game-rail--left">
          <CurrentDraw game={game} onPlaceHint={() => {
            document.querySelector('.power-rail')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }} />
          {focus && !game.powers.some(Boolean) ? (
            <div className="focus-power-tip">
              <span className="panel-label"><span><Sparkles size={14} /> POWER-UPS</span></span>
              <p>
                {nextMilestone(game)
                  ? `At ${nextMilestone(game)} filled, a gem offers two power-ups. Pick one to keep.`
                  : 'All gem milestones passed.'}
              </p>
            </div>
          ) : (
            <PowerRail
              game={game}
              onUse={(index) => setPowerConfirm(index)}
              onDraw={() => undefined}
            />
          )}
          <div className="rail-note">
            <span className="rail-note__icon"><ShieldCheck size={13} /></span>
            <span>{mode === 'practice' ? 'Practice is fully off-chain. No wallet, no gas, no risk.' : 'Every move settles on Celo. Rewards auto-claim at game over.'}</span>
          </div>
        </aside>

        <section className="game-stage">
          <div className="stage-head">
            <div>
              <span className="micro-label">SLOTLINE</span>
              <h2>{game.active ? <>Keep the <em>order.</em></> : <>Board <em>settled.</em></>}</h2>
            </div>
            <div className="stage-head__right">
              <span className="stage-counter">{String(game.placed).padStart(2, '0')}<i>/18</i></span>
              <div className="stage-progress"><i style={{ width: `${(game.placed / 18) * 100}%` }} /></div>
            </div>
          </div>

          <div className="stage-core">
            {focus && game.active && game.placed === 0 ? (
              <div className="first-move-tip first-move-tip--focus">
                <span className="micro-label">HOW TO PLAY</span>
                <strong>Tap a glowing slot.</strong>
                <span>Smaller numbers go left. Larger numbers go right. Equal neighbours are allowed.</span>
              </div>
            ) : !focus && game.active && game.placed === 0 && (
              <div className="first-move-tip">
                <span className="micro-label">FIRST MOVE</span>
                <strong>Own the middle.</strong>
                <span>Your first number becomes a wall. Leave open slots on both sides so the next draw still fits.</span>
              </div>
            )}
            <Board game={game} onPlace={onPlace} busy={busy} disabled={Boolean(game.pendingDraw)} />
            <FieldReadout game={game} />
          </div>

          <div className="stage-tools">
            <div className="stage-tool">
              <span className="stage-tool__icon"><Coins size={14} /></span>
              <span><b>{formatOg(game.active ? projectedReward(game) : game.reward)} OG</b> projected</span>
            </div>
            <div className="stage-tool">
              <span className="stage-tool__icon"><Sparkles size={14} /></span>
              <span><b>{armedPowers}</b> powers armed · <b>{usedPowers}</b> spent</span>
            </div>
            <button className="stage-tool stage-tool--danger" onClick={() => setResignConfirm(true)} disabled={!game.active || Boolean(busy)}>
              <Flame size={14} /> END RUN
            </button>
            <button className="stage-tool stage-tool--ghost" onClick={onHowTo}>
              <CircleHelp size={14} /> RULES
            </button>
          </div>

          <div className="stage-footer">
            {game.blocked && game.active ? (
              <div className="stage-alert">
                <span className="stage-alert__pulse" />
                <strong>No legal slot.</strong>
                <span>A power-up is your only route out. The run closes automatically when none remain.</span>
              </div>
            ) : game.pendingDraw ? (
              <div className="stage-alert stage-alert--gem">
                <Gem size={15} />
                <strong>Gem unlocked.</strong>
                <span>Choose one of two power-ups before the next placement.</span>
              </div>
            ) : (
              <div className="stage-footer__idle">
                <span><Wallet size={12} /> {mode === 'practice' ? 'AUTO-SAVED LOCALLY' : 'AUTO-SAVED ON CELO'}</span>
                <span>ASCENDING ORDER · EQUAL NEIGHBOURS ALLOWED</span>
                <span>{game.active ? `${18 - game.placed} placements remain` : 'NO MORE MOVES'}</span>
              </div>
            )}
          </div>
        </section>

        <aside className="game-rail game-rail--right">
          <RunIntel game={game} busy={busy} />
        </aside>
      </main>

      <div className="game-foot">
        <span>© {new Date().getFullYear()} SLOTLINE</span>
        <span>
          <ShieldCheck size={11} /> ORDER IS ENFORCED ON-CHAIN
        </span>
        <span className="game-foot__contract">18 SLOTS · 999 NUMBERS · ONE WAY FORWARD</span>
      </div>

      {game.pendingDraw && game.active && (
        <PowerDrawModal game={game} busy={busy} onChoose={onChoosePower} />
      )}
      {powerConfirm !== null && game.powers[powerConfirm] && (
        <PowerConfirmModal
          game={game}
          index={powerConfirm}
          busy={busy}
          onConfirm={async () => {
            await onUsePower(powerConfirm);
            setPowerConfirm(null);
          }}
          onClose={() => setPowerConfirm(null)}
        />
      )}
      {resignConfirm && (
        <ResignModal
          game={game}
          busy={busy}
          onConfirm={async () => {
            await onResign();
            setResignConfirm(false);
          }}
          onClose={() => setResignConfirm(false)}
        />
      )}
    </div>
  );
}
