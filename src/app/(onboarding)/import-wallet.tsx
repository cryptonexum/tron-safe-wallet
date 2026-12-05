import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '../../components/ScreenHeader';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { useWallet } from '../../context/WalletContext';
import {
  deriveTronAccountFromMnemonic,
  isValidPrivateKeyHex,
  normalizeMnemonic,
  tronAccountFromPrivateKey,
  validateMnemonicPhrase,
} from '../../services/tron/crypto';

export default function ImportWalletScreen() {
  const { addPrivateKeyOnly } = useLocalSearchParams<{ addPrivateKeyOnly?: string }>();
  const {
    hasWallet,
    onboardingDraft,
    createWalletFromMnemonic,
    importWalletFromPrivateKey,
  } = useWallet();

  const isPkOnlyMode = addPrivateKeyOnly === '1' && hasWallet;
  const [tab, setTab] = useState<'mnemonic' | 'privateKey'>(
    isPkOnlyMode ? 'privateKey' : 'mnemonic'
  );
  const [secretInput, setSecretInput] = useState('');
  const [walletName, setWalletName] = useState(isPkOnlyMode ? 'Imported Account' : 'Main TRON Wallet');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewAddress = useMemo(() => {
    try {
      if (tab === 'mnemonic') {
        const norm = normalizeMnemonic(secretInput);
        if (!validateMnemonicPhrase(norm)) return null;
        return deriveTronAccountFromMnemonic(norm, 0).address;
      }
      if (!isValidPrivateKeyHex(secretInput)) return null;
      return tronAccountFromPrivateKey(secretInput).address;
    } catch {
      return null;
    }
  }, [tab, secretInput]);

  const wordCount = useMemo(() => {
    const norm = normalizeMnemonic(secretInput);
    return norm ? norm.split(' ').length : 0;
  }, [secretInput]);

  const handlePaste = async () => {
    const clip = await Clipboard.getStringAsync();
    if (clip) {
      setSecretInput(clip.trim());
      setError(null);
    }
  };

  const handleImport = async () => {
    setError(null);
    if (!previewAddress) {
      setError(
        tab === 'mnemonic'
          ? 'Enter a valid 12 or 24-word BIP39 mnemonic phrase.'
          : 'Enter a valid 64-character hex TRON private key.'
      );
      return;
    }

    if (!isPkOnlyMode && !onboardingDraft.pin) {
      setError('PIN setup missing. Please go back and set a 6-digit PIN.');
      return;
    }

    setLoading(true);
    try {
      if (tab === 'mnemonic') {
        await createWalletFromMnemonic({
          mnemonic: secretInput,
          pin: onboardingDraft.pin!,
          biometricsEnabled: Boolean(onboardingDraft.biometricsEnabled),
          accountName: walletName.trim() || 'Main TRON Wallet',
        });
      } else {
        await importWalletFromPrivateKey({
          privateKeyHex: secretInput,
          pin: isPkOnlyMode ? undefined : onboardingDraft.pin,
          biometricsEnabled: isPkOnlyMode ? undefined : Boolean(onboardingDraft.biometricsEnabled),
          accountName: walletName.trim() || 'Imported Wallet',
        });
      }
      if (isPkOnlyMode) {
        router.back();
      } else {
        if (router.canDismiss()) {
          router.dismissAll();
        }
        router.replace('/(tabs)');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScreenHeader title="Import TRON Wallet" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {!isPkOnlyMode ? (
          <View style={styles.toggleRow}>
            <Pressable
              onPress={() => {
                setTab('mnemonic');
                setSecretInput('');
                setError(null);
              }}
              style={[styles.togglePill, tab === 'mnemonic' && styles.togglePillActive]}
            >
              <Text style={[styles.toggleText, tab === 'mnemonic' && styles.toggleTextActive]}>
                Recovery Phrase
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setTab('privateKey');
                setSecretInput('');
                setError(null);
              }}
              style={[styles.togglePill, tab === 'privateKey' && styles.togglePillActive]}
            >
              <Text style={[styles.toggleText, tab === 'privateKey' && styles.toggleTextActive]}>
                Private Key
              </Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.labelRow}>
          <Text style={styles.label}>
            {tab === 'mnemonic' ? '12 or 24-Word Mnemonic Phrase' : '64-Character Hex Private Key'}
          </Text>
          <Pressable onPress={handlePaste} style={styles.pasteBtn}>
            <Ionicons name="clipboard-outline" size={15} color={COLORS.primary} />
            <Text style={styles.pasteText}>Paste</Text>
          </Pressable>
        </View>

        <TextInput
          value={secretInput}
          onChangeText={(txt) => {
            setSecretInput(txt);
            setError(null);
          }}
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry={false}
          placeholder={
            tab === 'mnemonic'
              ? 'Enter your 12 or 24 words separated by spaces...'
              : 'Enter 64-character hex private key (without or with 0x)...'
          }
          placeholderTextColor={COLORS.textMuted}
          style={styles.textArea}
        />

        {tab === 'mnemonic' ? (
          <Text style={styles.helperText}>Words detected: {wordCount}</Text>
        ) : null}

        {previewAddress ? (
          <View style={styles.previewCard}>
            <View style={styles.previewHeader}>
              <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
              <Text style={styles.previewLabel}>Valid TRON Wallet Detected</Text>
            </View>
            <Text style={styles.previewAddress}>{previewAddress}</Text>
          </View>
        ) : null}

        <View style={styles.nameBox}>
          <Text style={styles.label}>Wallet Name</Text>
          <TextInput
            value={walletName}
            onChangeText={setWalletName}
            placeholder="Main TRON Wallet"
            placeholderTextColor={COLORS.textMuted}
            style={styles.input}
          />
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={18} color={COLORS.danger} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <Pressable
          disabled={!previewAddress || loading}
          onPress={handleImport}
          style={[styles.importBtn, (!previewAddress || loading) && styles.importBtnDisabled]}
        >
          {loading ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <>
              <Ionicons name="download" size={19} color={COLORS.white} />
              <Text style={styles.importBtnText}>Import Wallet</Text>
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
    gap: SPACING.md,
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
    paddingVertical: 11,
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
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.xs,
  },
  label: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  pasteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primarySoft,
  },
  pasteText: {
    color: COLORS.primary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  textArea: {
    minHeight: 124,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    color: COLORS.text,
    fontSize: 15,
    lineHeight: 22,
    textAlignVertical: 'top',
  },
  helperText: {
    color: COLORS.textMuted,
    fontSize: 12,
  },
  previewCard: {
    backgroundColor: COLORS.successSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
    padding: SPACING.md,
    gap: 6,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  previewLabel: {
    color: COLORS.success,
    fontSize: 13,
    fontWeight: '700',
  },
  previewAddress: {
    color: COLORS.text,
    fontSize: 13,
    fontFamily: 'monospace',
  },
  nameBox: {
    gap: 6,
  },
  input: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 13,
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
  importBtn: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  importBtnDisabled: {
    opacity: 0.4,
  },
  importBtnText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },
});
