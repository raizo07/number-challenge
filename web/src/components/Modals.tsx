import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Coins,
  Copy,
  ExternalLink,
  Gem,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import type { GameState } from '../game/engine';
import {
  BASE_REWARDS,
  POWERS,
  POWER_BY_ID,
  TRAPS,
  formatOg,
  type PowerId,
} from '../game/constants';
import { PowerIcon, TrapIcon } from './GameIcons';
import { HowToPlayExplainer } from './HowToPlayExplainer';
import { useBodyLock } from './useBodyLock';
import { HAS_EXPLORER, TARGET_CHAIN, explorerTx } from '../chain/config';

/* ------------------------------ POWER DRAW ------------------------------- */

export function PowerDrawModal({
  game,
  busy,
  onChoose,
}: {
  game: GameState;
  busy?: string | null;
  onChoose: (index: number) => void | Promise<void>;
}) {
  useBodyLock(Boolean(game.pendingDraw));
  if (!game.pendingDraw) return null;
  const [first, second] = game.pendingDraw;
  const milestone = game.placed >= 16 ? 16 : game.placed >= 12 ? 12 : 6;
  return (
    <div className="modal-scrim modal-scrim--strong" role="dialog" aria-modal="true" aria-label="Choose a power-up">
      <div className="modal draw-modal">
        <div className="draw-modal__head">
          <span className="gem-badge"><Gem size={18} /></span>
          <span className="micro-label">GEM MILESTONE {String(milestone).padStart(2, '0')}</span>
          <h2>Two tools. <em>One choice.</em></h2>
          <p>Bank one power-up now. It stays available until you choose to spend it.</p>
        </div>
        <div className="draw-options">
          {[first, second].map((powerId, index) => (
            <button
              className={`draw-option power-tone--${POWER_BY_ID[powerId].color}`}
              key={`${powerId}-${index}`}
              onClick={() => onChoose(index)}
              disabled={Boolean(busy)}
            >
              <span className="draw-option__index">0{index + 1}</span>
              <span className="draw-option__glyph"><PowerIcon power={powerId} size={30} /></span>
              <strong>{POWER_BY_ID[powerId].name}</strong>
              <p>{POWER_BY_ID[powerId].description}</p>
              <span className="draw-option__cta">BANK THIS <ChevronRight size={14} /></span>
            </button>
          ))}
        </div>
        <div className="draw-modal__foot">
          <span><ShieldCheck size={13} /> No duplicates · drawn on-chain at the milestone</span>
          <span className="mono">3 MAX / RUN</span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ POWER CONFIRM ---------------------------- */

export function PowerConfirmModal({
  game,
  index,
  busy,
  onConfirm,
  onClose,
}: {
  game: GameState;
  index: number;
  busy?: string | null;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}) {
  useBodyLock(Boolean(game.powers[index]));
  const power = game.powers[index];
  if (!power) return null;
  const meta = POWER_BY_ID[power.id];
  return (
    <div className="modal-scrim" role="dialog" aria-modal="true" aria-label={`Deploy ${meta.name}`}>
      <div className="modal confirm-modal">
        <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        <span className={`confirm-glyph power-tone--${meta.color}`}><PowerIcon power={power.id} size={28} /></span>
        <span className="micro-label">POWER-UP SLOT {index + 1}</span>
        <h2>{meta.name}</h2>
        <p>{meta.description}</p>
        <div className="confirm-preview">
          <span>EFFECT</span>
          <strong>{previewEffect(game, power.id)}</strong>
        </div>
        <div className="confirm-warning">
          <ShieldCheck size={13} /> One use only. This cannot be undone.
        </div>
        <div className="confirm-actions">
          <button className="btn btn--ghost" onClick={onClose}>KEEP IT</button>
          <button className="btn btn--yellow" onClick={onConfirm} disabled={Boolean(busy)}>
            {busy ? 'SETTLING…' : 'DEPLOY NOW'} <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}

function previewEffect(game: GameState, power: PowerId): string {
  switch (power) {
    case 'reroll': return 'Current number → fresh random draw';
    case 'doubleUp': return `${game.current} → ${Math.min(999, game.current * 2)}`;
    case 'halve': return `${game.current} → ${Math.max(1, Math.floor(game.current / 2))}`;
    case 'boostHigh': return `New draw in ${game.current + 1}–999`;
    case 'boostLow': return `New draw in 1–${game.current - 1}`;
    case 'mirror': return `${game.current} → ${1000 - game.current}`;
    case 'swap': return `${game.current} ⇄ ${game.next}`;
    default: return '';
  }
}

/* -------------------------------- RESIGN --------------------------------- */

export function ResignModal({
  game,
  busy,
  onConfirm,
  onClose,
}: {
  game: GameState;
  busy?: string | null;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}) {
  useBodyLock();
  return (
    <div className="modal-scrim" role="dialog" aria-modal="true" aria-label="End run">
      <div className="modal confirm-modal">
        <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        <span className="confirm-glyph confirm-glyph--warn"><Trophy size={26} /></span>
        <span className="micro-label">SETTLE EARLY</span>
        <h2>Bank this board?</h2>
        <p>
          You have filled <b>{game.placed} of 18</b> slots. Ending now claims{' '}
          <b>{formatOg(game.reward || BASE_REWARDS[game.placed] * game.multiplier)} OG</b> and closes the run.
        </p>
        <div className="confirm-actions">
          <button className="btn btn--ghost" onClick={onClose}>KEEP PLAYING</button>
          <button className="btn btn--yellow" onClick={onConfirm} disabled={Boolean(busy)}>
            {busy ? 'SETTLING…' : 'CLAIM & END'} <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------- RESULT --------------------------------- */

export interface GameResult {
  filled: number;
  won: boolean;
  reward: number;
  multiplier: number;
  mode: 'practice' | 'chain';
  txHash?: string;
  runId?: string;
}

export function ResultModal({
  result,
  onClose,
  onAgain,
  onExit,
  onPractice,
}: {
  result: GameResult;
  onClose: () => void;
  onAgain: () => void;
  onExit: () => void;
  onPractice?: () => void;
}) {
  useBodyLock();
  const [copied, setCopied] = useState(false);
  const tier = useMemo(() => {
    if (result.filled >= 18) return 'MAXIMUM TIER';
    if (result.filled >= 15) return 'ELITE TIER';
    if (result.filled >= 12) return 'HIGH TIER';
    if (result.filled >= 8) return 'MID TIER';
    return 'PARTIAL TIER';
  }, [result.filled]);

  useEffect(() => {
    if (!result.won) return;
    const colors = ['#FCFF52', '#F1EFDC', '#8AE08D', '#C5A5FF'];
    confetti({ particleCount: 90, spread: 70, origin: { y: 0.62 }, colors, disableForReducedMotion: true });
    const timeout = window.setTimeout(() => {
      confetti({ particleCount: 55, spread: 100, origin: { y: 0.4 }, colors, disableForReducedMotion: true });
    }, 280);
    return () => window.clearTimeout(timeout);
  }, [result.won]);

  const share = async () => {
    const text = result.won
      ? `I filled all 18 slots in Number Challenge on Celo and banked ${formatOg(result.reward)} OG.`
      : `I filled ${result.filled}/18 slots in Number Challenge on Celo and banked ${formatOg(result.reward)} OG.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Number Challenge', text });
      } else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1400);
      }
    } catch {
      /* share cancelled */
    }
  };

  return (
    <div className="modal-scrim modal-scrim--strong" role="dialog" aria-modal="true" aria-label="Run result">
      <div className={`modal result-modal ${result.won ? 'result-modal--win' : ''}`}>
        <button className="modal-close" onClick={onClose} aria-label="Close result"><X size={18} /></button>
        <div className="result-sparks" aria-hidden="true"><span /><span /><span /><span /><span /></div>
        <span className="micro-label">{result.mode === 'practice' ? 'PRACTICE RUN COMPLETE' : `SETTLED ON ${TARGET_CHAIN.name.toUpperCase()}`}</span>
        <h2 className="result-title">{result.won ? <>Full board.<br /><em>Full claim.</em></> : <>The board<br /><em>closed early.</em></>}</h2>
        <p className="result-copy">
          {result.won
            ? 'All eighteen numbers landed in order. The multiplier was applied on-chain and the reward is yours.'
            : result.mode === 'practice'
            ? `You stopped with ${result.filled} of 18 slots filled. Practice still pays out a score, and the board is yours to try again.`
            : `You stopped with ${result.filled} of 18 slots filled. Partial rewards still count—the contract paid the tier you reached.`}
        </p>

        <div className="result-score">
          <div className="result-score__big">
            <strong>{String(result.filled).padStart(2, '0')}</strong>
            <span>/ 18 FILLED</span>
          </div>
          <div className="result-dots">
            {Array.from({ length: 18 }, (_, i) => (
              <span key={i} className={i < result.filled ? 'is-filled' : ''} />
            ))}
          </div>
          <div className="result-mult">
            <span>{result.multiplier.toFixed(2)}×</span>
            <small>MULTIPLIER</small>
          </div>
        </div>

        <div className="result-reward">
          <span className="result-reward__icon"><Coins size={19} /></span>
          <div>
            <span className="micro-label">{result.mode === 'practice' ? 'PRACTICE OG (NOT PAID)' : 'AUTO-CLAIMED TO WALLET'}</span>
            <strong>{formatOg(result.reward)} <em>OG</em></strong>
          </div>
          <span className="tier-pill">{tier}</span>
        </div>

        <div className="result-actions">
          {result.mode === 'chain' ? (
            <>
              <button className="btn btn--ghost" onClick={onExit}>BACK TO ARENA</button>
              {result.txHash && HAS_EXPLORER && (
                <a className="btn btn--outline" href={explorerTx(result.txHash)} target="_blank" rel="noreferrer">
                  VIEW TX <ExternalLink size={14} />
                </a>
              )}
              {onPractice && <button className="btn btn--yellow" onClick={onPractice}>RUN IT BACK FREE <Play size={14} /></button>}
            </>
          ) : (
            <>
              <button className="btn btn--ghost" onClick={onExit}>BACK TO ARENA</button>
              <button className="btn btn--outline" onClick={share}>
                {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'COPIED' : 'SHARE RUN'}
              </button>
              <button className="btn btn--yellow" onClick={onAgain}>PLAY AGAIN <RefreshCw size={14} /></button>
            </>
          )}
        </div>
        <p className="result-fine">
          <ShieldCheck size={12} />
          {result.mode === 'practice'
            ? 'Practice is fully off-chain. No token was transferred.'
            : 'Reward transfer executed in the same transaction as settlement.'}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------- HOW TO PLAY ----------------------------- */

const HOW_TABS = ['Visual', 'Rules', 'Power-ups', 'Traps', 'Rewards', 'Fairness'] as const;

export function HowToPlayModal({ onClose, onPractice }: { onClose: () => void; onPractice: () => void }) {
  useBodyLock();
  const [tab, setTab] = useState<(typeof HOW_TABS)[number]>('Visual');

  return (
    <div className="modal-scrim modal-scrim--strong" role="dialog" aria-modal="true" aria-label="How to play">
      <div className="modal how-modal">
        <button className="modal-close" onClick={onClose} aria-label="Close rules"><X size={18} /></button>
        <div className="how-head">
          <span className="micro-label">LEARN THE GAME</span>
          <h2>How to play <em>Number Challenge.</em></h2>
          <p>Place 18 numbers in ascending order. Power-ups and traps bend the board; the order never bends.</p>
        </div>
        <div className="how-tabs" role="tablist">
          {HOW_TABS.map((item) => (
            <button key={item} role="tab" aria-selected={tab === item} className={tab === item ? 'is-active' : ''} onClick={() => setTab(item)}>
              {item}
            </button>
          ))}
        </div>
        <div className="how-body">
          {tab === 'Visual' && <HowToPlayExplainer onOpenRules={() => setTab('Rules')} />}
          {tab === 'Rules' && (
            <div className="how-rules">
              <div className="rule-steps">
                {[
                  ['01', 'Draw', 'You always see the current number and one ahead. Every game uses 18 unique numbers from 1–999.'],
                  ['02', 'Place', 'Tap any legal empty slot. Numbers to the left must be ≤ yours; numbers to the right must be ≥ yours.'],
                  ['03', 'Resolve', 'If the slot holds a trap, it fires immediately. Trap effects preserve ascending order and can chain.'],
                  ['04', 'Bank', 'At 6, 12, and 16 filled slots, a gem opens. Two power-ups are drawn; choose one.'],
                  ['05', 'Survive', 'The run ends when no legal slot exists, no power-up is available, and no draw is pending.'],
                  ['06', 'Claim', 'Fill all 18 for the full reward. A blocked board still pays for every slot you filled.'],
                ].map(([n, title, copy]) => (
                  <div className="rule-step" key={n}>
                    <span>{n}</span>
                    <div><strong>{title}</strong><p>{copy}</p></div>
                  </div>
                ))}
              </div>
              <div className="rule-side">
                <div className="rule-callout">
                  <Gem size={16} />
                  <strong>Equal neighbours are legal.</strong>
                  <p>Two 400s can sit side by side. Ascending does not mean strictly increasing.</p>
                </div>
                <div className="rule-callout rule-callout--warn">
                  <ShieldCheck size={16} />
                  <strong>Placement is final.</strong>
                  <p>No moving, no swapping, no undo. The only way to alter the board is a power-up or a trap.</p>
                </div>
                <div className="rule-called">
                  <span className="micro-label">WIN CONDITION</span>
                  <p>18/18 filled with the numbers in ascending order.</p>
                  <span className="micro-label">LOSS CONDITION</span>
                  <p>Current number has no legal slot, no unused power-up, and no pending draw.</p>
                </div>
              </div>
            </div>
          )}

          {tab === 'Power-ups' && (
            <div className="how-powers">
              <div className="how-intro">
                <span className="micro-label">EARNED, NEVER BOUGHT</span>
                <p>Gems open at <b>6</b>, <b>12</b>, and <b>16</b> filled slots. Each gem draws two random power-ups and you bank one. You can hold at most three. Each power-up is single-use.</p>
              </div>
              <div className="how-power-grid">
                {POWERS.map((power) => (
                  <div className={`how-power power-tone--${power.color}`} key={power.id}>
                    <span className="how-power__glyph"><PowerIcon power={power.id} size={21} /></span>
                    <div><strong>{power.name}</strong><p>{power.description}</p></div>
                    <span className="how-power__tag">{power.short}</span>
                  </div>
                ))}
              </div>
              <div className="rule-callout rule-callout--wide">
                <Sparkles size={16} />
                <strong>Timing is the whole game.</strong>
                <p>A reroll can save a dead board. A saved Swap can save the next one. Power-ups do not place a number—they change the draw, then you still choose a slot.</p>
              </div>
            </div>
          )}

          {tab === 'Traps' && (
            <div className="how-traps">
              <div className="how-intro">
                <span className="micro-label">PUBLISHED BEFORE YOUR FIRST MOVE</span>
                <p>Five traps are placed at game start and visible from turn one. Each trap activates exactly once. A trap can trigger another trap, so read the chain before you commit.</p>
              </div>
              <div className="how-trap-list">
                {TRAPS.map((trap) => (
                  <div className={`how-trap trap-tone--${trap.color}`} key={trap.id}>
                    <span className="how-trap__glyph"><TrapIcon trap={trap.id} size={22} /></span>
                    <div><strong>{trap.name}</strong><p>{trap.description}</p></div>
                    <span className="how-trap__state">1× ACTIVATION</span>
                  </div>
                ))}
              </div>
              <div className="rule-callout rule-callout--wide">
                <Trophy size={16} />
                <strong>Chain reactions are possible.</strong>
                <p>A Magnet can pull a number onto another armed trap. That trap fires too. Every effect is constrained by its neighbouring values, so the board remains sorted no matter how far the chain runs.</p>
              </div>
            </div>
          )}

          {tab === 'Rewards' && (
            <div className="how-rewards">
              <div className="how-intro">
                <span className="micro-label">PARTIAL CREDIT, AUTOMATIC PAYOUT</span>
                <p>The instant a run ends, the contract calculates your reward from filled slots and the bundle multiplier, then transfers $OG in the same transaction. There is no claim button.</p>
              </div>
              <div className="reward-table">
                <div className="reward-table__head"><span>SLOTS FILLED</span><span>BASE $OG</span><span>1.50× BUNDLE</span><span>TIER</span></div>
                {[1, 6, 9, 12, 15, 16, 17, 18].map((slots) => (
                  <div className="reward-table__row" key={slots}>
                    <strong>{slots}</strong>
                    <span>{formatOg(BASE_REWARDS[slots])}</span>
                    <span>{formatOg(BASE_REWARDS[slots] * 1.5)}</span>
                    <span>{slots === 18 ? 'MAX' : slots >= 15 ? 'ELITE' : slots >= 12 ? 'HIGH' : slots >= 8 ? 'MID' : 'PARTIAL'}</span>
                  </div>
                ))}
              </div>
              <div className="reward-notes">
                <span><Coins size={14} /> Reward multiplier is fixed by the bundle you enter with.</span>
                <span><ShieldCheck size={14} /> Reserves are escrowed per active run before the first draw.</span>
                <span><Gem size={14} /> Power-ups are never purchasable. Skill unlocks them.</span>
              </div>
            </div>
          )}

          {tab === 'Fairness' && (
            <div className="how-fair">
              <div className="how-intro">
                <span className="micro-label">ATOMIC, ON-CHAIN, VERIFIABLE</span>
                <p>Every random outcome—the 18-number deck, gem offers, and trap rerolls—is generated when the transaction executes and emitted for inspection. No operator can edit a live board.</p>
              </div>
              <div className="fair-grid">
                <div><span className="fair-num">01</span><strong>Same-transaction draws</strong><p>The random request and the state change happen in one call. No callback window, no reveal delay, no waiting.</p></div>
                <div><span className="fair-num">02</span><strong>No hidden deck</strong><p>The contract exposes only the current and next number. The other 16 stay private until drawn.</p></div>
                <div><span className="fair-num">03</span><strong>No admin overrides</strong><p>The owner can pause entries and withdraw fees. The owner cannot alter a board, reroll a draw, or change a payout tier.</p></div>
                <div><span className="fair-num">04</span><strong>Escrowed rewards</strong><p>Before a run starts, the maximum possible reward is reserved in $OG. The payout cannot bounce.</p></div>
                <div><span className="fair-num">05</span><strong>Deterministic validation</strong><p>Every placement, trap move, and reroll is checked against neighbouring values. Order is an invariant, not a promise.</p></div>
                <div><span className="fair-num">06</span><strong>Open source by design</strong><p>Solidity, tests, deployment scripts, and the client engine all ship together. Reproduce a run; verify a payout.</p></div>
              </div>
              <div className="rule-callout rule-callout--wide">
                <ShieldCheck size={16} />
                <strong>Practice is off-chain, paid mode is not.</strong>
                <p>Practice runs use the same rules in your browser and never touch a wallet. Paid runs settle on Celo, where the contract is the final referee.</p>
              </div>
            </div>
          )}
        </div>
        <div className="how-footer">
          <span><ShieldCheck size={13} /> 18 SLOTS · 999 NUMBERS · 5 TRAPS · 3 POWER-UPS</span>
          <button className="btn btn--yellow btn--sm" onClick={onPractice}>
            PRACTICE FREE <ArrowUpRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------- TOAST --------------------------------- */

export interface ToastData {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
}

export function Toast({ data, onClose }: { data: ToastData | null; onClose: () => void }) {
  useEffect(() => {
    if (!data) return;
    const timeout = window.setTimeout(onClose, 3800);
    return () => window.clearTimeout(timeout);
  }, [data, onClose]);
  if (!data) return null;
  return (
    <div className={`toast toast--${data.kind}`} role="status">
      <span className="toast__dot" />
      <span>{data.message}</span>
      <button onClick={onClose} aria-label="Dismiss notification"><X size={13} /></button>
    </div>
  );
}
