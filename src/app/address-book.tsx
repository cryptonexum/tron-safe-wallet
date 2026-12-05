import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { QrScannerModal } from '../components/QrScannerModal';
import { ScreenHeader } from '../components/ScreenHeader';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { useWallet } from '../context/WalletContext';
import { isValidTronAddress, shortenAddress } from '../services/tron/crypto';

export default function AddressBookScreen() {
  const { contacts, addContact, deleteContact } = useWallet();
  const [addOpen, setAddOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');

  const addrValid = isValidTronAddress(address.trim());
  const canSave = name.trim().length > 0 && addrValid;

  const handleSave = async () => {
    if (!canSave) return;
    await addContact({ name, address, note });
    setName('');
    setAddress('');
    setNote('');
    setAddOpen(false);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScreenHeader
        title="Address Book"
        right={
          <Pressable onPress={() => setAddOpen(true)} style={styles.addBtn}>
            <Ionicons name="add" size={22} color={COLORS.white} />
          </Pressable>
        }
      />

      <ScrollView contentContainerStyle={styles.scroll}>
        {contacts.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="people-outline" size={48} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>No Saved Contacts</Text>
            <Text style={styles.emptyDesc}>
              Save trusted TRON recipient addresses to prevent copy-paste mistakes.
            </Text>
          </View>
        ) : (
          contacts.map((c) => (
            <View key={c.id} style={styles.contactCard}>
              <View style={styles.contactTop}>
                <Text style={styles.contactName}>{c.name}</Text>
                <View style={styles.contactActions}>
                  <Pressable
                    onPress={() =>
                      router.push({ pathname: '/send', params: { recipient: c.address } })
                    }
                    style={styles.sendChip}
                  >
                    <Text style={styles.sendChipText}>Send</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => Clipboard.setStringAsync(c.address)}
                    style={styles.iconAction}
                  >
                    <Ionicons name="copy-outline" size={16} color={COLORS.textSecondary} />
                  </Pressable>
                  <Pressable onPress={() => deleteContact(c.id)} style={styles.iconAction}>
                    <Ionicons name="trash-outline" size={16} color={COLORS.danger} />
                  </Pressable>
                </View>
              </View>
              <Text style={styles.contactAddr}>{shortenAddress(c.address, 12, 10)}</Text>
              {c.note ? <Text style={styles.contactNote}>{c.note}</Text> : null}
            </View>
          ))
        )}
      </ScrollView>

      <Modal
        visible={addOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAddOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalSheet}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              bounces={false}
              contentContainerStyle={{ gap: SPACING.md }}
            >
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Add TRON Contact</Text>
                <Pressable onPress={() => setAddOpen(false)}>
                  <Ionicons name="close" size={22} color={COLORS.textSecondary} />
                </Pressable>
              </View>

              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Contact Name (e.g. Exchange Deposit)"
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
              />

              <View style={styles.addrRow}>
                <TextInput
                  value={address}
                  onChangeText={setAddress}
                  placeholder="TRON Address (T...)"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[styles.input, { flex: 1 }]}
                />
                <Pressable onPress={() => setScannerOpen(true)} style={styles.scanBtn}>
                  <Ionicons name="qr-code-outline" size={20} color={COLORS.text} />
                </Pressable>
              </View>
              {address.length > 0 && !addrValid ? (
                <Text style={styles.errText}>Invalid TRON Base58Check address</Text>
              ) : null}

              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="Optional note"
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
              />

              <Pressable
                disabled={!canSave}
                onPress={handleSave}
                style={[styles.saveBtn, !canSave && { opacity: 0.45 }]}
              >
                <Text style={styles.saveBtnText}>Save Contact</Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <QrScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScannedAddress={(addr) => setAddress(addr)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { padding: SPACING.lg, gap: SPACING.sm, flexGrow: 1 },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 72,
    gap: SPACING.sm,
  },
  emptyTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  emptyDesc: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    textAlign: 'center',
    maxWidth: 260,
  },
  contactCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 5,
  },
  contactTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  contactName: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  contactActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sendChip: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  sendChipText: { color: COLORS.primary, fontSize: 12, fontWeight: '700' },
  iconAction: { padding: 4 },
  contactAddr: { color: COLORS.textSecondary, fontSize: 13, fontFamily: 'monospace' },
  contactNote: { color: COLORS.textMuted, fontSize: 12 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.bgElevated,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  input: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: 13,
    color: COLORS.text,
    fontSize: 14,
  },
  addrRow: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'center' },
  scanBtn: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errText: { color: COLORS.danger, fontSize: 12.5 },
  saveBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    paddingVertical: 15,
    alignItems: 'center',
  },
  saveBtnText: { color: COLORS.white, fontSize: 15, fontWeight: '700' },
});
