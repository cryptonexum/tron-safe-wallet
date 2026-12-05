import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PinPad } from '../../components/PinPad';
import { TRON_NETWORKS } from '../../constants/networks';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { useWallet } from '../../context/WalletContext';
import { TronNetworkId } from '../../types/wallet';

export default function SettingsScreen() {
  const {
    activeAccount,
    accounts,
    networkId,
    security,
    biometricsSupported,
    switchNetwork,
    updateSecurity,
    changePin,
    verifyPin,
    wipeWallet,
  } = useWallet();

  const [pinModalMode, setPinModalMode] = useState<
    'change-old' | 'change-new' | 'change-confirm' | 'wipe' | null
  >(null);
  const [pinInput, setPinInput] = useState('');
  const [oldPinSaved, setOldPinSaved] = useState('');
  const [newPinSaved, setNewPinSaved] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinBusy, setPinBusy] = useState(false);
  const pinLockRef = useRef(false);

  const network = TRON_NETWORKS[networkId];

  const handlePinFlow = async (next: string) => {
    if (pinLockRef.current || pinBusy) return;
    setPinError(null);
    setPinInput(next);
    if (next.length < 6) return;

    pinLockRef.current = true;
    setPinBusy(true);
    try {
      if (pinModalMode === 'change-old') {
        const ok = await verifyPin(next);
        if (!ok) {
          setPinError('Current PIN is incorrect');
          setPinInput('');
          return;
        }
        setOldPinSaved(next);
        setPinInput('');
        setPinModalMode('change-new');
      } else if (pinModalMode === 'change-new') {
        setNewPinSaved(next);
        setPinInput('');
        setPinModalMode('change-confirm');
      } else if (pinModalMode === 'change-confirm') {
        if (next !== newPinSaved) {
          setPinError('New PINs do not match. Try again.');
          setPinInput('');
          return;
        }
        const changed = await changePin(oldPinSaved, next);
        setPinModalMode(null);
        setPinInput('');
        setOldPinSaved('');
        setNewPinSaved('');
        if (changed) {
          Alert.alert('PIN Updated', 'Your 6-digit security PIN has been changed.');
        }
      } else if (pinModalMode === 'wipe') {
        const ok = await verifyPin(next);
        if (!ok) {
          setPinError('Incorrect PIN');
          setPinInput('');
          return;
        }
        await wipeWallet();
        setPinModalMode(null);
        setPinInput('');
        router.replace('/(onboarding)/welcome');
      }
    } finally {
      setPinBusy(false);
      pinLockRef.current = false;
    }
  };

  const confirmWipe = () => {
    Alert.alert(
      'Wipe Tron Safe Wallet?',
      'This will permanently erase all private keys and your recovery phrase from this device. Make sure you have backed up your seed phrase!',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () => {
            setPinInput('');
            setPinError(null);
            setPinModalMode('wipe');
          },
        },
      ]
    );
  };

  const cycleAutoLock = () => {
    const options = [0, 1, 5, 15];
    const idx = options.indexOf(security.autoLockMinutes);
    const next = options[(idx + 1) % options.length];
    updateSecurity({ autoLockMinutes: next });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Settings</Text>

        {/* Network Selector */}
        <Text style={styles.sectionLabel}>TRON NETWORK</Text>
        <View style={styles.card}>
          {(['mainnet', 'shasta', 'nile'] as TronNetworkId[]).map((id, idx) => {
            const net = TRON_NETWORKS[id];
            const selected = id === networkId;
            return (
              <Pressable
                key={id}
                onPress={() => switchNetwork(id)}
                style={[styles.row, idx > 0 && styles.rowBorder]}
              >
                <View style={styles.rowLeft}>
                  <View style={[styles.netDot, { backgroundColor: net.badgeColor }]} />
                  <View>
                    <Text style={styles.rowTitle}>{net.name}</Text>
                    <Text style={styles.rowSub}>{net.rpcUrl}</Text>
                  </View>
                </View>
                {selected ? (
                  <Ionicons name="checkmark-circle" size={22} color={COLORS.primary} />
                ) : null}
              </Pressable>
            );
          })}
          {network.faucetUrl ? (
            <Pressable
              onPress={() => Linking.openURL(network.faucetUrl!)}
              style={[styles.row, styles.rowBorder]}
            >
              <View style={styles.rowLeft}>
                <Ionicons name="water-outline" size={20} color={COLORS.accent} />
                <Text style={[styles.rowTitle, { color: COLORS.accent }]}>
                  Open {network.shortName} Testnet Faucet
                </Text>
              </View>
              <Ionicons name="open-outline" size={18} color={COLORS.accent} />
            </Pressable>
          ) : null}
        </View>

        {/* Wallet & Backup */}
        <Text style={styles.sectionLabel}>WALLET & BACKUP</Text>
        <View style={styles.card}>
          <Pressable onPress={() => router.push('/wallet-manager')} style={styles.row}>
            <View style={styles.rowLeft}>
              <Ionicons name="albums-outline" size={20} color={COLORS.text} />
              <View>
                <Text style={styles.rowTitle}>Wallets & Accounts</Text>
                <Text style={styles.rowSub}>
                  {activeAccount?.name} ({accounts.length} total)
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/backup-reveal')}
            style={[styles.row, styles.rowBorder]}
          >
            <View style={styles.rowLeft}>
              <Ionicons name="key-outline" size={20} color={COLORS.warning} />
              <View>
                <Text style={styles.rowTitle}>Recovery Phrase & Private Key</Text>
                <Text style={styles.rowSub}>View backup protected by PIN</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/address-book')}
            style={[styles.row, styles.rowBorder]}
          >
            <View style={styles.rowLeft}>
              <Ionicons name="people-outline" size={20} color={COLORS.accent} />
              <View>
                <Text style={styles.rowTitle}>Address Book</Text>
                <Text style={styles.rowSub}>Manage saved TRON contacts</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
          </Pressable>
        </View>

        {/* Security */}
        <Text style={styles.sectionLabel}>SECURITY & DISPLAY</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Ionicons name="layers-outline" size={20} color={COLORS.accent} />
              <View>
                <Text style={styles.rowTitle}>Show Zero-Balance Tokens</Text>
                <Text style={styles.rowSub}>Display tokens with 0 balance on Wallet</Text>
              </View>
            </View>
            <Switch
              value={Boolean(security.showZeroBalances)}
              onValueChange={(v) => updateSecurity({ showZeroBalances: v })}
              trackColor={{ false: COLORS.border, true: COLORS.primary }}
              thumbColor={COLORS.white}
            />
          </View>

          {biometricsSupported ? (
            <View style={[styles.row, styles.rowBorder]}>
              <View style={styles.rowLeft}>
                <Ionicons name="finger-print" size={20} color={COLORS.primary} />
                <Text style={styles.rowTitle}>Biometric Unlock</Text>
              </View>
              <Switch
                value={security.biometricsEnabled}
                onValueChange={(v) => updateSecurity({ biometricsEnabled: v })}
                trackColor={{ false: COLORS.border, true: COLORS.primary }}
                thumbColor={COLORS.white}
              />
            </View>
          ) : null}

          <Pressable
            onPress={cycleAutoLock}
            style={[styles.row, styles.rowBorder]}
          >
            <View style={styles.rowLeft}>
              <Ionicons name="timer-outline" size={20} color={COLORS.text} />
              <Text style={styles.rowTitle}>Auto-Lock Timer</Text>
            </View>
            <Text style={styles.valueBadge}>
              {security.autoLockMinutes === 0 ? 'Immediate' : `${security.autoLockMinutes} min`}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setPinInput('');
              setPinError(null);
              setPinModalMode('change-old');
            }}
            style={[styles.row, styles.rowBorder]}
          >
            <View style={styles.rowLeft}>
              <Ionicons name="keypad-outline" size={20} color={COLORS.text} />
              <Text style={styles.rowTitle}>Change Security PIN</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
          </Pressable>
        </View>

        {/* Danger Zone */}
        <Text style={styles.sectionLabel}>DANGER ZONE</Text>
        <View style={styles.card}>
          <Pressable onPress={confirmWipe} style={styles.row}>
            <View style={styles.rowLeft}>
              <Ionicons name="trash-outline" size={20} color={COLORS.danger} />
              <View>
                <Text style={[styles.rowTitle, { color: COLORS.danger }]}>
                  Wipe Wallet from Device
                </Text>
                <Text style={styles.rowSub}>Removes all encrypted keys & settings</Text>
              </View>
            </View>
          </Pressable>
        </View>

        <Text style={styles.version}>Tron Safe Wallet v1.0.0 · Non-Custodial TRON Vault</Text>
      </ScrollView>

      <Modal
        visible={Boolean(pinModalMode)}
        transparent
        animationType="slide"
        onRequestClose={() => setPinModalMode(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {pinModalMode === 'wipe'
                  ? 'Confirm Wallet Wipe'
                  : pinModalMode === 'change-old'
                  ? 'Verify Current PIN'
                  : pinModalMode === 'change-new'
                  ? 'Enter New PIN'
                  : 'Confirm New PIN'}
              </Text>
              <Pressable
                onPress={() => {
                  setPinModalMode(null);
                  setPinInput('');
                  setOldPinSaved('');
                  setNewPinSaved('');
                }}
              >
                <Ionicons name="close" size={22} color={COLORS.textSecondary} />
              </Pressable>
            </View>

            <PinPad
              compact
              title={
                pinModalMode === 'wipe'
                  ? 'Enter PIN to Erase Wallet'
                  : pinModalMode === 'change-old'
                  ? 'Current 6-Digit PIN'
                  : pinModalMode === 'change-new'
                  ? 'New 6-Digit PIN'
                  : 'Re-enter New PIN'
              }
              subtitle={
                pinModalMode === 'wipe'
                  ? 'Ensure you have written down your recovery phrase.'
                  : undefined
              }
              pin={pinInput}
              error={pinError}
              disabled={pinBusy}
              onChangePin={handlePinFlow}
              onDone={() => handlePinFlow(pinInput)}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: SPACING.xxl },
  title: { color: COLORS.text, fontSize: 24, fontWeight: '800', marginBottom: 4 },
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginTop: SPACING.xs,
    marginLeft: 4,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    flex: 1,
  },
  netDot: { width: 10, height: 10, borderRadius: 5 },
  rowTitle: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  rowSub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  valueBadge: {
    color: COLORS.primary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  version: {
    color: COLORS.textMuted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: SPACING.md,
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
    padding: SPACING.xl,
    paddingBottom: SPACING.xxl + 8,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
});
