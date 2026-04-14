import { StyleSheet, View } from 'react-native';

import { AppText } from '@/src/components/AppText';
import { ActionButton } from '@/src/components/ActionButton';
import { SurfaceCard } from '@/src/components/SurfaceCard';
import { theme } from '@/src/constants/theme';

type EmptyStateProps = {
  eyebrow: string;
  title: string;
  body: string;
  ctaLabel?: string;
  onCtaPress?: () => void;
};

export function EmptyState({ eyebrow, title, body, ctaLabel, onCtaPress }: EmptyStateProps) {
  return (
    <SurfaceCard muted style={styles.card}>
      <AppText variant="label" tone="accent">
        {eyebrow}
      </AppText>
      <View style={styles.copy}>
        <AppText variant="title">{title}</AppText>
        <AppText tone="muted">{body}</AppText>
      </View>
      {ctaLabel && onCtaPress ? (
        <ActionButton label={ctaLabel} onPress={onCtaPress} variant="ghost" />
      ) : null}
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: theme.spacing.md,
  },
  copy: {
    gap: theme.spacing.sm,
  },
});
