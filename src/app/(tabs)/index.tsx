import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TokenIcon } from '../../components/TokenIcon';
import { findTokenInCatalog, TRON_NETWORKS } from '../../constants/networks';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { useWallet } from '../../context/WalletContext';
import { isValidTronAddress, shortenAddress } from '../../services/tron/crypto';

export default function DashboardScreen() {
  const {
    activeAccount,
    networkId,
    security,
    allNetworkTokens,
    isTokenEnabled,
    toggleTokenEnabled,
    balances,
    totalUsd,
    activatedOnChain,
    resources,
    collectibles,
    isRefreshing,
    lastError,
    refreshWalletData,
    updateSecurity,
    addCustomToken,
  } = useWallet();

  const [copiedAddr, setCopiedAddr] = useState(false);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [addTokenVisible, setAddTokenVisible] = useState(false);
  const [sendPickerVisible, setSendPickerVisible] = useState(false);
  const [sendSearch, setSendSearch] = useState('');
  const [showAllVisible, setShowAllVisible] = useState(false);
  const [activeTab, setActiveTab] = useState<'tokens' | 'defi' | 'collectibles'>('tokens');
  const [tokenSearch, setTokenSearch] = useState('');
  const [searchAdding, setSearchAdding] = useState(false);
  const [searchAddError, setSearchAddError] = useState<string | null>(null);

  const handleManualRefresh = async () => {
    setManualRefreshing(true);
    try {
      await refreshWalletData();
    } finally {
      setManualRefreshing(false);
    }
  };
  const [contractInput, setContractInput] = useState('');
  const [addingToken, setAddingToken] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);

  const trxPrice = balances.find((b) => b.isNative)?.usdPrice ?? 0;
  const stakedUsd = resources.totalStakedTrx * trxPrice;
  const unbondingTotalTrx = resources.pendingUnstakeTrx + resources.withdrawableUnstakeTrx;
  const defiTokenSymbols = new Set(['JST', 'SUN', 'USDD']);
  const defiTokens = balances.filter((b) => defiTokenSymbols.has(b.symbol.toUpperCase()));
  const totalDefiUsd =
    stakedUsd +
    unbondingTotalTrx * trxPrice +
    defiTokens.reduce((sum, t) => sum + t.usdValue, 0);

  const network = TRON_NETWORKS[networkId];

  const balanceByContract = useMemo(
    () => new Map(balances.map((b) => [b.contractAddress, b])),
    [balances]
  );

  const trimmedSearch = tokenSearch.trim();
  const filteredCatalog = useMemo(() => {
    if (!trimmedSearch) return allNetworkTokens;
    const q = trimmedSearch.toLowerCase();
    return allNetworkTokens.filter(
      (t) =>
        t.symbol.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        t.contractAddress.toLowerCase().includes(q)
    );
  }, [allNetworkTokens, trimmedSearch]);

  const canLookupSearchContract =
    isValidTronAddress(trimmedSearch) &&
    !allNetworkTokens.some((t) => t.contractAddress === trimmedSearch);

  const handleAddFromSearch = async () => {
    if (!canLookupSearchContract || searchAdding) return;
    setSearchAddError(null);
    setSearchAdding(true);
    try {
      await addCustomToken(trimmedSearch);
      await refreshWalletData();
      setTokenSearch('');
    } catch (err) {
      setSearchAddError(err instanceof Error ? err.message : 'Smart contract lookup failed');
    } finally {
      setSearchAdding(false);
    }
  };

  const handleCopyAddress = async () => {
    if (!activeAccount) return;
    await Clipboard.setStringAsync(activeAccount.address);
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 1800);
  };

  const trimmedContractInput = contractInput.trim();
  const matchedCatalogToken = useMemo(
    () => (trimmedContractInput ? findTokenInCatalog(trimmedContractInput, networkId) : undefined),
    [trimmedContractInput, networkId]
  );

  const handleAddToken = async () => {
    setTokenError(null);
    setAddingToken(true);
    try {
      await addCustomToken(contractInput.trim());
      setContractInput('');
      setAddTokenVisible(false);
      await refreshWalletData();
    } catch (err) {
      setTokenError(err instanceof Error ? err.message : 'Unable to add TRC-20 token');
    } finally {
      setAddingToken(false);
    }
  };

  const totalBwLimit = resources.freeNetLimit + resources.netLimit;
  const totalBwAvail = Math.max(
    0,
    resources.freeNetLimit - resources.freeNetUsed + (resources.netLimit - resources.netUsed)
  );
  const bwPct = totalBwLimit > 0 ? Math.min(100, (totalBwAvail / totalBwLimit) * 100) : 0;

  const energyAvail = Math.max(0, resources.energyLimit - resources.energyUsed);
  const energyPct =
    resources.energyLimit > 0 ? Math.min(100, (energyAvail / resources.energyLimit) * 100) : 0;

  const hidden = security.hideBalances;
  const showZero = Boolean(security.showZeroBalances);
  const displayedBalances = showZero
    ? balances
    : balances.filter((t) => {
        try {
          return BigInt(t.balanceRaw || '0') > 0n;
        } catch {
          return t.balanceNumber > 0;
        }
      });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={manualRefreshing}
            onRefresh={handleManualRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        {/* Top Bar */}
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.push('/wallet-manager')}
            style={styles.accountSelector}
          >
            <View style={styles.accountDot} />
            <Text style={styles.accountName} numberOfLines={1}>
              {activeAccount?.name || 'Wallet'}
            </Text>
            <Ionicons name="chevron-down" size={16} color={COLORS.textSecondary} />
          </Pressable>

          <View style={styles.topActions}>
            <Pressable
              onPress={() => router.push('/(tabs)/settings')}
              style={[styles.networkPill, { borderColor: network.badgeColor }]}
            >
              <View style={[styles.netDot, { backgroundColor: network.badgeColor }]} />
              <Text style={styles.netText}>{network.shortName}</Text>
            </Pressable>

            <Pressable
              onPress={() => updateSecurity({ hideBalances: !hidden })}
              style={styles.iconBtn}
            >
              <Ionicons
                name={hidden ? 'eye-off-outline' : 'eye-outline'}
                size={19}
                color={COLORS.textSecondary}
              />
            </Pressable>
          </View>
        </View>

        {/* Portfolio Hero Card */}
        <LinearGradient
          colors={['#250E18', '#151A28', '#111622']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          <View style={styles.heroHeaderRow}>
            <Text style={styles.heroLabel}>Total Portfolio Value</Text>
            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor: activatedOnChain ? COLORS.successSoft : COLORS.warningSoft,
                },
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  { color: activatedOnChain ? COLORS.success : COLORS.warning },
                ]}
              >
                {activatedOnChain ? 'On-Chain Active' : 'Unactivated'}
              </Text>
            </View>
          </View>

          <Text style={styles.heroBalance}>
            {hidden ? '••••••••' : `$${totalUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          </Text>

          <Pressable onPress={handleCopyAddress} style={styles.addressPill}>
            <Text style={styles.addressText}>
              {activeAccount ? shortenAddress(activeAccount.address, 8, 6) : ''}
            </Text>
            <Ionicons
              name={copiedAddr ? 'checkmark-circle' : 'copy-outline'}
              size={15}
              color={copiedAddr ? COLORS.success : COLORS.textSecondary}
            />
            {copiedAddr ? <Text style={styles.copiedBadge}>Copied</Text> : null}
          </Pressable>

          {/* Quick Actions */}
          <View style={styles.actionsRow}>
            <Pressable
              onPress={() => {
                setSendSearch('');
                setSendPickerVisible(true);
              }}
              style={({ pressed }) => [styles.actionItem, pressed && { opacity: 0.75 }]}
            >
              <View style={[styles.actionCircle, { backgroundColor: COLORS.primary }]}>
                <Ionicons name="arrow-up" size={21} color={COLORS.white} />
              </View>
              <Text style={styles.actionLabel}>Send</Text>
            </Pressable>

            <Pressable
              onPress={() => router.push('/receive')}
              style={({ pressed }) => [styles.actionItem, pressed && { opacity: 0.75 }]}
            >
              <View style={[styles.actionCircle, { backgroundColor: COLORS.cardHighlight }]}>
                <Ionicons name="arrow-down" size={21} color={COLORS.text} />
              </View>
              <Text style={styles.actionLabel}>Receive</Text>
            </Pressable>

            <Pressable
              onPress={() => router.push('/(tabs)/resources')}
              style={({ pressed }) => [styles.actionItem, pressed && { opacity: 0.75 }]}
            >
              <View style={[styles.actionCircle, { backgroundColor: COLORS.cardHighlight }]}>
                <Ionicons name="flash" size={20} color={COLORS.warning} />
              </View>
              <Text style={styles.actionLabel}>Stake</Text>
            </Pressable>

            <Pressable
              onPress={() => router.push('/address-book')}
              style={({ pressed }) => [styles.actionItem, pressed && { opacity: 0.75 }]}
            >
              <View style={[styles.actionCircle, { backgroundColor: COLORS.cardHighlight }]}>
                <Ionicons name="people-outline" size={20} color={COLORS.accent} />
              </View>
              <Text style={styles.actionLabel}>Contacts</Text>
            </Pressable>
          </View>
        </LinearGradient>

        {/* TRON Resource Summary Strip */}
        <Pressable
          onPress={() => router.push('/(tabs)/resources')}
          style={styles.resourceStrip}
        >
          <View style={styles.resourceCol}>
            <View style={styles.resLabelRow}>
              <Text style={styles.resLabel}>Bandwidth</Text>
              <Text style={styles.resValue}>
                {totalBwAvail.toLocaleString()} / {totalBwLimit.toLocaleString()}
              </Text>
            </View>
            <View style={styles.barBg}>
              <View style={[styles.barFill, { width: `${bwPct}%`, backgroundColor: COLORS.accent }]} />
            </View>
          </View>

          <View style={styles.resourceDivider} />

          <View style={styles.resourceCol}>
            <View style={styles.resLabelRow}>
              <Text style={styles.resLabel}>Energy</Text>
              <Text style={styles.resValue}>
                {energyAvail.toLocaleString()} / {resources.energyLimit.toLocaleString()}
              </Text>
            </View>
            <View style={styles.barBg}>
              <View
                style={[styles.barFill, { width: `${energyPct}%`, backgroundColor: COLORS.warning }]}
              />
            </View>
          </View>
        </Pressable>

        {lastError ? (
          <View style={styles.errorBanner}>
            <Ionicons name="cloud-offline-outline" size={18} color={COLORS.warning} />
            <Text style={styles.errorBannerText}>{lastError}</Text>
          </View>
        ) : null}

        {!activatedOnChain && !lastError ? (
          <View style={styles.activationTip}>
            <Ionicons name="information-circle-outline" size={18} color={COLORS.accent} />
            <Text style={styles.activationTipText}>
              New TRON addresses activate on-chain upon receiving at least 0.1 TRX.
            </Text>
          </View>
        ) : null}

        {/* Tokens / DeFi / Collectibles Section */}
        <View style={styles.sectionHeader}>
          <View style={styles.tabSwitch}>
            <Pressable
              onPress={() => setActiveTab('tokens')}
              style={[styles.tabPill, activeTab === 'tokens' && styles.tabPillActive]}
            >
              <Text style={[styles.tabPillText, activeTab === 'tokens' && styles.tabPillTextActive]}>
                Tokens
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setActiveTab('defi')}
              style={[styles.tabPill, activeTab === 'defi' && styles.tabPillActive]}
            >
              <Text style={[styles.tabPillText, activeTab === 'defi' && styles.tabPillTextActive]}>
                DeFi
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setActiveTab('collectibles')}
              style={[styles.tabPill, activeTab === 'collectibles' && styles.tabPillActive]}
            >
              <Text
                style={[
                  styles.tabPillText,
                  activeTab === 'collectibles' && styles.tabPillTextActive,
                ]}
              >
                Collectibles
              </Text>
            </Pressable>
          </View>

          {activeTab === 'defi' ? (
            <Text style={styles.defiTotalBadge}>
              {hidden ? '••••' : `$${totalDefiUsd.toFixed(2)}`}
            </Text>
          ) : activeTab === 'collectibles' ? (
            <Text style={styles.defiTotalBadge}>{collectibles.length}</Text>
          ) : null}
        </View>

        {activeTab === 'tokens' ? (
          <View style={styles.tokensToolbar}>
            <View style={styles.zeroSwitchWrap}>
              <Text style={[styles.zeroToggleText, showZero && { color: COLORS.accent }]}>
                0 Bal
              </Text>
              <Switch
                value={showZero}
                onValueChange={(v) => updateSecurity({ showZeroBalances: v })}
                trackColor={{ false: COLORS.border, true: COLORS.accent }}
                thumbColor={COLORS.white}
                style={styles.zeroSwitch}
              />
            </View>
            <Pressable
              onPress={() => {
                setTokenSearch('');
                setSearchAddError(null);
                setShowAllVisible(true);
              }}
              style={styles.showAllBtn}
            >
              <Text style={styles.showAllText}>Show All</Text>
            </Pressable>
          </View>
        ) : null}

        {activeTab === 'collectibles' ? (
          <View style={styles.assetsList}>
            {collectibles.length === 0 ? (
              <View style={styles.loadingCard}>
                <Ionicons name="images-outline" size={32} color={COLORS.textMuted} />
                <Text style={styles.loadingText}>
                  No TRC-721 or TRC-1155 collectibles found on {network.shortName}.
                </Text>
                <Pressable onPress={() => router.push('/receive')} style={styles.receiveNftBtn}>
                  <Text style={styles.receiveNftText}>Receive NFT</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.nftGrid}>
                {collectibles.map((nft) => (
                  <Pressable
                    key={nft.id}
                    onPress={() =>
                      Linking.openURL(`${network.explorerUrl}/#/token721/${nft.contractAddress}`)
                    }
                    style={styles.nftCard}
                  >
                    {nft.imageUrl ? (
                      <Image source={{ uri: nft.imageUrl }} style={styles.nftImage} />
                    ) : (
                      <View style={styles.nftPlaceholder}>
                        <Ionicons name="diamond-outline" size={28} color={COLORS.primary} />
                      </View>
                    )}
                    <Text style={styles.nftName} numberOfLines={1}>
                      {nft.collectionName}
                    </Text>
                    <View style={styles.nftMetaRow}>
                      <Text style={styles.nftStandard}>{nft.standard}</Text>
                      <Text style={styles.nftCount}>Qty: {nft.balance}</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        ) : activeTab === 'defi' ? (
          <View style={styles.assetsList}>
            {/* Native TRON Stake 2.0 Position */}
            <Pressable
              onPress={() => router.push('/(tabs)/resources')}
              style={({ pressed }) => [styles.defiCard, pressed && { opacity: 0.85 }]}
            >
              <View style={styles.defiHeader}>
                <View style={[styles.defiIconBox, { backgroundColor: COLORS.primarySoft }]}>
                  <Ionicons name="flash" size={20} color={COLORS.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.defiTitle}>TRON Stake 2.0</Text>
                  <Text style={styles.defiSub}>Native Energy, Bandwidth & TRON Power</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.assetBalance}>
                    {hidden ? '••••' : `${resources.totalStakedTrx.toLocaleString()} TRX`}
                  </Text>
                  <Text style={styles.assetUsd}>
                    {hidden ? '•••' : `$${stakedUsd.toFixed(2)}`}
                  </Text>
                </View>
              </View>

              <View style={styles.defiBreakdown}>
                <Text style={styles.defiStat}>
                  Energy: {resources.stakedEnergyTrx.toLocaleString()} TRX
                </Text>
                <Text style={styles.defiStat}>
                  Bandwidth: {resources.stakedBandwidthTrx.toLocaleString()} TRX
                </Text>
                {unbondingTotalTrx > 0 ? (
                  <Text style={[styles.defiStat, { color: COLORS.warning }]}>
                    Unbonding: {unbondingTotalTrx.toLocaleString()} TRX
                  </Text>
                ) : null}
              </View>
            </Pressable>

            {/* Held DeFi Protocol Tokens */}
            {defiTokens.map((token) => (
              <Pressable
                key={token.contractAddress}
                onPress={() =>
                  router.push({
                    pathname: '/send',
                    params: { contractAddress: token.contractAddress },
                  })
                }
                style={({ pressed }) => [styles.assetRow, pressed && { opacity: 0.85 }]}
              >
                <TokenIcon
                  symbol={token.symbol}
                  color={token.color}
                  size={40}
                  logoURI={token.logoURI}
                  contractAddress={token.contractAddress}
                />
                <View style={styles.assetMeta}>
                  <Text style={styles.assetSymbol}>{token.symbol}</Text>
                  <Text style={styles.assetName}>{token.name} · TRON DeFi</Text>
                </View>
                <View style={styles.assetAmounts}>
                  <Text style={styles.assetBalance}>
                    {hidden ? '••••' : token.balanceFormatted}
                  </Text>
                  <Text style={styles.assetUsd}>
                    {hidden ? '•••' : `$${token.usdValue.toFixed(2)}`}
                  </Text>
                </View>
              </Pressable>
            ))}

            {/* Explore TRON DeFi Protocols */}
            <View style={styles.defiProtocolsRow}>
              <Pressable
                onPress={() => Linking.openURL('https://app.justlend.org')}
                style={({ pressed }) => [styles.protocolCard, pressed && { opacity: 0.8 }]}
              >
                <Ionicons name="trending-up-outline" size={20} color={COLORS.success} />
                <Text style={styles.protocolName}>JustLend DAO</Text>
                <Text style={styles.protocolDesc}>Lend, Borrow & sTRX</Text>
              </Pressable>

              <Pressable
                onPress={() => Linking.openURL('https://sun.io')}
                style={({ pressed }) => [styles.protocolCard, pressed && { opacity: 0.8 }]}
              >
                <Ionicons name="swap-horizontal-outline" size={20} color={COLORS.warning} />
                <Text style={styles.protocolName}>SUN.io</Text>
                <Text style={styles.protocolDesc}>TRC-20 Swap & Pools</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.assetsList}>
          {balances.length === 0 && isRefreshing ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator color={COLORS.primary} />
              <Text style={styles.loadingText}>Fetching TRON balances...</Text>
            </View>
          ) : displayedBalances.length === 0 ? (
            <View style={styles.loadingCard}>
              <Ionicons name="wallet-outline" size={28} color={COLORS.textMuted} />
              <Text style={styles.loadingText}>
                No tokens with balance greater than 0. Tap Receive or enable 0 Bal above.
              </Text>
            </View>
          ) : (
            displayedBalances.map((token) => (
              <Pressable
                key={token.contractAddress}
                onPress={() =>
                  router.push({
                    pathname: '/token-detail',
                    params: { contractAddress: token.contractAddress },
                  })
                }
                style={({ pressed }) => [styles.assetRow, pressed && { opacity: 0.8 }]}
              >
                <TokenIcon
                  symbol={token.symbol}
                  color={token.color}
                  size={42}
                  logoURI={token.logoURI}
                  contractAddress={token.contractAddress}
                />

                <View style={styles.assetMeta}>
                  <View style={styles.assetTitleRow}>
                    <Text style={styles.assetSymbol}>{token.symbol}</Text>
                    <Text style={styles.assetStandard}>
                      {token.isNative ? 'Native' : 'TRC-20'}
                    </Text>
                  </View>
                  <Text style={styles.assetName} numberOfLines={1}>
                    {token.name}
                    {token.usdPrice > 0 ? ` · $${token.usdPrice.toFixed(token.usdPrice < 1 ? 3 : 2)}` : ''}
                  </Text>
                </View>

                <View style={styles.assetAmounts}>
                  <Text style={styles.assetBalance}>
                    {hidden ? '••••' : token.balanceFormatted}
                  </Text>
                  <Text style={styles.assetUsd}>
                    {hidden
                      ? '•••'
                      : token.usdValue > 0
                      ? `$${token.usdValue.toFixed(2)}`
                      : '$0.00'}
                  </Text>
                </View>
              </Pressable>
            ))
          )}
          </View>
        )}
      </ScrollView>

      {/* Add Custom TRC-20 Modal */}
      <Modal
        visible={addTokenVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAddTokenVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Custom TRC-20 Token</Text>
              <Pressable onPress={() => setAddTokenVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.textSecondary} />
              </Pressable>
            </View>
            <Text style={styles.modalDesc}>
              Paste a verified TRON TRC-20 contract address ({network.shortName}) to query symbol & decimals on-chain.
            </Text>
            <TextInput
              value={contractInput}
              onChangeText={(txt) => {
                setContractInput(txt);
                setTokenError(null);
              }}
              placeholder="Contract address (T...)"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.modalInput}
            />
            {matchedCatalogToken ? (
              <View style={styles.catalogPreviewRow}>
                <TokenIcon
                  symbol={matchedCatalogToken.symbol}
                  color={matchedCatalogToken.color}
                  size={34}
                  logoURI={matchedCatalogToken.logoURI}
                  contractAddress={matchedCatalogToken.contractAddress}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.catalogPreviewSym}>{matchedCatalogToken.symbol}</Text>
                  <Text style={styles.catalogPreviewName}>
                    {matchedCatalogToken.name} · {matchedCatalogToken.decimals} decimals (Listed in app)
                  </Text>
                </View>
              </View>
            ) : null}
            {tokenError ? <Text style={styles.modalError}>{tokenError}</Text> : null}
            <Pressable
              disabled={!contractInput.trim() || addingToken}
              onPress={handleAddToken}
              style={[
                styles.modalBtn,
                (!contractInput.trim() || addingToken) && { opacity: 0.45 },
              ]}
            >
              {addingToken ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.modalBtnText}>
                  {matchedCatalogToken ? `Enable ${matchedCatalogToken.symbol}` : 'Lookup & Add Token'}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Show All Tokens & Search Modal */}
      <Modal
        visible={showAllVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowAllVisible(false)}
      >
        <SafeAreaView style={styles.allModalSafe}>
          <View style={styles.allModalHeader}>
            <Text style={styles.allModalTitle}>All Tokens ({network.shortName})</Text>
            <View style={styles.allModalHeaderActions}>
              <Pressable
                onPress={() => {
                  setContractInput('');
                  setTokenError(null);
                  setShowAllVisible(false);
                  setAddTokenVisible(true);
                }}
                style={styles.addCustomHeaderBtn}
              >
                <Ionicons name="add" size={16} color={COLORS.primary} />
                <Text style={styles.addCustomHeaderText}>Add Custom Token</Text>
              </Pressable>
              <Pressable onPress={() => setShowAllVisible(false)} style={styles.closeIconBtn}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </Pressable>
            </View>
          </View>

          <View style={styles.searchBar}>
            <Ionicons name="search" size={18} color={COLORS.textMuted} />
            <TextInput
              value={tokenSearch}
              onChangeText={(txt) => {
                setTokenSearch(txt);
                setSearchAddError(null);
              }}
              placeholder="Search name, symbol, or T... contract"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.searchInput}
            />
            {tokenSearch.length > 0 ? (
              <Pressable onPress={() => setTokenSearch('')}>
                <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
              </Pressable>
            ) : null}
          </View>

          {canLookupSearchContract ? (
            <Pressable
              onPress={handleAddFromSearch}
              disabled={searchAdding}
              style={styles.contractAddBanner}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.contractAddTitle}>Smart Contract Detected</Text>
                <Text style={styles.contractAddSub} numberOfLines={1}>
                  Lookup & enable {shortenAddress(trimmedSearch, 8, 6)} on-chain
                </Text>
              </View>
              {searchAdding ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <View style={styles.contractAddPill}>
                  <Text style={styles.contractAddPillText}>Add Token</Text>
                </View>
              )}
            </Pressable>
          ) : null}
          {searchAddError ? <Text style={styles.searchErrorText}>{searchAddError}</Text> : null}

          <FlatList
            data={filteredCatalog}
            keyExtractor={(item) => item.contractAddress}
            initialNumToRender={15}
            maxToRenderPerBatch={15}
            windowSize={5}
            contentContainerStyle={styles.allListContent}
            ListEmptyComponent={
              <View style={styles.emptySearchBox}>
                <Ionicons name="search-outline" size={34} color={COLORS.textMuted} />
                <Text style={styles.emptySearchText}>
                  No matching token found. Add any TRC-20 token using its smart contract address.
                </Text>
                <Pressable
                  onPress={() => {
                    if (canLookupSearchContract) {
                      handleAddFromSearch();
                    } else {
                      setContractInput(trimmedSearch.startsWith('T') ? trimmedSearch : '');
                      setTokenError(null);
                      setShowAllVisible(false);
                      setAddTokenVisible(true);
                    }
                  }}
                  disabled={searchAdding}
                  style={styles.emptyAddTokenBtn}
                >
                  {searchAdding ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <>
                      <Ionicons name="add-circle-outline" size={18} color={COLORS.white} />
                      <Text style={styles.emptyAddTokenText}>Add Custom Token</Text>
                    </>
                  )}
                </Pressable>
              </View>
            }
            renderItem={({ item }) => {
              const enabled = isTokenEnabled(item.contractAddress);
              const bal = balanceByContract.get(item.contractAddress);
              return (
                <View style={styles.allTokenRow}>
                  <TokenIcon
                    symbol={item.symbol}
                    color={item.color}
                    size={38}
                    logoURI={item.logoURI}
                    contractAddress={item.contractAddress}
                  />
                  <View style={styles.allTokenMeta}>
                    <Text style={styles.allTokenSym}>{item.symbol}</Text>
                    <Text style={styles.allTokenName} numberOfLines={1}>
                      {item.name}
                      {item.contractAddress !== 'TRX'
                        ? ` · ${shortenAddress(item.contractAddress, 6, 4)}`
                        : ''}
                    </Text>
                  </View>
                  {bal && bal.balanceNumber > 0 ? (
                    <Text style={styles.allTokenBal}>{bal.balanceFormatted}</Text>
                  ) : null}
                  <Switch
                    value={enabled}
                    onValueChange={(val) => toggleTokenEnabled(item.contractAddress, val)}
                    trackColor={{ false: COLORS.border, true: COLORS.primary }}
                    thumbColor={COLORS.white}
                    disabled={item.isNative}
                  />
                </View>
              );
            }}
          />
        </SafeAreaView>
      </Modal>

      {/* Select Coin to Send Modal */}
      <Modal
        visible={sendPickerVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSendPickerVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.sendModalBackdrop}
        >
          <View style={styles.sendModalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Coin to Send</Text>
              <Pressable onPress={() => setSendPickerVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.textSecondary} />
              </Pressable>
            </View>

            <View style={styles.sendSearchBar}>
              <Ionicons name="search" size={17} color={COLORS.textMuted} />
              <TextInput
                value={sendSearch}
                onChangeText={setSendSearch}
                placeholder="Search symbol, name, or contract..."
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.searchInput}
              />
              {sendSearch.length > 0 ? (
                <Pressable onPress={() => setSendSearch('')}>
                  <Ionicons name="close-circle" size={17} color={COLORS.textMuted} />
                </Pressable>
              ) : null}
            </View>

            {(() => {
              const nonZero = balances.filter((t) => {
                try {
                  return BigInt(t.balanceRaw || '0') > 0n;
                } catch {
                  return t.balanceNumber > 0;
                }
              });
              const baseList = nonZero.length > 0 ? nonZero : balances;
              const q = sendSearch.trim().toLowerCase();
              const list = q
                ? baseList.filter(
                    (t) =>
                      t.symbol.toLowerCase().includes(q) ||
                      t.name.toLowerCase().includes(q) ||
                      t.contractAddress.toLowerCase().includes(q)
                  )
                : baseList;
              if (list.length === 0) {
                return (
                  <Text style={styles.emptySearchText}>
                    {q
                      ? 'No matching coin found.'
                      : 'No tokens available yet. Pull to refresh or deposit TRX.'}
                  </Text>
                );
              }
              return (
                <FlatList
                  data={list}
                  keyExtractor={(item) => item.contractAddress}
                  keyboardShouldPersistTaps="handled"
                  style={{ maxHeight: 360 }}
                  contentContainerStyle={{ gap: SPACING.sm, paddingTop: SPACING.xs }}
                  renderItem={({ item }) => (
                    <Pressable
                      onPress={() => {
                        setSendPickerVisible(false);
                        router.push({
                          pathname: '/send',
                          params: {
                            contractAddress: item.contractAddress,
                            lockToken: '1',
                          },
                        });
                      }}
                      style={({ pressed }) => [styles.assetRow, pressed && { opacity: 0.8 }]}
                    >
                      <TokenIcon
                        symbol={item.symbol}
                        color={item.color}
                        size={38}
                        logoURI={item.logoURI}
                        contractAddress={item.contractAddress}
                      />
                      <View style={styles.assetMeta}>
                        <Text style={styles.assetSymbol}>{item.symbol}</Text>
                        <Text style={styles.assetName} numberOfLines={1}>
                          {item.name}
                        </Text>
                      </View>
                      <View style={styles.assetAmounts}>
                        <Text style={styles.assetBalance}>
                          {hidden ? '••••' : item.balanceFormatted}
                        </Text>
                        <Text style={styles.assetUsd}>
                          {hidden ? '•••' : `$${item.usdValue.toFixed(2)}`}
                        </Text>
                      </View>
                    </Pressable>
                  )}
                />
              );
            })()}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scroll: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: SPACING.xxl,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  accountSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 7,
    maxWidth: '48%',
  },
  accountDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
  },
  accountName: {
    color: COLORS.text,
    fontSize: 13.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  networkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  netDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  netText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLabel: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  heroBalance: {
    color: COLORS.text,
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  addressPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  addressText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontFamily: 'monospace',
  },
  copiedBadge: {
    color: COLORS.success,
    fontSize: 11,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: SPACING.sm,
  },
  actionItem: {
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  actionCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    color: COLORS.text,
    fontSize: 12.5,
    fontWeight: '600',
  },
  resourceStrip: {
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: SPACING.md,
    alignItems: 'center',
  },
  resourceCol: {
    flex: 1,
    gap: 6,
  },
  resourceDivider: {
    width: 1,
    height: 30,
    backgroundColor: COLORS.border,
  },
  resLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  resLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  resValue: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '700',
  },
  barBg: {
    height: 5,
    borderRadius: 3,
    backgroundColor: COLORS.bgElevated,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 3,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.warningSoft,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  errorBannerText: {
    flex: 1,
    color: '#FDE68A',
    fontSize: 12.5,
  },
  activationTip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.accentSoft,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  activationTipText: {
    flex: 1,
    color: '#BAE6FD',
    fontSize: 12.5,
    lineHeight: 18,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.xs,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
  },
  tabSwitch: {
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 3,
    gap: 2,
  },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  tabPillActive: {
    backgroundColor: COLORS.cardHighlight,
  },
  tabPillText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  tabPillTextActive: {
    color: COLORS.text,
  },
  defiTotalBadge: {
    color: COLORS.accent,
    fontSize: 14,
    fontWeight: '700',
  },
  defiCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  defiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  defiIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  defiTitle: {
    color: COLORS.text,
    fontSize: 15.5,
    fontWeight: '700',
  },
  defiSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 1,
  },
  defiBreakdown: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
    paddingTop: SPACING.xs,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  defiStat: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  defiProtocolsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  protocolCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 4,
  },
  protocolName: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  protocolDesc: {
    color: COLORS.textMuted,
    fontSize: 12,
  },
  tokensToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  receiveNftBtn: {
    marginTop: 4,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  receiveNftText: {
    color: COLORS.primary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  nftGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    justifyContent: 'space-between',
  },
  nftCard: {
    width: '48.5%',
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.sm,
    gap: 6,
  },
  nftImage: {
    width: '100%',
    height: 120,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgElevated,
  },
  nftPlaceholder: {
    width: '100%',
    height: 120,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nftName: {
    color: COLORS.text,
    fontSize: 13.5,
    fontWeight: '700',
  },
  nftMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  nftStandard: {
    color: COLORS.accent,
    fontSize: 11,
    fontWeight: '700',
  },
  nftCount: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  sectionActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  zeroSwitchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 8,
    paddingRight: 2,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  zeroSwitch: {
    transform: [{ scaleX: 0.78 }, { scaleY: 0.78 }],
  },
  zeroToggleText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  addTokenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primarySoft,
  },
  addTokenText: {
    color: COLORS.primary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  assetsList: {
    gap: SPACING.sm,
  },
  loadingCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  loadingText: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  assetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: SPACING.md,
  },
  assetMeta: {
    flex: 1,
    gap: 2,
  },
  assetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  assetSymbol: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  assetStandard: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    fontWeight: '700',
    backgroundColor: COLORS.bgElevated,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  assetName: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
  },
  assetAmounts: {
    alignItems: 'flex-end',
    gap: 2,
  },
  assetBalance: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  assetUsd: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  modalCard: {
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '700',
  },
  modalDesc: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  modalInput: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: 13,
    color: COLORS.text,
    fontSize: 14,
    fontFamily: 'monospace',
  },
  catalogPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.successSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
    padding: SPACING.md,
  },
  catalogPreviewSym: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  catalogPreviewName: { color: COLORS.textSecondary, fontSize: 12 },
  modalError: {
    color: COLORS.danger,
    fontSize: 13,
  },
  modalBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  modalBtnText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
  showAllBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  showAllText: {
    color: COLORS.accent,
    fontSize: 12,
    fontWeight: '700',
  },
  allModalSafe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  allModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  allModalTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
  },
  allModalHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addCustomHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  addCustomHeaderText: {
    color: COLORS.primary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  closeIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    margin: SPACING.lg,
    marginBottom: SPACING.sm,
    paddingHorizontal: SPACING.md,
    gap: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 14,
  },
  contractAddBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.sm,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  contractAddTitle: { color: COLORS.text, fontSize: 13.5, fontWeight: '700' },
  contractAddSub: { color: COLORS.textSecondary, fontSize: 12, fontFamily: 'monospace' },
  contractAddPill: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
  },
  contractAddPillText: { color: COLORS.white, fontSize: 12.5, fontWeight: '700' },
  searchErrorText: {
    color: COLORS.danger,
    fontSize: 12.5,
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.sm,
  },
  allListContent: {
    padding: SPACING.lg,
    paddingTop: SPACING.xs,
    gap: SPACING.sm,
  },
  emptySearchBox: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: SPACING.md,
  },
  emptyAddTokenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
  },
  emptyAddTokenText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  emptySearchText: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 20,
  },
  allTokenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: SPACING.md,
  },
  allTokenMeta: { flex: 1, gap: 2 },
  allTokenSym: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  allTokenName: { color: COLORS.textSecondary, fontSize: 12 },
  allTokenBal: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  sendModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
  },
  sendSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    gap: SPACING.sm,
  },
  sendModalSheet: {
    backgroundColor: COLORS.bgElevated,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderTopWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.xl,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
});
