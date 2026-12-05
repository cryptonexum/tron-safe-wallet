import AsyncStorage from '@react-native-async-storage/async-storage';
import { pbkdf2, pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
  AddressBookContact,
  TokenConfig,
  TronNetworkId,
  WalletAccount,
  WalletSecuritySettings,
} from '../../types/wallet';
import { bytesToHex, hexToBytes } from '../tron/crypto';

const SECURE_KEYS = {
  PIN_HASH: 'tron_safe_pin_hash_v1',
  MNEMONIC: 'tron_safe_mnemonic_v1',
  PRIV_KEYS: 'tron_safe_privkeys_v1',
} as const;

const STORAGE_KEYS = {
  ACCOUNTS: 'tron_safe_accounts_v1',
  ACTIVE_ACCOUNT_ID: 'tron_safe_active_account_id_v1',
  NETWORK: 'tron_safe_network_v1',
  CUSTOM_TOKENS: 'tron_safe_custom_tokens_v1',
  TOKEN_TOGGLES: 'tron_safe_token_toggles_v1',
  CONTACTS: 'tron_safe_contacts_v1',
  SECURITY: 'tron_safe_security_v1',
} as const;

const DEFAULT_SECURITY: WalletSecuritySettings = {
  biometricsEnabled: false,
  autoLockMinutes: 1,
  hideBalances: false,
  showZeroBalances: false,
};

async function setSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(`__sec_${key}`, value);
    return;
  }
  await SecureStore.setItemAsync(key, value, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

async function getSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return AsyncStorage.getItem(`__sec_${key}`);
  }
  return SecureStore.getItemAsync(key);
}

async function deleteSecureItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.removeItem(`__sec_${key}`);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

const FAST_PIN_ITERATIONS = 600;
const LEGACY_PIN_ITERATIONS = 12_000;
let cachedPinHash: string | null = null;

export async function hashPin(pin: string): Promise<string> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const saltHex = bytesToHex(saltBytes);
  const derived = pbkdf2(sha256, pin, saltBytes, {
    c: FAST_PIN_ITERATIONS,
    dkLen: 32,
  });
  return `v2:${saltHex}:${FAST_PIN_ITERATIONS}:${bytesToHex(derived)}`;
}

export async function verifyPinHash(pin: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts[0] === 'v2' && parts.length === 4) {
    const [, saltHex, iterStr, expectedHex] = parts;
    const c = Number(iterStr) || FAST_PIN_ITERATIONS;
    const derived = pbkdf2(sha256, pin, hexToBytes(saltHex), {
      c,
      dkLen: 32,
    });
    return constantTimeEqual(derived, hexToBytes(expectedHex));
  }

  // Legacy 12,000-iteration format: saltHex:hashHex
  const [saltHex, expectedHex] = parts;
  if (!saltHex || !expectedHex) return false;
  const derived = await pbkdf2Async(sha256, pin, hexToBytes(saltHex), {
    c: LEGACY_PIN_ITERATIONS,
    dkLen: 32,
    asyncTick: 10,
  });
  return constantTimeEqual(derived, hexToBytes(expectedHex));
}

export async function savePin(pin: string): Promise<void> {
  const hashed = await hashPin(pin);
  cachedPinHash = hashed;
  await setSecureItem(SECURE_KEYS.PIN_HASH, hashed);
}

export async function verifyStoredPin(pin: string): Promise<boolean> {
  const stored = cachedPinHash ?? (await getSecureItem(SECURE_KEYS.PIN_HASH));
  if (!stored) return false;
  cachedPinHash = stored;
  const ok = await verifyPinHash(pin, stored);
  // Transparently upgrade legacy 12,000-iteration hash to fast v2 hash on first unlock
  if (ok && !stored.startsWith('v2:')) {
    savePin(pin).catch(() => {});
  }
  return ok;
}

export async function hasPinSet(): Promise<boolean> {
  const stored = await getSecureItem(SECURE_KEYS.PIN_HASH);
  return Boolean(stored);
}

export async function saveMnemonic(mnemonic: string): Promise<void> {
  await setSecureItem(SECURE_KEYS.MNEMONIC, mnemonic);
}

export async function getMnemonic(): Promise<string | null> {
  return getSecureItem(SECURE_KEYS.MNEMONIC);
}

export async function savePrivateKeyForAccount(
  accountId: string,
  privateKeyHex: string
): Promise<void> {
  const raw = await getSecureItem(SECURE_KEYS.PRIV_KEYS);
  const map: Record<string, string> = raw ? JSON.parse(raw) : {};
  map[accountId] = privateKeyHex;
  await setSecureItem(SECURE_KEYS.PRIV_KEYS, JSON.stringify(map));
}

export async function getPrivateKeyForAccount(accountId: string): Promise<string | null> {
  const raw = await getSecureItem(SECURE_KEYS.PRIV_KEYS);
  if (!raw) return null;
  const map: Record<string, string> = JSON.parse(raw);
  return map[accountId] ?? null;
}

export async function deletePrivateKeyForAccount(accountId: string): Promise<void> {
  const raw = await getSecureItem(SECURE_KEYS.PRIV_KEYS);
  if (!raw) return;
  const map: Record<string, string> = JSON.parse(raw);
  delete map[accountId];
  await setSecureItem(SECURE_KEYS.PRIV_KEYS, JSON.stringify(map));
}

export async function loadAccounts(): Promise<WalletAccount[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.ACCOUNTS);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as WalletAccount[];
  } catch {
    return [];
  }
}

export async function saveAccounts(accounts: WalletAccount[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.ACCOUNTS, JSON.stringify(accounts));
}

export async function loadActiveAccountId(): Promise<string | null> {
  return AsyncStorage.getItem(STORAGE_KEYS.ACTIVE_ACCOUNT_ID);
}

export async function saveActiveAccountId(accountId: string): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_ACCOUNT_ID, accountId);
}

export async function loadNetwork(): Promise<TronNetworkId> {
  const net = await AsyncStorage.getItem(STORAGE_KEYS.NETWORK);
  if (net === 'mainnet' || net === 'shasta' || net === 'nile') {
    return net;
  }
  return 'mainnet';
}

export async function saveNetwork(networkId: TronNetworkId): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.NETWORK, networkId);
}

export async function loadCustomTokens(): Promise<Record<TronNetworkId, TokenConfig[]>> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.CUSTOM_TOKENS);
  const empty: Record<TronNetworkId, TokenConfig[]> = {
    mainnet: [],
    shasta: [],
    nile: [],
  };
  if (!raw) return empty;
  try {
    return { ...empty, ...(JSON.parse(raw) as Record<TronNetworkId, TokenConfig[]>) };
  } catch {
    return empty;
  }
}

export async function saveCustomTokens(
  customTokens: Record<TronNetworkId, TokenConfig[]>
): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.CUSTOM_TOKENS, JSON.stringify(customTokens));
}

export async function loadTokenToggles(): Promise<Record<TronNetworkId, Record<string, boolean>>> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.TOKEN_TOGGLES);
  const empty: Record<TronNetworkId, Record<string, boolean>> = {
    mainnet: {},
    shasta: {},
    nile: {},
  };
  if (!raw) return empty;
  try {
    return {
      ...empty,
      ...(JSON.parse(raw) as Record<TronNetworkId, Record<string, boolean>>),
    };
  } catch {
    return empty;
  }
}

export async function saveTokenToggles(
  toggles: Record<TronNetworkId, Record<string, boolean>>
): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.TOKEN_TOGGLES, JSON.stringify(toggles));
}

export async function loadContacts(): Promise<AddressBookContact[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.CONTACTS);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as AddressBookContact[];
  } catch {
    return [];
  }
}

export async function saveContacts(contacts: AddressBookContact[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.CONTACTS, JSON.stringify(contacts));
}

export async function loadSecuritySettings(): Promise<WalletSecuritySettings> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.SECURITY);
  if (!raw) return DEFAULT_SECURITY;
  try {
    return { ...DEFAULT_SECURITY, ...(JSON.parse(raw) as Partial<WalletSecuritySettings>) };
  } catch {
    return DEFAULT_SECURITY;
  }
}

export async function saveSecuritySettings(settings: WalletSecuritySettings): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.SECURITY, JSON.stringify(settings));
}

export async function wipeAllVaultData(): Promise<void> {
  cachedPinHash = null;
  await Promise.all([
    deleteSecureItem(SECURE_KEYS.PIN_HASH),
    deleteSecureItem(SECURE_KEYS.MNEMONIC),
    deleteSecureItem(SECURE_KEYS.PRIV_KEYS),
    AsyncStorage.multiRemove([
      STORAGE_KEYS.ACCOUNTS,
      STORAGE_KEYS.ACTIVE_ACCOUNT_ID,
      STORAGE_KEYS.NETWORK,
      STORAGE_KEYS.CUSTOM_TOKENS,
      STORAGE_KEYS.TOKEN_TOGGLES,
      STORAGE_KEYS.CONTACTS,
      STORAGE_KEYS.SECURITY,
    ]),
  ]);
}
