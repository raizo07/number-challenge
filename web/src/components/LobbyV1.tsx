import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleHelp,
  Coins,
  Flame,
  Gem,
  LockKeyhole,
  Play,
  ShieldCheck,
  Sparkles,
  Trophy,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { Header, WalletButton } from './Header';
import { LeaderboardSection } from './LeaderboardSection';
import { useBodyLock } from './useBodyLock';
import { CeloMark, Logo } from './Logo';
import { PowerIcon, TrapIcon } from './GameIcons';
import {
  BASE_REWARDS,
  MULTIPLIERS,
  POWERS,
  TRAPS,
  formatOg,
  type BundleId,
  type TrapId,
} from '../game/constants';
import type { PracticeStats } from '../game/storage';
import { calculateStreaks, type RunRecord } from '../game/history';
import type { WalletApi } from '../chain/useWallet';
import type { ChainGameApi } from '../chain/useChainGame';
import { CONTRACTS_CONFIGURED, TARGET_CHAIN } from '../chain/config';
import { shortAddress } from '../game/constants';

interface LobbyV1Props {
  wallet: WalletApi;
  chain: ChainGameApi;
  practiceStats: PracticeStats;
  runHistory: RunRecord[];
  savedRun: boolean;
  onPractice: () => void;
  onResume: () => void;
  onHowTo: () => void;
  onStats: () => void;
  onChainStart: (id: BundleId) => Promise<boolean>;
  onChainResume: () => void;
  onShowV2: () => void;
}

const TRAP_COLOR: Record<TrapId, string> = { bomb: 'coral', lucky: 'gold', magnet: 'sky', ufo: 'violet', windy: 'mint' };

function HeroBoard() {
  const preview = [
    24, 67, 88, 131, 145, null, 208, null, 301, null, 388, null, 422, null, 511, null, 638, 740,
  ];
  return (
    <div className="hero-board" aria-hidden="true">
      <div className="hero-board__bar">
        <span className="live-pill"><i /> LIVE RUN</span>
        <span className="mono dim">#NC—7F2A</span>
      </div>
      <div className="hero-board__slots">
        {preview.map((number, index) => {
          const trap = ([null, null, null, null, 'magnet', null, null, null, 'bomb', null, null, null, 'lucky', null, 'windy', null, null, null] as (TrapId | null)[])[index];
          return (
            <div
              key={index}
              className={`hero-slot ${number ? 'hero-slot--filled' : ''} ${trap ? 'hero-slot--trap' : ''} ${
                index === 5 || index === 11 ? 'hero-slot--gem' : ''
              }`}
            >
              <span className="hero-slot__index">{String(index + 1).padStart(2, '0')}</span>
              {number && <span className="hero-slot__number">{number}</span>}
              {trap && <span className={`hero-slot__trap trap-${TRAP_COLOR[trap]}`}><TrapIcon trap={trap} size={10} /></span>}
              {(index === 5 || index === 11) && <span className="hero-slot__gem">◆</span>}
            </div>
          );
        })}
      </div>
      <div className="hero-draw">
        <div className="hero-draw__label">CURRENT DRAW</div>
        <div className="hero-draw__main">
          <span className="hero-draw__number">487</span>
          <span className="hero-draw__side">
            <span className="micro-label">UP NEXT</span>
            <strong>92</strong>
          </span>
        </div>
        <div className="hero-draw__footer">
          <span>3 POWER-UPS</span>
          <span>1.50× BOOST</span>
        </div>
      </div>
      <div className="hero-gem-float">
        <Gem size={16} />
        <span>GEM MILESTONE</span>
        <strong>12</strong>
      </div>
      <div className="hero-trap-float">
        <span className="trap-symbol trap-magnet"><TrapIcon trap="magnet" size={14} /></span>
        <span><strong>Magnet</strong><small>visible from turn one</small></span>
      </div>
      <span className="hero-orbit hero-orbit--one" />
      <span className="hero-orbit hero-orbit--two" />
    </div>
  );
}

function Checkout({
  wallet,
  chain,
  bundleId,
  onClose,
  onStart,
  onPractice,
}: {
  wallet: WalletApi;
  chain: ChainGameApi;
  bundleId: BundleId;
  onClose: () => void;
  onStart: (id: BundleId) => Promise<boolean>;
  onPractice: () => void;
}) {
  useBodyLock();
  const [starting, setStarting] = useState(false);
  const bundle = chain.bundles.find((b) => b.id === bundleId);
  const fallback = MULTIPLIERS[bundleId];
  const price = bundle?.price ?? fallback.price;
  const entries = bundle?.entries ?? fallback.entries;
  const multiplier = bundle?.multiplier ?? fallback.multiplier;
  const owned = chain.entries[bundleId] ?? 0;
  const active = chain.game?.active;

  const start = async () => {
    setStarting(true);
    try {
      const ok = await onStart(bundleId);
      if (ok) onClose();
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="modal-scrim" role="dialog" aria-modal="true" aria-label="Enter the arena">
      <div className="modal checkout-modal">
        <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        <span className="micro-label">ENTER THE ARENA</span>
        <h2 className="modal-title">{fallback.name} <em>run</em></h2>

        <div className="checkout-summary">
          <div>
            <span className="micro-label">ENTRY</span>
            <strong>{price.toFixed(2)} CELO</strong>
          </div>
          <div>
            <span className="micro-label">RUNS</span>
            <strong>{entries}</strong>
          </div>
          <div>
            <span className="micro-label">REWARD BOOST</span>
            <strong className="accent">{multiplier.toFixed(2)}×</strong>
          </div>
          <div>
            <span className="micro-label">PER RUN</span>
            <strong>{(price / entries).toFixed(2)} CELO</strong>
          </div>
        </div>

        {!CONTRACTS_CONFIGURED ? (
          <div className="checkout-state">
            <span className="state-icon"><ShieldCheck size={18} /></span>
            <div>
              <strong>Contracts are not wired to this build.</strong>
              <p>
                The full Solidity engine and Foundry suite live in <code>contracts/</code>. Deploy to Celo and add
                <code>VITE_GAME_ADDRESS</code> to enable paid runs. The practice board below is the exact same game.
              </p>
            </div>
          </div>
        ) : !wallet.address ? (
          <div className="checkout-state">
            <span className="state-icon"><Wallet size={18} /></span>
            <div>
              <strong>Connect a wallet to enter.</strong>
              <p>Your entry and payout settle on {TARGET_CHAIN.name}. Gas is paid in CELO.</p>
              <button className="btn btn--yellow btn--sm" onClick={wallet.connect} disabled={wallet.connecting}>
                {wallet.connecting ? 'CONNECTING…' : 'CONNECT WALLET'} <ArrowUpRight size={15} />
              </button>
            </div>
          </div>
        ) : wallet.isWrongNetwork ? (
          <div className="checkout-state">
            <span className="state-icon"><CeloMark style={{ width: 18, height: 18 }} /></span>
            <div>
              <strong>Switch to {TARGET_CHAIN.name}.</strong>
              <p>The arena only settles on the Celo network.</p>
              <button className="btn btn--yellow btn--sm" onClick={wallet.connect}>SWITCH NETWORK</button>
            </div>
          </div>
        ) : active ? (
          <div className="checkout-state">
            <span className="state-icon"><Flame size={18} /></span>
            <div>
              <strong>You already have a run live.</strong>
              <p>Finish or settle the current board before opening a new one.</p>
              <button className="btn btn--yellow btn--sm" onClick={() => { onClose(); }}>BACK TO BOARD</button>
            </div>
          </div>
        ) : (
          <div className="checkout-state checkout-state--ready">
            <span className="state-icon"><Sparkles size={18} /></span>
            <div>
              <strong>{owned > 0 ? `${owned} banked ${owned === 1 ? 'entry' : 'entries'} found.` : 'You are one transaction away.'}</strong>
              <p>
                {owned > 0
                  ? 'Use one now. The reward multiplier stays locked to this bundle.'
                  : `Pay ${price.toFixed(2)} CELO for ${entries} runs. Rewards auto-claim in OG at game over.`}
              </p>
            </div>
          </div>
        )}

        <div className="checkout-actions">
          <button className="btn btn--ghost" onClick={() => { onClose(); onPractice(); }}>
            <Play size={15} /> PRACTICE FREE
          </button>
          {CONTRACTS_CONFIGURED && wallet.address && !wallet.isWrongNetwork && !active && (
            <button className="btn btn--yellow" onClick={start} disabled={starting || Boolean(chain.busy)}>
              {starting || chain.busy
                ? 'SETTLING…'
                : owned > 0
                  ? 'START WITH BANKED ENTRY'
                  : `BUY & ENTER — ${price.toFixed(2)} CELO`}
              {!starting && !chain.busy && <ChevronRight size={16} />}
            </button>
          )}
        </div>
        <p className="checkout-fine">
          <LockKeyhole size={12} /> Randomness resolves atomically. Rewards settle in the same transaction.
        </p>
      </div>
    </div>
  );
}

export function LobbyV1({
  wallet,
  chain,
  practiceStats,
  runHistory,
  savedRun,
  onPractice,
  onResume,
  onHowTo,
  onStats,
  onChainStart,
  onChainResume,
  onShowV2,
}: LobbyV1Props) {
  const [selected, setSelected] = useState<BundleId>(3);
  const [checkout, setCheckout] = useState(false);
  const selectedBundle = useMemo(() => MULTIPLIERS.find((b) => b.id === selected)!, [selected]);
  const activeChainRun = Boolean(chain.game?.active);
  const winRate = practiceStats.runs ? Math.round((practiceStats.wins / practiceStats.runs) * 100) : 0;
  const streaks = useMemo(() => calculateStreaks(runHistory), [runHistory]);
  const winStreak = {
    current: Math.max(streaks.win.current, practiceStats.streak),
    best: Math.max(streaks.win.best, practiceStats.bestStreak),
  };
  const fullReward = formatOg(BASE_REWARDS[18] * selectedBundle.multiplier);

  return (
    <div className="site-shell" id="top">
      <Header wallet={wallet} onHowTo={onHowTo} onPractice={onPractice} onStats={onStats} />

      <main>
        <section className="hero section-pad">
          <div className="hero-glow" />
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot" /> SKILL-BASED NUMBER PLACEMENT</div>
            <h1>
              <span className="hero-line hero-line--sans">LUCK HAS</span>
              <span className="hero-line hero-line--serif">no <em>slots.</em></span>
            </h1>
            <p className="hero-lede">
              Eighteen numbers. Eighteen slots. One unforgiving rule: keep them in order.
              Read the board, time your power-ups, and turn five visible traps into your advantage.
            </p>
            <div className="hero-actions">
              <button className="btn btn--yellow btn--lg" onClick={onPractice}>
                <Play size={16} fill="currentColor" /> PRACTICE FREE
              </button>
              <a className="btn btn--outline btn--lg" href="#arena">
                PLAY FOR OG <ArrowDown size={16} />
              </a>
            </div>
            <div className="hero-meta">
              <div><strong>18</strong><span>numbers</span></div>
              <div><strong>3</strong><span>power-ups</span></div>
              <div><strong>5</strong><span>traps</span></div>
              <div><strong>∞</strong><span>practice runs</span></div>
            </div>
            {savedRun && (
              <button className="resume-chip" onClick={onResume}>
                <span className="resume-pulse" />
                <span><strong>Practice run in progress</strong><small>Your board is saved locally</small></span>
                <ChevronRight size={16} />
              </button>
            )}
          </div>
          <div className="hero-visual">
            <div className="hero-visual__label">
              <span>THE BOARD</span>
              <span>NO REARRANGEMENT</span>
            </div>
            <HeroBoard />
            <div className="hero-visual__caption">
              <span><i className="legend-dot legend-dot--gem" /> Gem milestones bank power-ups</span>
              <span><i className="legend-dot legend-dot--trap" /> Traps are visible from turn one</span>
            </div>
          </div>
        </section>

        <div className="protocol-strip">
          <div><span className="strip-glyph"><Zap size={14} /></span> ATOMIC DRAWS</div>
          <div><span className="strip-glyph"><ShieldCheck size={14} /></span> NO ADMIN BOARD CONTROL</div>
          <div><span className="strip-glyph"><Coins size={14} /></span> AUTO-PAID IN $OG</div>
          <div><span className="strip-glyph"><Check size={14} /></span> THE LINE IS THE LAW</div>
          <div className="strip-marquee"><span>THE NEXT NUMBER IS NOT THE HARD PART · THE NEXT DECISION IS ·</span></div>
        </div>

        <section className="arena section-pad" id="arena">
          <div className="section-head">
            <div>
              <span className="section-index">01 / THE ARENA</span>
              <h2>Choose your <em>stake.</em></h2>
            </div>
            <p>
              Every bundle lowers the cost per run and raises your reward multiplier.
              Entries never expire. Rewards claim automatically the moment a board closes.
            </p>
          </div>

          <div className="bundle-grid">
            {MULTIPLIERS.map((bundle, index) => {
              const chainBundle = chain.bundles.find((b) => b.id === bundle.id);
              const price = chainBundle?.price ?? bundle.price;
              const owned = chain.entries[bundle.id] ?? 0;
              const isSelected = selected === bundle.id;
              return (
                <button
                  key={bundle.id}
                  className={`bundle-card ${isSelected ? 'is-selected' : ''} ${bundle.id === 3 ? 'bundle-card--featured' : ''}`}
                  onClick={() => setSelected(bundle.id as BundleId)}
                  aria-pressed={isSelected}
                >
                  <div className="bundle-card__top">
                    <span className="bundle-index">0{index + 1}</span>
                    {bundle.id === 3 && <span className="bundle-badge">BEST VALUE</span>}
                    {owned > 0 && <span className="bundle-owned">{owned} OWNED</span>}
                  </div>
                  <div className="bundle-name">{bundle.name}</div>
                  <div className="bundle-mult">{bundle.multiplier.toFixed(2)}<span>×</span></div>
                  <div className="bundle-runs">{bundle.entries} {bundle.entries === 1 ? 'run' : 'runs'} · {(price / bundle.entries).toFixed(2)} CELO / run</div>
                  <div className="bundle-rule" />
                  <div className="bundle-bottom">
                    <span>{bundle.tagline}</span>
                    <strong>{price.toFixed(2)} <small>CELO</small></strong>
                  </div>
                  <span className="bundle-check">{isSelected ? <Check size={11} strokeWidth={3} /> : null}</span>
                </button>
              );
            })}
          </div>

          <div className="arena-action">
            <div className="arena-action__copy">
              <span className="micro-label">SELECTED ENTRY</span>
              <strong>{selectedBundle.name} · {selectedBundle.entries} runs · {selectedBundle.multiplier.toFixed(2)}× reward boost</strong>
              <span>Full board pays <b>{fullReward} OG</b> before the score curve.</span>
            </div>
            <div className="arena-action__buttons">
              <button className="btn btn--ghost" onClick={onPractice}>
                TRY THE MECHANICS FREE
              </button>
              {activeChainRun ? (
                <button className="btn btn--yellow" onClick={onChainResume}>
                  RESUME ON-CHAIN RUN <ArrowUpRight size={16} />
                </button>
              ) : (
                <button className="btn btn--yellow" onClick={() => setCheckout(true)}>
                  ENTER THE ARENA <ArrowUpRight size={16} />
                </button>
              )}
            </div>
          </div>

          <div className="arena-microcopy">
            <span><Wallet size={13} /> {wallet.address ? shortAddress(wallet.address) : 'Wallet not connected'}</span>
            <span><ShieldCheck size={13} /> Exact CELO pricing enforced by contract</span>
            <span><Coins size={13} /> $OG rewards auto-claim</span>
          </div>
        </section>

        <section className="mechanics section-pad" id="mechanics">
          <div className="section-head">
            <div>
              <span className="section-index">02 / THE TOOLKIT</span>
              <h2>The board gives.<br />The board <em>takes.</em></h2>
            </div>
            <p>
              Power-ups are never bought. They are earned at gem milestones and banked in three slots.
              Traps are not surprises—they are published, then weaponized by whoever reads them first.
            </p>
          </div>

          <div className="tools-layout">
            <div className="powers-panel">
              <div className="panel-label">
                <span><Sparkles size={14} /> POWER-UPS</span>
                <span className="dim mono">MAX 3 / RUN</span>
              </div>
              <div className="power-list">
                {POWERS.map((power, index) => (
                  <div className={`power-row power-row--${power.color}`} key={power.id}>
                    <span className="power-row__glyph"><PowerIcon power={power.id} size={19} /></span>
                    <span className="power-row__index">0{index + 1}</span>
                    <div className="power-row__copy">
                      <strong>{power.name}</strong>
                      <span>{power.description}</span>
                    </div>
                    <span className="power-row__short">{power.short}</span>
                  </div>
                ))}
              </div>
              <div className="panel-note">
                <Gem size={14} />
                <span>Gems at <b>6</b>, <b>12</b>, and <b>16</b> placements. Draw two, bank one.</span>
              </div>
            </div>

            <div className="traps-panel">
              <div className="panel-label">
                <span><Flame size={14} /> TRAP FIELD</span>
                <span className="dim mono">ALWAYS VISIBLE</span>
              </div>
              <div className="trap-grid">
                {TRAPS.map((trap) => (
                  <div className={`trap-card trap-card--${trap.color}`} key={trap.id}>
                    <div className="trap-card__head">
                      <span className="trap-symbol"><TrapIcon trap={trap.id} size={18} /></span>
                      <strong>{trap.name}</strong>
                      <span className="trap-armed">ARMED</span>
                    </div>
                    <p>{trap.description}</p>
                    <span className="trap-card__foot">ONE ACTIVATION · CHAIN REACTIONS POSSIBLE</span>
                  </div>
                ))}
              </div>
              <div className="panel-note panel-note--amber">
                <ShieldCheck size={14} />
                <span>Every trap effect preserves ascending order. Coherent by construction.</span>
              </div>
            </div>
          </div>
        </section>

        <section className="run-flow section-pad">
          <div className="section-head section-head--tight">
            <div>
              <span className="section-index">03 / THE LOOP</span>
              <h2>Eighteen decisions.<br /><em>No undo.</em></h2>
            </div>
          </div>
          <div className="flow-grid">
            {[
              { n: '01', title: 'Read the draw', copy: 'See the current number and one ahead. The rest stays sealed.' },
              { n: '02', title: 'Pick a slot', copy: 'Keep every placed number in ascending order. Equal neighbours are legal.' },
              { n: '03', title: 'Hold the line', copy: 'Trigger a trap, absorb the chain, and protect your open corridors.' },
              { n: '04', title: 'Bank the gem', copy: 'At 6, 12 and 16 placements, choose one of two power-ups.' },
              { n: '05', title: 'Break the lock', copy: 'If no slot will take the draw, a power-up is your only way out.' },
              { n: '06', title: 'Claim in full', copy: 'Fill all 18 for the full multiplier. Fall early and keep the partial reward.' },
            ].map((step) => (
              <div className="flow-card" key={step.n}>
                <span className="flow-card__n">{step.n}</span>
                <strong>{step.title}</strong>
                <p>{step.copy}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="leaderboard section-pad" id="leaderboard">
          <div className="section-head">
            <div>
              <span className="section-index">04 / THE BOARD</span>
              <h2>Skill leaves a <em>trail.</em></h2>
            </div>
            <p>
              The contract publishes the top ten paid players and sorts them by full clears, best board,
              then OG earned. Local practice bests stay on this device and out of the global table.
            </p>
          </div>
          <LeaderboardSection
            rows={chain.leaderboard}
            myRank={chain.leaderboardRank}
            walletAddress={wallet.address}
            configured={CONTRACTS_CONFIGURED}
            history={runHistory}
            onConnect={wallet.connect}
          />
        </section>

        <section className="practice-cta section-pad">
          <div className="practice-panel">
            <div className="practice-panel__glow" />
            <div className="practice-panel__copy">
              <span className="section-index">NO WALLET. NO GAS. NO EXCUSE.</span>
              <h2>Learn the board <em>for free.</em></h2>
              <p>
                Same rules, same traps, same power-ups. Practice runs live entirely in your browser,
                so you can test a strategy without putting a single token at risk.
              </p>
              <button className="btn btn--dark btn--lg" onClick={onPractice}>
                START A PRACTICE RUN <ArrowUpRight size={16} />
              </button>
            </div>
            <div className="practice-panel__stats">
              <div><span>RUNS</span><strong>{practiceStats.runs.toString().padStart(2, '0')}</strong></div>
              <div><span>WIN RATE</span><strong>{winRate}%</strong></div>
              <div><span>BEST BOARD</span><strong>{practiceStats.bestFilled}/18</strong></div>
              <div><span>WIN STREAK</span><strong>{winStreak.current}</strong><small>best {winStreak.best}</small></div>
              <div className="practice-daily">
                <span><Flame size={14} /> DAILY PLAY STREAK</span>
                <strong>{streaks.daily.current}<i>{streaks.daily.current === 1 ? 'day' : 'days'}</i></strong>
                <small>best {streaks.daily.best} · local calendar days</small>
              </div>
              <div className="practice-xp">
                <span>PRACTICE XP</span>
                <strong>{practiceStats.xp.toLocaleString('en-US')}</strong>
                <div className="xp-track"><i style={{ width: `${Math.min(100, (practiceStats.xp % 1000) / 10)}%` }} /></div>
              </div>
              <span className="practice-note"><Trophy size={13} /> Stored locally · daily streak uses your local calendar</span>
            </div>
          </div>
        </section>

        <section className="proof section-pad" id="proof">
          <div className="section-head">
            <div>
              <span className="section-index">05 / THE PROOF</span>
              <h2>Skill on the board.<br /><em>Math underneath.</em></h2>
            </div>
            <p>
              The game contract is the referee. It draws, validates order, resolves traps, and pays rewards
              without an operator touching a live board.
            </p>
          </div>
          <div className="proof-grid">
            <div className="proof-card proof-card--wide">
              <span className="proof-card__icon"><CeloMark style={{ width: 20, height: 20 }} /></span>
              <span className="micro-label">CELO NATIVE</span>
              <h3>Low fees. Real settlement.</h3>
              <p>Entries, board state, and $OG payouts all live on Celo. No off-chain balance sheet.</p>
              <div className="proof-code">
                <span>CHAIN ID</span>
                <strong>{TARGET_CHAIN.id}</strong>
              </div>
              <div className="proof-code">
                <span>LIVE REWARD POOL</span>
                <strong>{chain.rewardsPool > 0 ? `${formatOg(chain.rewardsPool)} OG` : '—'}</strong>
              </div>
            </div>
            <div className="proof-card">
              <span className="proof-card__icon"><ShieldCheck size={20} /></span>
              <span className="micro-label">ATOMIC ENTROPY</span>
              <h3>Draw + resolve, one tx.</h3>
              <p>Every number, gem offer, and trap effect resolves in the same transaction. No waiting room.</p>
            </div>
            <div className="proof-card">
              <span className="proof-card__icon"><Coins size={20} /></span>
              <span className="micro-label">AUTOMATIC</span>
              <h3>Claim is not a button.</h3>
              <p>When the board closes, the reward transfer is part of the same settlement transaction.</p>
            </div>
            <div className="proof-card">
              <span className="proof-card__icon"><Flame size={20} /></span>
              <span className="micro-label">NO REARRANGEMENT</span>
              <h3>Placement is final.</h3>
              <p>The contract rejects any placement that breaks order. Power-ups change the draw, never the past.</p>
            </div>
            <div className="proof-card proof-card--contract">
              <span className="micro-label">CONTRACT</span>
              <div className="contract-row">
                <span>Slotline.sol</span>
                <span className={CONTRACTS_CONFIGURED ? 'status status--live' : 'status'}>{CONTRACTS_CONFIGURED ? 'LIVE' : 'NOT CONFIGURED'}</span>
              </div>
              <div className="proof-links">
                <span><Check size={12} /> 19 Foundry tests</span>
                <span><Check size={12} /> Escrowed reward reserve</span>
                <span><Check size={12} /> 3-power cap</span>
              </div>
            </div>
          </div>
          <div className="proof-fine">
            <CircleHelp size={14} />
            <span>
              Practice mode is fully off-chain. Paid mode requires a wallet and a configured Celo deployment.
              Read the <button onClick={onHowTo}>full rules</button> before entering.
            </span>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-top">
          <div className="footer-brand">
            <Logo />
            <p>A skill-based number placement game built on Celo.</p>
            <span className="footer-chain"><CeloMark style={{ width: 13, height: 13 }} /> {TARGET_CHAIN.name}</span>
          </div>
          <div className="footer-links">
            <div><span>PLAY</span><button onClick={onPractice}>Practice</button><a href="#arena">Paid arena</a><button onClick={onHowTo}>How to play</button><button onClick={onShowV2}>Simple V2</button></div>
            <div><span>PROTOCOL</span><a href="#proof">Fairness</a><a href="#mechanics">Power-ups</a><a href="#proof">Rewards</a></div>
            <div><span>COMMUNITY</span><a href="https://celo.org" target="_blank" rel="noreferrer">Celo</a><a href="https://discord.com/invite/celo" target="_blank" rel="noreferrer">Discord</a><a href="https://x.com/celo" target="_blank" rel="noreferrer">X</a></div>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} SLOTLINE</span>
          <span>18 SLOTS · 999 NUMBERS · ZERO REARRANGEMENT</span>
          <span>BUILT FOR CELO</span>
        </div>
        <div className="footer-watermark" aria-hidden="true">18</div>
      </footer>

      {checkout && (
        <Checkout
          wallet={wallet}
          chain={chain}
          bundleId={selected}
          onClose={() => setCheckout(false)}
          onStart={onChainStart}
          onPractice={onPractice}
        />
      )}
    </div>
  );
}
