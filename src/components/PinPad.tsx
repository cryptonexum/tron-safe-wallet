import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../constants/theme';

interface PinPadProps {
  title: string;
  subtitle?: string;
  pin: string;
  maxLength?: number;
  error?: string | null;
  showBiometrics?: boolean;
  onBiometricsPress?: () => void;
  onChangePin: (next: string) => void;
  onDone?: () => void;
  disabled?: boolean;
  compact?: boolean;
}

const KEY_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['bio', '0', 'del'],
] as const;

export function PinPad({
  title,
  subtitle,
  pin,
  maxLength = 6,
  error,
  showBiometrics = false,
  onBiometricsPress,
  onChangePin,
  onDone,
  disabled = false,
  compact = false,
}: PinPadProps) {
  const triggerHaptic = () => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
  };

  const handleKey = (key: string) => {
    if (disabled) return;
    triggerHaptic();
    if (key === 'del') {
      onChangePin(pin.slice(0, -1));
      return;
    }
    if (key === 'bio') {
      onBiometricsPress?.();
      return;
    }
    if (pin.length < maxLength) {
      onChangePin(pin + key);
    }
  };

  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      <View style={[styles.header, compact && styles.headerCompact]}>
        <Text style={[styles.title, compact && styles.titleCompact]}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

        <View style={[styles.dotsRow, compact && styles.dotsRowCompact]}>
          {Array.from({ length: maxLength }).map((_, idx) => {
            const filled = idx < pin.length;
            return (
              <View
                key={idx}
                style={[
                  styles.dot,
                  filled && styles.dotFilled,
                  error ? styles.dotError : undefined,
                ]}
              />
            );
          })}
        </View>

        <Text style={styles.errorText}>{error || ' '}</Text>
      </View>

      <View style={[styles.keypad, compact && styles.keypadCompact]}>
        {KEY_ROWS.map((row, rowIdx) => (
          <View key={rowIdx} style={[styles.keyRow, compact && styles.keyRowCompact]}>
            {row.map((key) => {
              if (key === 'bio' && !showBiometrics) {
                return (
                  <View
                    key={key}
                    style={[styles.keyEmpty, compact && styles.keyBtnCompact]}
                  />
                );
              }
              return (
                <Pressable
                  key={key}
                  onPress={() => handleKey(key)}
                  style={({ pressed }) => [
                    styles.keyBtn,
                    compact && styles.keyBtnCompact,
                    pressed && styles.keyPressed,
                    disabled && { opacity: 0.5 },
                  ]}
                >
                  {key === 'del' ? (
                    <Ionicons
                      name="backspace-outline"
                      size={compact ? 22 : 25}
                      color={COLORS.text}
                    />
                  ) : key === 'bio' ? (
                    <Ionicons
                      name="finger-print"
                      size={compact ? 24 : 27}
                      color={COLORS.primary}
                    />
                  ) : (
                    <Text style={[styles.keyText, compact && styles.keyTextCompact]}>
                      {key}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {onDone ? (
        <Pressable
          disabled={disabled || pin.length < maxLength}
          onPress={onDone}
          style={({ pressed }) => [
            styles.doneBtn,
            (disabled || pin.length < maxLength) && styles.doneBtnDisabled,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={styles.doneBtnText}>Done</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    gap: SPACING.xl,
    paddingVertical: SPACING.lg,
  },
  header: {
    alignItems: 'center',
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
  },
  title: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    marginTop: SPACING.sm,
    lineHeight: 20,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 16,
    marginTop: SPACING.xxl,
    marginBottom: SPACING.md,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: COLORS.borderLight,
    backgroundColor: 'transparent',
  },
  dotFilled: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  dotError: {
    borderColor: COLORS.danger,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
    minHeight: 18,
    textAlign: 'center',
  },
  keypad: {
    gap: 12,
    width: '100%',
    maxWidth: 360,
    alignSelf: 'center',
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.lg,
  },
  keyRow: {
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'center',
  },
  keyBtn: {
    flex: 1,
    maxWidth: 108,
    height: 62,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyPressed: {
    backgroundColor: COLORS.cardHighlight,
    transform: [{ scale: 0.97 }],
  },
  keyEmpty: {
    flex: 1,
    maxWidth: 108,
    height: 62,
  },
  keyText: {
    color: COLORS.text,
    fontSize: 25,
    fontWeight: '600',
  },
  containerCompact: {
    flex: 0,
    justifyContent: 'flex-start',
    paddingVertical: SPACING.xs,
    gap: SPACING.sm,
  },
  headerCompact: {
    paddingTop: SPACING.xs,
    paddingHorizontal: SPACING.sm,
  },
  titleCompact: {
    fontSize: 19,
  },
  dotsRowCompact: {
    marginTop: SPACING.md,
    marginBottom: SPACING.xs,
  },
  keypadCompact: {
    gap: 10,
    paddingHorizontal: 0,
    paddingBottom: SPACING.xs,
  },
  keyRowCompact: {
    gap: 10,
  },
  keyBtnCompact: {
    height: 54,
    borderRadius: RADIUS.md,
  },
  keyTextCompact: {
    fontSize: 22,
  },
  doneBtn: {
    marginTop: SPACING.xs,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 13,
    alignItems: 'center',
  },
  doneBtnDisabled: {
    opacity: 0.4,
  },
  doneBtnText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
