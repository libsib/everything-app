import { Text as RNText, type TextProps } from 'react-native';

import { useTheme } from './theme';

type Variant = 'title' | 'heading' | 'body' | 'caption';

const sizes: Record<Variant, { fontSize: number; fontWeight: '400' | '600' | '700' }> = {
  title: { fontSize: 28, fontWeight: '700' },
  heading: { fontSize: 18, fontWeight: '600' },
  body: { fontSize: 15, fontWeight: '400' },
  caption: { fontSize: 13, fontWeight: '400' },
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
