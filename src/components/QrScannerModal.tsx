import { Ionicons } from '@expo/vector-icons';
import { BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { isValidTronAddress } from '../services/tron/crypto';

interface QrScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onScannedAddress: (address: string) => void;
}

function extractTronAddress(rawData: string): string | null {
  const trimmed = rawData.trim();
  // Support raw T... or tron:T... or tron://T...?amount=...
  const withoutScheme = trimmed.replace(/^tron:(\/\/)?/i, '');
  const candidate = withoutScheme.split(/[?&#/]/)[0].trim();
  if (isValidTronAddress(candidate)) {
    return candidate;
  }
  const match = trimmed.match(/T[1-9A-HJ-NP-Za-km-z]{33}/);
  if (match && isValidTronAddress(match[0])) {
    return match[0];
  }
  return null;
}

export function QrScannerModal({ visible, onClose, onScannedAddress }: QrScannerModalProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scanned, setScanned] = useState(false);

  const handleBarcodeScanned = ({ data }: BarcodeScanningResult) => {
    if (scanned) return;
    const addr = extractTronAddress(data);
    if (addr) {
      setScanned(true);
      setErrorMsg(null);
      onScannedAddress(addr);
      onClose();
      setTimeout(() => setScanned(false), 500);
    } else {
      setErrorMsg('QR code does not contain a valid TRON (T...) address');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
          <View style={styles.header}>
            <Text style={styles.title}>Scan TRON QR Code</Text>
            <Pressable onPress={onClose} hitSlop={12} style={styles.closeBtn}>
              <Ionicons name="close" size={24} color={COLORS.text} />
            </Pressable>
          </View>

        {!permission ? (
          <View style={styles.center}>
            <Text style={styles.infoText}>Checking camera permission...</Text>
          </View>
        ) : !permission.granted ? (
          <View style={styles.center}>
            <Ionicons name="camera-outline" size={56} color={COLORS.textSecondary} />
            <Text style={styles.infoTitle}>Camera Access Required</Text>
            <Text style={styles.infoText}>
              Grant camera permission to scan recipient TRON wallet QR codes.
            </Text>
            <Pressable style={styles.permBtn} onPress={requestPermission}>
              <Text style={styles.permBtnText}>Allow Camera</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.cameraWrap}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={scanned ? undefined : handleBarcodeScanned}
            />
            <View style={styles.overlay}>
              <View style={styles.frame} />
              <Text style={styles.hint}>Align TRON address QR inside the frame</Text>
              {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
            </View>
          </View>
        )}
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
    zIndex: 10,
  },
  title: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xxl,
    gap: SPACING.md,
  },
  infoTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
  },
  infoText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  permBtn: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
  },
  permBtnText: {
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 15,
  },
  cameraWrap: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: RADIUS.xl,
    margin: SPACING.lg,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  frame: {
    width: 240,
    height: 240,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: COLORS.primary,
    backgroundColor: 'transparent',
  },
  hint: {
    marginTop: SPACING.xl,
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '600',
  },
  errorText: {
    marginTop: SPACING.md,
    color: '#FCA5A5',
    backgroundColor: 'rgba(127, 29, 29, 0.85)',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.sm,
    fontSize: 13,
  },
});
