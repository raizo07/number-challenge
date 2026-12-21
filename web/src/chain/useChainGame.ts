import { useCallback, useEffect, useRef, useState } from 'react';
import { formatEther, parseEther, type Address } from 'viem';
import {
  CONTRACTS_CONFIGURED,
  GAME_ADDRESS,
  publicClient,
  TARGET_CHAIN,
} from './config';
import { CONTRACT_ABI } from './abi';
import type { WalletApi } from './useWallet';
import { friendlyError } from './useWallet';
import type { GameState, PowerSlot } from '../game/engine';
import type { PowerId, TrapId } from '../game/constants';
import { MULTIPLIERS, type BundleId } from '../game/constants';

const POWER_IDS: Record<number, PowerId> = {
  1: 'reroll',
  2: 'doubleUp',
  3: 'halve',
  4: 'boostHigh',
  5: 'boostLow',
  6: 'mirror',
  7: 'swap',
};

const TRAP_IDS: Record<number, TrapId> = {
  1: 'bomb',
  2: 'lucky',
  3: 'magnet',
  4: 'ufo',
  5: 'windy',
};

export interface ChainGameView {
  active: boolean;
  won: boolean;
  blocked: boolean;
  current: number;
  next: number;
  placed: number;
  cursor: number;
  pendingDraw: number;
  drawChoices: readonly number[];
  powers: readonly number[];
  usedPowers: number;
  milestonesClaimed: number;
  multiplierBps: number;
  usedTrapMask: number;
  slots: readonly number[];
  traps: readonly number[];
  rewardPaid: bigint;
}

export interface ChainResult {
  filled: number;
  won: boolean;
  reward: number;
  multiplier: number;
  hash?: string;
  failureNumber?: number | null;
  failureLevel?: number | null;
  failureReason?: 'blocked' | 'resigned' | null;
}

export interface LeaderboardRow {
  rank: number;
  player: string;
  wins: number;
  bestFilled: number;
  totalEarned: number;
  gamesPlayed: number;
}

export interface ChainStats {
  played: number;
  wins: number;
  best: number;
  earned: number;
  totalFilled: number;
  resigns: number;
  failures: number[];
  lastFailureNumber: number;
  lastFailureLevel: number;
}

export interface ChainBundle {
  id: BundleId;
  name: string;
  tagline: string;
  entries: number;
  price: number;
  multiplier: number;
}

export interface ChainNotice {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
}

function n(value: unknown): number {
  if (typeof value === 'bigint') return Number(value);
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return Number(value);
  return 0;
}

function normalizeBundle(raw: unknown, index: number): ChainBundle {
  const item = raw as {
    price?: bigint;
    entries?: number;
    multiplierBps?: number;
    name?: string;
    tagline?: string;
  };
  const fallback = MULTIPLIERS[index] ?? MULTIPLIERS[0];
  const price = item?.price !== undefined ? Number(formatEther(item.price)) : fallback.price;
  const entries = item?.entries !== undefined ? n(item.entries) : fallback.entries;
  const multiplier = item?.multiplierBps !== undefined ? n(item.multiplierBps) / 10_000 : fallback.multiplier;
  return {
    id: (index as BundleId) ?? 0,
    name: item?.name || fallback.name.toUpperCase(),
    tagline: item?.tagline || fallback.tagline,
    entries,
    price,
    multiplier,
  };
}

function mapChainGame(view: ChainGameView, multiplier: number, log: GameState['log']): GameState {
  const powers: (PowerSlot | null)[] = [0, 1, 2].map((i) => {
    const value = n(view.powers[i]);
    const id = POWER_IDS[value];
    return id ? { id, used: (n(view.usedPowers) & (1 << i)) !== 0 } : null;
  });
  const pending = n(view.pendingDraw)
    ? ([
        POWER_IDS[n(view.drawChoices[0])],
        POWER_IDS[n(view.drawChoices[1])],
      ].filter(Boolean) as PowerId[])
    : null;
  const usedMask = n(view.usedTrapMask);

  return {
    runId: 'ON-CHAIN',
    seed: 0,
    rng: 0,
    source: 'chain',
    slots: Array.from({ length: 18 }, (_, i) => (n(view.slots[i]) ? n(view.slots[i]) : null)),
    traps: Array.from({ length: 18 }, (_, i) => TRAP_IDS[n(view.traps[i])] ?? null),
    trapUsed: Array.from({ length: 18 }, (_, i) => Boolean(usedMask & (1 << i))),
    deck: [],
    cursor: n(view.cursor),
    current: n(view.current),
    next: n(view.next),
    placed: n(view.placed),
    powers,
    pendingDraw: pending && pending.length === 2 ? pending : null,
    milestonesClaimed: n(view.milestonesClaimed),
    multiplier,
    active: view.active,
    won: view.won,
    blocked: view.blocked,
    reward: Number(formatEther(view.rewardPaid ?? 0n)),
    log,
    flash: null,
    failure: null,
    startedAt: Date.now(),
    nextEventId: log.length + 1,
  };
}

export function useChainGame(wallet: WalletApi) {
  const [game, setGame] = useState<GameState | null>(null);
  const [bundles, setBundles] = useState<ChainBundle[]>([]);
  const [entries, setEntries] = useState<number[]>([0, 0, 0, 0]);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<ChainNotice | null>(null);
  const [finished, setFinished] = useState<ChainResult | null>(null);
  const [rewardsPool, setRewardsPool] = useState<number>(0);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [leaderboardRank, setLeaderboardRank] = useState(0);
  const [stats, setStats] = useState<ChainStats>({
    played: 0,
    wins: 0,
    best: 0,
    earned: 0,
    totalFilled: 0,
    resigns: 0,
    failures: Array.from({ length: 19 }, () => 0),
    lastFailureNumber: 0,
    lastFailureLevel: 0,
  });
  const wasActive = useRef(false);
  const logRef = useRef<GameState['log']>([]);
  const multiplierRef = useRef(1);
  const pollRef = useRef<number | null>(null);
  const lastHash = useRef<string | undefined>(undefined);
  const busyRef = useRef(false);
  const lastActive = useRef<{ current: number; placed: number } | null>(null);
  const voluntary = useRef(false);

  const pushNotice = useCallback((kind: ChainNotice['kind'], message: string) => {
    setNotice({ id: Date.now() + Math.random(), kind, message });
  }, []);

  const pushLog = useCallback((title: string, detail: string, tone: GameState['log'][0]['tone']) => {
    logRef.current = [
      {
        id: logRef.current.length + 1,
        tone,
        title,
        detail,
        turn: 0,
      },
      ...logRef.current,
    ].slice(0, 40);
  }, []);

  const getClient = useCallback(async () => {
    try {
      return await wallet.getWalletClient();
    } catch (error) {
      pushNotice('error', friendlyError(error));
      return null;
    }
  }, [pushNotice, wallet]);

  const readLeaderboard = useCallback(async () => {
    if (!CONTRACTS_CONFIGURED || !GAME_ADDRESS) return;
    try {
      const page = await publicClient.readContract({
        address: GAME_ADDRESS,
        abi: CONTRACT_ABI,
        functionName: 'leaderboardPage',
      });
      const rows = (page as unknown as readonly {
        player?: string;
        wins?: unknown;
        bestFilled?: unknown;
        totalEarned?: bigint;
        gamesPlayed?: unknown;
      }[]).map((entry, index) => ({
        rank: index + 1,
        player: String(entry.player),
        wins: n(entry.wins),
        bestFilled: n(entry.bestFilled),
        totalEarned: Number(formatEther(entry.totalEarned ?? 0n)),
        gamesPlayed: n(entry.gamesPlayed),
      }));
      setLeaderboard(rows);
      if (wallet.address) {
        const rank = await publicClient.readContract({
          address: GAME_ADDRESS,
          abi: CONTRACT_ABI,
          functionName: 'leaderboardRank',
          args: [wallet.address],
        });
        setLeaderboardRank(n(rank));
      } else {
        setLeaderboardRank(0);
      }
    } catch {
      // Leaderboard is public and best-effort; never interrupt a run for it.
    }
  }, [wallet.address]);

  const readGame = useCallback(async (quiet = false) => {
    if (!CONTRACTS_CONFIGURED || !GAME_ADDRESS || !wallet.address) return null;
    try {
      const [rawGame, rawEntries, rawPool, rawStats, rawBundles] = await Promise.all([
        publicClient.readContract({
          address: GAME_ADDRESS,
          abi: CONTRACT_ABI,
          functionName: 'gameOf',
          args: [wallet.address],
        }),
        publicClient.readContract({
          address: GAME_ADDRESS,
          abi: CONTRACT_ABI,
          functionName: 'entriesOf',
          args: [wallet.address],
        }),
        publicClient.readContract({
          address: GAME_ADDRESS,
          abi: CONTRACT_ABI,
          functionName: 'rewardBalance',
        }),
        publicClient.readContract({
          address: GAME_ADDRESS,
          abi: CONTRACT_ABI,
          functionName: 'statsOf',
          args: [wallet.address],
        }),
        publicClient.readContract({
          address: GAME_ADDRESS,
          abi: CONTRACT_ABI,
          functionName: 'allBundles',
        }),
      ]);

      const view = rawGame as unknown as ChainGameView;
      const bundleList = (rawBundles as unknown as readonly unknown[]).map((item, index) =>
        normalizeBundle(item, index),
      );
      setBundles(bundleList);
      const entryList = (rawEntries as readonly unknown[]).map(n) as number[];
      setEntries(entryList);
      setRewardsPool(Number(formatEther(rawPool as bigint)));
      const statsRaw = rawStats as {
        gamesPlayed?: number;
        wins?: number;
        bestFilled?: number;
        totalEarned?: bigint;
        totalFilled?: number;
        resigns?: number;
        failures?: readonly number[];
        lastFailureNumber?: number;
        lastFailureLevel?: number;
      };
      setStats({
        played: n(statsRaw.gamesPlayed),
        wins: n(statsRaw.wins),
        best: n(statsRaw.bestFilled),
        earned: Number(formatEther(statsRaw.totalEarned ?? 0n)),
        totalFilled: n(statsRaw.totalFilled),
        resigns: n(statsRaw.resigns),
        failures: Array.from({ length: 19 }, (_, index) => n(statsRaw.failures?.[index] ?? 0)),
        lastFailureNumber: n(statsRaw.lastFailureNumber),
        lastFailureLevel: n(statsRaw.lastFailureLevel),
      });

      const multiplierRaw = n(view.multiplierBps);
      const multiplier = multiplierRaw ? multiplierRaw / 10_000 : multiplierRef.current;
      multiplierRef.current = multiplier;
      const isFresh = !view.active && n(view.placed) === 0;
      const mapped = isFresh ? null : mapChainGame(view, multiplier, logRef.current);
      if (mapped) setGame(mapped);
      if (view.active) {
        wasActive.current = true;
        lastActive.current = { current: n(view.current), placed: n(view.placed) };
      } else if (wasActive.current) {
        wasActive.current = false;
        const won = Boolean(view.won);
        setFinished({
          filled: n(view.placed),
          won,
          reward: Number(formatEther(view.rewardPaid ?? 0n)),
          multiplier,
          hash: lastHash.current,
          failureNumber: won ? null : lastActive.current?.current ?? 0,
          failureLevel: won ? null : n(view.placed),
          failureReason: won ? null : voluntary.current ? 'resigned' : 'blocked',
        });
        lastActive.current = null;
        voluntary.current = false;
      }
      return view;
    } catch (error) {
      if (!quiet) pushNotice('error', friendlyError(error));
      return null;
    }
  }, [pushNotice, wallet.address]);

  const refresh = useCallback(async () => {
    await readGame();
  }, [readGame]);

  useEffect(() => {
    if (!CONTRACTS_CONFIGURED) {
      setLeaderboard([]);
      setLeaderboardRank(0);
      return;
    }
    readLeaderboard();
    const interval = window.setInterval(readLeaderboard, 12000);
    return () => window.clearInterval(interval);
  }, [readLeaderboard, wallet.address]);

  useEffect(() => {
    if (!wallet.address) {
      setGame(null);
      setFinished(null);
      wasActive.current = false;
      lastActive.current = null;
      voluntary.current = false;
      logRef.current = [];
      return;
    }
    if (!CONTRACTS_CONFIGURED) return;
    readGame(true);
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(() => readGame(true), 6500);
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [readGame, wallet.address]);

  const execute = useCallback(
    async (label: string, action: () => Promise<`0x${string}`>, detail?: string) => {
      if (busyRef.current) return null;
      busyRef.current = true;
      setBusy(label);
      setNotice(null);
      try {
        const hash = await action();
        pushNotice('info', `${label} submitted. Waiting for Celo…`);
        const receipt = await publicClient.waitForTransactionReceipt({ hash });
        if (receipt.status !== 'success') throw new Error(`${label} reverted on-chain.`);
        lastHash.current = hash;
        pushLog(`${label} confirmed`, detail || `Tx ${hash.slice(0, 10)}…${hash.slice(-4)}`, 'good');
        await readGame(true);
        await readLeaderboard();
        pushNotice('success', `${label} confirmed on ${TARGET_CHAIN.name}.`);
        return hash;
      } catch (error) {
        pushNotice('error', friendlyError(error));
        return null;
      } finally {
        busyRef.current = false;
        setBusy(null);
      }
    },
    [pushLog, pushNotice, readGame, readLeaderboard],
  );

  const enterBundle = useCallback(
    async (bundleId: BundleId) => {
      const walletClient = await getClient();
      if (!walletClient) return false;
      const owned = entries[bundleId] ?? 0;
      const bundle = bundles.find((b) => b.id === bundleId);
      const price = bundle?.price ?? MULTIPLIERS[bundleId].price;
      setFinished(null);
      wasActive.current = false;
      lastActive.current = null;
      voluntary.current = false;
      lastHash.current = undefined;
      logRef.current = [];
      const hash = await execute(
        owned > 0 ? 'Run started' : 'Entry minted',
        () => {
          if (owned > 0) {
            return walletClient.writeContract({
              address: GAME_ADDRESS!,
              abi: CONTRACT_ABI,
              functionName: 'startGame',
              args: [bundleId],
              account: walletClient.account!,
              chain: TARGET_CHAIN,
              gas: 3_000_000n,
            });
          }
          return walletClient.writeContract({
            address: GAME_ADDRESS!,
            abi: CONTRACT_ABI,
            functionName: 'buyAndStart',
            args: [bundleId],
            value: parseEther(price.toString()),
            account: walletClient.account!,
            chain: TARGET_CHAIN,
            gas: 3_000_000n,
          });
        },
        owned > 0 ? 'Consumed one banked entry' : `Paid ${price} CELO for ${MULTIPLIERS[bundleId].entries} entries`,
      );
      return Boolean(hash);
    },
    [bundles, entries, execute, getClient],
  );

  const buyBundle = useCallback(
    async (bundleId: BundleId) => {
      const walletClient = await getClient();
      if (!walletClient) return null;
      const bundle = bundles.find((b) => b.id === bundleId);
      const price = bundle?.price ?? MULTIPLIERS[bundleId].price;
      return execute(
        'Bundle purchased',
        () =>
          walletClient.writeContract({
            address: GAME_ADDRESS!,
            abi: CONTRACT_ABI,
            functionName: 'buyBundle',
            args: [bundleId],
            value: parseEther(price.toString()),
            account: walletClient.account!,
            chain: TARGET_CHAIN,
            gas: 1_000_000n,
          }),
        `${MULTIPLIERS[bundleId].entries} entries banked`,
      );
    },
    [bundles, execute, getClient],
  );

  const place = useCallback(
    async (slot: number) => {
      if (!wallet.address) return null;
      voluntary.current = false;
      const walletClient = await getClient();
      if (!walletClient) return null;
      return execute(
        `Slot ${slot + 1} locked`,
        () =>
          walletClient.writeContract({
            address: GAME_ADDRESS!,
            abi: CONTRACT_ABI,
            functionName: 'place',
            args: [slot],
            account: walletClient.account!,
            chain: TARGET_CHAIN,
            gas: 4_000_000n,
          }),
        `Placed ${game?.current ?? 'number'} in slot ${slot + 1}`,
      );
    },
    [execute, game?.current, getClient, wallet.address],
  );

  const choosePower = useCallback(
    async (index: number) => {
      voluntary.current = false;
      let picked = '';
      if (game?.pendingDraw) {
        const raw = game.pendingDraw[index];
        picked = raw ? raw : '';
      }
      const walletClient = await getClient();
      if (!walletClient) return null;
      return execute(
        picked ? `${picked} banked` : 'Power-up banked',
        () =>
          walletClient.writeContract({
            address: GAME_ADDRESS!,
            abi: CONTRACT_ABI,
            functionName: 'choosePower',
            args: [index],
            account: walletClient.account!,
            chain: TARGET_CHAIN,
            gas: 2_500_000n,
          }),
        'Gem milestone resolved',
      );
    },
    [execute, game?.pendingDraw, getClient],
  );

  const usePower = useCallback(
    async (index: number) => {
      voluntary.current = false;
      const walletClient = await getClient();
      if (!walletClient) return null;
      return execute(
        'Power-up deployed',
        () =>
          walletClient.writeContract({
            address: GAME_ADDRESS!,
            abi: CONTRACT_ABI,
            functionName: 'usePower',
            args: [index],
            account: walletClient.account!,
            chain: TARGET_CHAIN,
            gas: 2_500_000n,
          }),
        'Power consumed on-chain',
      );
    },
    [execute, getClient],
  );

  const resign = useCallback(async () => {
    voluntary.current = true;
    const walletClient = await getClient();
    if (!walletClient) return null;
    return execute(
      'Run settled',
      () =>
        walletClient.writeContract({
          address: GAME_ADDRESS!,
          abi: CONTRACT_ABI,
          functionName: 'resign',
          args: [],
          account: walletClient.account!,
          chain: TARGET_CHAIN,
          gas: 2_000_000n,
        }),
      'Partial reward sent in the same transaction',
    );
  }, [execute, getClient]);

  const clearFinished = useCallback(() => setFinished(null), []);
  const dismissNotice = useCallback(() => setNotice(null), []);


  return {
    configured: CONTRACTS_CONFIGURED,
    game,
    bundles,
    entries,
    busy,
    notice,
    finished,
    rewardsPool,
    stats,
    leaderboard,
    leaderboardRank,
    enterBundle,
    buyBundle,
    place,
    choosePower,
    usePower,
    resign,
    refresh,
    clearFinished,
    dismissNotice,
    pushNotice,
  };
}

export type ChainGameApi = ReturnType<typeof useChainGame>;
