import {
  ArrowDown,
  ArrowUpRight,
  CircleDot,
  Coins,
  Gem,
  Info,
  LockKeyhole,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { GameState } from '../game/engine';
import {
  MILESTONES,
  POWER_BY_ID,
  TRAP_BY_ID,
  formatOg,
} from '../game/constants';
import { PowerIcon, TrapIcon } from './GameIcons';
import { projectedReward, nextMilestone, canUsePower } from '../game/engine';

export function CurrentDraw({
  game,
  onPlaceHint,
}: {
  game: GameState;
  onPlaceHint?: () => void;
}) {
  const valid = game.active ? game.slots.filter((s) => s === null).length : 0;
  return (
    <div className={`draw-panel ${game.blocked ? 'draw-panel--blocked' : ''}`}>
      <div className="draw-panel__head">
        <span className="micro-label">CURRENT DRAW</span>
        <span className="draw-counter">{String(Math.min(18, game.placed + (game.active ? 1 : 0))).padStart(2, '0')} <i>/ 18</i></span>
      </div>
      <div className="current-card">
        <span className="current-card__corner current-card__corner--tl" />
        <span className="current-card__corner current-card__corner--br" />
        <span className="current-card__eyebrow">PLACE THIS NUMBER</span>
        <span className="current-card__number">{game.active ? game.current : '—'}</span>
        <span className="current-card__rule" />
        <span className="current-card__hint">
          {game.blocked
            ? 'NO LEGAL SLOT · USE A POWER-UP'
            : game.pendingDraw
              ? 'CHOOSE A POWER-UP FIRST'
              : game.placed === 0
                ? 'LEAVE ROOM ON BOTH SIDES'
                : 'TAP A GLOWING SLOT'}
        </span>
      </div>
      <div className="next-card">
        <span>
          <span className="micro-label">UP NEXT</span>
          <small>you can see one ahead</small>
        </span>
        <strong>{game.next || '—'}</strong>
      </div>
      <div className="draw-panel__meta">
        <span><CircleDot size={12} /> {valid} empty slots</span>
        <span><LockKeyhole size={12} /> no rearrangement</span>
      </div>
      {game.blocked && onPlaceHint && (
        <button className="deadlock-hint" onClick={onPlaceHint}>
          <Sparkles size={14} />
          <span><strong>Board locked.</strong> Deploy a power-up below to survive.</span>
          <ArrowDown size={14} />
        </button>
      )}
    </div>
  );
}

export function PowerRail({
  game,
  onUse,
  onDraw,
}: {
  game: GameState;
  onUse: (index: number) => void;
  onDraw?: () => void;
}) {
  const unused = game.powers.filter((p) => p && !p.used).length;
  const next = nextMilestone(game);
  return (
    <div className={`power-rail ${game.blocked ? 'power-rail--urgent' : ''}`}>
      <div className="panel-label">
        <span><Sparkles size={14} /> POWER-UPS</span>
        <span className="dim mono">{unused}/3 ARMED</span>
      </div>
      <div className="power-slot-list">
        {game.powers.map((power, index) => {
          if (!power) {
            const armed = next !== null;
            return (
              <div className="power-slot power-slot--empty" key={index}>
                <span className="power-slot__glyph"><LockKeyhole size={16} /></span>
                <div>
                  <strong>{next ? `Gem at ${next}` : 'No power banked'}</strong>
                  <span>{next ? 'reach the next milestone' : 'all milestone gems spent'}</span>
                </div>
                <span className="power-slot__index">{index + 1}</span>
              </div>
            );
          }
          const usable = canUsePower(game, index);
          return (
            <button
              className={`power-slot power-slot--full ${power.used ? 'power-slot--used' : ''} ${usable ? 'power-slot--usable' : ''}`}
              key={index}
              onClick={() => usable && onUse(index)}
              disabled={!usable}
              title={POWER_BY_ID[power.id].description}
            >
              <span className={`power-slot__glyph power-tone--${POWER_BY_ID[power.id].color}`}>
                <PowerIcon power={power.id} size={17} />
              </span>
              <div>
                <strong>{POWER_BY_ID[power.id].name}</strong>
                <span>{power.used ? 'consumed this run' : POWER_BY_ID[power.id].short}</span>
              </div>
              <span className="power-slot__index">{power.used ? 'USED' : usable ? 'USE' : 'LOCKED'}</span>
            </button>
          );
        })}
      </div>
      {game.pendingDraw ? (
        <button className="power-draw-cta" onClick={onDraw}>
          <Gem size={14} /> POWER DRAW PENDING <ArrowUpRight size={13} />
        </button>
      ) : (
        <div className="power-rail__foot">
          <Gem size={12} />
          <span>One use each. Draw two, bank one at 6, 12, 16.</span>
        </div>
      )}
    </div>
  );
}

export function RunIntel({
  game,
  busy,
}: {
  game: GameState;
  busy?: string | null;
}) {
  const next = nextMilestone(game);
  const trapList = game.traps
    .map((trap, index) => ({ trap, index, used: game.trapUsed[index] }))
    .filter((t): t is { trap: NonNullable<typeof t.trap>; index: number; used: boolean } => Boolean(t.trap));

  return (
    <div className="intel">
      <div className="intel-reward">
        <div className="panel-label">
          <span><Coins size={14} /> PROJECTED REWARD</span>
          <span className="dim mono">{game.active ? 'IF IT ENDS NOW' : 'FINAL'}</span>
        </div>
        <div className="intel-reward__value">
          <strong>{formatOg(game.active ? projectedReward(game) : game.reward)}</strong>
          <span>OG</span>
        </div>
        <div className="intel-reward__meta">
          <span><b>{game.placed}</b> / 18 filled</span>
          <span><b>{game.multiplier.toFixed(2)}×</b> multiplier</span>
        </div>
        <div className="progress-rail"><i style={{ width: `${(game.placed / 18) * 100}%` }} /></div>
        {!game.active && (
          <div className={`intel-final ${game.won ? 'is-win' : ''}`}>
            <Trophy size={13} />
            {game.won ? 'Full board. Maximum tier.' : 'Partial reward banked.'}
          </div>
        )}
      </div>

      <div className="intel-block">
        <div className="panel-label">
          <span><Gem size={14} /> GEM MILESTONES</span>
          <span className="dim mono">{game.milestonesClaimed.toString(2).split('').filter((b) => b === '1').length}/3</span>
        </div>
        <div className="milestone-track">
          {MILESTONES.map((m, index) => {
            const claimed = Boolean(game.milestonesClaimed & (1 << index));
            const reached = game.placed >= m;
            return (
              <div className={`milestone ${claimed ? 'is-claimed' : ''} ${reached ? 'is-reached' : ''}`} key={m}>
                <span className="milestone__dot">{claimed ? <Gem size={13} /> : index + 1}</span>
                <span className="milestone__label">{m}<small>filled</small></span>
                {index < 2 && <span className="milestone__line" />}
              </div>
            );
          })}
        </div>
        <div className="intel-caption">
          {next ? (
            <><Sparkles size={12} /> Next gem in {next - game.placed} placements</>
          ) : (
            <><Gem size={12} /> All gems reached</>
          )}
        </div>
      </div>

      <div className="intel-block intel-block--traps">
        <div className="panel-label">
          <span><Info size={14} /> TRAP FIELD</span>
          <span className="dim mono">{trapList.filter((t) => !t.used).length} ARMED</span>
        </div>
        <div className="trap-list">
          {trapList.map(({ trap, index, used }) => (
            <div className={`trap-list__row ${used ? 'is-used' : ''} trap-tone--${TRAP_BY_ID[trap].color}`} key={index}>
              <span className="trap-symbol trap-symbol--sm"><TrapIcon trap={trap} size={13} /></span>
              <span className="trap-list__name">{TRAP_BY_ID[trap].name}</span>
              <span className="trap-list__slot">SLOT {String(index + 1).padStart(2, '0')}</span>
              <span className="trap-list__state">{used ? 'SPENT' : 'ARMED'}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="intel-block intel-block--log">
        <div className="panel-label">
          <span><CircleDot size={14} /> RUN LOG</span>
          <span className="dim mono">{game.source === 'practice' ? 'LOCAL' : 'CHAIN'}</span>
        </div>
        <div className="run-log">
          {game.log.slice(0, 12).map((event) => (
            <div className={`log-row log-row--${event.tone}`} key={event.id}>
              <span className="log-row__mark" />
              <div>
                <strong>{event.title}</strong>
                {event.detail && <span>{event.detail}</span>}
              </div>
              {event.slot !== undefined && <span className="log-row__slot">{String(event.slot + 1).padStart(2, '0')}</span>}
            </div>
          ))}
        </div>
      </div>
      {busy && <div className="intel-busy"><span className="spinner" /> {busy}</div>}
    </div>
  );
}
