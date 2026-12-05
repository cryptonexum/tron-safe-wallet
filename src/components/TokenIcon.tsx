import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { findTokenInCatalog } from '../constants/networks';

interface TokenIconProps {
  symbol: string;
  color?: string;
  size?: number;
  logoURI?: string;
  contractAddress?: string;
}

export function TokenIcon({
  symbol,
  color = '#FF2D43',
  size = 42,
  logoURI,
  contractAddress,
}: TokenIconProps) {
  const [imgError, setImgError] = useState(false);
  const sym = symbol.toUpperCase();

  const catalogLogo = contractAddress ? findTokenInCatalog(contractAddress)?.logoURI : undefined;
  const resolvedUri =
    logoURI ||
    catalogLogo ||
    (contractAddress && contractAddress.startsWith('T')
      ? `https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/tron/assets/${contractAddress}/logo.png`
      : undefined);

  useEffect(() => {
    setImgError(false);
  }, [resolvedUri]);

  if (resolvedUri && !imgError) {
    return (
      <View
        style={[
          styles.circle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: '#1B2233',
            overflow: 'hidden',
          },
        ]}
      >
        <Image
          key={resolvedUri}
          source={{ uri: resolvedUri }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          resizeMode="cover"
          onError={() => setImgError(true)}
        />
      </View>
    );
  }

  // Fallback vector icons if logoURI is missing or fails to load
  if (sym === 'TRX') {
    return (
      <View
        style={[
          styles.circle,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: '#EF0027' },
        ]}
      >
        <Svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="none">
          <Path
            d="M3.5 3.5L20.5 7.2L17.2 12.2L10.6 21.5L3.5 3.5Z"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <Path
            d="M3.5 3.5L12.1 10.6L20.5 7.2M12.1 10.6L10.6 21.5"
            stroke="#FFFFFF"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
    );
  }

  if (sym === 'USDT') {
    return (
      <View
        style={[
          styles.circle,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: '#26A17B' },
        ]}
      >
        <Svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" fill="none">
          <Path
            d="M6.5 6.5H17.5V9.3H13.5V12.1C16.2 12.3 18.2 13 18.2 13.8C18.2 14.7 15.4 15.4 12 15.4C8.6 15.4 5.8 14.7 5.8 13.8C5.8 13 7.8 12.3 10.5 12.1V9.3H6.5V6.5Z"
            fill="#FFFFFF"
          />
          <Path d="M10.5 15.3V19H13.5V15.3" fill="#FFFFFF" />
          <Path
            d="M12 14.6C15.1 14.6 17.5 14 17.5 13.3C17.5 12.7 15.5 12.2 12.9 12.1V13.4C12.6 13.4 12.3 13.4 12 13.4C11.7 13.4 11.4 13.4 11.1 13.4V12.1C8.5 12.2 6.5 12.7 6.5 13.3C6.5 14 8.9 14.6 12 14.6Z"
            fill="#26A17B"
          />
        </Svg>
      </View>
    );
  }

  if (sym === 'USDC') {
    return (
      <View
        style={[
          styles.circle,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: '#2775CA' },
        ]}
      >
        <Svg width={size * 0.68} height={size * 0.68} viewBox="0 0 24 24" fill="none">
          <Path
            d="M8.5 5.2C5.9 6.6 4.5 9.1 4.5 12C4.5 14.9 5.9 17.4 8.5 18.8"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <Path
            d="M15.5 5.2C18.1 6.6 19.5 9.1 19.5 12C19.5 14.9 18.1 17.4 15.5 18.8"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <Path
            d="M12 6.5V17.5M14.3 9.4C14.3 8.3 13.3 7.7 12 7.7C10.7 7.7 9.7 8.3 9.7 9.4C9.7 10.6 10.8 11 12 11.4C13.2 11.8 14.4 12.2 14.4 13.5C14.4 14.7 13.4 15.4 12 15.4C10.6 15.4 9.6 14.7 9.6 13.6"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </Svg>
      </View>
    );
  }

  if (sym === 'USDD') {
    return (
      <View
        style={[
          styles.circle,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: '#0E7B73' },
        ]}
      >
        <Svg width={size * 0.64} height={size * 0.64} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="12" r="8.2" stroke="#FFFFFF" strokeWidth="1.6" />
          <Path
            d="M9.5 7.5V16.5M11.5 7.5V16.5M9.5 9H13C14.7 9 15.8 10.2 15.8 12C15.8 13.8 14.7 15 13 15H9.5"
            stroke="#FFFFFF"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
    );
  }

  if (sym === 'JST') {
    return (
      <View
        style={[
          styles.circle,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: '#D9382C' },
        ]}
      >
        <Svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 3.5L20 8V16L12 20.5L4 16V8L12 3.5Z"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <Path
            d="M14 8V13.5C14 14.9 13 15.8 11.5 15.8C10.3 15.8 9.5 15.1 9.2 14.2"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </Svg>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        },
      ]}
    >
      <Text style={[styles.label, { fontSize: size * 0.34 }]}>
        {sym.slice(0, 4)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: -0.3,
  },
});
