import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PinPad } from '../../components/PinPad';
import { TRON_NETWORKS } from '../../constants/networks';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { useWallet } from '../../context/WalletContext';

export default function ResourcesScreen() {
  const {
    balances,
    resources,
    networkId,
    refreshWalletData,
    verifyPin,
    stakeTrx,
    unstakeTrx,
    withdrawUnstakedTrx,
  } = useWallet();

  const [mode, setMode] = useState<'stake' | 'unstake'>('stake');
  const [resource, setResource] = useState<'ENERGY' | 'BANDWIDTH'>('ENERGY');
  const [amountStr, setAmountStr] = useState('');
  const [manualRefreshing, setManualRefreshing] = useState(false);

  const handleManualRefresh = async () => {
    setManualRefreshing(true);
    try {
      await refreshWalletData();
    } finally {
      setManualRefreshing(false);
    }
  };
  const [pinAction, setPinAction] = useState<'stake' | 'unstake' | 'withdraw' | null>(null);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const trxBalance = useMemo(
    () => balances.find((b) => b.isNative)?.balanceNumber ?? 0,
    [balances]
  );

  const totalBwLimit = resources.freeNetLimit + resources.netLimit;
  const totalBwAvail = Math.max(
    0,
    resources.freeNetLimit - resources.freeNetUsed + (resources.netLimit - resources.netUsed)
  );
  const bwPct = totalBwLimit > 0 ? Math.min(100, (totalBwAvail / totalBwLimit) * 100) : 0;

  const energyAvail = Math.max(0, resources.energyLimit - resources.energyUsed);
  const energyPct =
    resources.energyLimit > 0 ? Math.min(100, (energyAvail / resources.energyLimit) * 100) : 0;

  const parsedAmt = Number(amountStr);
  const canSubmit = Number.isFinite(parsedAmt) && parsedAmt >= 1;

  const handlePinChange = async (next: string) => {
    if (submitLockRef.current || submitting) return;
    setPinError(null);
    setPin(next);
    if (next.length === 6) {
      submitLockRef.current = true;
      setSubmitting(true);
      try {
        const ok = await verifyPin(next);
        if (!ok) {
          setPinError('Incorrect PIN');
          setPin('');
          return;
        }
        if (pinAction === 'withdraw') {
          const res = await withdrawUnstakedTrx();
          setPinAction(null);
          setPin('');
          setStatusMsg({
            type: 'ok',
            text: `Withdrew expired unstake to wallet! Tx: ${res.txID.slice(0, 12)}...`,
          });
        } else {
          const res =
            mode === 'stake'
              ? await stakeTrx(amountStr.trim(), resource)
              : await unstakeTrx(amountStr.trim(), resource);
          setPinAction(null);
          setPin('');
          setAmountStr('');
          setStatusMsg({
            type: 'ok',
            text:
              mode === 'stake'
                ? `Staked ${parsedAmt} TRX for ${resource}. Tx: ${res.txID.slice(0, 12)}...`
                : `Unstaked ${parsedAmt} TRX from ${resource} (14-day unbonding started). Tx: ${res.txID.slice(0, 12)}...`,
          });
        }
      } catch (err) {
        setPinAction(null);
        setPin('');
        setStatusMsg({
          type: 'err',
          text: err instanceof Error ? err.message : 'Stake 2.0 transaction failed',
        });
      } finally {
        setSubmitting(false);
        submitLockRef.current = false;
      }
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'android' ? 'height' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets
          refreshControl={
            <RefreshControl
              refreshing={manualRefreshing}
              onRefresh={handleManualRefresh}
              tintColor={COLORS.primary}
            />
          }
        >
        <View style={styles.header}>
          <Text style={styles.title}>TRON Resources</Text>
          <Text style={styles.netTag}>{TRON_NETWORKS[networkId].shortName}</Text>
        </View>

        {/* Overview Cards */}
        <View style={styles.metersCard}>
          <View style={styles.meterItem}>
            <View style={styles.meterHeader}>
              <View style={styles.meterTitleRow}>
                <Ionicons name="speedometer-outline" size={18} color={COLORS.accent} />
                <Text style={styles.meterTitle}>Bandwidth</Text>
              </View>
              <Text style={styles.meterNumbers}>
                {totalBwAvail.toLocaleString()} / {totalBwLimit.toLocaleString()}
              </Text>
            </View>
            <View style={styles.barBg}>
              <View style={[styles.barFill, { width: `${bwPct}%`, backgroundColor: COLORS.accent }]} />
            </View>
            <Text style={styles.meterSub}>
              Staked for Bandwidth: {resources.stakedBandwidthTrx.toLocaleString()} TRX (+600 free daily)
            </Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.meterItem}>
            <View style={styles.meterHeader}>
              <View style={styles.meterTitleRow}>
                <Ionicons name="flash-outline" size={18} color={COLORS.warning} />
                <Text style={styles.meterTitle}>Energy</Text>
              </View>
              <Text style={styles.meterNumbers}>
                {energyAvail.toLocaleString()} / {resources.energyLimit.toLocaleString()}
              </Text>
            </View>
            <View style={styles.barBg}>
              <View
                style={[styles.barFill, { width: `${energyPct}%`, backgroundColor: COLORS.warning }]}
              />
            </View>
            <Text style={styles.meterSub}>
              Staked for Energy: {resources.stakedEnergyTrx.toLocaleString()} TRX · TRON Power: {resources.tronPower.toLocaleString()}
            </Text>
          </View>
        </View>

        {/* Pending Unstake / 14-day Unbonding Card */}
        {resources.pendingUnstakeTrx > 0 || resources.withdrawableUnstakeTrx > 0 ? (
          <View style={styles.unbondCard}>
            <View style={styles.unbondHeader}>
              <Ionicons name="time-outline" size={18} color={COLORS.warning} />
              <Text style={styles.unbondTitle}>Unstaking Cooldown (14 Days)</Text>
            </View>
            {resources.pendingUnstakeTrx > 0 ? (
              <Text style={styles.unbondText}>
                Unbonding: {resources.pendingUnstakeTrx.toLocaleString()} TRX
                {resources.nextUnstakeUnlockTime
                  ? ` · Ready ${new Date(resources.nextUnstakeUnlockTime).toLocaleDateString()}`
                  : ''}
              </Text>
            ) : null}
            {resources.withdrawableUnstakeTrx > 0 ? (
              <View style={styles.withdrawRow}>
                <Text style={styles.withdrawReadyText}>
                  Ready to withdraw: {resources.withdrawableUnstakeTrx.toLocaleString()} TRX
                </Text>
                <Pressable
                  onPress={() => {
                    setPin('');
                    setPinError(null);
                    setPinAction('withdraw');
                  }}
                  style={styles.withdrawBtn}
                >
                  <Text style={styles.withdrawBtnText}>Withdraw TRX</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Stake 2.0 Box */}
        <View style={styles.stakeCard}>
          <Text style={styles.stakeHeading}>Stake 2.0 Manager</Text>
          <Text style={styles.stakeHint}>
            Stake TRX to earn Energy (reduces TRC-20 USDT fees) or Bandwidth, plus TRON Power voting rights.
          </Text>

          <View style={styles.toggleRow}>
            {(['stake', 'unstake'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => {
                  setMode(m);
                  setStatusMsg(null);
                }}
                style={[styles.toggleBtn, mode === m && styles.toggleBtnActive]}
              >
                <Text style={[styles.toggleText, mode === m && styles.toggleTextActive]}>
                  {m === 'stake' ? 'Stake TRX' : 'Unstake TRX'}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.fieldLabel}>Target Resource</Text>
          <View style={styles.resRow}>
            {(['ENERGY', 'BANDWIDTH'] as const).map((r) => (
              <Pressable
                key={r}
                onPress={() => setResource(r)}
                style={[styles.resCard, resource === r && styles.resCardActive]}
              >
                <Ionicons
                  name={r === 'ENERGY' ? 'flash' : 'speedometer'}
                  size={20}
                  color={r === 'ENERGY' ? COLORS.warning : COLORS.accent}
                />
                <Text style={styles.resCardTitle}>
                  {r === 'ENERGY' ? 'Energy' : 'Bandwidth'}
                </Text>
                <Text style={styles.resCardDesc}>
                  {r === 'ENERGY' ? 'TRC-20 Smart Contracts' : 'Standard TRX Transfers'}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.amountHeader}>
            <Text style={styles.fieldLabel}>Amount (TRX)</Text>
            <Text style={styles.availLabel}>
              {mode === 'stake'
                ? `Available: ${trxBalance.toLocaleString()} TRX`
                : `Staked ${resource === 'ENERGY' ? 'Energy' : 'BW'}: ${
                    resource === 'ENERGY'
                      ? resources.stakedEnergyTrx
                      : resources.stakedBandwidthTrx
                  } TRX`}
            </Text>
          </View>

          <View style={styles.amountInputBox}>
            <TextInput
              value={amountStr}
              onChangeText={(txt) => {
                setAmountStr(txt);
                setStatusMsg(null);
              }}
              onSubmitEditing={() => Keyboard.dismiss()}
              returnKeyType="done"
              placeholder="Minimum 1 TRX"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="decimal-pad"
              style={styles.input}
            />
            <Pressable
              onPress={() => {
                const maxVal =
                  mode === 'stake'
                    ? trxBalance > 1
                      ? Number((trxBalance - 1).toFixed(6))
                      : trxBalance
                    : resource === 'ENERGY'
                    ? resources.stakedEnergyTrx
                    : resources.stakedBandwidthTrx;
                setAmountStr(maxVal > 0 ? String(maxVal) : '0');
                setStatusMsg(null);
              }}
              style={styles.maxBtn}
            >
              <Text style={styles.maxBtnText}>MAX</Text>
            </Pressable>
          </View>

          {statusMsg ? (
            <View
              style={[
                styles.statusBox,
                {
                  backgroundColor:
                    statusMsg.type === 'ok' ? COLORS.successSoft : COLORS.dangerSoft,
                },
              ]}
            >
              <Text
                style={{
                  color: statusMsg.type === 'ok' ? COLORS.success : '#FCA5A5',
                  fontSize: 13,
                }}
              >
                {statusMsg.text}
              </Text>
            </View>
          ) : null}

          <Pressable
            disabled={!canSubmit}
            onPress={() => {
              setPin('');
              setPinError(null);
              setPinAction(mode);
            }}
            style={[styles.submitBtn, !canSubmit && { opacity: 0.4 }]}
          >
            <Text style={styles.submitBtnText}>
              {mode === 'stake' ? `Stake TRX for ${resource}` : `Unstake TRX from ${resource}`}
            </Text>
          </Pressable>
          {mode === 'unstake' ? (
            <Text style={styles.unbondNote}>
              Note: Unstaked TRX enters a 14-day TRON Stake 2.0 cooldown before it can be withdrawn to your spendable balance.
            </Text>
          ) : null}
        </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={Boolean(pinAction)}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!submitting) setPinAction(null);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Authorize Stake 2.0</Text>
              {!submitting ? (
                <Pressable onPress={() => setPinAction(null)}>
                  <Ionicons name="close" size={22} color={COLORS.textSecondary} />
                </Pressable>
              ) : null}
            </View>

            {submitting ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="large" color={COLORS.primary} />
                <Text style={styles.loadingText}>Broadcasting transaction...</Text>
              </View>
            ) : (
              <PinPad
                compact
                title="Enter Security PIN"
                subtitle={
                  pinAction === 'withdraw'
                    ? `Withdraw ${resources.withdrawableUnstakeTrx} TRX to wallet`
                    : `${mode === 'stake' ? 'Stake' : 'Unstake'} ${amountStr} TRX (${resource})`
                }
                pin={pin}
                error={pinError}
                disabled={submitting}
                onChangePin={handlePinChange}
                onDone={() => handlePinChange(pin)}
              />
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: SPACING.xxl },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  metersCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  meterItem: { gap: 8 },
  meterHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meterTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meterTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  meterNumbers: { color: COLORS.text, fontSize: 13.5, fontWeight: '700' },
  barBg: {
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.bgElevated,
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 4 },
  meterSub: { color: COLORS.textSecondary, fontSize: 12 },
  divider: { height: 1, backgroundColor: COLORS.border },
  stakeCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  stakeHeading: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  stakeHint: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 19 },
  toggleRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADIUS.md,
    padding: 4,
  },
  toggleBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: RADIUS.sm },
  toggleBtnActive: { backgroundColor: COLORS.cardHighlight },
  toggleText: { color: COLORS.textSecondary, fontSize: 14, fontWeight: '600' },
  toggleTextActive: { color: COLORS.text },
  fieldLabel: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  resRow: { flexDirection: 'row', gap: SPACING.sm },
  resCard: {
    flex: 1,
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 4,
  },
  resCardActive: { borderColor: COLORS.primary, backgroundColor: COLORS.cardHighlight },
  resCardTitle: { color: COLORS.text, fontSize: 14, fontWeight: '700', marginTop: 4 },
  resCardDesc: { color: COLORS.textMuted, fontSize: 11.5 },
  amountHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  availLabel: { color: COLORS.textMuted, fontSize: 12 },
  amountInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    gap: SPACING.sm,
  },
  input: {
    flex: 1,
    paddingVertical: 13,
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
  },
  maxBtn: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  maxBtnText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  statusBox: { borderRadius: RADIUS.md, padding: SPACING.md },
  submitBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    paddingVertical: 15,
    alignItems: 'center',
  },
  submitBtnText: { color: COLORS.white, fontSize: 15, fontWeight: '700' },
  unbondNote: {
    color: COLORS.textMuted,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
  },
  unbondCard: {
    backgroundColor: COLORS.warningSoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    padding: SPACING.md,
    gap: 6,
  },
  unbondHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  unbondTitle: { color: COLORS.warning, fontSize: 14, fontWeight: '700' },
  unbondText: { color: '#FDE68A', fontSize: 13 },
  withdrawRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    gap: SPACING.sm,
  },
  withdrawReadyText: { color: COLORS.success, fontSize: 13, fontWeight: '700', flex: 1 },
  withdrawBtn: {
    backgroundColor: COLORS.success,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
  },
  withdrawBtnText: { color: COLORS.white, fontSize: 12.5, fontWeight: '700' },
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
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  loadingText: { color: COLORS.textSecondary, fontSize: 14 },
});
