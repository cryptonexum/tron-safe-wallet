import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '../components/ScreenHeader';
import { TokenIcon } from '../components/TokenIcon';
import { findTokenInCatalog, TRON_NETWORKS } from '../constants/networks';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { useWallet } from '../context/WalletContext';
import { shortenAddress } from '../services/tron/crypto';

export default function TokenDetailScreen() {
  const { contractAddress } = useLocalSearchParams<{ contractAddress?: string }>();
  const { balances, allNetworkTokens, transactions, networkId, security } = useWallet();
  const [copiedContract, setCopiedContract] = useState(false);

  const network = TRON_NETWORKS[networkId];
  const hidden = security.hideBalances;

  const token = useMemo(() => {
    const addr = contractAddress || 'TRX';
    const fromBalances = balances.find((b) => b.contractAddress === addr);
    if (fromBalances) return fromBalances;

    const fromCatalog =
      allNetworkTokens.find((t) => t.contractAddress === addr) ??
      findTokenInCatalog(addr, networkId);
    if (fromCatalog) {
      return {
        ...fromCatalog,
        balanceRaw: '0',
        balanceFormatted: '0',
        balanceNumber: 0,
        usdPrice: 0,
        usdValue: 0,
      };
    }
    return balances[0];
  }, [contractAddress, balances, allNetworkTokens, networkId]);

  const tokenTxs = useMemo(() => {
    if (!token) return [];
    return transactions
      .filter((tx) => {
        if (token.isNative || token.contractAddress === 'TRX') {
          return tx.type === 'TRX' || tx.type === 'STAKE';
        }
        return (
          tx.contractAddress === token.contractAddress ||
          tx.symbol.toUpperCase() === token.symbol.toUpperCase()
        );
      })
      .slice(0, 15);
  }, [transactions, token]);

  if (!token) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScreenHeader title="Token Details" />
        <View style={styles.center}>
          <Text style={styles.emptyText}>Token not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const isNative = Boolean(token.isNative || token.contractAddress === 'TRX');

  const handleCopyContract = async () => {
    if (isNative) return;
    await Clipboard.setStringAsync(token.contractAddress);
    setCopiedContract(true);
    setTimeout(() => setCopiedContract(false), 1800);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScreenHeader title={token.symbol} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Hero Card */}
        <View style={styles.heroCard}>
          <TokenIcon
            symbol={token.symbol}
            color={token.color}
            size={60}
            logoURI={token.logoURI}
            contractAddress={token.contractAddress}
          />
          <Text style={styles.tokenName}>
            {token.name} ({token.symbol})
          </Text>
          <View style={styles.badgesRow}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{isNative ? 'Native Coin' : 'TRC-20 Token'}</Text>
            </View>
            <View style={styles.badge}>
              <View style={[styles.netDot, { backgroundColor: network.badgeColor }]} />
              <Text style={styles.badgeText}>{network.shortName}</Text>
            </View>
          </View>

          <Text style={styles.balanceValue}>
            {hidden ? '••••••' : `${token.balanceFormatted} ${token.symbol}`}
          </Text>
          <Text style={styles.usdValue}>
            {hidden ? '•••' : `$${token.usdValue.toFixed(2)} USD`}
            {!hidden && token.usdPrice > 0
              ? ` · $${token.usdPrice.toFixed(token.usdPrice < 1 ? 4 : 2)} / ${token.symbol}`
              : ''}
          </Text>

          <View style={styles.actionsRow}>
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/send',
                  params: { contractAddress: token.contractAddress, lockToken: '1' },
                })
              }
              style={({ pressed }) => [styles.sendBtn, pressed && { opacity: 0.85 }]}
            >
              <Ionicons name="arrow-up" size={19} color={COLORS.white} />
              <Text style={styles.sendBtnText}>Send {token.symbol}</Text>
            </Pressable>

            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/receive',
                  params: { contractAddress: token.contractAddress },
                })
              }
              style={({ pressed }) => [styles.receiveBtn, pressed && { opacity: 0.85 }]}
            >
              <Ionicons name="arrow-down" size={19} color={COLORS.text} />
              <Text style={styles.receiveBtnText}>Receive {token.symbol}</Text>
            </Pressable>
          </View>
        </View>

        {/* Token Metadata */}
        <View style={styles.infoCard}>
          <Text style={styles.sectionTitle}>Token Information</Text>
          <View style={styles.infoRow}>
            <Text style={styles.infoKey}>Name</Text>
            <Text style={styles.infoVal}>{token.name}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoKey}>Symbol</Text>
            <Text style={styles.infoVal}>{token.symbol}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoKey}>Decimals</Text>
            <Text style={styles.infoVal}>{token.decimals}</Text>
          </View>
          {!isNative ? (
            <>
              <View style={styles.infoRow}>
                <Text style={styles.infoKey}>Contract</Text>
                <Pressable onPress={handleCopyContract} style={styles.contractCopy}>
                  <Text style={styles.contractMono}>
                    {shortenAddress(token.contractAddress, 8, 6)}
                  </Text>
                  <Ionicons
                    name={copiedContract ? 'checkmark-circle' : 'copy-outline'}
                    size={15}
                    color={copiedContract ? COLORS.success : COLORS.textSecondary}
                  />
                </Pressable>
              </View>
              <Pressable
                onPress={() =>
                  Linking.openURL(`${network.explorerUrl}/#/token20/${token.contractAddress}`)
                }
                style={styles.explorerLink}
              >
                <Ionicons name="open-outline" size={16} color={COLORS.accent} />
                <Text style={styles.explorerLinkText}>View Contract on TronScan</Text>
              </Pressable>
            </>
          ) : null}
        </View>

        {/* Token Recent Activity */}
        <View style={styles.txSection}>
          <Text style={styles.sectionTitle}>Recent {token.symbol} Activity</Text>
          {tokenTxs.length === 0 ? (
            <View style={styles.emptyTxCard}>
              <Text style={styles.emptyText}>No recent {token.symbol} transactions found.</Text>
            </View>
          ) : (
            tokenTxs.map((tx) => {
              const isOut = tx.direction === 'out';
              return (
                <Pressable
                  key={`${tx.txID}-${tx.type}`}
                  onPress={() =>
                    Linking.openURL(`${network.explorerUrl}/#/transaction/${tx.txID}`)
                  }
                  style={styles.txRow}
                >
                  <View
                    style={[
                      styles.txIcon,
                      { backgroundColor: isOut ? COLORS.primarySoft : COLORS.successSoft },
                    ]}
                  >
                    <Ionicons
                      name={isOut ? 'arrow-up-outline' : 'arrow-down-outline'}
                      size={18}
                      color={isOut ? COLORS.primary : COLORS.success}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.txTitle}>
                      {isOut ? `Sent ${tx.symbol}` : `Received ${tx.symbol}`}
                    </Text>
                    <Text style={styles.txSub} numberOfLines={1}>
                      {isOut
                        ? `To ${shortenAddress(tx.to, 6, 5)}`
                        : `From ${shortenAddress(tx.from, 6, 5)}`}
                    </Text>
                  </View>
                  <Text style={[styles.txAmount, { color: isOut ? COLORS.text : COLORS.success }]}>
                    {isOut ? '-' : '+'}
                    {tx.amount} {tx.symbol}
                  </Text>
                </Pressable>
              );
            })
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: SPACING.xxl },
  heroCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  tokenName: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
    marginTop: 4,
  },
  badgesRow: { flexDirection: 'row', gap: 8 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  netDot: { width: 7, height: 7, borderRadius: 3.5 },
  badgeText: { color: COLORS.textSecondary, fontSize: 11.5, fontWeight: '700' },
  balanceValue: {
    color: COLORS.text,
    fontSize: 30,
    fontWeight: '800',
    marginTop: SPACING.sm,
  },
  usdValue: { color: COLORS.textSecondary, fontSize: 13.5 },
  actionsRow: {
    width: '100%',
    flexDirection: 'row',
    gap: SPACING.md,
    marginTop: SPACING.md,
  },
  sendBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  sendBtnText: { color: COLORS.white, fontSize: 15, fontWeight: '700' },
  receiveBtn: {
    flex: 1,
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADIUS.lg,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  receiveBtnText: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  infoCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  sectionTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  infoKey: { color: COLORS.textSecondary, fontSize: 13.5 },
  infoVal: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  contractCopy: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  contractMono: { color: COLORS.text, fontSize: 13, fontFamily: 'monospace' },
  explorerLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 4,
  },
  explorerLinkText: { color: COLORS.accent, fontSize: 13.5, fontWeight: '700' },
  txSection: { gap: SPACING.sm },
  emptyTxCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    alignItems: 'center',
  },
  emptyText: { color: COLORS.textSecondary, fontSize: 13.5 },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: SPACING.md,
  },
  txIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txTitle: { color: COLORS.text, fontSize: 14.5, fontWeight: '700' },
  txSub: { color: COLORS.textSecondary, fontSize: 12 },
  txAmount: { fontSize: 14, fontWeight: '700' },
});
