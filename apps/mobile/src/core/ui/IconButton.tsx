import { Pressable, StyleSheet } from 'react-native';

import { Icon, type IconName } from './Icon';
import { useTheme } from './theme';

type Props = { icon: IconName; label: string; onPress: () => void; disabled?: boolean };

export function IconButton({ icon, label, onPress, disabled }: Props) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.btn, { opacity: disabled ? 0.3 : pressed ? 0.5 : 1 }]}
    >
      <Icon name={icon} size={20} color={t.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({ btn: { padding: 4 } });
