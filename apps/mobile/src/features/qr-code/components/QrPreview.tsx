import type { Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { QrMatrix } from '@everything/qr';

import type { QrViewRef } from '../lib/engine';

/** Quiet zone around the code, in modules (the spec asks for 4). */
const QUIET = 4;

type Props = { matrix: QrMatrix; maxSize: number; ref?: Ref<QrViewRef> };

/** Black-on-white QR code with its quiet zone, inside a plain view that can be captured. */
export function QrPreview({ matrix, maxSize, ref }: Props) {
  const total = matrix.size + QUIET * 2;
  // Whole units per module keep edges crisp (no seams between rows).
  const size = Math.max(1, Math.floor(maxSize / total)) * total;
  return (
    <View ref={ref} collapsable={false} style={[styles.box, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox={`${-QUIET} ${-QUIET} ${total} ${total}`}>
        <Path d={matrix.path} fill="#000000" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({ box: { backgroundColor: '#FFFFFF' } });
