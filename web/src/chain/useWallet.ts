import { useCallback, useEffect, useState } from 'react';
import { createWalletClient, custom, type Address } from 'viem';
import { TARGET_CHAIN } from './config';

interface InjectedProvider {
  request(args: { method: string; params?: unknown[] | object }): Promise<unknown>;
  on?(event: string, listener: (...args: unknown[]) => void): void;
  removeListener?(event: string, listener: (...args: unknown[]) => void): void;
}

declare global {
  interface Window {
    ethereum?: InjectedProvider;
  }
}

export interface WalletState {
  address: Address | null;
  chainId: number | null;
  provider: InjectedProvider | null;
  connecting: boolean;
  error: string | null;
}

const initial: WalletState = {
  address: null,
  chainId: null,
  provider: null,
  connecting: false,
  error: null,
};

function parseChainId(value: unknown): number | null {
  if (typeof value === 'string') return Number.parseInt(value, 16);
  if (typeof value === 'number') return value;
  return null;
}

export function friendlyError(error: unknown): string {
  if (!error) return 'Something went wrong.';
  if (typeof error === 'string') return error;
  const record = error as { shortMessage?: string; message?: string; code?: number };
  if (record.code === 4001) return 'Transaction rejected in wallet.';
  if (record.shortMessage) return record.shortMessage;
  if (record.message) {
    return record.message.split('\n')[0].slice(0, 180);
  }
  return 'Something went wrong.';
}

export function useWallet() {
  const [wallet, setWallet] = useState<WalletState>(initial);
  const [hasProvider, setHasProvider] = useState(false);

  const sync = useCallback(async (provider: InjectedProvider, prompt = false) => {
    const accounts = (await provider.request({
      method: prompt ? 'eth_requestAccounts' : 'eth_accounts',
    })) as string[];
    const chainId = parseChainId(await provider.request({ method: 'eth_chainId' }));
    const address = (accounts?.[0] as Address | undefined) ?? null;
    setWallet({ address, chainId, provider, connecting: false, error: null });
    setHasProvider(true);
    return { address, chainId };
  }, []);

  useEffect(() => {
    const provider = typeof window !== 'undefined' ? window.ethereum : undefined;
    if (!provider) return;
    setHasProvider(true);
    sync(provider).catch(() => undefined);

    const onAccounts = (accounts: unknown) => {
      const address = ((accounts as string[])?.[0] as Address | undefined) ?? null;
      setWallet((current) => ({ ...current, address }));
    };
    const onChain = (chain: unknown) => {
      setWallet((current) => ({ ...current, chainId: parseChainId(chain) }));
    };
    provider.on?.('accountsChanged', onAccounts);
    provider.on?.('chainChanged', onChain);
    return () => {
      provider.removeListener?.('accountsChanged', onAccounts);
      provider.removeListener?.('chainChanged', onChain);
    };
  }, [sync]);

  const switchToTarget = useCallback(async (provider: InjectedProvider) => {
    const hex = `0x${TARGET_CHAIN.id.toString(16)}`;
    try {
      await provider.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: hex }],
      });
    } catch (error) {
      const code = (error as { code?: number })?.code;
      if (code !== 4902 && code !== -32603) throw error;
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: hex,
            chainName: TARGET_CHAIN.name,
            nativeCurrency: TARGET_CHAIN.nativeCurrency,
            rpcUrls: TARGET_CHAIN.rpcUrls.default.http,
            blockExplorerUrls: TARGET_CHAIN.blockExplorers
              ? [TARGET_CHAIN.blockExplorers.default.url]
              : [],
          },
        ],
      });
    }
  }, []);

  const connect = useCallback(async () => {
    const provider = window.ethereum;
    if (!provider) {
      setWallet((current) => ({
        ...current,
        error: 'No browser wallet found. Install MetaMask or use a WalletConnect-ready wallet.',
      }));
      return null;
    }
    setWallet((current) => ({ ...current, connecting: true, error: null }));
    try {
      const result = await sync(provider, true);
      if (result.chainId !== TARGET_CHAIN.id) {
        await switchToTarget(provider);
        return await sync(provider);
      }
      return result;
    } catch (error) {
      setWallet((current) => ({
        ...current,
        connecting: false,
        error: friendlyError(error),
      }));
      return null;
    }
  }, [switchToTarget, sync]);

  const ensureNetwork = useCallback(async () => {
    const provider = wallet.provider ?? window.ethereum;
    if (!provider) throw new Error('No wallet connected.');
    const chainId = parseChainId(await provider.request({ method: 'eth_chainId' }));
    if (chainId !== TARGET_CHAIN.id) {
      await switchToTarget(provider);
      await sync(provider);
    }
    return provider;
  }, [switchToTarget, sync, wallet.provider]);

  const getWalletClient = useCallback(async () => {
    const provider = await ensureNetwork();
    const accounts = (await provider.request({ method: 'eth_accounts' })) as string[];
    const account = accounts?.[0] as Address | undefined;
    if (!account) throw new Error('Connect your wallet first.');
    return createWalletClient({
      account,
      chain: TARGET_CHAIN,
      transport: custom(provider),
    });
  }, [ensureNetwork]);

  const disconnect = useCallback(() => {
    setWallet((current) => ({ ...current, address: null, error: null }));
  }, []);

  return {
    ...wallet,
    hasProvider,
    targetChain: TARGET_CHAIN,
    isWrongNetwork: Boolean(wallet.chainId && wallet.chainId !== TARGET_CHAIN.id),
    connect,
    disconnect,
    ensureNetwork,
    getWalletClient,
  };
}

export type WalletApi = ReturnType<typeof useWallet>;
