export type TronNetworkId = 'mainnet' | 'shasta' | 'nile';

export interface TronNetworkConfig {
  id: TronNetworkId;
  name: string;
  shortName: string;
  rpcUrl: string;
  explorerUrl: string;
  faucetUrl?: string;
  isTestnet: boolean;
  badgeColor: string;
}

export interface TokenConfig {
  contractAddress: string; // 'TRX' for native TRX, or T... Base58 address for TRC-20
  symbol: string;
  name: string;
  decimals: number;
  isNative?: boolean;
  coingeckoId?: string;
  logoURI?: string;
  color: string;
}

export interface TokenBalance extends TokenConfig {
  balanceRaw: string;
  balanceFormatted: string;
  balanceNumber: number;
  usdPrice: number;
  usdValue: number;
}

export interface AccountResources {
  freeNetUsed: number;
  freeNetLimit: number;
  netUsed: number;
  netLimit: number;
  energyUsed: number;
  energyLimit: number;
  stakedBandwidthTrx: number;
  stakedEnergyTrx: number;
  totalStakedTrx: number;
  tronPower: number;
  pendingUnstakeTrx: number;
  withdrawableUnstakeTrx: number;
  nextUnstakeUnlockTime?: number;
}

export type WalletOrigin = 'mnemonic' | 'privateKey';

export interface WalletAccount {
  id: string;
  name: string;
  address: string; // T... Base58Check address
  hexAddress: string; // 41... hex address
  origin: WalletOrigin;
  derivationIndex?: number; // For HD mnemonic accounts (m/44'/195'/0'/0/<index>)
  createdAt: number;
}

export interface TronTransactionItem {
  txID: string;
  type: 'TRX' | 'TRC20' | 'CONTRACT' | 'STAKE';
  direction: 'in' | 'out' | 'self';
  from: string;
  to: string;
  amount: string;
  symbol: string;
  decimals: number;
  timestamp: number;
  confirmed: boolean;
  feeTrx: number;
  contractAddress?: string;
  contractType?: string;
}

export interface TronCollectibleItem {
  id: string;
  contractAddress: string;
  collectionName: string;
  symbol: string;
  tokenId: string;
  name: string;
  imageUrl?: string;
  standard: 'TRC-721' | 'TRC-1155';
  balance: string;
}

export interface AddressBookContact {
  id: string;
  name: string;
  address: string;
  note?: string;
  createdAt: number;
}

export interface WalletSecuritySettings {
  biometricsEnabled: boolean;
  autoLockMinutes: number; // 0 = immediate on background, 1, 5, 15
  hideBalances: boolean;
  showZeroBalances: boolean;
}
