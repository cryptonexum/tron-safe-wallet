import { secp256k1 } from '@noble/curves/secp256k1.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { keccak_256 } from '@noble/hashes/sha3.js';
import { HDKey } from '@scure/bip32';
import { generateMnemonic, mnemonicToSeedSync, validateMnemonic } from '@scure/bip39';
import { wordlist as englishWordlist } from '@scure/bip39/wordlists/english.js';
import { TRON_DERIVATION_BASE } from '../../constants/networks';

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BASE58_MAP = new Map<string, number>(
  BASE58_ALPHABET.split('').map((char, idx) => [char, idx])
);

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith('0x') || hex.startsWith('0X') ? hex.slice(2) : hex;
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
    throw new Error('Invalid hex string');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function concatUint8(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

export function base58Encode(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  let zeroes = 0;
  while (zeroes < bytes.length && bytes[zeroes] === 0) {
    zeroes += 1;
  }

  let num = 0n;
  for (let i = 0; i < bytes.length; i += 1) {
    num = (num << 8n) + BigInt(bytes[i]);
  }

  let encoded = '';
  while (num > 0n) {
    const rem = Number(num % 58n);
    num /= 58n;
    encoded = BASE58_ALPHABET[rem] + encoded;
  }

  return '1'.repeat(zeroes) + encoded;
}

export function base58Decode(str: string): Uint8Array {
  if (str.length === 0) return new Uint8Array(0);
  let zeroes = 0;
  while (zeroes < str.length && str[zeroes] === '1') {
    zeroes += 1;
  }

  let num = 0n;
  for (let i = 0; i < str.length; i += 1) {
    const val = BASE58_MAP.get(str[i]);
    if (val === undefined) {
      throw new Error(`Invalid Base58 character: ${str[i]}`);
    }
    num = num * 58n + BigInt(val);
  }

  const bytes: number[] = [];
  while (num > 0n) {
    bytes.unshift(Number(num & 0xffn));
    num >>= 8n;
  }

  const out = new Uint8Array(zeroes + bytes.length);
  out.set(bytes, zeroes);
  return out;
}

function doubleSha256(data: Uint8Array): Uint8Array {
  return sha256(sha256(data));
}

export function base58CheckEncode(payload: Uint8Array): string {
  const checksum = doubleSha256(payload).subarray(0, 4);
  return base58Encode(concatUint8(payload, checksum));
}

export function base58CheckDecode(address: string): Uint8Array {
  const decoded = base58Decode(address);
  if (decoded.length < 5) {
    throw new Error('Address too short');
  }
  const payload = decoded.subarray(0, decoded.length - 4);
  const checksum = decoded.subarray(decoded.length - 4);
  const expected = doubleSha256(payload).subarray(0, 4);
  for (let i = 0; i < 4; i += 1) {
    if (checksum[i] !== expected[i]) {
      throw new Error('Invalid Base58Check checksum');
    }
  }
  return payload;
}

export function publicKeyToTronAddress(publicKey: Uint8Array): {
  address: string;
  hexAddress: string;
} {
  // Ensure uncompressed 65-byte point (0x04 || X || Y)
  const uncompressed =
    publicKey.length === 65 && publicKey[0] === 0x04
      ? publicKey
      : secp256k1.Point.fromBytes(publicKey).toBytes(false);
  const pubKeyBody = uncompressed.subarray(1); // 64 bytes
  const hash = keccak_256(pubKeyBody);
  const addressBytes = new Uint8Array(21);
  addressBytes[0] = 0x41; // TRON mainnet/testnet address version byte
  addressBytes.set(hash.subarray(12), 1); // Last 20 bytes
  return {
    address: base58CheckEncode(addressBytes),
    hexAddress: bytesToHex(addressBytes),
  };
}

export function isValidTronAddress(address: string): boolean {
  if (!address || typeof address !== 'string') return false;
  const trimmed = address.trim();
  if (!trimmed.startsWith('T') || trimmed.length !== 34) return false;
  try {
    const payload = base58CheckDecode(trimmed);
    return payload.length === 21 && payload[0] === 0x41;
  } catch {
    return false;
  }
}

export function tronAddressToHex(address: string): string {
  const trimmed = address.trim();
  if (/^(41)[0-9a-fA-F]{40}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (/^(0x)[0-9a-fA-F]{40}$/.test(trimmed)) {
    return '41' + trimmed.slice(2).toLowerCase();
  }
  const payload = base58CheckDecode(trimmed);
  if (payload.length !== 21 || payload[0] !== 0x41) {
    throw new Error('Invalid TRON address');
  }
  return bytesToHex(payload);
}

export function tronHexToAddress(hex: string): string {
  let clean = hex.trim();
  if (clean.startsWith('0x') || clean.startsWith('0X')) {
    clean = '41' + clean.slice(2);
  }
  if (clean.length === 40) {
    clean = '41' + clean;
  }
  const bytes = hexToBytes(clean);
  if (bytes.length !== 21 || bytes[0] !== 0x41) {
    throw new Error('Invalid TRON hex address');
  }
  return base58CheckEncode(bytes);
}

export function normalizeMnemonic(phrase: string): string {
  return phrase.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function generateMnemonicPhrase(wordCount: 12 | 24 = 12): string {
  const strength = wordCount === 24 ? 256 : 128;
  return generateMnemonic(englishWordlist, strength);
}

export function validateMnemonicPhrase(phrase: string): boolean {
  const normalized = normalizeMnemonic(phrase);
  if (!normalized) return false;
  return validateMnemonic(normalized, englishWordlist);
}

export function getEnglishWordlist(): string[] {
  return englishWordlist;
}

export interface DerivedTronKeypair {
  privateKeyHex: string;
  publicKeyHex: string;
  address: string;
  hexAddress: string;
  derivationPath: string;
}

export function deriveTronAccountFromMnemonic(
  mnemonic: string,
  accountIndex = 0,
  passphrase = ''
): DerivedTronKeypair {
  const normalized = normalizeMnemonic(mnemonic);
  if (!validateMnemonicPhrase(normalized)) {
    throw new Error('Invalid BIP39 mnemonic phrase');
  }
  if (!Number.isInteger(accountIndex) || accountIndex < 0) {
    throw new Error('Account index must be a non-negative integer');
  }

  const seed = mnemonicToSeedSync(normalized, passphrase);
  const root = HDKey.fromMasterSeed(seed);
  const derivationPath = `${TRON_DERIVATION_BASE}/${accountIndex}`;
  const child = root.derive(derivationPath);
  if (!child.privateKey) {
    throw new Error('Failed to derive private key');
  }

  const privateKeyBytes = child.privateKey;
  const uncompressedPub = secp256k1.getPublicKey(privateKeyBytes, false);
  const { address, hexAddress } = publicKeyToTronAddress(uncompressedPub);

  return {
    privateKeyHex: bytesToHex(privateKeyBytes),
    publicKeyHex: bytesToHex(uncompressedPub),
    address,
    hexAddress,
    derivationPath,
  };
}

export function isValidPrivateKeyHex(privateKeyHex: string): boolean {
  try {
    const clean = privateKeyHex.trim().replace(/^0x/i, '');
    if (clean.length !== 64 || !/^[0-9a-fA-F]{64}$/.test(clean)) {
      return false;
    }
    return secp256k1.utils.isValidSecretKey(hexToBytes(clean));
  } catch {
    return false;
  }
}

export function tronAccountFromPrivateKey(privateKeyHex: string): DerivedTronKeypair {
  const clean = privateKeyHex.trim().replace(/^0x/i, '');
  if (!isValidPrivateKeyHex(clean)) {
    throw new Error('Invalid TRON private key (expected 64 hex characters)');
  }
  const privBytes = hexToBytes(clean);
  const uncompressedPub = secp256k1.getPublicKey(privBytes, false);
  const { address, hexAddress } = publicKeyToTronAddress(uncompressedPub);
  return {
    privateKeyHex: clean.toLowerCase(),
    publicKeyHex: bytesToHex(uncompressedPub),
    address,
    hexAddress,
    derivationPath: 'imported-private-key',
  };
}

export interface UnsignedTronTransaction {
  visible?: boolean;
  txID: string;
  raw_data: Record<string, unknown>;
  raw_data_hex: string;
  signature?: string[];
}

export function signTronTransaction<T extends UnsignedTronTransaction>(
  transaction: T,
  privateKeyHex: string
): T & { signature: string[] } {
  if (!transaction.txID || !transaction.raw_data_hex) {
    throw new Error('Malformed TRON transaction payload');
  }

  // Verify txID integrity: TRON txID = sha256(raw_data_hex)
  const rawBytes = hexToBytes(transaction.raw_data_hex);
  const computedTxId = bytesToHex(sha256(rawBytes));
  if (computedTxId !== transaction.txID.toLowerCase()) {
    throw new Error('Transaction integrity check failed: txID mismatch');
  }

  const txIdBytes = hexToBytes(transaction.txID);
  const privBytes = hexToBytes(privateKeyHex.trim().replace(/^0x/i, ''));

  // @noble/curves v2 'recovered' format returns [recoveryId (1B), r (32B), s (32B)]
  const recoveredSig = secp256k1.sign(txIdBytes, privBytes, {
    prehash: false,
    lowS: true,
    format: 'recovered',
  });

  const recoveryId = recoveredSig[0];
  const rAndS = recoveredSig.subarray(1, 65);
  const tronSig = new Uint8Array(65);
  tronSig.set(rAndS, 0);
  tronSig[64] = recoveryId + 27;

  const signatureHex = bytesToHex(tronSig);
  return {
    ...transaction,
    signature: [...(transaction.signature ?? []), signatureHex],
  };
}

export function recoverTronAddressFromSignature(
  txIdHex: string,
  signatureHex: string
): string {
  const sigBytes = hexToBytes(signatureHex);
  if (sigBytes.length !== 65) {
    throw new Error('Invalid TRON signature length');
  }
  const v = sigBytes[64];
  const recovery = v >= 27 ? v - 27 : v;
  const nobleRecovered = new Uint8Array(65);
  nobleRecovered[0] = recovery;
  nobleRecovered.set(sigBytes.subarray(0, 64), 1);

  const sigObj = secp256k1.Signature.fromBytes(nobleRecovered, 'recovered');
  const point = sigObj.recoverPublicKey(hexToBytes(txIdHex));
  return publicKeyToTronAddress(point.toBytes(false)).address;
}

export function shortenAddress(address: string, head = 6, tail = 5): string {
  if (!address || address.length <= head + tail + 3) return address;
  return `${address.slice(0, head)}...${address.slice(-tail)}`;
}
