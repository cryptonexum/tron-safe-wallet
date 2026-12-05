import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../constants/theme';

interface NumericKeypadProps {
  value: string;
  onChange: (next: string) => void;
  maxDecimals?: number;
  onQuickPercent?: (percent: number) => void;
  onDone?: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'] as const;

export function NumericKeypad({
  value,
  onChange,
  maxDecimals = 6,
  onQuickPercent,
  onDone,
}: NumericKeypadProps) {
  const triggerHaptic = () => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
  };

  const handlePress = (key: string) => {
    triggerHaptic();

    if (key === 'del') {
      onChange(value.slice(0, -1));
      return;
    }

    if (key === '.') {
      if (maxDecimals <= 0) return;
      if (value.includes('.')) return;
      onChange(value === '' ? '0.' : `${value}.`);
      return;
    }

    // Digit 0-9
    if (value === '0' && key === '0') return;
    if (value === '0' && key !== '.') {
      onChange(key);
      return;
    }

    const dotIndex = value.indexOf('.');
    if (dotIndex !== -1) {
      const currentDecimals = value.length - dotIndex - 1;
      if (currentDecimals >= maxDecimals) return;
    }

    if (value.length >= 16) return;
    onChange(value + key);
  };

  return (
    <View style={styles.wrapper}>
      {onQuickPercent || onDone ? (
        <View style={styles.toolbar}>
          <View style={styles.percentRow}>
            {onQuickPercent
              ? [25, 50, 75, 100].map((pct) => (
                  <Pressable
                    key={pct}
                    onPress={() => {
                      triggerHaptic();
                      onQuickPercent(pct);
                    }}
                    style={({ pressed }) => [styles.pctBtn, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={styles.pctText}>{pct === 100 ? 'MAX' : `${pct}%`}</Text>
                  </Pressable>
                ))
              : null}
          </View>

          {onDone ? (
            <Pressable
              onPress={() => {
                triggerHaptic();
                onDone();
              }}
              style={({ pressed }) => [styles.doneBtn, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.doneText}>Done</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={styles.grid}>
        {KEYS.map((key) => (
          <Pressable
            key={key}
            onPress={() => handlePress(key)}
            onLongPress={() => {
              if (key === 'del') {
                triggerHaptic();
                onChange('');
              }
            }}
            style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
          >
            {key === 'del' ? (
              <Ionicons name="backspace-outline" size={22} color={COLORS.text} />
            ) : (
              <Text style={styles.keyText}>{key}</Text>
            )}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.sm,
    gap: SPACING.sm,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
    paddingHorizontal: 2,
  },
  percentRow: {
    flexDirection: 'row',
    gap: 6,
    flex: 1,
  },
  pctBtn: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pctText: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  doneBtn: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  doneText: {
    color: COLORS.primary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  key: {
    width: '31.8%',
    height: 48,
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
  keyText: {
    color: COLORS.text,
    fontSize: 21,
    fontWeight: '600',
  },
});
