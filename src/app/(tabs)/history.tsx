import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TRON_NETWORKS } from '../../constants/networks';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { useWallet } from '../../context/WalletContext';
import { shortenAddress } from '../../services/tron/crypto';
import { TronTransactionItem } from '../../types/wallet';

type FilterType = 'ALL' | 'OUT' | 'IN' | 'TRC20' | 'STAKE';

const PAGE_SIZE = 20;

export default function HistoryScreen() {
  const {
    transactions,
    hasMoreTransactions,
    isLoadingMoreTransactions,
    loadMoreTransactions,
    networkId,
    refreshWalletData,
  } = useWallet();
  const [filter, setFilter] = useState<FilterType>('ALL');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectedTx, setSelectedTx] = useState<TronTransactionItem | null>(null);
  const [manualRefreshing, setManualRefreshing] = useState(false);

  const handleManualRefresh = async () => {
    setManualRefreshing(true);
    try {
      await refreshWalletData();
      setVisibleCount(PAGE_SIZE);
    } finally {
      setManualRefreshing(false);
    }
  };

  const network = TRON_NETWORKS[networkId];

  const filtered = useMemo(() => {
    return transactions.filter((tx) => {
      if (filter === 'OUT') return tx.direction === 'out';
      if (filter === 'IN') return tx.direction === 'in';
      if (filter === 'TRC20') return tx.type === 'TRC20';
      if (filter === 'STAKE') return tx.type === 'STAKE';
      return true;
    });
  }, [transactions, filter]);

  const visibleRows = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );

  const canLoadMore = visibleCount < filtered.length || hasMoreTransactions;

  const handleLoadMore = async () => {
    const nextCount = visibleCount + PAGE_SIZE;
    if (nextCount > filtered.length && hasMoreTransactions) {
      await loadMoreTransactions();
    }
    setVisibleCount(nextCount);
  };

  const formatDate = (ms: number) => {
    const d = new Date(ms);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Activity</Text>
        <Text style={styles.netTag}>{network.shortName}</Text>
      </View>

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {(['ALL', 'OUT', 'IN', 'TRC20', 'STAKE'] as const).map((f) => (
            <Pressable
              key={f}
              onPress={() => {
                setFilter(f);
                setVisibleCount(PAGE_SIZE);
              }}
              style={[styles.filterChip, filter === f && styles.filterChipActive]}
            >
              <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>
                {f === 'ALL'
                  ? 'All'
                  : f === 'OUT'
                  ? 'Sent'
                  : f === 'IN'
                  ? 'Received'
                  : f === 'TRC20'
                  ? 'TRC-20'
                  : 'Staking'}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={manualRefreshing}
            onRefresh={handleManualRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        {filtered.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="receipt-outline" size={44} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>No Transactions Found</Text>
            <Text style={styles.emptyDesc}>
              Pull down to refresh or send/receive TRX and TRC-20 tokens on {network.name}.
            </Text>
          </View>
        ) : (
          <>
            {visibleRows.map((tx) => {
            const isOut = tx.direction === 'out';
            const iconName =
              tx.type === 'STAKE'
                ? 'flash'
                : isOut
                ? 'arrow-up-outline'
                : 'arrow-down-outline';
            const iconColor =
              tx.type === 'STAKE'
                ? COLORS.warning
                : isOut
                ? COLORS.primary
                : COLORS.success;

            return (
              <Pressable
                key={`${tx.txID}-${tx.type}`}
                onPress={() => setSelectedTx(tx)}
                style={({ pressed }) => [styles.txRow, pressed && { opacity: 0.8 }]}
              >
                <View style={[styles.txIcon, { backgroundColor: `${iconColor}20` }]}>
                  <Ionicons name={iconName} size={20} color={iconColor} />
                </View>

                <View style={styles.txMeta}>
                  <Text style={styles.txTitle}>
                    {tx.type === 'STAKE'
                      ? tx.direction === 'out'
                        ? 'Staked TRX'
                        : 'Unstaked TRX'
                      : isOut
                      ? `Sent ${tx.symbol}`
                      : `Received ${tx.symbol}`}
                  </Text>
                  <Text style={styles.txSub} numberOfLines={1}>
                    {tx.type === 'STAKE'
                      ? `Resource: ${tx.to}`
                      : isOut
                      ? `To ${shortenAddress(tx.to, 6, 5)}`
                      : `From ${shortenAddress(tx.from, 6, 5)}`}
                  </Text>
                </View>

                <View style={styles.txRight}>
                  <Text
                    style={[
                      styles.txAmount,
                      { color: isOut ? COLORS.text : COLORS.success },
                    ]}
                  >
                    {isOut ? '-' : '+'}
                    {tx.amount} {tx.symbol}
                  </Text>
                  <Text style={styles.txTime}>{formatDate(tx.timestamp)}</Text>
                </View>
              </Pressable>
            );
          })}

            {canLoadMore ? (
              <Pressable
                onPress={handleLoadMore}
                disabled={isLoadingMoreTransactions}
                style={({ pressed }) => [styles.loadMoreBtn, pressed && { opacity: 0.8 }]}
              >
                {isLoadingMoreTransactions ? (
                  <ActivityIndicator size="small" color={COLORS.primary} />
                ) : (
                  <Text style={styles.loadMoreText}>Load More</Text>
                )}
              </Pressable>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Transaction Detail Modal */}
      <Modal
        visible={Boolean(selectedTx)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedTx(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Transaction Details</Text>
              <Pressable onPress={() => setSelectedTx(null)}>
                <Ionicons name="close" size={22} color={COLORS.textSecondary} />
              </Pressable>
            </View>

            {selectedTx ? (
              <View style={styles.detailList}>
                <View style={styles.detailRow}>
                  <Text style={styles.detailKey}>Amount</Text>
                  <Text style={styles.detailValHighlight}>
                    {selectedTx.amount} {selectedTx.symbol}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailKey}>Status</Text>
                  <Text style={[styles.detailVal, { color: COLORS.success }]}>
                    {selectedTx.confirmed ? 'Confirmed' : 'Pending / Failed'}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailKey}>From</Text>
                  <Text style={styles.detailMono}>{shortenAddress(selectedTx.from, 9, 7)}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailKey}>To</Text>
                  <Text style={styles.detailMono}>{shortenAddress(selectedTx.to, 9, 7)}</Text>
                </View>
                {selectedTx.feeTrx > 0 ? (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailKey}>Fee Burned</Text>
                    <Text style={styles.detailVal}>{selectedTx.feeTrx} TRX</Text>
                  </View>
                ) : null}
                <View style={styles.detailRow}>
                  <Text style={styles.detailKey}>Time</Text>
                  <Text style={styles.detailVal}>{formatDate(selectedTx.timestamp)}</Text>
                </View>

                <Pressable
                  onPress={() => Clipboard.setStringAsync(selectedTx.txID)}
                  style={styles.hashCopyBox}
                >
                  <Text style={styles.hashCopyLabel}>Transaction ID (tap to copy)</Text>
                  <Text style={styles.hashCopyVal}>{selectedTx.txID}</Text>
                </Pressable>

                <Pressable
                  onPress={() =>
                    Linking.openURL(`${network.explorerUrl}/#/transaction/${selectedTx.txID}`)
                  }
                  style={styles.explorerBtn}
                >
                  <Ionicons name="open-outline" size={18} color={COLORS.white} />
                  <Text style={styles.explorerText}>Open in TronScan</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  title: { color: COLORS.text, fontSize: 24, fontWeight: '800' },
  netTag: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: COLORS.card,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterRow: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
  },
  filterChip: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.full,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  filterChipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  filterText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  filterTextActive: { color: COLORS.primary },
  list: {
    padding: SPACING.lg,
    gap: SPACING.sm,
    flexGrow: 1,
  },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
    gap: SPACING.sm,
  },
  emptyTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  emptyDesc: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 20,
  },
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
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txMeta: { flex: 1, gap: 2 },
  txTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  txSub: { color: COLORS.textSecondary, fontSize: 12.5 },
  txRight: { alignItems: 'flex-end', gap: 2 },
  txAmount: { fontSize: 14.5, fontWeight: '700' },
  txTime: { color: COLORS.textMuted, fontSize: 11.5 },
  loadMoreBtn: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADIUS.lg,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadMoreText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.bgElevated,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderTopWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  detailList: { gap: SPACING.md },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  detailKey: { color: COLORS.textSecondary, fontSize: 13.5 },
  detailVal: { color: COLORS.text, fontSize: 13.5, fontWeight: '600' },
  detailValHighlight: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  detailMono: { color: COLORS.text, fontSize: 13, fontFamily: 'monospace' },
  hashCopyBox: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 4,
  },
  hashCopyLabel: { color: COLORS.textMuted, fontSize: 11.5, fontWeight: '600' },
  hashCopyVal: { color: COLORS.textSecondary, fontSize: 12, fontFamily: 'monospace' },
  explorerBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  explorerText: { color: COLORS.white, fontSize: 15, fontWeight: '700' },
});
