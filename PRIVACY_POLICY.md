# Privacy Policy for Tron Safe Wallet

**Effective Date:** December 6, 2026  
**Developer:** Novoorbis (`com.novoorbis.tronsafewallet`)

Tron Safe Wallet is a non-custodial TRON cryptocurrency wallet. We respect your privacy and are committed to protecting it. This Privacy Policy explains how Tron Safe Wallet handles information when you use our mobile application.

---

## 1. Information We Do Not Collect

Tron Safe Wallet does **not** require account registration and does **not** operate backend servers to collect, store, or sell your personal data. Specifically, we do **not** collect or have access to:
- Your recovery phrases (seed phrases), private keys, or wallet PIN
- Your name, email address, phone number, or physical address
- Advertising identifiers, behavioral analytics, or cross-app tracking data

---

## 2. Local Storage & Security

All sensitive wallet data is stored **exclusively on your device**:
- **Private Keys, Recovery Phrases, and PIN:** Stored locally in your device's encrypted secure storage (Android Keystore / iOS Keychain via `expo-secure-store`).
- **Wallet Preferences & Address Book:** Non-sensitive preferences, wallet labels, and saved address book contacts are stored locally on your device.

Because Tron Safe Wallet is non-custodial, **you are solely responsible for backing up your recovery phrase**. We cannot recover lost keys, PINs, or funds.

---

## 3. Device Permissions

Tron Safe Wallet requests only the permissions needed for core wallet functionality:
- **Camera:** Used solely to scan TRON wallet address QR codes when sending tokens. Camera frames are processed locally and are never recorded, stored, or transmitted.
- **Biometrics (Fingerprint / Face ID):** Used optionally for local authentication to unlock your wallet. Biometric verification is handled entirely by your device's operating system; the app never accesses or stores biometric data.

---

## 4. Network Requests & Third-Party Services

To display balances, token prices, and broadcast transactions, the app communicates directly from your device with public blockchain and market data providers. These services may receive your public TRON wallet address and standard network metadata (such as your IP address) as part of normal HTTPS requests:
- **TRON Network Nodes & Explorers (TronGrid & TronScan):** Used to query account balances, Bandwidth/Energy resources, transaction history, and broadcast signed transactions (`api.trongrid.io`, `apilist.tronscanapi.com`, and Shasta/Nile testnet endpoints).
- **CoinGecko API:** Used to fetch public USD price quotes for TRX and supported tokens (`api.coingecko.com`).
- **Trust Wallet Assets (GitHub):** Used to fetch public TRC-20 token icons (`raw.githubusercontent.com/trustwallet/assets`).

Tron Safe Wallet also contains optional links to external websites (such as TronScan, JustLend, Sun.io, and testnet faucets). When you open an external link, your interaction is governed by that third party's privacy policy.

---

## 5. Public Blockchain Data

Transactions you sign and broadcast to the TRON blockchain (including sender/receiver public addresses, amounts, and timestamps) are publicly and permanently recorded on the decentralized TRON ledger.

---

## 6. Children's Privacy

Tron Safe Wallet is not intended for use by children under the age of 13 (or the applicable age of digital consent in your jurisdiction), and we do not knowingly collect any personal information from children.

---

## 7. Changes to This Privacy Policy

We may update this Privacy Policy from time to time. Any updates will be posted in this document with an updated effective date.

---

## 8. Contact Us

If you have questions about this Privacy Policy, you can reach us via our GitHub repository:  
https://github.com/cryptonexum/tron-safe-wallet/issues
