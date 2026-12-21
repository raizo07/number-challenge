import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { LobbyV1 } from './components/LobbyV1';
import { LobbyV2 } from './components/LobbyV2';
import { StatsModal } from './components/StatsModal';
import { GameScreen } from './components/GameScreen';
import { HowToPlayModal, ResultModal, Toast, type GameResult, type ToastData } from './components/Modals';
import { Logo } from './components/Logo';
import { useWallet } from './chain/useWallet';
import { useChainGame } from './chain/useChainGame';
import {
  createGame,
  placeNumber,
  randomSeed,
  choosePower,
  usePower,
  resign,
  type GameState,
} from './game/engine';
import {
  clearRun,
  loadRun,
  loadStats,
  recordPractice,
  saveRun,
  type PracticeStats,
} from './game/storage';
import type { BundleId } from './game/constants';
import { appendRunRecord, loadRunHistory, type RunRecord } from './game/history';
import { useGameSounds } from './sound/useGameSounds';
import { HOME_VERSION_STORAGE_KEY, homeVersionUrl, resolveHomeVersion, type HomeVersion } from './home/version';

type Screen = 'lobby' | 'game';
type Mode = 'practice' | 'chain';

function RunLoading({ onBack }: { onBack: () => void }) {
  return (
    <div className="run-loading">
      <div className="run-loading__inner">
        <Logo />
        <span className="run-loading__spinner"><Loader2 size={20} /></span>
        <h2>Opening the board…</h2>
        <p>Waiting for the Celo transaction to be indexed.</p>
        <button className="btn btn--ghost btn--sm" onClick={onBack}>BACK TO ARENA</button>
      </div>
    </div>
  );
}

export default function App() {
  const wallet = useWallet();
  const chain = useChainGame(wallet);

  const [screen, setScreen] = useState<Screen>('lobby');
  const [homeVersion, setHomeVersion] = useState<HomeVersion>(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(HOME_VERSION_STORAGE_KEY);
    } catch {
      /* private mode still gets a usable homepage */
    }
    const buildDefault = import.meta.env.VITE_HOME_VERSION === '1' ? 1 : 2;
    return resolveHomeVersion(window.location.search, stored, buildDefault);
  });
  const [mode, setMode] = useState<Mode>('practice');
  const [practiceGame, setPracticeGame] = useState<GameState | null>(null);
  const [practiceStats, setPracticeStats] = useState<PracticeStats>(() => loadStats());
  const [savedRun, setSavedRun] = useState(false);
  const [result, setResult] = useState<GameResult | null>(null);
  const [howTo, setHowTo] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [runHistory, setRunHistory] = useState<RunRecord[]>(() => loadRunHistory());
  const [toast, setToast] = useState<ToastData | null>(null);
  const recorded = useRef<Set<string>>(new Set());

  useEffect(() => {
    try {
      window.localStorage.setItem(HOME_VERSION_STORAGE_KEY, String(homeVersion));
    } catch {
      /* the URL still makes this switch explicit */
    }
  }, [homeVersion]);

  const changeHomeVersion = useCallback((version: HomeVersion, anchor?: string) => {
    setHomeVersion(version);
    const url = new URL(homeVersionUrl(window.location.href, version), window.location.origin);
    url.hash = anchor ?? '';
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (anchor) document.getElementById(anchor)?.scrollIntoView({ behavior: 'instant', block: 'start' });
      else window.scrollTo({ top: 0, behavior: 'instant' });
    }));
  }, []);

  useEffect(() => {
    const saved = loadRun<GameState>();
    setSavedRun(Boolean(saved?.active));
  }, []);

  useEffect(() => {
    if (mode !== 'practice' || !practiceGame) return;
    saveRun(practiceGame);
    setSavedRun(practiceGame.active);
  }, [practiceGame, mode]);

  useEffect(() => {
    if (mode !== 'practice' || !practiceGame || practiceGame.active) return;
    if (recorded.current.has(practiceGame.runId)) return;
    recorded.current.add(practiceGame.runId);
    const stats = recordPractice(practiceGame.placed, practiceGame.won, practiceGame.multiplier);
    setPracticeStats(stats);
    const failure = practiceGame.failure;
    setRunHistory((history) => appendRunRecord({
      mode: 'practice',
      runId: practiceGame.runId,
      filled: practiceGame.placed,
      won: practiceGame.won,
      multiplier: practiceGame.multiplier,
      reward: practiceGame.reward,
      failureNumber: failure?.number ?? null,
      failureLevel: failure?.level ?? null,
      failureReason: failure?.reason ?? null,
    }, history));
    setResult({
      filled: practiceGame.placed,
      won: practiceGame.won,
      reward: practiceGame.reward,
      multiplier: practiceGame.multiplier,
      mode: 'practice',
      runId: practiceGame.runId,
    });
  }, [mode, practiceGame]);

  const chainRecorded = useRef(new Set<string>());

  useEffect(() => {
    if (mode !== 'chain' || !chain.finished) return;
    const historyKey = `${chain.finished.hash ?? 'chain'}:${chain.finished.filled}:${chain.finished.won}`;
    if (!chainRecorded.current.has(historyKey)) {
      chainRecorded.current.add(historyKey);
      setRunHistory((history) => appendRunRecord({
        mode: 'chain',
        runId: chain.finished?.hash ?? 'ON-CHAIN',
        filled: chain.finished!.filled,
        won: chain.finished!.won,
        multiplier: chain.finished!.multiplier,
        reward: chain.finished!.reward,
        failureNumber: chain.finished!.failureNumber ?? null,
        failureLevel: chain.finished!.failureLevel ?? null,
        failureReason: chain.finished!.failureReason ?? null,
      }, history));
    }
    setResult({
      filled: chain.finished.filled,
      won: chain.finished.won,
      reward: chain.finished.reward,
      multiplier: chain.finished.multiplier,
      mode: 'chain',
      txHash: chain.finished.hash,
    });
    chain.clearFinished();
  }, [chain.finished, chain, mode]);

  useEffect(() => {
    if (!chain.notice) return;
    setToast({ id: chain.notice.id, kind: chain.notice.kind, message: chain.notice.message });
    chain.dismissNotice();
  }, [chain.notice, chain]);

  useEffect(() => {
    if (!wallet.error) return;
    setToast({ id: Date.now(), kind: 'error', message: wallet.error });
  }, [wallet.error]);

  const startPractice = useCallback(() => {
    const next = createGame({ seed: randomSeed(), multiplier: 1 });
    setPracticeGame(next);
    setMode('practice');
    setScreen('game');
    setResult(null);
    setSavedRun(true);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const resumePractice = useCallback(() => {
    const saved = loadRun<GameState>();
    if (!saved || !saved.active) {
      setSavedRun(false);
      startPractice();
      return;
    }
    setPracticeGame(saved);
    setMode('practice');
    setScreen('game');
    setResult(null);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [startPractice]);

  const exitGame = useCallback(() => {
    if (mode === 'practice' && practiceGame && !practiceGame.active) {
      clearRun();
      setSavedRun(false);
    }
    setScreen('lobby');
    setResult(null);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [mode, practiceGame]);

  const startChain = useCallback(
    async (bundleId: BundleId) => {
      const ok = await chain.enterBundle(bundleId);
      if (ok) {
        setMode('chain');
        setScreen('game');
        setResult(null);
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
      return ok;
    },
    [chain],
  );

  const resumeChain = useCallback(() => {
    if (!chain.game) return;
    setMode('chain');
    setScreen('game');
    setResult(null);
  }, [chain.game]);

  const handlePlace = useCallback(
    async (slot: number) => {
      if (mode === 'chain') {
        await chain.place(slot);
        return;
      }
      setPracticeGame((current) => {
        if (!current) return current;
        try {
          return placeNumber(current, slot);
        } catch (error) {
          setToast({ id: Date.now(), kind: 'error', message: (error as Error).message });
          return current;
        }
      });
    },
    [chain, mode],
  );

  const handleUsePower = useCallback(
    async (index: number) => {
      if (mode === 'chain') {
        await chain.usePower(index);
        return;
      }
      setPracticeGame((current) => {
        if (!current) return current;
        try {
          return usePower(current, index);
        } catch (error) {
          setToast({ id: Date.now(), kind: 'error', message: (error as Error).message });
          return current;
        }
      });
    },
    [chain, mode],
  );

  const handleChoosePower = useCallback(
    async (index: number) => {
      if (mode === 'chain') {
        await chain.choosePower(index);
        return;
      }
      setPracticeGame((current) => {
        if (!current) return current;
        try {
          return choosePower(current, index);
        } catch (error) {
          setToast({ id: Date.now(), kind: 'error', message: (error as Error).message });
          return current;
        }
      });
    },
    [chain, mode],
  );

  const handleResign = useCallback(async () => {
    if (mode === 'chain') {
      await chain.resign();
      return;
    }
    setPracticeGame((current) => (current ? resign(current) : current));
  }, [chain, mode]);

  const playAgain = useCallback(() => {
    setResult(null);
    startPractice();
  }, [startPractice]);

  const game = mode === 'chain' ? chain.game : practiceGame;
  const busy = mode === 'chain' ? chain.busy : null;

  useGameSounds(game);

  return (
    <>
      {screen === 'lobby' && homeVersion === 2 && (
        <LobbyV2
          practiceStats={practiceStats}
          savedRun={savedRun}
          onPractice={startPractice}
          onResume={resumePractice}
          onHowTo={() => setHowTo(true)}
          onStats={() => setStatsOpen(true)}
          onShowV1={() => changeHomeVersion(1)}
          onOpenArena={() => changeHomeVersion(1, 'arena')}
        />
      )}

      {screen === 'lobby' && homeVersion === 1 && (
        <LobbyV1
          wallet={wallet}
          chain={chain}
          practiceStats={practiceStats}
          runHistory={runHistory}
          savedRun={savedRun}
          onPractice={startPractice}
          onResume={resumePractice}
          onHowTo={() => setHowTo(true)}
          onStats={() => setStatsOpen(true)}
          onChainStart={startChain}
          onChainResume={resumeChain}
          onShowV2={() => changeHomeVersion(2)}
        />
      )}

      {screen === 'game' && mode === 'chain' && !game && <RunLoading onBack={exitGame} />}

      {screen === 'game' && game && (
        <GameScreen
          game={game}
          mode={mode}
          busy={busy}
          wallet={wallet}
          onPlace={handlePlace}
          onUsePower={handleUsePower}
          onChoosePower={handleChoosePower}
          onResign={handleResign}
          onExit={exitGame}
          onHowTo={() => setHowTo(true)}
          onStats={() => setStatsOpen(true)}
          focus={homeVersion === 2 && mode === 'practice'}
          onPlayAgain={() => {
            if (mode === 'chain') {
              exitGame();
            } else {
              playAgain();
            }
          }}
        />
      )}

      {howTo && <HowToPlayModal onClose={() => setHowTo(false)} onPractice={() => { setHowTo(false); startPractice(); }} />}

      {statsOpen && (
        <StatsModal
          history={runHistory}
          practiceStats={practiceStats}
          chainStats={chain.stats}
          wallet={wallet}
          onClose={() => setStatsOpen(false)}
          onPractice={() => { setStatsOpen(false); startPractice(); }}
        />
      )}

      {result && (
        <ResultModal
          result={result}
          onClose={() => {
            setResult(null);
            chain.clearFinished();
          }}
          onAgain={playAgain}
          onExit={() => {
            setResult(null);
            exitGame();
          }}
          onPractice={() => {
            setResult(null);
            startPractice();
          }}
        />
      )}

      <Toast data={toast} onClose={() => setToast(null)} />
    </>
  );
}
