import { useMemo, useState, type ReactNode } from 'react';
import {
  Activity,
  BarChart3,
  CalendarDays,
  Coins,
  Flame,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import { useBodyLock } from './useBodyLock';
import { CONTRACTS_CONFIGURED } from '../chain/config';
import type { ChainStats } from '../chain/useChainGame';
import type { WalletApi } from '../chain/useWallet';
import type { PracticeStats } from '../game/storage';
import {
  calculateStreaks,
  summarizeHistory,
  type RunMode,
  type RunRecord,
} from '../game/history';
import { formatOg } from '../game/constants';

type StatsTab = 'practice' | 'chain';

function formatRunTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toLocaleString();
  }
}

function failureLabel(record: RunRecord): string {
  if (record.won) return 'Full clear';
  if (record.failureReason === 'resigned') return 'Banked early';
  if (record.failureReason === 'blocked') return record.failureNumber ? `Blocked at ${record.failureNumber}` : 'Board blocked';
  return 'Run closed';
}

function FailureChart({ buckets, kind }: { buckets: number[]; kind: StatsTab }) {
  const values = Array.from({ length: 18 }, (_, index) => buckets[index] ?? 0).slice(1, 18);
  const max = Math.max(...values, 1);
  const total = values.reduce((sum, value) => sum + value, 0);

  if (total === 0) {
    return (
      <div className="stats-empty stats-empty--chart">
        <BarChart3 size={19} />
        <strong>No blocked runs recorded yet.</strong>
        <span>{kind === 'practice' ? 'Finish a practice run and your failure points will appear here.' : 'Finish a paid run to build the on-chain histogram.'}</span>
      </div>
    );
  }

  return (
    <div className="failure-chart" aria-label="Failures by slots filled">
      <div className="failure-chart__bars">
        {values.map((count, index) => {
          const slot = index + 1;
          return (
            <div className="failure-bar" key={slot} title={`${count} blocked run${count === 1 ? '' : 's'} at ${slot} filled`}>
              <span className="failure-bar__count">{count || ''}</span>
              <span className="failure-bar__track">
                <i className={count > 0 ? 'has-value' : ''} style={{ height: `${count ? Math.max(6, (count / max) * 100) : 2}%` }} />
              </span>
              <span className="failure-bar__label">{slot}</span>
            </div>
          );
        })}
      </div>
      <div className="failure-chart__axis">
        <span><Target size={13} /> Slots filled when the board blocked</span>
        <span>PEAK {max} · TOTAL {total}</span>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  note,
  icon,
  accent,
}: {
  label: string;
  value: string;
  note?: string;
  icon: ReactNode;
  accent?: boolean;
}) {
  return (
    <div className={`stats-card ${accent ? 'stats-card--accent' : ''}`}>
      <span className="stats-card__icon">{icon}</span>
      <span className="stats-card__label">{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}

function RunList({ records, mode }: { records: RunRecord[]; mode: RunMode }) {
  if (records.length === 0) {
    return (
      <div className="stats-empty">
        <CalendarDays size={19} />
        <strong>No {mode === 'practice' ? 'practice' : 'paid'} runs recorded on this device.</strong>
        <span>Run history is stored locally for quick review. On-chain aggregates update independently.</span>
      </div>
    );
  }

  return (
    <div className="run-list">
      {records.slice(0, 8).map((record) => (
        <div className={`run-row ${record.won ? 'run-row--win' : ''}`} key={record.id}>
          <span className={`run-row__mark ${record.won ? 'is-win' : record.failureReason === 'resigned' ? 'is-resign' : 'is-loss'}`}>
            {record.won ? <Trophy size={15} /> : record.failureReason === 'resigned' ? <Coins size={15} /> : <X size={15} />}
          </span>
          <div className="run-row__copy">
            <strong>{failureLabel(record)}</strong>
            <span>{record.filled}/18 filled · {formatRunTime(record.playedAt)}</span>
          </div>
          <span className="run-row__reward">{record.won ? 'FULL' : `${record.filled}/18`}</span>
        </div>
      ))}
    </div>
  );
}

export function StatsModal({
  history,
  practiceStats,
  chainStats,
  wallet,
  onClose,
  onPractice,
}: {
  history: RunRecord[];
  practiceStats: PracticeStats;
  chainStats: ChainStats;
  wallet: WalletApi;
  onClose: () => void;
  onPractice: () => void;
}) {
  useBodyLock();
  const [tab, setTab] = useState<StatsTab>('practice');
  const practiceRecords = useMemo(() => history.filter((record) => record.mode === 'practice'), [history]);
  const chainRecords = useMemo(() => history.filter((record) => record.mode === 'chain'), [history]);
  const localPractice = useMemo(() => summarizeHistory(practiceRecords), [practiceRecords]);
  const localChain = useMemo(() => summarizeHistory(chainRecords), [chainRecords]);
  const streaks = useMemo(() => calculateStreaks(history), [history]);
  const winStreak = {
    current: Math.max(streaks.win.current, practiceStats.streak),
    best: Math.max(streaks.win.best, practiceStats.bestStreak),
  };

  const practiceRuns = Math.max(practiceStats.runs, localPractice.runs);
  const practiceWins = Math.max(practiceStats.wins, localPractice.wins);
  const practiceBest = Math.max(practiceStats.bestFilled, localPractice.bestFilled);
  const practiceAverage = practiceStats.runs
    ? practiceStats.totalFilled / practiceStats.runs
    : localPractice.averageFilled;
  const practiceWinRate = practiceRuns ? Math.round((practiceWins / practiceRuns) * 100) : 0;

  const chainAvg = chainStats.played ? chainStats.totalFilled / chainStats.played : 0;
  const chainWinRate = chainStats.played ? Math.round((chainStats.wins / chainStats.played) * 100) : 0;
  const chainFailureTotal = chainStats.failures.slice(1, 18).reduce((sum, value) => sum + value, 0);

  const isPractice = tab === 'practice';

  return (
    <div className="modal-scrim modal-scrim--strong" role="dialog" aria-modal="true" aria-label="Player stats">
      <div className="modal stats-modal">
        <button className="modal-close" onClick={onClose} aria-label="Close stats"><X size={18} /></button>
        <div className="stats-head">
          <span className="micro-label">PLAYER REPORT</span>
          <h2>Your runs, <em>in numbers.</em></h2>
          <p>See how far you get, where the board usually closes, and which mode is doing the work.</p>
        </div>

        <div className="stats-tabs" role="tablist" aria-label="Stats mode">
          <button role="tab" aria-selected={tab === 'practice'} className={tab === 'practice' ? 'is-active' : ''} onClick={() => setTab('practice')}>
            <Target size={15} /> Practice <span>{practiceRuns}</span>
          </button>
          <button role="tab" aria-selected={tab === 'chain'} className={tab === 'chain' ? 'is-active' : ''} onClick={() => setTab('chain')}>
            <Coins size={15} /> On-chain <span>{chainStats.played}</span>
          </button>
        </div>

        <div className="streak-pair">
          <div className="streak-card streak-card--daily">
            <span className="streak-card__icon"><Flame size={19} /></span>
            <span className="streak-card__copy"><span className="micro-label">DAILY PLAY STREAK</span><strong>{streaks.daily.current} <i>{streaks.daily.current === 1 ? 'day' : 'days'}</i></strong><small>best {streaks.daily.best} · local calendar days</small></span>
          </div>
          <div className="streak-card streak-card--win">
            <span className="streak-card__icon"><Trophy size={19} /></span>
            <span className="streak-card__copy"><span className="micro-label">WIN STREAK</span><strong>{winStreak.current} <i>{winStreak.current === 1 ? 'clear' : 'clears'}</i></strong><small>best {winStreak.best} · consecutive full boards</small></span>
          </div>
        </div>

        {isPractice ? (
          <>
            <div className="stats-grid">
              <StatCard label="RUNS" value={String(practiceRuns)} note="all time, off-chain" icon={<Activity size={16} />} />
              <StatCard label="FULL CLEARS" value={String(practiceWins)} note={`${practiceWinRate}% win rate`} icon={<Trophy size={16} />} accent />
              <StatCard label="BEST BOARD" value={`${practiceBest}/18`} note="highest filled" icon={<Target size={16} />} />
              <StatCard label="AVERAGE" value={`${practiceAverage.toFixed(1)}/18`} note="slots per run" icon={<BarChart3 size={16} />} />
              <StatCard label="PRACTICE XP" value={practiceStats.xp.toLocaleString('en-US')} note="unlimited and risk-free" icon={<Sparkles size={16} />} />
              <StatCard label="LAST BLOCK" value={localPractice.lastFailureNumber ? `#${localPractice.lastFailureNumber}` : '—'} note={localPractice.lastFailureLevel ? `at ${localPractice.lastFailureLevel}/18` : 'no blocked run yet'} icon={<ShieldCheck size={16} />} />
            </div>

            <section className="stats-section">
              <div className="stats-section__head">
                <div><span className="micro-label">WHERE RUNS END</span><h3>Failure points</h3></div>
                <span className="stats-section__meta">{localPractice.blocked} blocked · {localPractice.resigned} banked early</span>
              </div>
              <FailureChart buckets={localPractice.failures} kind="practice" />
            </section>

            <section className="stats-section">
              <div className="stats-section__head">
                <div><span className="micro-label">RECENT RUNS</span><h3>Last on this device</h3></div>
                <span className="stats-section__meta">{practiceRecords.length} recorded</span>
              </div>
              <RunList records={practiceRecords} mode="practice" />
            </section>
          </>
        ) : !CONTRACTS_CONFIGURED ? (
          <div className="stats-empty stats-empty--large">
            <ShieldCheck size={24} />
            <strong>This build is not connected to a chain deployment.</strong>
            <span>Practice stats are ready now. Add the Celo contract addresses to enable on-chain records and failure buckets.</span>
            <button className="btn btn--yellow btn--sm" onClick={onPractice}>START A PRACTICE RUN</button>
          </div>
        ) : !wallet.address ? (
          <div className="stats-empty stats-empty--large">
            <Coins size={24} />
            <strong>Connect a wallet to load your on-chain record.</strong>
            <span>The contract stores runs, wins, filled slots, OG earned, and failure buckets by wallet.</span>
            <button className="btn btn--yellow btn--sm" onClick={wallet.connect}>CONNECT WALLET</button>
          </div>
        ) : chainStats.played === 0 ? (
          <div className="stats-empty stats-empty--large">
            <Flame size={24} />
            <strong>No paid runs for this wallet yet.</strong>
            <span>Once you enter a bundle, this tab will show your on-chain record and failure distribution.</span>
            <button className="btn btn--yellow btn--sm" onClick={onPractice}>TRY PRACTICE FREE</button>
          </div>
        ) : (
          <>
            <div className="stats-grid">
              <StatCard label="PAID RUNS" value={String(chainStats.played)} note="from contract stats" icon={<Activity size={16} />} />
              <StatCard label="FULL CLEARS" value={String(chainStats.wins)} note={`${chainWinRate}% win rate`} icon={<Trophy size={16} />} accent />
              <StatCard label="BEST BOARD" value={`${chainStats.best}/18`} note="highest filled" icon={<Target size={16} />} />
              <StatCard label="AVERAGE" value={`${chainAvg.toFixed(1)}/18`} note="slots per paid run" icon={<BarChart3 size={16} />} />
              <StatCard label="TOTAL CLAIMED" value={`${formatOg(chainStats.earned)} OG`} note="auto-paid rewards" icon={<Coins size={16} />} />
              <StatCard label="LAST BLOCK" value={chainStats.lastFailureNumber ? `#${chainStats.lastFailureNumber}` : '—'} note={chainStats.lastFailureLevel ? `at ${chainStats.lastFailureLevel}/18` : 'no blocked paid run'} icon={<ShieldCheck size={16} />} />
            </div>

            <section className="stats-section">
              <div className="stats-section__head">
                <div><span className="micro-label">ON-CHAIN FAILURE FIELD</span><h3>Where paid runs end</h3></div>
                <span className="stats-section__meta">{chainFailureTotal} blocked · {chainStats.resigns} banked early</span>
              </div>
              <FailureChart buckets={chainStats.failures} kind="chain" />
            </section>

            <section className="stats-section">
              <div className="stats-section__head">
                <div><span className="micro-label">RECENT PAID RUNS</span><h3>Saved on this device</h3></div>
                <span className="stats-section__meta">{chainRecords.length} recorded here</span>
              </div>
              <RunList records={chainRecords} mode="chain" />
            </section>
          </>
        )}

        <div className="stats-footer">
          <span><ShieldCheck size={13} /> {isPractice ? 'Practice history is stored locally on this device.' : 'On-chain totals come from the contract. Run detail is saved locally.'}</span>
          <button className="btn btn--ghost btn--sm" onClick={onClose}>CLOSE</button>
        </div>
      </div>
    </div>
  );
}
