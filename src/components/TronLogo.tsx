import React from 'react';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

interface TronLogoProps {
  size?: number;
}

export function TronLogo({ size = 56 }: TronLogoProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <Defs>
        <LinearGradient id="shieldGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FF2D43" />
          <Stop offset="100%" stopColor="#9E081B" />
        </LinearGradient>
      </Defs>
      <Path
        d="M32 4L56 13.5V30.5C56 44.8 45.8 56.2 32 60C18.2 56.2 8 44.8 8 30.5V13.5L32 4Z"
        fill="url(#shieldGrad)"
      />
      <Path
        d="M32 7.2L52.8 15.5V30.5C52.8 42.9 43.9 52.8 32 56.5C20.1 52.8 11.2 42.9 11.2 30.5V15.5L32 7.2Z"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1.2"
      />
      {/* TRON geometric prism */}
      <Path
        d="M21 20L44 24.4L39.5 31.2L30.8 45.5L21 20Z"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <Path
        d="M21 20L32.6 29.8L44 24.4M32.6 29.8L30.8 45.5"
        stroke="#FFFFFF"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
