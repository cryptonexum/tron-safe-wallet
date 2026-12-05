import * as LocalAuthentication from 'expo-local-authentication';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';
import {
  DEFAULT_TOKENS_BY_NETWORK,
  findTokenInCatalog,
  TOKEN_ASSETS_BY_NETWORK,
} from '../constants/networks';
import {
  deletePrivateKeyForAccount,
  getMnemonic,
  getPrivateKeyForAccount,
  hasPinSet,
  loadAccounts,
  loadActiveAccountId,
  loadContacts,
  loadCustomTokens,
  loadNetwork,
  loadSecuritySettings,
  loadTokenToggles,
  saveAccounts,
  saveActiveAccountId,
  saveContacts,
  saveCustomTokens,
  saveMnemonic,
  saveNetwork,
  savePin,
  savePrivateKeyForAccount,
  saveSecuritySettings,
  saveTokenToggles,
  verifyStoredPin,
  wipeAllVaultData,
} from '../services/storage/vault';
import {
  BroadcastResult,
  fetchAccountCollectibles,
  fetchAccountSnapshot,
  fetchTransactionHistoryPage,
  fetchTrc20Metadata,
  sendTrc20Transaction,
  sendTrxTransaction,
  stakeTrxV2,
  unstakeTrxV2,
  withdrawExpiredUnfreezeV2,
} from '../services/tron/api';
import {
  deriveTronAccountFromMnemonic,
  normalizeMnemonic,
  tronAccountFromPrivateKey,
} from '../services/tron/crypto';
import {
  AccountResources,
  AddressBookContact,
  TokenBalance,
  TokenConfig,
  TronCollectibleItem,
  TronNetworkId,
  TronTransactionItem,
  WalletAccount,
  WalletSecuritySettings,
} from '../types/wallet';

const EMPTY_RESOURCES: AccountResources = {
  freeNetUsed: 0,
  freeNetLimit: 600,
  netUsed: 0,
  netLimit: 0,
  energyUsed: 0,
  energyLimit: 0,
  stakedBandwidthTrx: 0,
  stakedEnergyTrx: 0,
  totalStakedTrx: 0,
  tronPower: 0,
  pendingUnstakeTrx: 0,
  withdrawableUnstakeTrx: 0,
};

interface OnboardingDraft {
  pin?: string;
  biometricsEnabled?: boolean;
  mnemonic?: string;
  wordCount?: 12 | 24;
}

interface WalletContextValue {
  isHydrated: boolean;
  hasWallet: boolean;
  isUnlocked: boolean;
  biometricsSupported: boolean;
  accounts: WalletAccount[];
  activeAccount: WalletAccount | null;
  networkId: TronNetworkId;
  security: WalletSecuritySettings;
  allNetworkTokens: TokenConfig[];
  trackedTokens: TokenConfig[];
  isTokenEnabled: (contractAddress: string) => boolean;
  toggleTokenEnabled: (contractAddress: string, enabled: boolean) => Promise<void>;
  balances: TokenBalance[];
  totalUsd: number;
  activatedOnChain: boolean;
  resources: AccountResources;
  transactions: TronTransactionItem[];
  hasMoreTransactions: boolean;
  isLoadingMoreTransactions: boolean;
  loadMoreTransactions: () => Promise<void>;
  collectibles: TronCollectibleItem[];
  contacts: AddressBookContact[];
  isRefreshing: boolean;
  lastError: string | null;
  onboardingDraft: OnboardingDraft;
  setOnboardingDraft: React.Dispatch<React.SetStateAction<OnboardingDraft>>;

  // Auth & Vault lifecycle
  unlockWithPin: (pin: string) => Promise<boolean>;
  unlockWithBiometrics: () => Promise<boolean>;
  verifyPin: (pin: string) => Promise<boolean>;
  changePin: (currentPin: string, newPin: string) => Promise<boolean>;
  updateSecurity: (patch: Partial<WalletSecuritySettings>) => Promise<void>;
  wipeWallet: () => Promise<void>;

  // Wallet Creation & Management
  createWalletFromMnemonic: (params: {
    mnemonic: string;
    pin: string;
    biometricsEnabled: boolean;
    accountName?: string;
  }) => Promise<WalletAccount>;
  importWalletFromPrivateKey: (params: {
    privateKeyHex: string;
    pin?: string;
    biometricsEnabled?: boolean;
    accountName?: string;
  }) => Promise<WalletAccount>;
  deriveAdditionalAccount: (name?: string) => Promise<WalletAccount>;
  switchAccount: (accountId: string) => Promise<void>;
  renameAccount: (accountId: string, name: string) => Promise<void>;
  removeAccount: (accountId: string) => Promise<void>;
  exportMnemonic: () => Promise<string | null>;
  exportPrivateKey: (accountId: string) => Promise<string | null>;
  hasMasterMnemonic: () => Promise<boolean>;

  // Network & Assets
  switchNetwork: (networkId: TronNetworkId) => Promise<void>;
  refreshWalletData: () => Promise<void>;
  addCustomToken: (contractAddress: string) => Promise<TokenConfig>;
  removeCustomToken: (contractAddress: string) => Promise<void>;

  // Transactions & Staking
  sendAsset: (params: {
    token: TokenBalance;
    toAddress: string;
    amountStr: string;
  }) => Promise<BroadcastResult>;
  stakeTrx: (amountStr: string, resource: 'BANDWIDTH' | 'ENERGY') => Promise<BroadcastResult>;
  unstakeTrx: (amountStr: string, resource: 'BANDWIDTH' | 'ENERGY') => Promise<BroadcastResult>;
  withdrawUnstakedTrx: () => Promise<BroadcastResult>;

  // Address Book
  addContact: (contact: { name: string; address: string; note?: string }) => Promise<void>;
  deleteContact: (id: string) => Promise<void>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [isHydrated, setIsHydrated] = useState(false);
  const [hasWallet, setHasWallet] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [biometricsSupported, setBiometricsSupported] = useState(false);

  const [accounts, setAccounts] = useState<WalletAccount[]>([]);
  const [activeAccountId, setActiveAccountId] = useState<string | null>(null);
  const [networkId, setNetworkId] = useState<TronNetworkId>('mainnet');
  const [customTokens, setCustomTokens] = useState<Record<TronNetworkId, TokenConfig[]>>({
    mainnet: [],
    shasta: [],
    nile: [],
  });
  const [tokenToggles, setTokenToggles] = useState<
    Record<TronNetworkId, Record<string, boolean>>
  >({
    mainnet: {},
    shasta: {},
    nile: {},
  });
  const [security, setSecurity] = useState<WalletSecuritySettings>({
    biometricsEnabled: false,
    autoLockMinutes: 1,
    hideBalances: false,
    showZeroBalances: false,
  });
  const [contacts, setContacts] = useState<AddressBookContact[]>([]);

  const [balances, setBalances] = useState<TokenBalance[]>([]);
  const [totalUsd, setTotalUsd] = useState(0);
  const [activatedOnChain, setActivatedOnChain] = useState(false);
  const [resources, setResources] = useState<AccountResources>(EMPTY_RESOURCES);
  const [transactions, setTransactions] = useState<TronTransactionItem[]>([]);
  const [hasMoreTransactions, setHasMoreTransactions] = useState(false);
  const [isLoadingMoreTransactions, setIsLoadingMoreTransactions] = useState(false);
  const txCursorRef = useRef<{
    nativeFingerprint: string | null;
    trc20Fingerprint: string | null;
  }>({ nativeFingerprint: undefined as unknown as null, trc20Fingerprint: undefined as unknown as null });
  const [collectibles, setCollectibles] = useState<TronCollectibleItem[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [onboardingDraft, setOnboardingDraft] = useState<OnboardingDraft>({});

  const backgroundAtRef = useRef<number | null>(null);

  const activeAccount = useMemo(
    () => accounts.find((a) => a.id === activeAccountId) ?? accounts[0] ?? null,
    [accounts, activeAccountId]
  );

  const allNetworkTokens = useMemo(() => {
    const catalog = TOKEN_ASSETS_BY_NETWORK[networkId] ?? [];
    const custom = customTokens[networkId] ?? [];
    const seen = new Set(catalog.map((t) => t.contractAddress));
    return [...catalog, ...custom.filter((t) => !seen.has(t.contractAddress))];
  }, [networkId, customTokens]);

  const top10Set = useMemo(
    () => new Set((DEFAULT_TOKENS_BY_NETWORK[networkId] ?? []).map((t) => t.contractAddress)),
    [networkId]
  );

  const isTokenEnabled = useCallback(
    (contractAddress: string) => {
      const override = tokenToggles[networkId]?.[contractAddress];
      if (typeof override === 'boolean') return override;
      if (top10Set.has(contractAddress)) return true;
      return (customTokens[networkId] ?? []).some((t) => t.contractAddress === contractAddress);
    },
    [tokenToggles, networkId, top10Set, customTokens]
  );

  const trackedTokens = useMemo(
    () => allNetworkTokens.filter((t) => isTokenEnabled(t.contractAddress)),
    [allNetworkTokens, isTokenEnabled]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [
          storedAccounts,
          storedActiveId,
          storedNetwork,
          storedCustomTokens,
          storedTokenToggles,
          storedContacts,
          storedSecurity,
          pinSet,
        ] = await Promise.all([
          loadAccounts(),
          loadActiveAccountId(),
          loadNetwork(),
          loadCustomTokens(),
          loadTokenToggles(),
          loadContacts(),
          loadSecuritySettings(),
          hasPinSet(),
        ]);

        let bioAvail = false;
        if (Platform.OS !== 'web') {
          const hasHw = await LocalAuthentication.hasHardwareAsync().catch(() => false);
          const enrolled = await LocalAuthentication.isEnrolledAsync().catch(() => false);
          bioAvail = hasHw && enrolled;
        }

        if (!mounted) return;
        setBiometricsSupported(bioAvail);
        setAccounts(storedAccounts);
        setActiveAccountId(storedActiveId ?? storedAccounts[0]?.id ?? null);
        setNetworkId(storedNetwork);
        setCustomTokens(storedCustomTokens);
        setTokenToggles(storedTokenToggles);
        setContacts(storedContacts);
        setSecurity(storedSecurity);
        setHasWallet(storedAccounts.length > 0 && pinSet);
        setIsUnlocked(false);
      } finally {
        if (mounted) setIsHydrated(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Auto-lock when app goes to background past configured threshold
  useEffect(() => {
    const handleAppState = (nextState: AppStateStatus) => {
      if (!hasWallet) return;
      if (nextState === 'background' || nextState === 'inactive') {
        if (backgroundAtRef.current === null) {
          backgroundAtRef.current = Date.now();
        }
        if (security.autoLockMinutes === 0) {
          setIsUnlocked(false);
        }
      } else if (nextState === 'active') {
        if (backgroundAtRef.current !== null && security.autoLockMinutes > 0) {
          const elapsedMs = Date.now() - backgroundAtRef.current;
          if (elapsedMs >= security.autoLockMinutes * 60_000) {
            setIsUnlocked(false);
          }
        }
        backgroundAtRef.current = null;
      }
    };
    const sub = AppState.addEventListener('change', handleAppState);
    return () => sub.remove();
  }, [hasWallet, security.autoLockMinutes]);

  const refreshWalletData = useCallback(async () => {
    if (!activeAccount) return;
    setIsRefreshing(true);
    setLastError(null);
    try {
      const [snapshot, txPage, nfts] = await Promise.all([
        fetchAccountSnapshot(networkId, activeAccount.address, trackedTokens),
        fetchTransactionHistoryPage(networkId, activeAccount.address, { limit: 20 }),
        fetchAccountCollectibles(networkId, activeAccount.address),
      ]);
      setBalances(snapshot.balances);
      setTotalUsd(snapshot.totalUsd);
      setActivatedOnChain(snapshot.activatedOnChain);
      setResources(snapshot.resources);
      setTransactions(txPage.items);
      txCursorRef.current = {
        nativeFingerprint: txPage.nativeFingerprint,
        trc20Fingerprint: txPage.trc20Fingerprint,
      };
      setHasMoreTransactions(txPage.hasMore);
      setCollectibles(nfts);
    } catch (err) {
      setLastError(err instanceof Error ? err.message : 'Unable to reach TRON network');
    } finally {
      setIsRefreshing(false);
    }
  }, [activeAccount, networkId, trackedTokens]);

  const trackedTokensKey = useMemo(
    () => trackedTokens.map((t) => `${t.contractAddress}:${t.logoURI ?? ''}`).join('|'),
    [trackedTokens]
  );

  const loadMoreTransactions = useCallback(async () => {
    if (!activeAccount || !hasMoreTransactions || isLoadingMoreTransactions) return;
    setIsLoadingMoreTransactions(true);
    try {
      const nextPage = await fetchTransactionHistoryPage(networkId, activeAccount.address, {
        limit: 20,
        nativeFingerprint: txCursorRef.current.nativeFingerprint,
        trc20Fingerprint: txCursorRef.current.trc20Fingerprint,
      });
      txCursorRef.current = {
        nativeFingerprint: nextPage.nativeFingerprint,
        trc20Fingerprint: nextPage.trc20Fingerprint,
      };
      setHasMoreTransactions(nextPage.hasMore);
      setTransactions((prev) => {
        const seen = new Set(prev.map((t) => `${t.txID}-${t.type}`));
        const additions = nextPage.items.filter((t) => !seen.has(`${t.txID}-${t.type}`));
        return [...prev, ...additions].sort((a, b) => b.timestamp - a.timestamp);
      });
    } finally {
      setIsLoadingMoreTransactions(false);
    }
  }, [activeAccount, hasMoreTransactions, isLoadingMoreTransactions, networkId]);

  useEffect(() => {
    if (isUnlocked && activeAccount) {
      refreshWalletData();
    }
  }, [isUnlocked, activeAccount?.id, networkId, trackedTokensKey, refreshWalletData]);

  const unlockWithPin = useCallback(async (pin: string): Promise<boolean> => {
    const ok = await verifyStoredPin(pin);
    if (ok) {
      setIsUnlocked(true);
    }
    return ok;
  }, []);

  const unlockWithBiometrics = useCallback(async (): Promise<boolean> => {
    if (Platform.OS === 'web' || !biometricsSupported) return false;
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock Tron Safe Wallet',
      fallbackLabel: 'Use PIN',
    });
    if (result.success) {
      setIsUnlocked(true);
      return true;
    }
    return false;
  }, [biometricsSupported]);

  const verifyPin = useCallback(async (pin: string): Promise<boolean> => {
    return verifyStoredPin(pin);
  }, []);

  const changePin = useCallback(async (currentPin: string, newPin: string): Promise<boolean> => {
    const valid = await verifyStoredPin(currentPin);
    if (!valid) return false;
    await savePin(newPin);
    return true;
  }, []);

  const updateSecurity = useCallback(
    async (patch: Partial<WalletSecuritySettings>) => {
      const next = { ...security, ...patch };
      setSecurity(next);
      await saveSecuritySettings(next);
    },
    [security]
  );

  const wipeWallet = useCallback(async () => {
    await wipeAllVaultData();
    setAccounts([]);
    setActiveAccountId(null);
    setBalances([]);
    setTotalUsd(0);
    setTransactions([]);
    setHasMoreTransactions(false);
    setCollectibles([]);
    setResources(EMPTY_RESOURCES);
    setContacts([]);
    setCustomTokens({ mainnet: [], shasta: [], nile: [] });
    setTokenToggles({ mainnet: {}, shasta: {}, nile: {} });
    setHasWallet(false);
    setIsUnlocked(false);
    setOnboardingDraft({});
  }, []);

  const createWalletFromMnemonic = useCallback(
    async (params: {
      mnemonic: string;
      pin: string;
      biometricsEnabled: boolean;
      accountName?: string;
    }): Promise<WalletAccount> => {
      const normalized = normalizeMnemonic(params.mnemonic);
      const derived = deriveTronAccountFromMnemonic(normalized, 0);
      const accountId = `acc_${Date.now()}_0`;
      const newAccount: WalletAccount = {
        id: accountId,
        name: params.accountName?.trim() || 'Main Wallet',
        address: derived.address,
        hexAddress: derived.hexAddress,
        origin: 'mnemonic',
        derivationIndex: 0,
        createdAt: Date.now(),
      };

      await savePin(params.pin);
      await saveMnemonic(normalized);
      await savePrivateKeyForAccount(accountId, derived.privateKeyHex);

      const nextAccounts = [...accounts, newAccount];
      await saveAccounts(nextAccounts);
      await saveActiveAccountId(accountId);

      const nextSecurity: WalletSecuritySettings = {
        ...security,
        biometricsEnabled: params.biometricsEnabled,
      };
      await saveSecuritySettings(nextSecurity);

      setAccounts(nextAccounts);
      setActiveAccountId(accountId);
      setSecurity(nextSecurity);
      setHasWallet(true);
      setIsUnlocked(true);
      setOnboardingDraft({});
      return newAccount;
    },
    [accounts, security]
  );

  const importWalletFromPrivateKey = useCallback(
    async (params: {
      privateKeyHex: string;
      pin?: string;
      biometricsEnabled?: boolean;
      accountName?: string;
    }): Promise<WalletAccount> => {
      const derived = tronAccountFromPrivateKey(params.privateKeyHex);
      const duplicate = accounts.find((a) => a.address === derived.address);
      if (duplicate) {
        await saveActiveAccountId(duplicate.id);
        setActiveAccountId(duplicate.id);
        return duplicate;
      }

      if (params.pin) {
        await savePin(params.pin);
      }
      if (typeof params.biometricsEnabled === 'boolean') {
        const nextSec = { ...security, biometricsEnabled: params.biometricsEnabled };
        setSecurity(nextSec);
        await saveSecuritySettings(nextSec);
      }

      const accountId = `pk_${Date.now()}`;
      const newAccount: WalletAccount = {
        id: accountId,
        name: params.accountName?.trim() || `Imported ${accounts.length + 1}`,
        address: derived.address,
        hexAddress: derived.hexAddress,
        origin: 'privateKey',
        createdAt: Date.now(),
      };

      await savePrivateKeyForAccount(accountId, derived.privateKeyHex);
      const nextAccounts = [...accounts, newAccount];
      await saveAccounts(nextAccounts);
      await saveActiveAccountId(accountId);

      setAccounts(nextAccounts);
      setActiveAccountId(accountId);
      setHasWallet(true);
      setIsUnlocked(true);
      setOnboardingDraft({});
      return newAccount;
    },
    [accounts, security]
  );

  const deriveAdditionalAccount = useCallback(
    async (name?: string): Promise<WalletAccount> => {
      const mnemonic = await getMnemonic();
      if (!mnemonic) {
        throw new Error('No master recovery phrase stored. Import or create an HD wallet first.');
      }
      const maxIndex = accounts
        .filter((a) => a.origin === 'mnemonic' && typeof a.derivationIndex === 'number')
        .reduce((max, a) => Math.max(max, a.derivationIndex ?? -1), -1);
      const nextIndex = maxIndex + 1;
      const derived = deriveTronAccountFromMnemonic(mnemonic, nextIndex);

      const existing = accounts.find((a) => a.address === derived.address);
      if (existing) return existing;

      const accountId = `acc_${Date.now()}_${nextIndex}`;
      const newAccount: WalletAccount = {
        id: accountId,
        name: name?.trim() || `Account ${nextIndex + 1}`,
        address: derived.address,
        hexAddress: derived.hexAddress,
        origin: 'mnemonic',
        derivationIndex: nextIndex,
        createdAt: Date.now(),
      };

      await savePrivateKeyForAccount(accountId, derived.privateKeyHex);
      const nextAccounts = [...accounts, newAccount];
      await saveAccounts(nextAccounts);
      await saveActiveAccountId(accountId);
      setAccounts(nextAccounts);
      setActiveAccountId(accountId);
      return newAccount;
    },
    [accounts]
  );

  const switchAccount = useCallback(async (accountId: string) => {
    setActiveAccountId(accountId);
    await saveActiveAccountId(accountId);
  }, []);

  const renameAccount = useCallback(
    async (accountId: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const next = accounts.map((a) => (a.id === accountId ? { ...a, name: trimmed } : a));
      setAccounts(next);
      await saveAccounts(next);
    },
    [accounts]
  );

  const removeAccount = useCallback(
    async (accountId: string) => {
      if (accounts.length <= 1) {
        throw new Error('Cannot remove the only wallet account. Use Wipe Wallet in Settings instead.');
      }
      const next = accounts.filter((a) => a.id !== accountId);
      await deletePrivateKeyForAccount(accountId);
      await saveAccounts(next);
      setAccounts(next);
      if (activeAccountId === accountId) {
        const fallback = next[0].id;
        setActiveAccountId(fallback);
        await saveActiveAccountId(fallback);
      }
    },
    [accounts, activeAccountId]
  );

  const exportMnemonic = useCallback(async (): Promise<string | null> => {
    return getMnemonic();
  }, []);

  const exportPrivateKey = useCallback(async (accountId: string): Promise<string | null> => {
    return getPrivateKeyForAccount(accountId);
  }, []);

  const hasMasterMnemonic = useCallback(async (): Promise<boolean> => {
    const m = await getMnemonic();
    return Boolean(m);
  }, []);

  const switchNetwork = useCallback(async (nextNet: TronNetworkId) => {
    setNetworkId(nextNet);
    setBalances([]);
    setTransactions([]);
    setHasMoreTransactions(false);
    setCollectibles([]);
    await saveNetwork(nextNet);
  }, []);

  const addCustomToken = useCallback(
    async (contractAddress: string): Promise<TokenConfig> => {
      const cleanAddr = contractAddress.trim();
      const catalogMatch = findTokenInCatalog(cleanAddr, networkId);

      if (catalogMatch) {
        const nextToggles = {
          ...tokenToggles,
          [networkId]: { ...(tokenToggles[networkId] ?? {}), [catalogMatch.contractAddress]: true },
        };
        setTokenToggles(nextToggles);
        await saveTokenToggles(nextToggles);
        return catalogMatch;
      }

      const existingCustom = (customTokens[networkId] ?? []).find(
        (t) => t.contractAddress === cleanAddr
      );
      if (existingCustom) {
        const nextToggles = {
          ...tokenToggles,
          [networkId]: { ...(tokenToggles[networkId] ?? {}), [existingCustom.contractAddress]: true },
        };
        setTokenToggles(nextToggles);
        await saveTokenToggles(nextToggles);
        return existingCustom;
      }

      const caller = activeAccount?.address ?? cleanAddr;
      const token = await fetchTrc20Metadata(networkId, cleanAddr, caller);
      const next = {
        ...customTokens,
        [networkId]: [...(customTokens[networkId] ?? []), token],
      };
      setCustomTokens(next);
      await saveCustomTokens(next);
      const nextToggles = {
        ...tokenToggles,
        [networkId]: { ...(tokenToggles[networkId] ?? {}), [token.contractAddress]: true },
      };
      setTokenToggles(nextToggles);
      await saveTokenToggles(nextToggles);
      return token;
    },
    [activeAccount?.address, customTokens, tokenToggles, networkId]
  );

  const toggleTokenEnabled = useCallback(
    async (contractAddress: string, enabled: boolean) => {
      const nextToggles = {
        ...tokenToggles,
        [networkId]: { ...(tokenToggles[networkId] ?? {}), [contractAddress]: enabled },
      };
      setTokenToggles(nextToggles);
      await saveTokenToggles(nextToggles);
    },
    [tokenToggles, networkId]
  );

  const removeCustomToken = useCallback(
    async (contractAddress: string) => {
      const next = {
        ...customTokens,
        [networkId]: (customTokens[networkId] ?? []).filter(
          (t) => t.contractAddress !== contractAddress
        ),
      };
      setCustomTokens(next);
      await saveCustomTokens(next);
    },
    [customTokens, networkId]
  );

  const sendAsset = useCallback(
    async (params: {
      token: TokenBalance;
      toAddress: string;
      amountStr: string;
    }): Promise<BroadcastResult> => {
      if (!activeAccount) throw new Error('No active wallet');
      const privKey = await getPrivateKeyForAccount(activeAccount.id);
      if (!privKey) throw new Error('Private key unavailable in secure vault');

      const result = params.token.isNative
        ? await sendTrxTransaction({
            networkId,
            fromAddress: activeAccount.address,
            toAddress: params.toAddress,
            amountStr: params.amountStr,
            privateKeyHex: privKey,
          })
        : await sendTrc20Transaction({
            networkId,
            fromAddress: activeAccount.address,
            toAddress: params.toAddress,
            contractAddress: params.token.contractAddress,
            amountStr: params.amountStr,
            decimals: params.token.decimals,
            privateKeyHex: privKey,
          });

      setTimeout(() => {
        refreshWalletData().catch(() => {});
      }, 2500);
      return result;
    },
    [activeAccount, networkId, refreshWalletData]
  );

  const stakeTrx = useCallback(
    async (amountStr: string, resource: 'BANDWIDTH' | 'ENERGY'): Promise<BroadcastResult> => {
      if (!activeAccount) throw new Error('No active wallet');
      const privKey = await getPrivateKeyForAccount(activeAccount.id);
      if (!privKey) throw new Error('Private key unavailable in secure vault');
      const res = await stakeTrxV2({
        networkId,
        ownerAddress: activeAccount.address,
        amountStr,
        resource,
        privateKeyHex: privKey,
      });
      setTimeout(() => {
        refreshWalletData().catch(() => {});
      }, 2500);
      setTimeout(() => {
        refreshWalletData().catch(() => {});
      }, 6000);
      return res;
    },
    [activeAccount, networkId, refreshWalletData]
  );

  const unstakeTrx = useCallback(
    async (amountStr: string, resource: 'BANDWIDTH' | 'ENERGY'): Promise<BroadcastResult> => {
      if (!activeAccount) throw new Error('No active wallet');
      const privKey = await getPrivateKeyForAccount(activeAccount.id);
      if (!privKey) throw new Error('Private key unavailable in secure vault');
      const res = await unstakeTrxV2({
        networkId,
        ownerAddress: activeAccount.address,
        amountStr,
        resource,
        privateKeyHex: privKey,
      });
      setTimeout(() => {
        refreshWalletData().catch(() => {});
      }, 2500);
      setTimeout(() => {
        refreshWalletData().catch(() => {});
      }, 6000);
      return res;
    },
    [activeAccount, networkId, refreshWalletData]
  );

  const withdrawUnstakedTrx = useCallback(async (): Promise<BroadcastResult> => {
    if (!activeAccount) throw new Error('No active wallet');
    const privKey = await getPrivateKeyForAccount(activeAccount.id);
    if (!privKey) throw new Error('Private key unavailable in secure vault');
    const res = await withdrawExpiredUnfreezeV2({
      networkId,
      ownerAddress: activeAccount.address,
      privateKeyHex: privKey,
    });
    setTimeout(() => {
      refreshWalletData().catch(() => {});
    }, 2500);
    setTimeout(() => {
      refreshWalletData().catch(() => {});
    }, 6000);
    return res;
  }, [activeAccount, networkId, refreshWalletData]);

  const addContact = useCallback(
    async (contact: { name: string; address: string; note?: string }) => {
      const next: AddressBookContact[] = [
        {
          id: `c_${Date.now()}`,
          name: contact.name.trim(),
          address: contact.address.trim(),
          note: contact.note?.trim(),
          createdAt: Date.now(),
        },
        ...contacts,
      ];
      setContacts(next);
      await saveContacts(next);
    },
    [contacts]
  );

  const deleteContact = useCallback(
    async (id: string) => {
      const next = contacts.filter((c) => c.id !== id);
      setContacts(next);
      await saveContacts(next);
    },
    [contacts]
  );

  return (
    <WalletContext.Provider
      value={{
        isHydrated,
        hasWallet,
        isUnlocked,
        biometricsSupported,
        accounts,
        activeAccount,
        networkId,
        security,
        allNetworkTokens,
        trackedTokens,
        isTokenEnabled,
        toggleTokenEnabled,
        balances,
        totalUsd,
        activatedOnChain,
        resources,
        transactions,
        hasMoreTransactions,
        isLoadingMoreTransactions,
        loadMoreTransactions,
        collectibles,
        contacts,
        isRefreshing,
        lastError,
        onboardingDraft,
        setOnboardingDraft,
        unlockWithPin,
        unlockWithBiometrics,
        verifyPin,
        changePin,
        updateSecurity,
        wipeWallet,
        createWalletFromMnemonic,
        importWalletFromPrivateKey,
        deriveAdditionalAccount,
        switchAccount,
        renameAccount,
        removeAccount,
        exportMnemonic,
        exportPrivateKey,
        hasMasterMnemonic,
        switchNetwork,
        refreshWalletData,
        addCustomToken,
        removeCustomToken,
        sendAsset,
        stakeTrx,
        unstakeTrx,
        withdrawUnstakedTrx,
        addContact,
        deleteContact,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error('useWallet must be used inside WalletProvider');
  }
  return ctx;
}
