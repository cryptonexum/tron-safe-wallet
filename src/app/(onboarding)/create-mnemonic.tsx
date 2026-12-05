import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '../../components/ScreenHeader';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { useWallet } from '../../context/WalletContext';
import { generateMnemonicPhrase } from '../../services/tron/crypto';

export default function CreateMnemonicScreen() {
  const { onboardingDraft, setOnboardingDraft } = useWallet();
  const [wordCount, setWordCount] = useState<12 | 24>(onboardingDraft.wordCount ?? 12);
  const [mnemonic, setMnemonic] = useState<string>('');
  const [revealed, setRevealed] = useState(false);
  const [backedUpChecked, setBackedUpChecked] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const fresh = generateMnemonicPhrase(wordCount);
    setMnemonic(fresh);
    setRevealed(false);
    setBackedUpChecked(false);
  }, [wordCount]);

  const words = mnemonic ? mnemonic.split(' ') : [];

  const handleCopy = async () => {
    if (!mnemonic) return;
    await Clipboard.setStringAsync(mnemonic, { android: { isSensitive: true } });
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRegenerate = () => {
    setMnemonic(generateMnemonicPhrase(wordCount));
    setBackedUpChecked(false);
  };

  const handleContinue = () => {
    if (!mnemonic || !backedUpChecked) return;
    setOnboardingDraft((prev) => ({
      ...prev,
      mnemonic,
      wordCount,
    }));
    router.push('/(onboarding)/verify-backup');
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScreenHeader title="Backup Recovery Phrase" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.stepBadge}>
          <Text style={styles.stepBadgeText}>STEP 1 OF 2 · TAKE BACKUP BEFORE CREATING WALLET</Text>
        </View>

        <Text style={styles.heading}>Write Down Your Secret Phrase</Text>
        <Text style={styles.subtext}>
          Your recovery phrase is the master key to your TRON funds. Store it offline in exact order.
        </Text>

        <View style={styles.toggleRow}>
          {([12, 24] as const).map((cnt) => (
            <Pressable
              key={cnt}
              onPress={() => setWordCount(cnt)}
              style={[styles.togglePill, wordCount === cnt && styles.togglePillActive]}
            >
              <Text style={[styles.toggleText, wordCount === cnt && styles.toggleTextActive]}>
                {cnt} Words
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.warningBox}>
          <Ionicons name="warning-outline" size={20} color={COLORS.warning} />
          <Text style={styles.warningText}>
            Never take a screenshot or share these words. Tron Safe Wallet cannot recover lost phrases.
          </Text>
        </View>

        <View style={styles.phraseContainer}>
          <View style={styles.wordGrid}>
            {words.map((word, idx) => (
              <View key={`${idx}-${word}`} style={styles.wordChip}>
                <Text style={styles.wordIndex}>{idx + 1}.</Text>
                <Text style={styles.wordValue}>{revealed ? word : '••••••'}</Text>
              </View>
            ))}
          </View>

          {!revealed ? (
            <Pressable onPress={() => setRevealed(true)} style={styles.revealOverlay}>
              <View style={styles.revealCircle}>
                <Ionicons name="eye-outline" size={28} color={COLORS.white} />
              </View>
              <Text style={styles.revealTitle}>Tap to Reveal Secret Phrase</Text>
              <Text style={styles.revealHint}>Make sure nobody is looking at your screen</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.utilityRow}>
          <Pressable onPress={handleCopy} style={styles.utilityBtn}>
            <Ionicons
              name={copied ? 'checkmark-circle' : 'copy-outline'}
              size={18}
              color={copied ? COLORS.success : COLORS.textSecondary}
            />
            <Text style={[styles.utilityText, copied && { color: COLORS.success }]}>
              {copied ? 'Copied' : 'Copy Phrase'}
            </Text>
          </Pressable>

          <Pressable onPress={handleRegenerate} style={styles.utilityBtn}>
            <Ionicons name="refresh-outline" size={18} color={COLORS.textSecondary} />
            <Text style={styles.utilityText}>Generate New</Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => revealed && setBackedUpChecked((v) => !v)}
          style={styles.checkboxRow}
        >
          <View style={[styles.checkbox, backedUpChecked && styles.checkboxChecked]}>
            {backedUpChecked ? <Ionicons name="checkmark" size={16} color={COLORS.white} /> : null}
          </View>
          <Text style={styles.checkboxLabel}>
            I have written down my {wordCount}-word recovery phrase in exact order and stored it safely.
          </Text>
        </Pressable>

        <Pressable
          disabled={!backedUpChecked}
          onPress={handleContinue}
          style={[styles.primaryBtn, !backedUpChecked && styles.primaryBtnDisabled]}
        >
          <Text style={styles.primaryBtnText}>Verify Backup & Continue</Text>
          <Ionicons name="arrow-forward" size={18} color={COLORS.white} />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scroll: {
    padding: SPACING.xl,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  stepBadge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  stepBadgeText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  heading: {
    color: COLORS.text,
    fontSize: 24,
    fontWeight: '800',
  },
  subtext: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  toggleRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  togglePill: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: RADIUS.sm,
  },
  togglePillActive: {
    backgroundColor: COLORS.cardHighlight,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  toggleText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  toggleTextActive: {
    color: COLORS.text,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.warningSoft,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  warningText: {
    flex: 1,
    color: '#FDE68A',
    fontSize: 12.5,
    lineHeight: 18,
  },
  phraseContainer: {
    position: 'relative',
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    overflow: 'hidden',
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
  wordIndex: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    width: 18,
  },
  wordValue: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  revealOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(12, 16, 25, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  revealCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revealTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  revealHint: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
  },
  utilityRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: SPACING.lg,
  },
  utilityBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  utilityText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    marginTop: SPACING.xs,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: COLORS.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxChecked: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  checkboxLabel: {
    flex: 1,
    color: COLORS.textSecondary,
    fontSize: 13.5,
    lineHeight: 20,
  },
  primaryBtn: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  primaryBtnDisabled: {
    opacity: 0.4,
  },
  primaryBtnText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },
});
