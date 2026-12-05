import { tronAddressToHex } from './crypto';

// 4-byte function selectors (keccak256 of signature)
export const SELECTOR_TRANSFER = 'a9059cbb'; // transfer(address,uint256)
export const SELECTOR_BALANCE_OF = '70a08231'; // balanceOf(address)
export const SELECTOR_NAME = '06fdde03'; // name()
export const SELECTOR_SYMBOL = '95d89b41'; // symbol()
export const SELECTOR_DECIMALS = '313ce567'; // decimals()

function pad32Hex(hex: string): string {
  const clean = hex.replace(/^0x/i, '').toLowerCase();
  if (clean.length > 64) {
    throw new Error('ABI word overflow');
  }
  return clean.padStart(64, '0');
}

function encodeAddressParam(tronAddress: string): string {
  // TRON ABI encodes addresses as 20-byte EVM address (strip leading '41') left-padded to 32 bytes
  const hex41 = tronAddressToHex(tronAddress);
  const evm20 = hex41.slice(2);
  return pad32Hex(evm20);
}

function encodeUint256Param(value: bigint): string {
  if (value < 0n) {
    throw new Error('uint256 cannot be negative');
  }
  return pad32Hex(value.toString(16));
}

export function encodeTrc20TransferParams(toAddress: string, amountRaw: bigint): string {
  return encodeAddressParam(toAddress) + encodeUint256Param(amountRaw);
}

export function encodeTrc20BalanceOfParams(ownerAddress: string): string {
  return encodeAddressParam(ownerAddress);
}

export function decodeAbiUint256(hex: string): bigint {
  const clean = hex.replace(/^0x/i, '').trim();
  if (!clean) return 0n;
  const word = clean.slice(0, 64);
  return BigInt('0x' + word);
}

export function decodeAbiString(hex: string): string {
  const clean = hex.replace(/^0x/i, '').trim();
  if (!clean || clean.length < 64) return '';

  // Try standard dynamic ABI string: [offset (32B)][length (32B)][utf8 bytes...]
  if (clean.length >= 128) {
    try {
      const offset = Number(BigInt('0x' + clean.slice(0, 64)));
      if (offset === 32) {
        const len = Number(BigInt('0x' + clean.slice(64, 128)));
        const dataHex = clean.slice(128, 128 + len * 2);
        return hexToUtf8(dataHex);
      }
    } catch {
      // Fallback to bytes32 decoding
    }
  }

  // Fallback for non-standard bytes32 symbol/name
  return hexToUtf8(clean.slice(0, 64)).replace(/\0+$/, '');
}

function hexToUtf8(hex: string): string {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder().decode(bytes).replace(/\0/g, '').trim();
  }
  let str = '';
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] !== 0) str += String.fromCharCode(bytes[i]);
  }
  return str.trim();
}

export function parseTokenAmountToRaw(amountStr: string, decimals: number): bigint {
  const cleaned = amountStr.trim().replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    throw new Error('Invalid numeric amount');
  }
  const [intPart, fracPart = ''] = cleaned.split('.');
  if (fracPart.length > decimals) {
    throw new Error(`Maximum ${decimals} decimal places allowed`);
  }
  const paddedFrac = fracPart.padEnd(decimals, '0');
  const combined = `${intPart}${paddedFrac}`.replace(/^0+/, '') || '0';
  return BigInt(combined);
}

export function formatTokenAmount(
  rawValue: string | bigint,
  decimals: number,
  maxFractionDigits = 6
): string {
  const value = typeof rawValue === 'string' ? BigInt(rawValue || '0') : rawValue;
  if (value === 0n) return '0';
  const sign = value < 0n ? '-' : '';
  const abs = value < 0n ? -value : value;

  if (decimals === 0) return sign + abs.toString();

  const str = abs.toString().padStart(decimals + 1, '0');
  const intPart = str.slice(0, str.length - decimals);
  let fracPart = str.slice(str.length - decimals);
  if (fracPart.length > maxFractionDigits) {
    fracPart = fracPart.slice(0, maxFractionDigits);
  }
  fracPart = fracPart.replace(/0+$/, '');

  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fracPart ? `${sign}${formattedInt}.${fracPart}` : `${sign}${formattedInt}`;
}

export function rawToNumber(rawValue: string | bigint, decimals: number): number {
  const formatted = formatTokenAmount(rawValue, decimals, Math.min(decimals, 8)).replace(/,/g, '');
  const n = Number(formatted);
  return Number.isFinite(n) ? n : 0;
}
