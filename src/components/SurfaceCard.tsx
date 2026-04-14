import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { theme } from '@/src/constants/theme';

type SurfaceCardProps = PropsWithChildren<{
  style?: ViewStyle | ViewStyle[];
  muted?: boolean;
}>;

export function SurfaceCard({ children, style, muted = false }: SurfaceCardProps) {
  return <View style={[styles.base, muted && styles.muted, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadows.card,
  },
  muted: {
    backgroundColor: theme.colors.cardMuted,
  },
});
