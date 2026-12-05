import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '../components/ScreenHeader';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { useWallet } from '../context/WalletContext';
import { shortenAddress } from '../services/tron/crypto';
import { WalletAccount } from '../types/wallet';

export default function WalletManagerScreen() {
  const {
    accounts,
    activeAccount,
    switchAccount,
    deriveAdditionalAccount,
    renameAccount,
    removeAccount,
    hasMasterMnemonic,
  } = useWallet();

  const [hasSeed, setHasSeed] = useState(false);
  const [renaming, setRenaming] = useState<WalletAccount | null>(null);
  const [nameInput, setNameInput] = useState('');

  useEffect(() => {
    hasMasterMnemonic().then(setHasSeed).catch(() => {});
  }, [hasMasterMnemonic]);

  const handleDerive = async () => {
    try {
      await deriveAdditionalAccount();
    } catch (err) {
      Alert.alert('Cannot Derive Account', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleDelete = (acc: WalletAccount) => {
    Alert.alert('Remove Account?', `Remove "${acc.name}" from this device?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          removeAccount(acc.id).catch((err) =>
            Alert.alert('Error', err instanceof Error ? err.message : 'Failed to remove')
          );
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScreenHeader title="Wallets & Accounts" />
      <ScrollView contentContainerStyle={styles.scroll}>
        {accounts.map((acc) => {
          const isActive = acc.id === activeAccount?.id;
          return (
            <Pressable
              key={acc.id}
              onPress={() => {
                switchAccount(acc.id);
                router.back();
              }}
              style={[styles.accountCard, isActive && styles.accountCardActive]}
            >
              <View style={styles.cardTop}>
                <View style={styles.titleWrap}>
                  <Text style={styles.accName}>{acc.name}</Text>
                  <Text style={styles.accTag}>
                    {acc.origin === 'mnemonic'
                      ? `HD #${acc.derivationIndex ?? 0}`
                      : 'Imported Key'}
                  </Text>
                </View>
                {isActive ? (
                  <Ionicons name="checkmark-circle" size={22} color={COLORS.primary} />
                ) : null}
              </View>

              <Text style={styles.accAddress}>{shortenAddress(acc.address, 10, 8)}</Text>

              <View style={styles.cardActions}>
                <Pressable
                  onPress={() => Clipboard.setStringAsync(acc.address)}
                  style={styles.miniBtn}
                >
                  <Ionicons name="copy-outline" size={14} color={COLORS.textSecondary} />
                  <Text style={styles.miniBtnText}>Copy</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setRenaming(acc);
                    setNameInput(acc.name);
                  }}
                  style={styles.miniBtn}
                >
                  <Ionicons name="pencil-outline" size={14} color={COLORS.textSecondary} />
                  <Text style={styles.miniBtnText}>Rename</Text>
                </Pressable>
                {accounts.length > 1 ? (
                  <Pressable onPress={() => handleDelete(acc)} style={styles.miniBtn}>
                    <Ionicons name="trash-outline" size={14} color={COLORS.danger} />
                    <Text style={[styles.miniBtnText, { color: COLORS.danger }]}>Remove</Text>
                  </Pressable>
                ) : null}
              </View>
            </Pressable>
          );
        })}

        <View style={styles.footerBtns}>
          {hasSeed ? (
            <Pressable onPress={handleDerive} style={styles.primaryBtn}>
              <Ionicons name="add-circle-outline" size={20} color={COLORS.white} />
              <Text style={styles.primaryBtnText}>Create Next HD Account</Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={() =>
              router.push({
                pathname: '/(onboarding)/import-wallet',
                params: { addPrivateKeyOnly: '1' },
              })
            }
            style={styles.secondaryBtn}
          >
            <Ionicons name="key-outline" size={19} color={COLORS.text} />
            <Text style={styles.secondaryBtnText}>Import Private Key Account</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal
        visible={Boolean(renaming)}
        transparent
        animationType="fade"
        onRequestClose={() => setRenaming(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Rename Account</Text>
            <TextInput
              value={nameInput}
              onChangeText={setNameInput}
              placeholder="Account name"
              placeholderTextColor={COLORS.textMuted}
              style={styles.modalInput}
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setRenaming(null)} style={styles.modalCancel}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  if (renaming && nameInput.trim()) {
                    await renameAccount(renaming.id, nameInput.trim());
                  }
                  setRenaming(null);
                }}
                style={styles.modalSave}
              >
                <Text style={styles.modalSaveText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: SPACING.lg, gap: SPACING.md },
  accountCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  accountCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.cardHighlight,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  titleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  accName: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  accTag: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: COLORS.bgElevated,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  accAddress: { color: COLORS.textSecondary, fontSize: 13.5, fontFamily: 'monospace' },
  cardActions: { flexDirection: 'row', gap: SPACING.sm, marginTop: 4 },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.bgElevated,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  miniBtnText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  footerBtns: { gap: SPACING.md, marginTop: SPACING.sm },
  primaryBtn: {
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
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  modalInput: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 15,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: SPACING.md },
  modalCancel: { paddingHorizontal: 16, paddingVertical: 10 },
  modalCancelText: { color: COLORS.textSecondary, fontSize: 15, fontWeight: '600' },
  modalSave: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  modalSaveText: { color: COLORS.white, fontSize: 15, fontWeight: '700' },
});
