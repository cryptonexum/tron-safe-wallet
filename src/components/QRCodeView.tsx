import QRCode from 'qrcode';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

interface QRCodeViewProps {
  value: string;
  size?: number;
  backgroundColor?: string;
  color?: string;
}

export function QRCodeView({
  value,
  size = 210,
  backgroundColor = '#FFFFFF',
  color = '#0B0F17',
}: QRCodeViewProps) {
  const { pathData, matrixSize } = useMemo(() => {
    const qr = QRCode.create(value || 'TRON', { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const parts: string[] = [];
    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (qr.modules.get(r, c)) {
          parts.push(`M${c},${r}h1v1h-1z`);
        }
      }
    }
    return { pathData: parts.join(''), matrixSize: count };
  }, [value]);

  const quietZone = 2;
  const viewBoxSize = matrixSize + quietZone * 2;

  return (
    <View style={[styles.wrapper, { width: size, height: size, backgroundColor }]}>
      <Svg
        width={size}
        height={size}
        viewBox={`-${quietZone} -${quietZone} ${viewBoxSize} ${viewBoxSize}`}
      >
        <Rect
          x={-quietZone}
          y={-quietZone}
          width={viewBoxSize}
          height={viewBoxSize}
          fill={backgroundColor}
        />
        <Path d={pathData} fill={color} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
