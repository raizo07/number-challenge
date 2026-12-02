import { ArrowRight, Gem, Lock, Sparkles } from 'lucide-react';
import type { GameState } from '../game/engine';
import { validSlots } from '../game/engine';
import { TRAP_BY_ID } from '../game/constants';
import { TrapIcon } from './GameIcons';

export function Board({
  game,
  onPlace,
  busy,
  disabled = false,
}: {
  game: GameState;
  onPlace: (slot: number) => void | Promise<void>;
  busy?: string | null;
  disabled?: boolean;
}) {
  const valid = validSlots(game);
  const validCount = valid.filter(Boolean).length;

  return (
    <div className="board-wrap">
      <div className="board-topline">
        <span className="board-topline__label">THE BOARD <span>READ ROW BY ROW →</span></span>
        <span className={`board-valid ${validCount === 0 && game.active ? 'board-valid--none' : ''}`}>
          {game.active ? (
            <>
              <i /> {validCount} legal {validCount === 1 ? 'slot' : 'slots'}
            </>
          ) : (
            <>BOARD CLOSED</>
          )}
        </span>
      </div>

      <div className="board" role="grid" aria-label="Number board, slots one through eighteen">
        {Array.from({ length: 3 }, (_, row) => (
          <div className="board-row" key={row}>
            <span className="board-row__label">
              <span>{String(row * 6 + 1).padStart(2, '0')}</span>
              <ArrowRight size={11} />
              <span>{String(row * 6 + 6).padStart(2, '0')}</span>
            </span>
            {game.slots.slice(row * 6, row * 6 + 6).map((number, offset) => {
              const index = row * 6 + offset;
              const trap = game.traps[index];
              const trapUsed = game.trapUsed[index];
              const isFilled = number !== null;
              const isLegal = game.active && valid[index] && !busy && !disabled;
              const flash = game.flash?.slot === index;
              return (
                <button
                  key={index}
                  role="gridcell"
                  className={`slot ${isFilled ? 'slot--filled' : ''} ${isLegal ? 'slot--legal' : ''} ${
                    game.active && !isLegal && !isFilled ? 'slot--muted' : ''
                  } ${trap ? `slot--trap slot--trap-${TRAP_BY_ID[trap].color}` : ''} ${
                    trapUsed ? 'slot--trap-used' : ''
                  } ${flash ? 'slot--flash' : ''}`}
                  onClick={() => isLegal && onPlace(index)}
                  disabled={!isLegal}
                  aria-label={
                    isFilled
                      ? `Slot ${index + 1}, ${number}${trap ? `, ${TRAP_BY_ID[trap].name} trap ${trapUsed ? 'spent' : 'armed'}` : ''}`
                      : `Empty slot ${index + 1}${isLegal ? ', legal placement' : ''}`
                  }
                  title={trap ? `${TRAP_BY_ID[trap].name}: ${TRAP_BY_ID[trap].description}` : undefined}
                >
                  <span className="slot__index">{String(index + 1).padStart(2, '0')}</span>
                  <span className="slot__number">{number ?? ''}</span>
                  {trap ? (
                    <span className={`slot__trap ${trapUsed ? 'is-spent' : ''}`}>
                      <TrapIcon trap={trap} size={13} />
                      <span>{TRAP_BY_ID[trap].name}</span>
                    </span>
                  ) : (
                    <span className="slot__trap slot__trap--empty" />
                  )}
                  {isLegal && (
                    <span className="slot__place">
                      <Sparkles size={11} /> PLACE
                    </span>
                  )}
                  {!isFilled && !isLegal && <span className="slot__lock"><Lock size={11} /></span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="board-legend">
        <span><i className="legend-swatch legend-swatch--legal" /> legal slot</span>
        <span><i className="legend-swatch legend-swatch--filled" /> locked in</span>
        <span><Gem size={12} /> gems on 6 / 12 / 16</span>
        <span className="board-legend__note">Trap effects resolve immediately · chain reactions enabled</span>
      </div>
    </div>
  );
}
