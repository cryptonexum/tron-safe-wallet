import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '../../components/ScreenHeader';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { useWallet } from '../../context/WalletContext';
import { getEnglishWordlist } from '../../services/tron/crypto';

function pickUniqueIndices(total: number, count: number): number[] {
  const indices = Array.from({ length: total }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices.slice(0, count).sort((a, b) => a - b);
}

export default function VerifyBackupScreen() {
  const { onboardingDraft, createWalletFromMnemonic } = useWallet();
  const mnemonic = onboardingDraft.mnemonic ?? '';
  const words = useMemo(() => mnemonic.split(' ').filter(Boolean), [mnemonic]);

  const challengeIndices = useMemo(() => pickUniqueIndices(words.length, 3), [words.length]);
  const [selectedByPos, setSelectedByPos] = useState<Record<number, string>>({});
  const [walletName, setWalletName] = useState('Main TRON Wallet');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Build shuffled 9-word option pool (3 target words + 6 decoys)
  const candidatePool = useMemo(() => {
    if (words.length === 0) return [];
    const required = challengeIndices.map((i) => words[i]);
    const requiredSet = new Set(required);
    const wordlist = getEnglishWordlist();
    const decoys: string[] = [];
    while (decoys.length < 6) {
      const candidate = wordlist[Math.floor(Math.random() * wordlist.length)];
      if (!requiredSet.has(candidate) && !decoys.includes(candidate)) {
        decoys.push(candidate);
      }
    }
    const pool = [...required, ...decoys];
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool;
  }, [words, challengeIndices]);

  const activeTargetIndex = useMemo(
    () => challengeIndices.find((pos) => !selectedByPos[pos]) ?? null,
    [challengeIndices, selectedByPos]
  );

  const allSlotsFilled = challengeIndices.every((pos) => Boolean(selectedByPos[pos]));
  const allCorrect =
    allSlotsFilled && challengeIndices.every((pos) => selectedByPos[pos] === words[pos]);

  const handleSelectCandidate = (word: string) => {
    setError(null);
    if (activeTargetIndex === null) return;
    setSelectedByPos((prev) => ({
      ...prev,
      [activeTargetIndex]: word,
    }));
  };

  const handleClearSlot = (pos: number) => {
    setError(null);
    setSelectedByPos((prev) => {
      const next = { ...prev };
      delete next[pos];
      return next;
    });
  };

  const handleCreateWallet = async () => {
    if (!mnemonic || !onboardingDraft.pin) {
      setError('Onboarding session expired. Please restart wallet creation.');
      return;
    }
    if (!allCorrect) {
      setError('One or more selected words do not match your backup phrase.');
      return;
    }

    setCreating(true);
    setError(null);
    try {
      await createWalletFromMnemonic({
        mnemonic,
        pin: onboardingDraft.pin,
        biometricsEnabled: Boolean(onboardingDraft.biometricsEnabled),
        accountName: walletName.trim() || 'Main TRON Wallet',
      });
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.replace('/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create wallet');
    } finally {
      setCreating(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScreenHeader title="Verify Backup" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.stepBadge}>
          <Text style={styles.stepBadgeText}>STEP 2 OF 2 · CONFIRM BACKUP TO CREATE WALLET</Text>
        </View>

        <Text style={styles.heading}>Confirm Recovery Words</Text>
        <Text style={styles.subtext}>
          Tap the correct words from the list below to prove you saved your recovery phrase.
        </Text>

        <View style={styles.slotsContainer}>
          {challengeIndices.map((pos) => {
            const chosen = selectedByPos[pos];
            const isActive = activeTargetIndex === pos;
            const isWrong = allSlotsFilled && chosen !== words[pos];
            const isRight = allSlotsFilled && chosen === words[pos];

            return (
              <Pressable
                key={pos}
                onPress={() => chosen && handleClearSlot(pos)}
                style={[
                  styles.slotCard,
                  isActive && styles.slotCardActive,
                  isWrong && styles.slotCardWrong,
                  isRight && styles.slotCardRight,
                ]}
              >
                <Text style={styles.slotNumber}>Word #{pos + 1}</Text>
                <Text style={[styles.slotValue, !chosen && styles.slotPlaceholder]}>
                  {chosen || 'Tap below'}
                </Text>
                {chosen ? (
                  <Ionicons
                    name={isRight ? 'checkmark-circle' : isWrong ? 'close-circle' : 'close'}
                    size={18}
                    color={isRight ? COLORS.success : isWrong ? COLORS.danger : COLORS.textMuted}
                  />
                ) : null}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.poolGrid}>
          {candidatePool.map((word, idx) => {
            const alreadyUsed = Object.values(selectedByPos).includes(word);
            return (
              <Pressable
                key={`${word}-${idx}`}
                disabled={alreadyUsed || activeTargetIndex === null}
                onPress={() => handleSelectCandidate(word)}
                style={({ pressed }) => [
                  styles.poolChip,
                  alreadyUsed && styles.poolChipUsed,
                  pressed && { opacity: 0.75 },
                ]}
              >
                <Text style={[styles.poolWord, alreadyUsed && styles.poolWordUsed]}>{word}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.nameBox}>
          <Text style={styles.nameLabel}>Wallet Name</Text>
          <TextInput
            value={walletName}
            onChangeText={setWalletName}
            placeholder="Main TRON Wallet"
            placeholderTextColor={COLORS.textMuted}
            style={styles.nameInput}
          />
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={18} color={COLORS.danger} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : allSlotsFilled && !allCorrect ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={18} color={COLORS.danger} />
            <Text style={styles.errorText}>
              Selected words don&apos;t match. Tap a slot above to change it.
            </Text>
          </View>
        ) : null}

        <Pressable
          disabled={!allCorrect || creating}
          onPress={handleCreateWallet}
          style={[styles.createBtn, (!allCorrect || creating) && styles.createBtnDisabled]}
        >
          {creating ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <>
              <Ionicons name="shield-checkmark" size={20} color={COLORS.white} />
              <Text style={styles.createBtnText}>Create Tron Safe Wallet</Text>
            </>
          )}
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
    backgroundColor: COLORS.successSoft,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  stepBadgeText: {
    color: COLORS.success,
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
  slotsContainer: {
    gap: SPACING.sm,
  },
  slotCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 14,
    gap: SPACING.md,
  },
  slotCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.cardHighlight,
  },
  slotCardWrong: {
    borderColor: COLORS.danger,
  },
  slotCardRight: {
    borderColor: COLORS.success,
  },
  slotNumber: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '700',
    width: 72,
  },
  slotValue: {
    flex: 1,
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  slotPlaceholder: {
    color: COLORS.textMuted,
    fontWeight: '500',
    fontSize: 14,
  },
  poolGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  poolChip: {
    width: '31.5%',
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  poolChipUsed: {
    opacity: 0.35,
  },
  poolWord: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '600',
  },
  poolWordUsed: {
    color: COLORS.textMuted,
  },
  nameBox: {
    marginTop: SPACING.xs,
    gap: 6,
  },
  nameLabel: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  nameInput: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '600',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.dangerSoft,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  errorText: {
    flex: 1,
    color: '#FCA5A5',
    fontSize: 13,
  },
  createBtn: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  createBtnDisabled: {
    opacity: 0.4,
  },
  createBtnText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },
});
