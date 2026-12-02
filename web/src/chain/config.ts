import { createPublicClient, http, type Address, type Chain } from 'viem';

const env = import.meta.env;

export const CELO_MAINNET: Chain = {
  id: 42220,
  name: 'Celo',
  nativeCurrency: { name: 'CELO', symbol: 'CELO', decimals: 18 },
  rpcUrls: {
    default: { http: ['https://forno.celo.org'] },
    public: { http: ['https://forno.celo.org'] },
  },
  blockExplorers: {
    default: { name: 'CeloScan', url: 'https://celoscan.io' },
  },
  contracts: {
    multicall3: { address: '0xcA11bde05977b3631167028862bE2a173976CA11' },
  },
};

export const CELO_SEPOLIA: Chain = {
  id: 11142220,
  name: 'Celo Sepolia',
  nativeCurrency: { name: 'CELO', symbol: 'CELO', decimals: 18 },
  rpcUrls: {
    default: { http: ['https://forno.celo-sepolia.celo-testnet.org'] },
    public: { http: ['https://forno.celo-sepolia.celo-testnet.org'] },
  },
  blockExplorers: {
    default: { name: 'Celo Sepolia Blockscout', url: 'https://celo-sepolia.blockscout.com' },
  },
  testnet: true,
};

export const CELO_LOCAL: Chain = {
  id: 31337,
  name: 'Celo Local',
  nativeCurrency: { name: 'CELO', symbol: 'CELO', decimals: 18 },
  rpcUrls: {
    default: { http: [((env.VITE_RPC_URL as string | undefined) || 'http://127.0.0.1:8545')] },
    public: { http: [((env.VITE_RPC_URL as string | undefined) || 'http://127.0.0.1:8545')] },
  },
  testnet: true,
};

const chainKey = (env.VITE_CHAIN as string | undefined)?.toLowerCase();
const baseChain: Chain =
  chainKey === 'celo' || chainKey === 'mainnet'
    ? CELO_MAINNET
    : chainKey === 'localhost' || chainKey === 'local' || chainKey === '31337'
      ? CELO_LOCAL
      : CELO_SEPOLIA;

const rpcOverride = (env.VITE_RPC_URL as string | undefined)?.trim();
export const TARGET_CHAIN: Chain = rpcOverride
  ? {
      ...baseChain,
      rpcUrls: {
        default: { http: [rpcOverride] },
        public: { http: [rpcOverride] },
      },
    }
  : baseChain;

export const GAME_ADDRESS = (env.VITE_GAME_ADDRESS as Address | undefined) || undefined;
export const OG_ADDRESS = (env.VITE_OG_ADDRESS as Address | undefined) || undefined;

const validAddress = (value?: string) => Boolean(value && /^0x[a-fA-F0-9]{40}$/.test(value));
export const CONTRACTS_CONFIGURED = validAddress(GAME_ADDRESS) && validAddress(OG_ADDRESS);

export const publicClient = createPublicClient({
  chain: TARGET_CHAIN,
  transport: http(),
});

export const EXPLORER_URL = TARGET_CHAIN.blockExplorers?.default.url ?? '';
export const HAS_EXPLORER = Boolean(EXPLORER_URL);

export function explorerTx(hash?: string): string {
  return hash && EXPLORER_URL ? `${EXPLORER_URL}/tx/${hash}` : '';
}
