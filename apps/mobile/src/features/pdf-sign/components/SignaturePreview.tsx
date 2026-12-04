import { useState } from 'react';
import { Image, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { PdfThumb } from '@/core/pdf';
import { Text, useTheme } from '@/core/ui';

import { layoutSignature, type Placement } from '../lib/placement';
import { INK, PEN_WIDTH, strokePath, type Box, type Signature } from '../lib/signature';

type Props = {
  thumb: PdfThumb | undefined;
  signature: Signature;
  bounds: Box;
  placement: Placement;
  date: string;
};

/** Used when the page thumbnail couldn't be rendered. */
const A4_ASPECT = 297 / 210;
const PREVIEW_WIDTH = 0.72;

/** The selected page with the signature drawn where it will land in the PDF. */
export function SignaturePreview({ thumb, signature, bounds, placement, date }: Props) {
  const t = useTheme();
  const [boxWidth, setBoxWidth] = useState(0);

  const width = boxWidth * PREVIEW_WIDTH;
  const height = thumb ? (width * thumb.height) / thumb.width : width * A4_ASPECT;
  const layout = layoutSignature({ width, height }, bounds.height / bounds.width, placement);
  const ink = INK[signature.color].hex;

  return (
    <View
      style={styles.root}
      onLayout={(e: LayoutChangeEvent) => setBoxWidth(e.nativeEvent.layout.width)}
    >
      {width > 0 && (
        <View style={[styles.page, { width, height, borderColor: t.border }]}>
          {thumb ? <Image source={{ uri: thumb.uri }} style={StyleSheet.absoluteFill} /> : null}
          <Svg
            style={{ position: 'absolute', left: layout.sig.x, top: layout.sig.y }}
            width={layout.sig.width}
            height={layout.sig.height}
            viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}
          >
            {signature.strokes.map((s, i) => (
              <Path
                key={i}
                d={strokePath(s)}
                stroke={ink}
                strokeWidth={PEN_WIDTH}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            ))}
          </Svg>
          {layout.date && (
            <Text
              numberOfLines={1}
              style={{
                position: 'absolute',
                left: 0,
                width,
                textAlign: 'center',
                transform: [{ translateX: layout.date.cx - width / 2 }],
                top: layout.date.baseline - layout.date.size,
                fontSize: layout.date.size,
                lineHeight: layout.date.size * 1.2,
                color: ink,
              }}
            >
              {date}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center' },
  page: { borderWidth: 1, backgroundColor: '#FFFFFF', overflow: 'hidden' },
});
