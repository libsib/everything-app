import { Text as RNText, type TextProps, type TextStyle } from 'react-native';

import { useTheme } from './theme';

type Variant = 'title' | 'heading' | 'body' | 'caption' | 'label';

const sizes: Record<Variant, TextStyle> = {
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.5 },
  heading: { fontSize: 17, lineHeight: 23, fontWeight: '600', letterSpacing: -0.2 },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '400' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  label: { fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 0.9 },
};

export function Text({
  variant = 'body',
  muted,
  style,
  ...props
}: TextProps & { variant?: Variant; muted?: boolean }) {
  const t = useTheme();
  return <RNText style={[sizes[variant], { color: muted ? t.muted : t.text }, style]} {...props} />;
}
