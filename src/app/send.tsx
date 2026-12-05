import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PinPad } from '../components/PinPad';
import { QrScannerModal } from '../components/QrScannerModal';
import { ScreenHeader } from '../components/ScreenHeader';
import { TokenIcon } from '../components/TokenIcon';
import { TRON_NETWORKS } from '../constants/networks';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { useWallet } from '../context/WalletContext';
import { parseTokenAmountToRaw } from '../services/tron/abi';
import { estimateFeeSummary } from '../services/tron/api';
import { isValidTronAddress, shortenAddress } from '../services/tron/crypto';

export default function SendScreen() {
  const { contractAddress, recipient, lockToken } = useLocalSearchParams<{
    contractAddress?: string;
    recipient?: string;
    lockToken?: string;
  }>();
  const isTokenLocked = lockToken === '1' && Boolean(contractAddress);

  const {
    activeAccount,
    networkId,
    balances,
    resources,
    contacts,
    verifyPin,
    sendAsset,
  } = useWallet();

  const [selectedContract, setSelectedContract] = useState(contractAddress || 'TRX');
  const [toAddress, setToAddress] = useState(recipient || '');
  const [amountStr, setAmountStr] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [contactsOpen, setContactsOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pinStep, setPinStep] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [authorizing, setAuthorizing] = useState(false);
  const submitLockRef = useRef(false);
  const [txError, setTxError] = useState<string | null>(null);
  const [sentTxId, setSentTxId] = useState<string | null>(null);

  const nonZeroTokens = useMemo(() => {
    const filtered = balances.filter((b) => {
      try {
        return BigInt(b.balanceRaw || '0') > 0n;
      } catch {
        return b.balanceNumber > 0;
      }
    });
    return filtered.length > 0 ? filtered : balances.slice(0, 1);
  }, [balances]);

  const selectedToken = useMemo(
    () =>
      nonZeroTokens.find((b) => b.contractAddress === selectedContract) ??
      balances.find((b) => b.contractAddress === selectedContract) ??
      nonZeroTokens[0] ??
      balances[0],
    [balances, nonZeroTokens, selectedContract]
  );

  const addressValid = isValidTronAddress(toAddress.trim());
  const isSelfTransfer =
    Boolean(activeAccount) && toAddress.trim() === activeAccount?.address;

  const amountValidation = useMemo(() => {
    if (!amountStr.trim() || !selectedToken) return { valid: false, error: null };
    try {
      const raw = parseTokenAmountToRaw(amountStr, selectedToken.decimals);
      if (raw <= 0n) return { valid: false, error: 'Amount must be greater than 0' };
      const availRaw = BigInt(selectedToken.balanceRaw || '0');
      if (raw > availRaw) {
        return { valid: false, error: `Insufficient ${selectedToken.symbol} balance` };
      }
      return { valid: true, error: null };
    } catch (err) {
      return {
        valid: false,
        error: err instanceof Error ? err.message : 'Invalid amount',
      };
    }
  }, [amountStr, selectedToken]);

  const feeEstimate = useMemo(
    () => estimateFeeSummary(resources, Boolean(selectedToken && !selectedToken.isNative)),
    [resources, selectedToken]
  );

  const usdEstimate = useMemo(() => {
    const num = Number(amountStr);
    if (!selectedToken || !Number.isFinite(num) || num <= 0) return 0;
    return num * selectedToken.usdPrice;
  }, [amountStr, selectedToken]);

  const canReview = addressValid && amountValidation.valid && Boolean(selectedToken);

  const handlePaste = async () => {
    const clip = await Clipboard.getStringAsync();
    if (clip) {
      setToAddress(clip.trim());
      setTxError(null);
    }
  };

  const handleMax = () => {
    handleQuickPercent(100);
  };

  const handleQuickPercent = (pct: number) => {
    if (!selectedToken) return;
    const raw = BigInt(selectedToken.balanceRaw || '0');
    if (raw <= 0n) {
      setAmountStr('0');
      return;
    }
    let usable = (raw * BigInt(pct)) / 100n;
    if (pct === 100 && selectedToken.isNative) {
      const reserve = BigInt(Math.ceil(feeEstimate.estimatedBurnTrx * 1_000_000));
      usable = raw > reserve ? raw - reserve : raw;
    }
    const decimals = selectedToken.decimals;
    const divisor = 10n ** BigInt(decimals);
    const whole = usable / divisor;
    const frac =
      decimals > 0
        ? (usable % divisor).toString().padStart(decimals, '0').replace(/0+$/, '')
        : '';
    setAmountStr(frac ? `${whole}.${frac}` : whole.toString());
    setTxError(null);
  };

  const handlePinInput = async (next: string) => {
    if (submitLockRef.current || sending || authorizing) return;
    setPinError(null);
    setPin(next);
    if (next.length === 6) {
      submitLockRef.current = true;
      setAuthorizing(true);
      try {
        const ok = await verifyPin(next);
        if (!ok) {
          setPinError('Incorrect PIN');
          setPin('');
          return;
        }
        await executeTransfer();
      } finally {
        setAuthorizing(false);
        submitLockRef.current = false;
      }
    }
  };

  const executeTransfer = async () => {
    if (!selectedToken) return;
    setSending(true);
    setTxError(null);
    try {
      const res = await sendAsset({
        token: selectedToken,
        toAddress: toAddress.trim(),
        amountStr: amountStr.trim(),
      });
      setConfirmOpen(false);
      setPinStep(false);
      setPin('');
      setSentTxId(res.txID);
    } catch (err) {
      setPinStep(false);
      setPin('');
      setConfirmOpen(false);
      setTxError(err instanceof Error ? err.message : 'Transaction broadcast failed');
    } finally {
      setSending(false);
    }
  };

  const network = TRON_NETWORKS[networkId];

  if (sentTxId) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScreenHeader title="Transfer Sent" onBack={() => router.back()} />
        <View style={styles.successWrap}>
          <View style={styles.successCircle}>
            <Ionicons name="checkmark" size={44} color={COLORS.success} />
          </View>
          <Text style={styles.successTitle}>Transaction Broadcasted</Text>
          <Text style={styles.successSubtitle}>
            Sent {amountStr} {selectedToken?.symbol} on {network.name}
          </Text>

          <View style={styles.txHashBox}>
            <Text style={styles.txHashLabel}>Transaction Hash (txID)</Text>
            <Text style={styles.txHashValue}>{sentTxId}</Text>
          </View>

          <Pressable
            onPress={() => Linking.openURL(`${network.explorerUrl}/#/transaction/${sentTxId}`)}
            style={styles.explorerBtn}
          >
            <Ionicons name="open-outline" size={18} color={COLORS.accent} />
            <Text style={styles.explorerBtnText}>View on TronScan</Text>
          </Pressable>

          <Pressable onPress={() => router.back()} style={styles.doneBtn}>
            <Text style={styles.doneBtnText}>Back to Wallet</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScreenHeader title={isTokenLocked && selectedToken ? `Send ${selectedToken.symbol}` : 'Send Assets'} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Token Selector */}
        {isTokenLocked && selectedToken ? (
          <View style={styles.lockedTokenCard}>
            <TokenIcon
              symbol={selectedToken.symbol}
              color={selectedToken.color}
              size={34}
              logoURI={selectedToken.logoURI}
              contractAddress={selectedToken.contractAddress}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.tokenChipSym}>
                {selectedToken.name} ({selectedToken.symbol})
              </Text>
              <Text style={styles.tokenChipBal}>
                Available: {selectedToken.balanceFormatted} {selectedToken.symbol} · {network.shortName}
              </Text>
            </View>
          </View>
        ) : (
          <>
            <Text style={styles.fieldLabel}>Select Asset ({network.shortName})</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tokenStrip}>
              {nonZeroTokens.map((item) => {
                const active = item.contractAddress === selectedToken?.contractAddress;
                return (
                  <Pressable
                    key={item.contractAddress}
                    onPress={() => {
                      setSelectedContract(item.contractAddress);
                      setTxError(null);
                    }}
                    style={[styles.tokenChip, active && styles.tokenChipActive]}
                  >
                    <TokenIcon
                      symbol={item.symbol}
                      color={item.color}
                      size={26}
                      logoURI={item.logoURI}
                      contractAddress={item.contractAddress}
                    />
                    <View>
                      <Text style={styles.tokenChipSym}>{item.symbol}</Text>
                      <Text style={styles.tokenChipBal}>{item.balanceFormatted}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        )}

        {/* Recipient Address */}
        <View style={styles.fieldHeader}>
          <Text style={styles.fieldLabel}>Recipient Address</Text>
          <View style={styles.fieldTools}>
            <Pressable onPress={() => setContactsOpen(true)} style={styles.toolChip}>
              <Ionicons name="people-outline" size={14} color={COLORS.accent} />
              <Text style={[styles.toolChipText, { color: COLORS.accent }]}>Contacts</Text>
            </Pressable>
            <Pressable onPress={() => setScannerOpen(true)} style={styles.toolChip}>
              <Ionicons name="qr-code-outline" size={14} color={COLORS.text} />
              <Text style={[styles.toolChipText, { color: COLORS.text }]}>Scan</Text>
            </Pressable>
          </View>
        </View>

        <View
          style={[
            styles.addressInputBox,
            toAddress.length > 0 && !addressValid && { borderColor: COLORS.danger },
            addressValid && { borderColor: COLORS.success },
          ]}
        >
          <TextInput
            value={toAddress}
            onChangeText={(txt) => {
              setToAddress(txt);
              setTxError(null);
            }}
            placeholder="TRON address (starts with T...)"
            placeholderTextColor={COLORS.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.addressInputField}
          />
          {toAddress.length > 0 ? (
            <Pressable
              onPress={() => {
                setToAddress('');
                setTxError(null);
              }}
              style={styles.clearAddrBtn}
            >
              <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
            </Pressable>
          ) : null}
          <Pressable onPress={handlePaste} style={styles.pasteInlineBtn}>
            <Text style={styles.pasteInlineText}>PASTE</Text>
          </Pressable>
        </View>
        {toAddress.length > 0 && !addressValid ? (
          <Text style={styles.inlineError}>Invalid TRON Base58Check address</Text>
        ) : isSelfTransfer ? (
          <Text style={styles.inlineWarn}>Note: Recipient matches your active address</Text>
        ) : null}

        {/* Amount */}
        <View style={styles.fieldHeader}>
          <Text style={styles.fieldLabel}>Amount</Text>
          <Text style={styles.availText}>
            Available: {selectedToken?.balanceFormatted ?? '0'} {selectedToken?.symbol ?? ''}
          </Text>
        </View>

        <View style={styles.amountBox}>
          <TextInput
            value={amountStr}
            onChangeText={(txt) => {
              setAmountStr(txt);
              setTxError(null);
            }}
            onSubmitEditing={() => Keyboard.dismiss()}
            returnKeyType="done"
            placeholder="0.00"
            placeholderTextColor={COLORS.textMuted}
            keyboardType="decimal-pad"
            style={styles.amountInput}
          />
          <Pressable onPress={handleMax} style={styles.maxBtn}>
            <Text style={styles.maxBtnText}>MAX</Text>
          </Pressable>
        </View>

        <View style={styles.amountMetaRow}>
          <Text style={styles.usdText}>
            {usdEstimate > 0 ? `≈ $${usdEstimate.toFixed(2)} USD` : ' '}
          </Text>
          {amountValidation.error ? (
            <Text style={styles.inlineError}>{amountValidation.error}</Text>
          ) : null}
        </View>

        {/* Fee Estimate */}
        <View style={styles.feeCard}>
          <View style={styles.feeRow}>
            <Text style={styles.feeLabel}>Estimated Bandwidth</Text>
            <Text style={styles.feeVal}>{feeEstimate.bandwidthNeeded} BW</Text>
          </View>
          {feeEstimate.energyNeeded > 0 ? (
            <View style={styles.feeRow}>
              <Text style={styles.feeLabel}>Estimated Energy</Text>
              <Text style={styles.feeVal}>{feeEstimate.energyNeeded.toLocaleString()} Energy</Text>
            </View>
          ) : null}
          <View style={styles.feeRow}>
            <Text style={styles.feeLabel}>Estimated TRX Burn</Text>
            <Text style={styles.feeVal}>~{feeEstimate.estimatedBurnTrx} TRX</Text>
          </View>
          <Text style={styles.feeNote}>{feeEstimate.note}</Text>
        </View>

        {txError ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={18} color={COLORS.danger} />
            <Text style={styles.errorText}>{txError}</Text>
          </View>
        ) : null}

        <Pressable
          disabled={!canReview}
          onPress={() => {
            setPinStep(false);
            setPin('');
            setPinError(null);
            setConfirmOpen(true);
          }}
          style={[styles.reviewBtn, !canReview && { opacity: 0.4 }]}
        >
          <Text style={styles.reviewBtnText}>Review Transfer</Text>
        </Pressable>
      </ScrollView>

      {/* QR Scanner */}
      <QrScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScannedAddress={(addr) => setToAddress(addr)}
      />

      {/* Contacts Picker Modal */}
      <Modal
        visible={contactsOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setContactsOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setContactsOpen(false)}>
          <Pressable style={[styles.modalSheet, styles.contactsSheet]} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Contact</Text>
              <Pressable onPress={() => setContactsOpen(false)} style={styles.sheetCloseBtn}>
                <Ionicons name="close" size={20} color={COLORS.textSecondary} />
              </Pressable>
            </View>
            {contacts.length === 0 ? (
              <View style={styles.emptyContactsBox}>
                <Ionicons name="people-outline" size={38} color={COLORS.textMuted} />
                <Text style={styles.emptyContacts}>
                  No saved contacts yet. Save trusted TRON addresses in your Address Book.
                </Text>
                <Pressable
                  onPress={() => {
                    setContactsOpen(false);
                    router.push('/address-book');
                  }}
                  style={styles.openAddressBookBtn}
                >
                  <Ionicons name="add-circle-outline" size={18} color={COLORS.white} />
                  <Text style={styles.openAddressBookText}>Open Address Book</Text>
                </Pressable>
              </View>
            ) : (
              <ScrollView
                style={{ maxHeight: 360 }}
                contentContainerStyle={{ gap: SPACING.sm, paddingBottom: SPACING.sm }}
                showsVerticalScrollIndicator={false}
              >
                {contacts.map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => {
                      setToAddress(c.address);
                      setTxError(null);
                      setContactsOpen(false);
                    }}
                    style={({ pressed }) => [styles.contactItem, pressed && { opacity: 0.8 }]}
                  >
                    <View style={styles.contactAvatar}>
                      <Text style={styles.contactAvatarText}>
                        {c.name.trim().slice(0, 2).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.contactName} numberOfLines={1}>
                        {c.name}
                      </Text>
                      <Text style={styles.contactAddr}>{shortenAddress(c.address, 10, 8)}</Text>
                      {c.note ? (
                        <Text style={styles.contactNote} numberOfLines={1}>
                          {c.note}
                        </Text>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Confirm & Sign Modal */}
      <Modal
        visible={confirmOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!sending) setConfirmOpen(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {pinStep ? 'Authorize Signing' : 'Confirm Transaction'}
              </Text>
              {!sending ? (
                <Pressable onPress={() => setConfirmOpen(false)}>
                  <Ionicons name="close" size={22} color={COLORS.textSecondary} />
                </Pressable>
              ) : null}
            </View>

            {sending ? (
              <View style={styles.signingWrap}>
                <ActivityIndicator size="large" color={COLORS.primary} />
                <Text style={styles.signingText}>
                  Signing locally & broadcasting to {network.shortName}...
                </Text>
              </View>
            ) : pinStep ? (
              <PinPad
                compact
                title="Enter Security PIN"
                subtitle={`Sign transfer of ${amountStr} ${selectedToken?.symbol}`}
                pin={pin}
                error={pinError}
                disabled={sending || authorizing}
                onChangePin={handlePinInput}
                onDone={() => handlePinInput(pin)}
              />
            ) : (
              <View style={styles.summaryList}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryKey}>Amount</Text>
                  <Text style={styles.summaryValHighlight}>
                    {amountStr} {selectedToken?.symbol}
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryKey}>Network</Text>
                  <Text style={styles.summaryVal}>{network.name}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryKey}>From</Text>
                  <Text style={styles.summaryVal}>
                    {activeAccount ? shortenAddress(activeAccount.address, 8, 6) : ''}
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryKey}>To</Text>
                  <Text style={styles.summaryVal}>{shortenAddress(toAddress.trim(), 8, 6)}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryKey}>Est. Network Burn</Text>
                  <Text style={styles.summaryVal}>~{feeEstimate.estimatedBurnTrx} TRX</Text>
                </View>

                <Pressable
                  onPress={() => setPinStep(true)}
                  style={styles.confirmBtn}
                >
                  <Ionicons name="shield-checkmark" size={18} color={COLORS.white} />
                  <Text style={styles.confirmBtnText}>Sign & Broadcast</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: SPACING.xl, gap: SPACING.md },
  fieldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.xs,
  },
  fieldLabel: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '700' },
  fieldTools: { flexDirection: 'row', gap: 6 },
  toolChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  toolChipText: { color: COLORS.primary, fontSize: 12, fontWeight: '700' },
  tokenStrip: { gap: SPACING.sm, paddingVertical: 4 },
  tokenChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  tokenChipActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.cardHighlight,
  },
  tokenChipSym: { color: COLORS.text, fontSize: 13.5, fontWeight: '700' },
  tokenChipBal: { color: COLORS.textSecondary, fontSize: 11.5 },
  lockedTokenCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  addressInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingLeft: SPACING.md,
    paddingRight: SPACING.sm,
    gap: 6,
  },
  addressInputField: {
    flex: 1,
    paddingVertical: 14,
    color: COLORS.text,
    fontSize: 14,
    fontFamily: 'monospace',
  },
  clearAddrBtn: {
    padding: 4,
  },
  pasteInlineBtn: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  pasteInlineText: {
    color: COLORS.primary,
    fontSize: 11.5,
    fontWeight: '800',
  },
  inlineError: { color: COLORS.danger, fontSize: 12.5 },
  inlineWarn: { color: COLORS.warning, fontSize: 12.5 },
  availText: { color: COLORS.textMuted, fontSize: 12 },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
  },
  amountInput: {
    flex: 1,
    paddingVertical: 14,
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '700',
  },
  maxBtn: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  maxBtnText: { color: COLORS.primary, fontSize: 12, fontWeight: '800' },
  amountMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  usdText: { color: COLORS.textSecondary, fontSize: 12.5 },
  feeCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 8,
  },
  feeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  feeLabel: { color: COLORS.textSecondary, fontSize: 13 },
  feeVal: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  feeNote: { color: COLORS.textMuted, fontSize: 12, lineHeight: 17, marginTop: 2 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.dangerSoft,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  errorText: { flex: 1, color: '#FCA5A5', fontSize: 13 },
  reviewBtn: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    paddingVertical: 16,
    alignItems: 'center',
  },
  reviewBtnText: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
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
  contactsSheet: {
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxl + 8,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderLight,
    marginBottom: 4,
  },
  sheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContactsBox: {
    alignItems: 'center',
    paddingVertical: SPACING.xl,
    gap: SPACING.md,
  },
  emptyContacts: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    textAlign: 'center',
    maxWidth: 260,
    lineHeight: 20,
  },
  openAddressBookBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
  },
  openAddressBookText: { color: COLORS.white, fontSize: 14, fontWeight: '700' },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
  },
  contactAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactAvatarText: { color: COLORS.accent, fontSize: 14, fontWeight: '800' },
  contactName: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  contactAddr: { color: COLORS.textSecondary, fontSize: 12.5, fontFamily: 'monospace' },
  contactNote: { color: COLORS.textMuted, fontSize: 11.5 },
  summaryList: { gap: SPACING.md, paddingTop: SPACING.xs },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryKey: { color: COLORS.textSecondary, fontSize: 14 },
  summaryVal: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  summaryValHighlight: { color: COLORS.text, fontSize: 19, fontWeight: '800' },
  confirmBtn: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  confirmBtnText: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
  signingWrap: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: SPACING.lg,
  },
  signingText: { color: COLORS.textSecondary, fontSize: 14, textAlign: 'center' },
  successWrap: {
    flex: 1,
    padding: SPACING.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  successCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: COLORS.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: { color: COLORS.text, fontSize: 24, fontWeight: '800' },
  successSubtitle: { color: COLORS.textSecondary, fontSize: 15, textAlign: 'center' },
  txHashBox: {
    width: '100%',
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 6,
  },
  txHashLabel: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
  txHashValue: { color: COLORS.text, fontSize: 12.5, fontFamily: 'monospace' },
  explorerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  explorerBtnText: { color: COLORS.accent, fontSize: 15, fontWeight: '700' },
  doneBtn: {
    width: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: SPACING.sm,
  },
  doneBtnText: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
});
