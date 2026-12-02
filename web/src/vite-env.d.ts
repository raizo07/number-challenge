/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CHAIN?: 'celo' | 'celo-sepolia' | 'localhost';
  readonly VITE_RPC_URL?: string;
  readonly VITE_GAME_ADDRESS?: string;
  readonly VITE_OG_ADDRESS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
