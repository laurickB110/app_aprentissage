import { StyleSheet, View } from 'react-native';

import { theme } from '@/src/constants/theme';

type ProgressBarProps = {
  value: number;
  max: number;
  color?: string;
  trackColor?: string;
};

export function ProgressBar({
  value,
  max,
  color = theme.colors.primary,
  trackColor = theme.colors.backgroundAlt,
}: ProgressBarProps) {
  const ratio = max <= 0 ? 0 : Math.max(0, Math.min(1, value / max));

  return (
    <View style={[styles.track, { backgroundColor: trackColor }]}>
      <View style={[styles.fill, { backgroundColor: color, width: `${ratio * 100}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 10,
    borderRadius: theme.radius.pill,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: theme.radius.pill,
  },
});
