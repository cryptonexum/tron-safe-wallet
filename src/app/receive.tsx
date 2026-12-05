import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';
import { QRCodeView } from '../components/QRCodeView';
import { ScreenHeader } from '../components/ScreenHeader';
import { TokenIcon } from '../components/TokenIcon';
import { findTokenInCatalog, TRON_NETWORKS } from '../constants/networks';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { useWallet } from '../context/WalletContext';

export default function ReceiveScreen() {
  const { contractAddress } = useLocalSearchParams<{ contractAddress?: string }>();
  const { activeAccount, networkId, balances, allNetworkTokens } = useWallet();
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const shareCardRef = useRef<React.ComponentRef<typeof View>>(null);

  const address = activeAccount?.address ?? '';
  const network = TRON_NETWORKS[networkId];

  const scopedToken = useMemo(() => {
    if (!contractAddress) return null;
    return (
      balances.find((b) => b.contractAddress === contractAddress) ??
      allNetworkTokens.find((t) => t.contractAddress === contractAddress) ??
      findTokenInCatalog(contractAddress, networkId) ??
      null
    );
  }, [contractAddress, balances, allNetworkTokens, networkId]);

  const handleCopy = async () => {
    if (!address) return;
    await Clipboard.setStringAsync(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    if (!address || sharing) return;
    const tokenLabel = scopedToken ? `${scopedToken.symbol} (${network.name})` : network.name;
    const textMessage = `Tron Safe Wallet (${tokenLabel})\nTRON Address:\n${address}`;
    setSharing(true);
    try {
      if (Platform.OS !== 'web' && shareCardRef.current) {
        const uri = await captureRef(shareCardRef.current, {
          format: 'png',
          quality: 1,
          result: 'tmpfile',
        });
        if (Platform.OS === 'ios') {
          await Share.share({
            url: uri,
            message: textMessage,
          });
          return;
        }
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, {
            mimeType: 'image/png',
            dialogTitle: `Share TRON (${network.shortName}) QR`,
          });
          return;
        }
      }
      await Share.share({ message: textMessage });
    } catch {
      await Share.share({ message: textMessage }).catch(() => {});
    } finally {
      setSharing(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScreenHeader
        title={scopedToken ? `Receive ${scopedToken.symbol}` : 'Receive TRX & TRC-20'}
      />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.networkBadge}>
          {scopedToken ? (
            <TokenIcon
              symbol={scopedToken.symbol}
              color={scopedToken.color}
              size={20}
              logoURI={scopedToken.logoURI}
              contractAddress={scopedToken.contractAddress}
            />
          ) : (
            <View style={[styles.dot, { backgroundColor: network.badgeColor }]} />
          )}
          <Text style={styles.networkText}>
            {scopedToken
              ? `${scopedToken.symbol} (${scopedToken.isNative ? 'Native' : 'TRC-20'}) · ${network.shortName}`
              : `${activeAccount?.name} · ${network.name}`}
          </Text>
        </View>

        <View style={styles.qrCard}>
          <View style={styles.qrFrame}>
            <QRCodeView value={address} size={214} />
          </View>
          <Text style={styles.scanHint}>
            {scopedToken
              ? `Scan QR code to deposit ${scopedToken.symbol}`
              : 'Scan QR code to deposit TRX or TRC-20 tokens'}
          </Text>
          <View style={styles.addressBox}>
            <Text style={styles.addressText} selectable>
              {address}
            </Text>
          </View>
        </View>

        <View style={styles.btnRow}>
          <Pressable onPress={handleCopy} style={styles.primaryBtn}>
            <Ionicons
              name={copied ? 'checkmark-circle' : 'copy-outline'}
              size={19}
              color={COLORS.white}
            />
            <Text style={styles.primaryBtnText}>{copied ? 'Address Copied' : 'Copy Address'}</Text>
          </Pressable>

          <Pressable onPress={handleShare} disabled={sharing} style={styles.secondaryBtn}>
            {sharing ? (
              <ActivityIndicator size="small" color={COLORS.text} />
            ) : (
              <Ionicons name="share-outline" size={19} color={COLORS.text} />
            )}
            <Text style={styles.secondaryBtnText}>Share QR</Text>
          </Pressable>
        </View>

        <View style={styles.noticeBox}>
          <Ionicons name="shield-checkmark-outline" size={20} color={COLORS.accent} />
          <Text style={styles.noticeText}>
            {scopedToken
              ? `Only send ${scopedToken.symbol} on the TRON network (${network.shortName}) to this address. Sending assets from other blockchains will result in permanent loss.`
              : `Only send TRX and TRC-20 assets on the TRON network (${network.shortName}) to this address. Sending assets from Ethereum or BSC will result in permanent loss.`}
          </Text>
        </View>

        {/* Off-screen 1:1 square QR + address card for sharing */}
        <View
          ref={shareCardRef}
          collapsable={false}
          pointerEvents="none"
          style={styles.squareShareCard}
        >
          <Text style={styles.squareBrand}>Tron Safe Wallet · {network.shortName}</Text>
          <View style={styles.squareQrWrap}>
            <QRCodeView value={address} size={220} />
          </View>
          <Text style={styles.squareAddress}>{address}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  scroll: {
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.lg,
  },
  networkBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.full,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  networkText: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  qrCard: {
    width: '100%',
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.md,
  },
  qrFrame: {
    padding: 14,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
  },
  scanHint: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  addressBox: {
    width: '100%',
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
  },
  addressText: {
    color: COLORS.text,
    fontSize: 13.5,
    fontFamily: 'monospace',
    textAlign: 'center',
    lineHeight: 20,
  },
  btnRow: {
    width: '100%',
    flexDirection: 'row',
    gap: SPACING.md,
  },
  primaryBtn: {
    flex: 1.3,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { color: COLORS.white, fontSize: 15, fontWeight: '700' },
  secondaryBtn: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADIUS.lg,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryBtnText: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  noticeBox: {
    width: '100%',
    flexDirection: 'row',
    gap: SPACING.sm,
    backgroundColor: COLORS.accentSoft,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  noticeText: {
    flex: 1,
    color: '#BAE6FD',
    fontSize: 12.5,
    lineHeight: 18,
  },
  squareShareCard: {
    position: 'absolute',
    left: -9999,
    top: 0,
    width: 360,
    height: 360,
    backgroundColor: '#0E121B',
    borderRadius: 24,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  squareBrand: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  squareQrWrap: {
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: 16,
  },
  squareAddress: {
    color: '#CBD5E1',
    fontSize: 11.5,
    fontFamily: 'monospace',
    textAlign: 'center',
  },
});
