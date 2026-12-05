import { findTokenInCatalog, SUN_PER_TRX, TRON_NETWORKS } from '../../constants/networks';
import {
  AccountResources,
  TokenBalance,
  TokenConfig,
  TronCollectibleItem,
  TronNetworkId,
  TronTransactionItem,
} from '../../types/wallet';
import {
  decodeAbiString,
  decodeAbiUint256,
  encodeTrc20BalanceOfParams,
  encodeTrc20TransferParams,
  formatTokenAmount,
  parseTokenAmountToRaw,
  rawToNumber,
  SELECTOR_BALANCE_OF,
  SELECTOR_DECIMALS,
  SELECTOR_NAME,
  SELECTOR_SYMBOL,
  SELECTOR_TRANSFER,
} from './abi';
import {
  isValidTronAddress,
  signTronTransaction,
  tronAddressToHex,
  tronHexToAddress,
  UnsignedTronTransaction,
} from './crypto';

const DEFAULT_TIMEOUT_MS = 12000;

interface PriceCache {
  fetchedAt: number;
  prices: Record<string, number>;
}

let priceCache: PriceCache = {
  fetchedAt: 0,
  prices: {
    tron: 0.24,
    tether: 1.0,
    'usd-coin': 1.0,
    usdd: 1.0,
    just: 0.035,
  },
};

async function fetchJson<T>(
  url: string,
  options: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}: ${text || res.statusText}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchTokenPricesUsd(
  extraCoingeckoIds: string[] = []
): Promise<Record<string, number>> {
  const baseIds = ['tron', 'tether', 'usd-coin', 'usdd', 'just', 'bitcoin'];
  const allIds = Array.from(new Set([...baseIds, ...extraCoingeckoIds.filter(Boolean)]));
  const missingUncached = allIds.some((id) => priceCache.prices[id] === undefined);

  const now = Date.now();
  if (!missingUncached && now - priceCache.fetchedAt < 60_000) {
    return priceCache.prices;
  }
  try {
    const idsParam = encodeURIComponent(allIds.join(','));
    const data = await fetchJson<Record<string, { usd?: number }>>(
      `https://api.coingecko.com/api/v3/simple/price?ids=${idsParam}&vs_currencies=usd`,
      {},
      6000
    );
    const updated: Record<string, number> = { ...priceCache.prices };
    for (const key of Object.keys(data)) {
      if (typeof data[key]?.usd === 'number') {
        updated[key] = data[key].usd as number;
      }
    }
    priceCache = { fetchedAt: now, prices: updated };
  } catch {
    // Preserve last cached / fallback prices when offline or rate-limited
  }
  return priceCache.prices;
}

async function triggerConstantContract(
  rpcUrl: string,
  ownerAddress: string,
  contractAddress: string,
  functionSelector: string,
  parameter = ''
): Promise<string> {
  const res = await fetchJson<{
    result?: { result?: boolean; message?: string };
    constant_result?: string[];
  }>(`${rpcUrl}/wallet/triggerconstantcontract`, {
    method: 'POST',
    body: JSON.stringify({
      owner_address: ownerAddress,
      contract_address: contractAddress,
      function_selector: functionSelector,
      parameter,
      visible: true,
    }),
  });

  if (!res.result?.result || !res.constant_result?.[0]) {
    throw new Error('Smart contract constant call failed');
  }
  return res.constant_result[0];
}

export async function fetchTrc20BalanceRaw(
  networkId: TronNetworkId,
  ownerAddress: string,
  contractAddress: string
): Promise<bigint> {
  const { rpcUrl } = TRON_NETWORKS[networkId];
  const hexResult = await triggerConstantContract(
    rpcUrl,
    ownerAddress,
    contractAddress,
    'balanceOf(address)',
    encodeTrc20BalanceOfParams(ownerAddress)
  );
  return decodeAbiUint256(hexResult);
}

async function fetchTrc20LogoUri(
  networkId: TronNetworkId,
  contractAddress: string
): Promise<string | undefined> {
  const cleanAddr = contractAddress.trim();
  const scanHost =
    networkId === 'mainnet'
      ? 'https://apilist.tronscanapi.com'
      : networkId === 'shasta'
      ? 'https://shastapi.tronscan.org'
      : 'https://nileapi.tronscan.org';

  try {
    const data = await fetchJson<{
      trc20_tokens?: Array<{ icon_url?: string }>;
    }>(`${scanHost}/api/token_trc20?contract=${cleanAddr}`, {}, 4000);
    const url = data.trc20_tokens?.[0]?.icon_url;
    if (url && /^https?:\/\//i.test(url)) {
      return url;
    }
  } catch {
    // Fallback to TrustWallet TRON asset repository on mainnet
  }

  if (networkId === 'mainnet') {
    return `https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/tron/assets/${cleanAddr}/logo.png`;
  }
  return undefined;
}

export async function fetchTrc20Metadata(
  networkId: TronNetworkId,
  contractAddress: string,
  callerAddress: string
): Promise<TokenConfig> {
  if (!isValidTronAddress(contractAddress)) {
    throw new Error('Invalid TRC-20 contract address');
  }
  const cleanAddr = contractAddress.trim();
  const catalogEntry = findTokenInCatalog(cleanAddr, networkId);
  if (catalogEntry) {
    return catalogEntry;
  }

  const { rpcUrl } = TRON_NETWORKS[networkId];
  const caller = isValidTronAddress(callerAddress) ? callerAddress : cleanAddr;

  const [nameHex, symbolHex, decimalsHex, remoteLogo] = await Promise.all([
    triggerConstantContract(rpcUrl, caller, cleanAddr, 'name()').catch(() => ''),
    triggerConstantContract(rpcUrl, caller, cleanAddr, 'symbol()'),
    triggerConstantContract(rpcUrl, caller, cleanAddr, 'decimals()'),
    fetchTrc20LogoUri(networkId, cleanAddr),
  ]);

  const symbol = decodeAbiString(symbolHex);
  const name = decodeAbiString(nameHex) || symbol || 'TRC-20 Token';
  const decimals = Number(decodeAbiUint256(decimalsHex));

  if (!symbol || !Number.isFinite(decimals) || decimals < 0 || decimals > 36) {
    throw new Error('Address does not look like a standard TRC-20 token contract');
  }

  return {
    contractAddress: cleanAddr,
    symbol,
    name,
    decimals,
    logoURI: remoteLogo,
    color: '#38BDF8',
  };
}

interface TronGridAccountResponse {
  data?: Array<{
    address?: string;
    balance?: number;
    trc20?: Array<Record<string, string>>;
    frozenV2?: Array<{ type?: string; amount?: number }>;
    unfrozenV2?: Array<{ unfreeze_amount?: number; unfreeze_expire_time?: number }>;
    account_resource?: {
      frozen_balance_for_energy?: { frozen_balance?: number };
    };
  }>;
}

interface TronAccountResourceResponse {
  freeNetUsed?: number;
  freeNetLimit?: number;
  NetUsed?: number;
  NetLimit?: number;
  EnergyUsed?: number;
  EnergyLimit?: number;
  tronPowerLimit?: number;
}

export interface AccountSnapshot {
  trxBalanceSun: bigint;
  resources: AccountResources;
  balances: TokenBalance[];
  totalUsd: number;
  activatedOnChain: boolean;
}

export async function fetchAccountSnapshot(
  networkId: TronNetworkId,
  address: string,
  trackedTokens: TokenConfig[]
): Promise<AccountSnapshot> {
  const { rpcUrl } = TRON_NETWORKS[networkId];
  const extraIds = trackedTokens
    .map((t) => t.coingeckoId)
    .filter((id): id is string => Boolean(id));
  const prices = await fetchTokenPricesUsd(extraIds);

  const [accountRes, resourceRes] = await Promise.all([
    fetchJson<TronGridAccountResponse>(`${rpcUrl}/v1/accounts/${address}`).catch(() => ({
      data: [],
    })),
    fetchJson<TronAccountResourceResponse>(`${rpcUrl}/wallet/getaccountresource`, {
      method: 'POST',
      body: JSON.stringify({ address, visible: true }),
    }).catch(() => ({} as TronAccountResourceResponse)),
  ]);

  const account = accountRes.data?.[0];
  const activatedOnChain = Boolean(account);
  const trxBalanceSun = BigInt(account?.balance ?? 0);

  // Parse TRC-20 balances reported by TronGrid
  const trc20Map = new Map<string, string>();
  if (Array.isArray(account?.trc20)) {
    for (const entry of account.trc20) {
      for (const [contract, raw] of Object.entries(entry)) {
        trc20Map.set(contract, raw);
      }
    }
  }

  // Stake 2.0 amounts
  let stakedBandwidthSun = 0;
  let stakedEnergySun = 0;
  if (Array.isArray(account?.frozenV2)) {
    for (const item of account.frozenV2) {
      const amount = Number(item.amount ?? 0);
      if (item.type === 'ENERGY') {
        stakedEnergySun += amount;
      } else {
        // Default / BANDWIDTH type has undefined type in TronGrid frozenV2
        stakedBandwidthSun += amount;
      }
    }
  }

  const stakedBandwidthTrx = stakedBandwidthSun / SUN_PER_TRX;
  const stakedEnergyTrx = stakedEnergySun / SUN_PER_TRX;

  // Parse Stake 2.0 unbonding entries (14-day cooldown)
  const nowMs = Date.now();
  let pendingUnstakeSun = 0;
  let withdrawableUnstakeSun = 0;
  let nextUnstakeUnlockTime: number | undefined;

  if (Array.isArray(account?.unfrozenV2)) {
    for (const item of account.unfrozenV2) {
      const amt = Number(item.unfreeze_amount ?? 0);
      const expireTime = Number(item.unfreeze_expire_time ?? 0);
      if (amt <= 0) continue;
      if (expireTime <= nowMs) {
        withdrawableUnstakeSun += amt;
      } else {
        pendingUnstakeSun += amt;
        if (nextUnstakeUnlockTime === undefined || expireTime < nextUnstakeUnlockTime) {
          nextUnstakeUnlockTime = expireTime;
        }
      }
    }
  }

  const resources: AccountResources = {
    freeNetUsed: Number(resourceRes.freeNetUsed ?? 0),
    freeNetLimit: Number(resourceRes.freeNetLimit ?? 600),
    netUsed: Number(resourceRes.NetUsed ?? 0),
    netLimit: Number(resourceRes.NetLimit ?? 0),
    energyUsed: Number(resourceRes.EnergyUsed ?? 0),
    energyLimit: Number(resourceRes.EnergyLimit ?? 0),
    stakedBandwidthTrx,
    stakedEnergyTrx,
    totalStakedTrx: stakedBandwidthTrx + stakedEnergyTrx,
    tronPower: Number(resourceRes.tronPowerLimit ?? Math.floor(stakedBandwidthTrx + stakedEnergyTrx)),
    pendingUnstakeTrx: pendingUnstakeSun / SUN_PER_TRX,
    withdrawableUnstakeTrx: withdrawableUnstakeSun / SUN_PER_TRX,
    nextUnstakeUnlockTime,
  };

  // Query custom TRC-20 tokens that TronGrid didn't include in trc20Map (e.g. freshly added or 0 balance)
  const balances: TokenBalance[] = [];
  for (const token of trackedTokens) {
    let rawStr = '0';
    if (token.isNative || token.contractAddress === 'TRX') {
      rawStr = trxBalanceSun.toString();
    } else if (trc20Map.has(token.contractAddress)) {
      rawStr = trc20Map.get(token.contractAddress) ?? '0';
    } else if (activatedOnChain && trackedTokens.length <= 15) {
      try {
        const bal = await fetchTrc20BalanceRaw(networkId, address, token.contractAddress);
        rawStr = bal.toString();
      } catch {
        rawStr = '0';
      }
    }

    const balanceNumber = rawToNumber(rawStr, token.decimals);
    const usdPrice = token.coingeckoId ? prices[token.coingeckoId] ?? 0 : 0;
    const usdValue = balanceNumber * usdPrice;

    balances.push({
      ...token,
      balanceRaw: rawStr,
      balanceFormatted: formatTokenAmount(rawStr, token.decimals),
      balanceNumber,
      usdPrice,
      usdValue,
    });
  }

  const totalUsd = balances.reduce((sum, item) => sum + item.usdValue, 0);

  return {
    trxBalanceSun,
    resources,
    balances,
    totalUsd,
    activatedOnChain,
  };
}

interface TronGridTxRecord {
  txID: string;
  block_timestamp?: number;
  ret?: Array<{ contractRet?: string }>;
  raw_data?: {
    timestamp?: number;
    contract?: Array<{
      type?: string;
      parameter?: {
        value?: {
          amount?: number;
          frozen_balance?: number;
          unfreeze_balance?: number;
          resource?: string;
          owner_address?: string;
          to_address?: string;
          contract_address?: string;
          data?: string;
        };
      };
    }>;
  };
  net_fee?: number;
  energy_fee?: number;
}

interface TronGridTrc20TxRecord {
  transaction_id: string;
  block_timestamp: number;
  from: string;
  to: string;
  value: string;
  type?: string;
  token_info?: {
    symbol?: string;
    address?: string;
    decimals?: number;
    name?: string;
  };
}

function safeHexToBase58(maybeHex?: string): string {
  if (!maybeHex) return '';
  if (maybeHex.startsWith('T') && maybeHex.length === 34) return maybeHex;
  try {
    return tronHexToAddress(maybeHex);
  } catch {
    return maybeHex;
  }
}

export interface TransactionHistoryPage {
  items: TronTransactionItem[];
  nativeFingerprint: string | null;
  trc20Fingerprint: string | null;
  hasMore: boolean;
}

export async function fetchTransactionHistoryPage(
  networkId: TronNetworkId,
  address: string,
  options: {
    limit?: number;
    nativeFingerprint?: string | null;
    trc20Fingerprint?: string | null;
  } = {}
): Promise<TransactionHistoryPage> {
  const { rpcUrl } = TRON_NETWORKS[networkId];
  const limit = options.limit ?? 20;

  const fetchNative = options.nativeFingerprint !== null;
  const fetchTrc20 = options.trc20Fingerprint !== null;

  const nativeUrl =
    `${rpcUrl}/v1/accounts/${address}/transactions?limit=${limit}` +
    (options.nativeFingerprint ? `&fingerprint=${encodeURIComponent(options.nativeFingerprint)}` : '');
  const trc20Url =
    `${rpcUrl}/v1/accounts/${address}/transactions/trc20?limit=${limit}` +
    (options.trc20Fingerprint ? `&fingerprint=${encodeURIComponent(options.trc20Fingerprint)}` : '');

  const [nativeRes, trc20Res] = await Promise.all([
    fetchNative
      ? fetchJson<{ data?: TronGridTxRecord[]; meta?: { fingerprint?: string } }>(nativeUrl).catch(
          () => ({ data: [], meta: undefined })
        )
      : Promise.resolve({ data: [], meta: undefined }),
    fetchTrc20
      ? fetchJson<{ data?: TronGridTrc20TxRecord[]; meta?: { fingerprint?: string } }>(
          trc20Url
        ).catch(() => ({ data: [], meta: undefined }))
      : Promise.resolve({ data: [], meta: undefined }),
  ]);

  const trc20TxIds = new Set<string>();
  const items: TronTransactionItem[] = [];

  for (const tx of trc20Res.data ?? []) {
    trc20TxIds.add(tx.transaction_id);
    const contractAddr = tx.token_info?.address;
    const catalogToken = contractAddr ? findTokenInCatalog(contractAddr, networkId) : undefined;
    const decimals = catalogToken?.decimals ?? tx.token_info?.decimals ?? 6;
    const symbol = catalogToken?.symbol ?? tx.token_info?.symbol ?? 'TRC20';
    const direction =
      tx.from === address && tx.to === address
        ? 'self'
        : tx.from === address
        ? 'out'
        : 'in';

    items.push({
      txID: tx.transaction_id,
      type: 'TRC20',
      direction,
      from: tx.from,
      to: tx.to,
      amount: formatTokenAmount(tx.value || '0', decimals),
      symbol,
      decimals,
      timestamp: tx.block_timestamp || Date.now(),
      confirmed: true,
      feeTrx: 0,
      contractAddress: tx.token_info?.address,
    });
  }

  for (const tx of nativeRes.data ?? []) {
    if (trc20TxIds.has(tx.txID)) continue; // Avoid duplicate row for TRC-20 contract calls
    const contract = tx.raw_data?.contract?.[0];
    const contractType = contract?.type ?? 'Unknown';
    const val = contract?.parameter?.value ?? {};
    const from = safeHexToBase58(val.owner_address);
    const to = safeHexToBase58(val.to_address || val.contract_address);
    const feeTrx = ((tx.net_fee ?? 0) + (tx.energy_fee ?? 0)) / SUN_PER_TRX;
    const confirmed = tx.ret?.[0]?.contractRet === 'SUCCESS';
    const timestamp = tx.block_timestamp || tx.raw_data?.timestamp || Date.now();

    if (contractType === 'TransferContract') {
      const direction =
        from === address && to === address ? 'self' : from === address ? 'out' : 'in';
      items.push({
        txID: tx.txID,
        type: 'TRX',
        direction,
        from,
        to,
        amount: formatTokenAmount(BigInt(val.amount ?? 0), 6),
        symbol: 'TRX',
        decimals: 6,
        timestamp,
        confirmed,
        feeTrx,
        contractType,
      });
    } else if (
      contractType === 'FreezeBalanceV2Contract' ||
      contractType === 'UnfreezeBalanceV2Contract'
    ) {
      const sun = BigInt(val.frozen_balance ?? val.unfreeze_balance ?? 0);
      items.push({
        txID: tx.txID,
        type: 'STAKE',
        direction: contractType === 'FreezeBalanceV2Contract' ? 'out' : 'in',
        from,
        to: val.resource || 'BANDWIDTH',
        amount: formatTokenAmount(sun, 6),
        symbol: 'TRX',
        decimals: 6,
        timestamp,
        confirmed,
        feeTrx,
        contractType,
      });
    } else {
      items.push({
        txID: tx.txID,
        type: 'CONTRACT',
        direction: from === address ? 'out' : 'in',
        from,
        to,
        amount: formatTokenAmount(BigInt(val.amount ?? 0), 6),
        symbol: 'TRX',
        decimals: 6,
        timestamp,
        confirmed,
        feeTrx,
        contractType,
      });
    }
  }

  const sorted = items.sort((a, b) => b.timestamp - a.timestamp);
  const nextNativeFp = nativeRes.meta?.fingerprint ?? null;
  const nextTrc20Fp = trc20Res.meta?.fingerprint ?? null;
  return {
    items: sorted,
    nativeFingerprint: nextNativeFp,
    trc20Fingerprint: nextTrc20Fp,
    hasMore: Boolean(nextNativeFp || nextTrc20Fp),
  };
}

export async function fetchTransactionHistory(
  networkId: TronNetworkId,
  address: string
): Promise<TronTransactionItem[]> {
  const page = await fetchTransactionHistoryPage(networkId, address, { limit: 20 });
  return page.items;
}

export async function fetchAccountCollectibles(
  networkId: TronNetworkId,
  address: string
): Promise<TronCollectibleItem[]> {
  const scanHost =
    networkId === 'mainnet'
      ? 'https://apilist.tronscanapi.com'
      : networkId === 'shasta'
      ? 'https://shastapi.tronscan.org'
      : 'https://nileapi.tronscan.org';

  try {
    const res = await fetchJson<{
      data?: Array<{
        tokenId?: string;
        tokenName?: string;
        tokenAbbr?: string;
        tokenLogo?: string;
        tokenType?: string;
        balance?: string | number;
      }>;
    }>(`${scanHost}/api/account/tokens?address=${address}&start=0&limit=40&hidden=0&show=3`, {}, 6000);

    const items: TronCollectibleItem[] = [];
    for (const row of res.data ?? []) {
      const typeLower = (row.tokenType || '').toLowerCase();
      if (typeLower !== 'trc721' && typeLower !== 'trc1155') continue;
      const contract = row.tokenId || '';
      const bal = String(row.balance ?? '1');
      if (!contract || Number(bal) <= 0) continue;

      items.push({
        id: `${contract}-${typeLower}`,
        contractAddress: contract,
        collectionName: row.tokenName || row.tokenAbbr || 'TRON Collectible',
        symbol: row.tokenAbbr || 'NFT',
        tokenId: bal,
        name: row.tokenName || 'Collectible',
        imageUrl: row.tokenLogo && /^https?:\/\//i.test(row.tokenLogo) ? row.tokenLogo : undefined,
        standard: typeLower === 'trc1155' ? 'TRC-1155' : 'TRC-721',
        balance: bal,
      });
    }
    return items;
  } catch {
    return [];
  }
}

export interface BroadcastResult {
  txID: string;
  success: boolean;
  message?: string;
}

function decodeTronHexMessage(hexOrText?: string): string {
  if (!hexOrText) return 'Broadcast failed';
  if (/^[0-9a-fA-F]+$/.test(hexOrText) && hexOrText.length % 2 === 0) {
    try {
      const bytes = new Uint8Array(hexOrText.length / 2);
      for (let i = 0; i < bytes.length; i += 1) {
        bytes[i] = parseInt(hexOrText.slice(i * 2, i * 2 + 2), 16);
      }
      return new TextDecoder().decode(bytes);
    } catch {
      return hexOrText;
    }
  }
  return hexOrText;
}

async function signAndBroadcast(
  rpcUrl: string,
  unsignedTx: UnsignedTronTransaction,
  privateKeyHex: string
): Promise<BroadcastResult> {
  const signedTx = signTronTransaction(unsignedTx, privateKeyHex);
  const res = await fetchJson<{
    result?: boolean;
    txid?: string;
    code?: string;
    message?: string;
  }>(`${rpcUrl}/wallet/broadcasttransaction`, {
    method: 'POST',
    body: JSON.stringify(signedTx),
  });

  if (!res.result) {
    const errMsg = decodeTronHexMessage(res.message) || res.code || 'Transaction rejected';
    throw new Error(errMsg);
  }

  return {
    txID: res.txid || signedTx.txID,
    success: true,
  };
}

export async function sendTrxTransaction(params: {
  networkId: TronNetworkId;
  fromAddress: string;
  toAddress: string;
  amountStr: string;
  privateKeyHex: string;
}): Promise<BroadcastResult> {
  const { networkId, fromAddress, toAddress, amountStr, privateKeyHex } = params;
  if (!isValidTronAddress(toAddress)) {
    throw new Error('Recipient is not a valid TRON address');
  }
  const amountSun = parseTokenAmountToRaw(amountStr, 6);
  if (amountSun <= 0n) {
    throw new Error('Amount must be greater than zero');
  }

  const { rpcUrl } = TRON_NETWORKS[networkId];
  const unsignedTx = await fetchJson<
    UnsignedTronTransaction & { Error?: string }
  >(`${rpcUrl}/wallet/createtransaction`, {
    method: 'POST',
    body: JSON.stringify({
      owner_address: tronAddressToHex(fromAddress),
      to_address: tronAddressToHex(toAddress),
      amount: Number(amountSun),
    }),
  });

  if (unsignedTx.Error || !unsignedTx.txID) {
    throw new Error(unsignedTx.Error || 'Failed to build TRX transfer transaction');
  }

  return signAndBroadcast(rpcUrl, unsignedTx, privateKeyHex);
}

export async function sendTrc20Transaction(params: {
  networkId: TronNetworkId;
  fromAddress: string;
  toAddress: string;
  contractAddress: string;
  amountStr: string;
  decimals: number;
  privateKeyHex: string;
  feeLimitSun?: number;
}): Promise<BroadcastResult> {
  const {
    networkId,
    fromAddress,
    toAddress,
    contractAddress,
    amountStr,
    decimals,
    privateKeyHex,
    feeLimitSun = 100_000_000, // 100 TRX max fee cap (actual burn is usually 13-28 TRX or 0 with Energy)
  } = params;

  if (!isValidTronAddress(toAddress) || !isValidTronAddress(contractAddress)) {
    throw new Error('Invalid TRON address or contract address');
  }

  const amountRaw = parseTokenAmountToRaw(amountStr, decimals);
  if (amountRaw <= 0n) {
    throw new Error('Amount must be greater than zero');
  }

  const { rpcUrl } = TRON_NETWORKS[networkId];
  const triggerRes = await fetchJson<{
    result?: { result?: boolean; message?: string };
    transaction?: UnsignedTronTransaction;
  }>(`${rpcUrl}/wallet/triggersmartcontract`, {
    method: 'POST',
    body: JSON.stringify({
      owner_address: fromAddress,
      contract_address: contractAddress,
      function_selector: 'transfer(address,uint256)',
      parameter: encodeTrc20TransferParams(toAddress, amountRaw),
      fee_limit: feeLimitSun,
      call_value: 0,
      visible: true,
    }),
  });

  if (!triggerRes.result?.result || !triggerRes.transaction) {
    throw new Error(
      decodeTronHexMessage(triggerRes.result?.message) || 'Failed to build TRC-20 transfer'
    );
  }

  return signAndBroadcast(rpcUrl, triggerRes.transaction, privateKeyHex);
}

export async function stakeTrxV2(params: {
  networkId: TronNetworkId;
  ownerAddress: string;
  amountStr: string;
  resource: 'BANDWIDTH' | 'ENERGY';
  privateKeyHex: string;
}): Promise<BroadcastResult> {
  const { networkId, ownerAddress, amountStr, resource, privateKeyHex } = params;
  const sun = parseTokenAmountToRaw(amountStr, 6);
  if (sun < 1_000_000n) {
    throw new Error('Minimum stake amount is 1 TRX');
  }

  const { rpcUrl } = TRON_NETWORKS[networkId];
  const unsignedTx = await fetchJson<
    UnsignedTronTransaction & { Error?: string }
  >(`${rpcUrl}/wallet/freezebalancev2`, {
    method: 'POST',
    body: JSON.stringify({
      owner_address: ownerAddress,
      frozen_balance: Number(sun),
      resource,
      visible: true,
    }),
  });

  if (unsignedTx.Error || !unsignedTx.txID) {
    throw new Error(unsignedTx.Error || 'Failed to build Stake 2.0 transaction');
  }
  return signAndBroadcast(rpcUrl, unsignedTx, privateKeyHex);
}

export async function unstakeTrxV2(params: {
  networkId: TronNetworkId;
  ownerAddress: string;
  amountStr: string;
  resource: 'BANDWIDTH' | 'ENERGY';
  privateKeyHex: string;
}): Promise<BroadcastResult> {
  const { networkId, ownerAddress, amountStr, resource, privateKeyHex } = params;
  const sun = parseTokenAmountToRaw(amountStr, 6);
  if (sun < 1_000_000n) {
    throw new Error('Minimum unstake amount is 1 TRX');
  }

  const { rpcUrl } = TRON_NETWORKS[networkId];
  const unsignedTx = await fetchJson<
    UnsignedTronTransaction & { Error?: string }
  >(`${rpcUrl}/wallet/unfreezebalancev2`, {
    method: 'POST',
    body: JSON.stringify({
      owner_address: ownerAddress,
      unfreeze_balance: Number(sun),
      resource,
      visible: true,
    }),
  });

  if (unsignedTx.Error || !unsignedTx.txID) {
    throw new Error(unsignedTx.Error || 'Failed to build Unstake 2.0 transaction');
  }
  return signAndBroadcast(rpcUrl, unsignedTx, privateKeyHex);
}

export async function withdrawExpiredUnfreezeV2(params: {
  networkId: TronNetworkId;
  ownerAddress: string;
  privateKeyHex: string;
}): Promise<BroadcastResult> {
  const { networkId, ownerAddress, privateKeyHex } = params;
  const { rpcUrl } = TRON_NETWORKS[networkId];
  const unsignedTx = await fetchJson<
    UnsignedTronTransaction & { Error?: string }
  >(`${rpcUrl}/wallet/withdrawexpireunfreeze`, {
    method: 'POST',
    body: JSON.stringify({
      owner_address: ownerAddress,
      visible: true,
    }),
  });

  if (unsignedTx.Error || !unsignedTx.txID) {
    throw new Error(unsignedTx.Error || 'No expired unstakes available to withdraw');
  }
  return signAndBroadcast(rpcUrl, unsignedTx, privateKeyHex);
}

export function estimateFeeSummary(
  resources: AccountResources,
  isTrc20: boolean
): {
  bandwidthNeeded: number;
  energyNeeded: number;
  estimatedBurnTrx: number;
  note: string;
} {
  const freeLeft = Math.max(0, resources.freeNetLimit - resources.freeNetUsed);
  const stakedNetLeft = Math.max(0, resources.netLimit - resources.netUsed);
  const availableBandwidth = freeLeft + stakedNetLeft;

  if (!isTrc20) {
    const bandwidthNeeded = 268;
    const burn = availableBandwidth >= bandwidthNeeded ? 0 : 0.27;
    return {
      bandwidthNeeded,
      energyNeeded: 0,
      estimatedBurnTrx: burn,
      note:
        burn === 0
          ? 'Covered by free daily Bandwidth (0 TRX fee)'
          : 'Insufficient Bandwidth (~0.27 TRX burn; +1 TRX if recipient account is inactive)',
    };
  }

  const bandwidthNeeded = 345;
  const energyNeeded = 65_000;
  const availableEnergy = Math.max(0, resources.energyLimit - resources.energyUsed);
  const bwBurn = availableBandwidth >= bandwidthNeeded ? 0 : 0.35;
  const energyShortfall = Math.max(0, energyNeeded - availableEnergy);
  const energyBurn = energyShortfall > 0 ? Number(((energyShortfall * 420) / 1_000_000).toFixed(2)) : 0;

  return {
    bandwidthNeeded,
    energyNeeded,
    estimatedBurnTrx: Number((bwBurn + energyBurn).toFixed(2)),
    note:
      energyShortfall === 0
        ? 'Covered by staked Energy & Bandwidth'
        : `TRC-20 transfer uses Energy (~${energyBurn} TRX burn if unstaked)`,
  };
}

// Keep unused selector constants referenced for unit tests / ABI completeness
export const ABI_SELECTORS = {
  SELECTOR_TRANSFER,
  SELECTOR_BALANCE_OF,
  SELECTOR_NAME,
  SELECTOR_SYMBOL,
  SELECTOR_DECIMALS,
};
