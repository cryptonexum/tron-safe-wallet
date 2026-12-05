import {
  MAINNET_TOKEN_ASSETS,
  NILE_TOKEN_ASSETS,
  SHASTA_TOKEN_ASSETS,
  TokenAssetFile,
} from '../../assets/tokenassets';
import { TokenConfig, TronNetworkConfig, TronNetworkId } from '../types/wallet';

export const TRON_NETWORKS: Record<TronNetworkId, TronNetworkConfig> = {
  mainnet: {
    id: 'mainnet',
    name: 'TRON Mainnet',
    shortName: 'Mainnet',
    rpcUrl: 'https://api.trongrid.io',
    explorerUrl: 'https://tronscan.org',
    isTestnet: false,
    badgeColor: '#10B981',
  },
  shasta: {
    id: 'shasta',
    name: 'Shasta Testnet',
    shortName: 'Shasta',
    rpcUrl: 'https://api.shasta.trongrid.io',
    explorerUrl: 'https://shasta.tronscan.org',
    faucetUrl: 'https://shasta.tronex.io',
    isTestnet: true,
    badgeColor: '#F59E0B',
  },
  nile: {
    id: 'nile',
    name: 'Nile Testnet',
    shortName: 'Nile',
    rpcUrl: 'https://nile.trongrid.io',
    explorerUrl: 'https://nile.tronscan.org',
    faucetUrl: 'https://nileex.io/join/getJoinPage',
    isTestnet: true,
    badgeColor: '#6366F1',
  },
};

export const NATIVE_TRX_TOKEN: TokenConfig = MAINNET_TOKEN_ASSETS[0];

export const DEFAULT_TOKENS_BY_NETWORK: Record<TronNetworkId, TokenConfig[]> = {
  mainnet: MAINNET_TOKEN_ASSETS.slice(0, 10),
  shasta: SHASTA_TOKEN_ASSETS.slice(0, 10),
  nile: NILE_TOKEN_ASSETS.slice(0, 10),
};

export const TOKEN_ASSETS_BY_NETWORK: Record<TronNetworkId, TokenAssetFile[]> = {
  mainnet: MAINNET_TOKEN_ASSETS,
  shasta: SHASTA_TOKEN_ASSETS,
  nile: NILE_TOKEN_ASSETS,
};

export function findTokenInCatalog(
  contractAddress: string,
  networkId?: TronNetworkId
): TokenConfig | undefined {
  const clean = contractAddress.trim();
  const pool = networkId
    ? TOKEN_ASSETS_BY_NETWORK[networkId]
    : [...MAINNET_TOKEN_ASSETS, ...SHASTA_TOKEN_ASSETS, ...NILE_TOKEN_ASSETS];
  return pool.find((t) => t.contractAddress === clean);
}

export const TRON_DERIVATION_BASE = "m/44'/195'/0'/0";
export const SUN_PER_TRX = 1_000_000;
