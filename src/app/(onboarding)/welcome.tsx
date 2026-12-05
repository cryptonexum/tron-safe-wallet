import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TronLogo } from '../../components/TronLogo';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { useWallet } from '../../context/WalletContext';

const FEATURES = [
  {
    icon: 'shield-checkmark-outline' as const,
    title: 'Hardware-Secured Self-Custody',
    desc: 'Keys are generated offline and locked in your device Secure Enclave / Keystore.',
  },
  {
    icon: 'key-outline' as const,
    title: 'BIP39 Mnemonic & Backup Guard',
    desc: 'Standard 12 or 24-word TRON HD seed phrase with mandatory backup verification.',
  },
  {
    icon: 'flash-outline' as const,
    title: 'TRX, TRC-20 & Stake 2.0',
    desc: 'Send & receive TRX, USDT, USDC, and manage Bandwidth & Energy resources.',
  },
];

export default function WelcomeScreen() {
  const { setOnboardingDraft } = useWallet();

  const startFlow = (mode: 'create' | 'import') => {
    setOnboardingDraft({});
    router.push({ pathname: '/(onboarding)/setup-pin', params: { mode } });
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <LinearGradient
            colors={['rgba(255,45,67,0.22)', 'rgba(255,45,67,0.0)']}
            style={styles.glow}
          />
          <TronLogo size={78} />
          <Text style={styles.appName}>Tron Safe Wallet</Text>
          <Text style={styles.tagline}>
            Fast, non-custodial mobile vault built natively for the TRON blockchain.
          </Text>
        </View>

        <View style={styles.features}>
          {FEATURES.map((item) => (
            <View key={item.title} style={styles.featureCard}>
              <View style={styles.featureIcon}>
                <Ionicons name={item.icon} size={22} color={COLORS.primary} />
              </View>
              <View style={styles.featureText}>
                <Text style={styles.featureTitle}>{item.title}</Text>
                <Text style={styles.featureDesc}>{item.desc}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.actions}>
          <Pressable
            onPress={() => startFlow('create')}
            style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.88 }]}
          >
            <LinearGradient
              colors={[COLORS.primary, COLORS.primaryDark]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.primaryGrad}
            >
              <Ionicons name="add-circle-outline" size={20} color={COLORS.white} />
              <Text style={styles.primaryText}>Create New Wallet</Text>
            </LinearGradient>
          </Pressable>

          <Pressable
            onPress={() => startFlow('import')}
            style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.8 }]}
          >
            <Ionicons name="download-outline" size={20} color={COLORS.text} />
            <Text style={styles.secondaryText}>Import Existing Wallet</Text>
          </Pressable>

          <Text style={styles.footerNote}>
            Supports TRON Mainnet, Shasta & Nile Testnets · BIP44 m/44&apos;/195&apos;/0&apos;/0/0
          </Text>
        </View>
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
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.xl,
  },
  hero: {
    alignItems: 'center',
    paddingTop: SPACING.xl,
    position: 'relative',
  },
  glow: {
    position: 'absolute',
    top: 0,
    width: 240,
    height: 180,
    borderRadius: 120,
  },
  appName: {
    marginTop: SPACING.lg,
    color: COLORS.text,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  tagline: {
    marginTop: SPACING.sm,
    color: COLORS.textSecondary,
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 320,
  },
  features: {
    gap: SPACING.md,
    marginVertical: SPACING.xl,
  },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  featureIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: {
    flex: 1,
  },
  featureTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
  },
  featureDesc: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: 3,
    lineHeight: 18,
  },
  actions: {
    gap: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  primaryBtn: {
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  primaryGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: SPACING.sm,
  },
  primaryText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADIUS.lg,
    paddingVertical: 15,
    gap: SPACING.sm,
  },
  secondaryText: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  footerNote: {
    color: COLORS.textMuted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: SPACING.xs,
  },
});
