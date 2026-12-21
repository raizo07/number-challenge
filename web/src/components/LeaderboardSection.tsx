import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Coins,
  Flame,
  Globe2,
  Laptop,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react';
import type { LeaderboardRow } from '../chain/useChainGame';
import { practiceBestRuns, type RunRecord } from '../game/history';
import { formatOg, shortAddress } from '../game/constants';
import { EXPLORER_URL, HAS_EXPLORER } from '../chain/config';

type BoardTab = 'global' | 'local';

function runDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toLocaleDateString();
  }
}

function outcome(record: RunRecord): string {
  if (record.won) return 'FULL CLEAR';
  if (record.failureReason === 'resigned') return 'BANKED';
  return 'BLOCKED';
}

export function LeaderboardSection({
  rows,
  myRank,
  walletAddress,
  configured,
  history,
  onConnect,
}: {
  rows: LeaderboardRow[];
  myRank: number;
  walletAddress?: string | null;
  configured: boolean;
  history: RunRecord[];
  onConnect: () => void;
}) {
  const [tab, setTab] = useState<BoardTab>('global');
  const local = useMemo(() => practiceBestRuns(history, 5), [history]);
  const isGlobal = tab === 'global';

  return (
    <div className="leaderboard-panel">
      <div className="leaderboard-tabs" role="tablist" aria-label="Leaderboard type">
        <button role="tab" aria-selected={isGlobal} className={isGlobal ? 'is-active' : ''} onClick={() => setTab('global')}>
          <Globe2 size={15} /> On-chain top 10 <span>{rows.length}</span>
        </button>
        <button role="tab" aria-selected={!isGlobal} className={!isGlobal ? 'is-active' : ''} onClick={() => setTab('local')}>
          <Laptop size={15} /> Local bests <span>{local.length}</span>
        </button>
        <span className="leaderboard-tabs__rule">
          {isGlobal ? 'Ranked by full clears → best board → OG earned' : 'Practice runs stored on this device'}
        </span>
      </div>

      {isGlobal ? (
        !configured ? (
          <div className="leaderboard-empty">
            <Globe2 size={23} />
            <strong>The global board is waiting for a Celo deployment.</strong>
            <span>
              Once the contract addresses are configured, paid runs write real ranks here from the
              contract&apos;s on-chain top 10. Your practice history is already available locally.
            </span>
            <button className="btn btn--yellow btn--sm" onClick={() => setTab('local')}>
              VIEW LOCAL BESTS <ArrowUpRight size={14} />
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="leaderboard-empty">
            <Trophy size={23} />
            <strong>No paid runs yet. The first clear writes the first row.</strong>
            <span>The top 10 is computed and stored by the contract from every finished paid run.</span>
          </div>
        ) : (
          <>
            <div className="leaderboard-scroll">
              <div className="leaderboard-table leaderboard-table--global" role="table" aria-label="On-chain leaderboard">
                <div className="leaderboard-thead" role="row">
                  <span>#</span><span>PLAYER</span><span>CLEARS</span><span>BEST</span><span>OG EARNED</span>
                </div>
                {rows.map((row) => {
                  const isMe = row.player.toLowerCase() === walletAddress?.toLowerCase();
                  return (
                    <div className={`leaderboard-row ${isMe ? 'is-me' : ''}`} role="row" key={row.player}>
                      <span className={`leaderboard-rank ${row.rank <= 3 ? 'is-podium' : ''}`}>{String(row.rank).padStart(2, '0')}</span>
                      <span className="leaderboard-player">
                        {HAS_EXPLORER ? (
                          <a href={`${EXPLORER_URL}/address/${row.player}`} target="_blank" rel="noreferrer">
                            {shortAddress(row.player)}
                          </a>
                        ) : (
                          <span>{shortAddress(row.player)}</span>
                        )}
                        {isMe && <em>YOU</em>}
                        <small>{row.gamesPlayed} run{row.gamesPlayed === 1 ? '' : 's'}</small>
                      </span>
                      <span className="leaderboard-value">{row.wins}</span>
                      <span className="leaderboard-value">{row.bestFilled}<i>/18</i></span>
                      <span className="leaderboard-value leaderboard-value--og">{formatOg(row.totalEarned)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="leaderboard-foot">
              <span><ShieldCheck size={13} /> Contract-computed top 10 · updated after every finished paid run</span>
              {walletAddress ? (
                myRank > 0 ? (
                  <span className="leaderboard-you"><Check size={13} /> You&apos;re #{myRank} on the board</span>
                ) : (
                  <span className="leaderboard-you leaderboard-you--out">You&apos;re outside the top 10</span>
                )
              ) : (
                <button className="leaderboard-connect" onClick={onConnect}>CONNECT TO SEE YOUR RANK <ArrowUpRight size={13} /></button>
              )}
            </div>
          </>
        )
      ) : local.length === 0 ? (
        <div className="leaderboard-empty">
          <Flame size={23} />
          <strong>No local practice runs yet.</strong>
          <span>Play a practice run and your best boards will show up here. This tab never touches the global board.</span>
        </div>
      ) : (
        <>
          <div className="leaderboard-scroll">
            <div className="leaderboard-table leaderboard-table--local" role="table" aria-label="Local practice bests">
              <div className="leaderboard-thead" role="row">
                <span>#</span><span>RUN</span><span>RESULT</span><span>BOARD</span><span>WHEN</span>
              </div>
              {local.map((record, index) => (
                <div className={`leaderboard-row ${record.won ? 'is-win' : ''}`} role="row" key={record.id}>
                  <span className={`leaderboard-rank ${index < 3 ? 'is-podium' : ''}`}>{String(index + 1).padStart(2, '0')}</span>
                  <span className="leaderboard-player"><span>{record.runId}</span><small>practice · local</small></span>
                  <span className={`leaderboard-outcome ${record.won ? 'is-win' : record.failureReason === 'resigned' ? 'is-banked' : 'is-blocked'}`}>
                    {record.won ? <Trophy size={12} /> : record.failureReason === 'resigned' ? <Coins size={12} /> : <X size={12} />}
                    {outcome(record)}
                  </span>
                  <span className="leaderboard-value">{record.filled}<i>/18</i></span>
                  <span className="leaderboard-date">{runDate(record.playedAt)}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="leaderboard-foot">
            <span><Laptop size={13} /> Local bests are stored on this device and never mixed with on-chain scores</span>
            <span>{local.length} of top 5 local runs</span>
          </div>
        </>
      )}
    </div>
  );
}
