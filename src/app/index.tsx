import { Redirect } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PinPad } from '../components/PinPad';
import { TronLogo } from '../components/TronLogo';
import { COLORS, SPACING } from '../constants/theme';
import { useWallet } from '../context/WalletContext';

export default function IndexGate() {
  const {
    isHydrated,
    hasWallet,
    isUnlocked,
    security,
    biometricsSupported,
    unlockWithPin,
    unlockWithBiometrics,
  } = useWallet();

  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const verifyLockRef = useRef(false);

  useEffect(() => {
    if (
      isHydrated &&
      hasWallet &&
      !isUnlocked &&
      security.biometricsEnabled &&
      biometricsSupported
    ) {
      const timer = setTimeout(() => {
        unlockWithBiometrics().catch(() => {});
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [
    isHydrated,
    hasWallet,
    isUnlocked,
    security.biometricsEnabled,
    biometricsSupported,
    unlockWithBiometrics,
  ]);

  const handlePinChange = async (next: string) => {
    if (verifyLockRef.current || verifying) return;
    setError(null);
    setPin(next);
    if (next.length === 6) {
      verifyLockRef.current = true;
      setVerifying(true);
      try {
        const ok = await unlockWithPin(next);
        if (!ok) {
          setError('Incorrect PIN. Please try again.');
          setPin('');
        }
      } finally {
        setVerifying(false);
        verifyLockRef.current = false;
      }
    }
  };

  if (!isHydrated) {
    return (
      <View style={styles.splash}>
        <TronLogo size={76} />
        <Text style={styles.splashTitle}>Tron Safe Wallet</Text>
        <ActivityIndicator color={COLORS.primary} style={{ marginTop: SPACING.lg }} />
      </View>
    );
  }

  if (!hasWallet) {
    return <Redirect href="/(onboarding)/welcome" />;
  }

  if (isUnlocked) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <SafeAreaView style={styles.lockContainer}>
      <View style={styles.brandRow}>
        <TronLogo size={92} />
        <Text style={styles.brandText}>Tron Safe Wallet</Text>
      </View>
      <PinPad
        title="Unlock Vault"
        subtitle="Enter your 6-digit security PIN to access your TRON assets"
        pin={pin}
        error={error}
        disabled={verifying}
        showBiometrics={security.biometricsEnabled && biometricsSupported}
        onBiometricsPress={() => {
          unlockWithBiometrics().catch(() => {});
        }}
        onChangePin={handlePinChange}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  splashTitle: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  lockContainer: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  brandRow: {
    alignItems: 'center',
    paddingTop: SPACING.xxl,
    gap: SPACING.sm,
  },
  brandText: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
});
