import assert from 'node:assert/strict';
import test from 'node:test';
import { sha256 } from '@noble/hashes/sha2.js';
import {
  decodeAbiString,
  decodeAbiUint256,
  encodeTrc20BalanceOfParams,
  encodeTrc20TransferParams,
  formatTokenAmount,
  parseTokenAmountToRaw,
} from '../src/services/tron/abi';
import {
  bytesToHex,
  deriveTronAccountFromMnemonic,
  generateMnemonicPhrase,
  hexToBytes,
  isValidPrivateKeyHex,
  isValidTronAddress,
  recoverTronAddressFromSignature,
  signTronTransaction,
  tronAccountFromPrivateKey,
  tronAddressToHex,
  tronHexToAddress,
  validateMnemonicPhrase,
} from '../src/services/tron/crypto';

const TEST_MNEMONIC =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

test('BIP39 mnemonic generation and validation', () => {
  const m12 = generateMnemonicPhrase(12);
  assert.equal(m12.split(' ').length, 12);
  assert.equal(validateMnemonicPhrase(m12), true);

  const m24 = generateMnemonicPhrase(24);
  assert.equal(m24.split(' ').length, 24);
  assert.equal(validateMnemonicPhrase(m24), true);

  assert.equal(validateMnemonicPhrase(`  ${TEST_MNEMONIC.toUpperCase()}  `), true);
  assert.equal(
    validateMnemonicPhrase(
      'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon'
    ),
    false
  );
});

test('TRON BIP44 key derivation and Base58Check address conversion', () => {
  const account0 = deriveTronAccountFromMnemonic(TEST_MNEMONIC, 0);
  const account1 = deriveTronAccountFromMnemonic(TEST_MNEMONIC, 1);

  // Known BIP44 vector for m/44'/195'/0'/0/0 on the standard "abandon...about" mnemonic
  assert.equal(account0.derivationPath, "m/44'/195'/0'/0/0");
  assert.equal(account0.address, 'TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH');
  assert.equal(account0.hexAddress, tronAddressToHex(account0.address));
  assert.equal(tronHexToAddress(account0.hexAddress), account0.address);
  assert.equal(isValidTronAddress(account0.address), true);

  assert.notEqual(account0.address, account1.address);
  assert.equal(isValidTronAddress(account1.address), true);

  // Import from derived private key yields identical address
  assert.equal(isValidPrivateKeyHex(account0.privateKeyHex), true);
  const reimported = tronAccountFromPrivateKey(account0.privateKeyHex);
  assert.equal(reimported.address, account0.address);
  assert.equal(reimported.hexAddress, account0.hexAddress);
});

test('TRON address checksum validation rejects tampering', () => {
  const valid = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'; // Mainnet USDT
  assert.equal(isValidTronAddress(valid), true);

  // Flip last character -> invalid Base58Check checksum
  const tampered = valid.slice(0, -1) + (valid.endsWith('t') ? 'u' : 't');
  assert.equal(isValidTronAddress(tampered), false);
  assert.equal(isValidTronAddress('0x742d35Cc6634C0532925a3b844Bc454e4438f44e'), false);
  assert.equal(isValidTronAddress(''), false);
});

test('TRON transaction signing and signature recovery', () => {
  const account = deriveTronAccountFromMnemonic(TEST_MNEMONIC, 0);
  const rawDataHex = '0a0212342208deadbeefcafebabe';
  const txID = bytesToHex(sha256(hexToBytes(rawDataHex)));

  const signed = signTronTransaction(
    {
      txID,
      raw_data: { contract: [] },
      raw_data_hex: rawDataHex,
    },
    account.privateKeyHex
  );

  assert.equal(signed.signature.length, 1);
  assert.equal(signed.signature[0].length, 130); // 65 bytes = 130 hex chars
  const vByte = parseInt(signed.signature[0].slice(128, 130), 16);
  assert.ok(vByte === 27 || vByte === 28);

  const recovered = recoverTronAddressFromSignature(txID, signed.signature[0]);
  assert.equal(recovered, account.address);

  // Tampered txID must throw
  assert.throws(() => {
    signTronTransaction(
      {
        txID: '0'.repeat(64),
        raw_data: {},
        raw_data_hex: rawDataHex,
      },
      account.privateKeyHex
    );
  }, /txID mismatch/);
});

test('TRC-20 ABI parameter encoding, decoding, and BigInt amounts', () => {
  const usdtRecipient = 'TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH';
  const rawAmt = parseTokenAmountToRaw('125.5', 6);
  assert.equal(rawAmt, 125_500_000n);
  assert.equal(formatTokenAmount(rawAmt, 6), '125.5');

  const transferParams = encodeTrc20TransferParams(usdtRecipient, rawAmt);
  assert.equal(transferParams.length, 128); // 2 x 32-byte ABI words
  const expectedEvm20 = tronAddressToHex(usdtRecipient).slice(2);
  assert.equal(transferParams.slice(24, 64), expectedEvm20);
  assert.equal(decodeAbiUint256(transferParams.slice(64, 128)), 125_500_000n);

  const balParams = encodeTrc20BalanceOfParams(usdtRecipient);
  assert.equal(balParams.length, 64);
  assert.equal(balParams.slice(24, 64), expectedEvm20);

  // Dynamic ABI string "USDT"
  const abiUsdt =
    '0000000000000000000000000000000000000000000000000000000000000020' +
    '0000000000000000000000000000000000000000000000000000000000000004' +
    '5553445400000000000000000000000000000000000000000000000000000000';
  assert.equal(decodeAbiString(abiUsdt), 'USDT');
});
