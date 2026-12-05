import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PinPad } from '../components/PinPad';
import { ScreenHeader } from '../components/ScreenHeader';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { useWallet } from '../context/WalletContext';

export default function BackupRevealScreen() {
  const { activeAccount, verifyPin, exportMnemonic, exportPrivateKey } = useWallet();
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [mnemonic, setMnemonic] = useState<string | null>(null);
  const [privateKey, setPrivateKey] = useState<string | null>(null);
  const [tab, setTab] = useState<'mnemonic' | 'privateKey'>('mnemonic');
  const [copied, setCopied] = useState(false);

  const handlePin = async (next: string) => {
    setPinError(null);
    setPin(next);
    if (next.length === 6) {
      const ok = await verifyPin(next);
      if (!ok) {
        setPinError('Incorrect PIN');
        setPin('');
        return;
      }
      const [m, pk] = await Promise.all([
        exportMnemonic(),
        activeAccount ? exportPrivateKey(activeAccount.id) : Promise.resolve(null),
      ]);
      setMnemonic(m);
      setPrivateKey(pk);
      if (!m && pk) setTab('privateKey');
      setUnlocked(true);
    }
  };

  const copySecret = async (val: string) => {
    await Clipboard.setStringAsync(val, { android: { isSensitive: true } });
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!unlocked) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScreenHeader title="Backup & Export" />
        <PinPad
          title="Enter Security PIN"
          subtitle="Verify your PIN before displaying your Recovery Phrase or Private Key."
          pin={pin}
          error={pinError}
          onChangePin={handlePin}
        />
      </SafeAreaView>
    );
  }

  const words = mnemonic ? mnemonic.split(' ') : [];

  return (
    <SafeAreaView style={styles.safe}>
      <ScreenHeader title="Backup & Export" />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.warningBox}>
          <Ionicons name="warning-outline" size={20} color={COLORS.warning} />
          <Text style={styles.warningText}>
            Anyone with your recovery phrase or private key has complete control over your TRON assets. Never share them!
          </Text>
        </View>

        <View style={styles.toggleRow}>
          {mnemonic ? (
            <Pressable
              onPress={() => setTab('mnemonic')}
              style={[styles.toggleBtn, tab === 'mnemonic' && styles.toggleBtnActive]}
            >
              <Text style={[styles.toggleText, tab === 'mnemonic' && styles.toggleTextActive]}>
                Recovery Phrase
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => setTab('privateKey')}
            style={[styles.toggleBtn, tab === 'privateKey' && styles.toggleBtnActive]}
          >
            <Text style={[styles.toggleText, tab === 'privateKey' && styles.toggleTextActive]}>
              Private Key ({activeAccount?.name})
            </Text>
          </Pressable>
        </View>

        {tab === 'mnemonic' && mnemonic ? (
          <View style={styles.card}>
            <View style={styles.wordGrid}>
              {words.map((w, idx) => (
                <View key={`${idx}-${w}`} style={styles.wordChip}>
                  <Text style={styles.wordIdx}>{idx + 1}.</Text>
                  <Text style={styles.wordVal}>{w}</Text>
                </View>
              ))}
            </View>
            <Pressable onPress={() => copySecret(mnemonic)} style={styles.copyBtn}>
              <Ionicons
                name={copied ? 'checkmark-circle' : 'copy-outline'}
                size={18}
                color={COLORS.white}
              />
              <Text style={styles.copyText}>
                {copied ? 'Copied Recovery Phrase' : 'Copy Recovery Phrase'}
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.pkLabel}>64-Hex Private Key ({activeAccount?.address})</Text>
            <View style={styles.pkBox}>
              <Text style={styles.pkVal} selectable>
                {privateKey || 'Unavailable'}
              </Text>
            </View>
            {privateKey ? (
              <Pressable onPress={() => copySecret(privateKey)} style={styles.copyBtn}>
                <Ionicons
                  name={copied ? 'checkmark-circle' : 'copy-outline'}
                  size={18}
                  color={COLORS.white}
                />
                <Text style={styles.copyText}>
                  {copied ? 'Copied Private Key' : 'Copy Private Key'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: SPACING.xl, gap: SPACING.md },
  warningBox: {
    flexDirection: 'row',
    gap: SPACING.sm,
    backgroundColor: COLORS.warningSoft,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  warningText: { flex: 1, color: '#FDE68A', fontSize: 13, lineHeight: 19 },
  toggleRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  toggleBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: RADIUS.sm },
  toggleBtnActive: { backgroundColor: COLORS.cardHighlight },
  toggleText: { color: COLORS.textSecondary, fontSize: 13.5, fontWeight: '600' },
  toggleTextActive: { color: COLORS.text },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.lg,
  },
  wordGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    justifyContent: 'space-between',
  },
  wordChip: {
    width: '31.5%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 10,
    paddingHorizontal: 8,
    gap: 5,
  },
  wordIdx: { color: COLORS.textMuted, fontSize: 11, fontWeight: '700', width: 18 },
  wordVal: { color: COLORS.text, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  pkLabel: { color: COLORS.textSecondary, fontSize: 12.5, fontWeight: '600' },
  pkBox: {
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
  },
  pkVal: { color: COLORS.text, fontSize: 13.5, fontFamily: 'monospace', lineHeight: 20 },
  copyBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  copyText: { color: COLORS.white, fontSize: 15, fontWeight: '700' },
});
