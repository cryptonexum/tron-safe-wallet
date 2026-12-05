import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PinPad } from '../../components/PinPad';
import { ScreenHeader } from '../../components/ScreenHeader';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { useWallet } from '../../context/WalletContext';

export default function SetupPinScreen() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const { biometricsSupported, setOnboardingDraft } = useWallet();

  const [step, setStep] = useState<'create' | 'confirm' | 'biometrics'>('create');
  const [firstPin, setFirstPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [useBiometrics, setUseBiometrics] = useState(biometricsSupported);

  const proceedNext = (finalPin: string, bioEnabled: boolean) => {
    setOnboardingDraft((prev) => ({
      ...prev,
      pin: finalPin,
      biometricsEnabled: bioEnabled,
    }));
    if (mode === 'import') {
      router.push('/(onboarding)/import-wallet');
    } else {
      router.push('/(onboarding)/create-mnemonic');
    }
  };

  const handleFirstPin = (next: string) => {
    setError(null);
    setFirstPin(next);
    if (next.length === 6) {
      setTimeout(() => setStep('confirm'), 150);
    }
  };

  const handleConfirmPin = (next: string) => {
    setError(null);
    setConfirmPin(next);
    if (next.length === 6) {
      if (next !== firstPin) {
        setError('PINs do not match. Try again.');
        setConfirmPin('');
        return;
      }
      if (biometricsSupported) {
        setStep('biometrics');
      } else {
        proceedNext(next, false);
      }
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScreenHeader
        title="Security Setup"
        onBack={() => {
          if (step === 'confirm') {
            setConfirmPin('');
            setFirstPin('');
            setStep('create');
          } else if (step === 'biometrics') {
            setConfirmPin('');
            setStep('confirm');
          } else {
            router.back();
          }
        }}
      />

      {step === 'create' ? (
        <PinPad
          title="Create a 6-Digit PIN"
          subtitle="This PIN encrypts access to your Tron Safe Wallet and authorizes transfers."
          pin={firstPin}
          error={error}
          onChangePin={handleFirstPin}
        />
      ) : step === 'confirm' ? (
        <PinPad
          title="Confirm Your PIN"
          subtitle="Re-enter your 6-digit PIN to verify."
          pin={confirmPin}
          error={error}
          onChangePin={handleConfirmPin}
        />
      ) : (
        <View style={styles.bioWrap}>
          <View style={styles.bioCard}>
            <View style={styles.bioIcon}>
              <Ionicons name="finger-print" size={44} color={COLORS.primary} />
            </View>
            <Text style={styles.bioTitle}>Enable Biometric Unlock?</Text>
            <Text style={styles.bioDesc}>
              Use Face ID or Fingerprint to unlock your wallet faster while keeping your 6-digit PIN as fallback.
            </Text>

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Biometric Authentication</Text>
              <Switch
                value={useBiometrics}
                onValueChange={setUseBiometrics}
                trackColor={{ false: COLORS.border, true: COLORS.primary }}
                thumbColor={COLORS.white}
              />
            </View>
          </View>

          <Pressable
            onPress={() => proceedNext(confirmPin, useBiometrics)}
            style={({ pressed }) => [styles.continueBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.continueText}>Continue</Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  bioWrap: {
    flex: 1,
    justifyContent: 'space-between',
    padding: SPACING.xl,
  },
  bioCard: {
    marginTop: SPACING.xxl,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.xl,
    alignItems: 'center',
  },
  bioIcon: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.lg,
  },
  bioTitle: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  bioDesc: {
    color: COLORS.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: SPACING.sm,
  },
  switchRow: {
    marginTop: SPACING.xl,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  switchLabel: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '600',
  },
  continueBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    paddingVertical: 16,
    alignItems: 'center',
  },
  continueText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },
});
