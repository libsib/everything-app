import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName, useTheme } from '@/core/ui';

import type { RecorderPhase } from '../hooks/useVoiceRecorder';

type Props = {
  phase: RecorderPhase;
  onRecord: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
};

/** Big record/stop button with a pause/resume button beside it while recording. */
export function RecordControls({ phase, onRecord, onPause, onResume, onStop }: Props) {
  const t = useTheme();
  const active = phase === 'recording' || phase === 'paused';
  const saving = phase === 'saving';

  return (
    <View style={styles.row}>
      <View style={styles.side}>
        {active ? (
          <RoundButton
            size={56}
            icon={phase === 'paused' ? 'microphone' : 'pause'}
            label={phase === 'paused' ? 'Resume recording' : 'Pause recording'}
            background={t.surface}
            color={t.text}
            onPress={phase === 'paused' ? onResume : onPause}
          />
        ) : null}
      </View>

      <RoundButton
        size={88}
        icon={active ? 'stop' : 'microphone'}
        label={active ? 'Stop and save recording' : 'Start recording'}
        background={t.danger}
        color="#FFFFFF"
        loading={saving}
        onPress={active ? onStop : onRecord}
      />

      <View style={styles.side} />
    </View>
  );
}

function RoundButton({
  size,
  icon,
  label,
  background,
  color,
  loading,
  onPress,
}: {
  size: number;
  icon: IconName;
  label: string;
  background: string;
  color: string;
  loading?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: Boolean(loading), disabled: Boolean(loading) }}
      disabled={loading}
      onPress={onPress}
      style={({ pressed }) => [
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: background,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.8 : 1,
          transform: [{ scale: pressed ? 0.96 : 1 }],
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        <Icon name={icon} size={size * 0.45} color={color} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24 },
  side: { width: 56, alignItems: 'center' },
});
