import { StyleSheet, View } from 'react-native';

import { AppText } from '@/src/components/AppText';
import { SurfaceCard } from '@/src/components/SurfaceCard';
import { theme } from '@/src/constants/theme';

type MetricCardProps = {
  label: string;
  value: string;
  detail?: string;
};

export function MetricCard({ label, value, detail }: MetricCardProps) {
  return (
    <SurfaceCard style={styles.card}>
      <AppText variant="label" tone="muted">
        {label}
      </AppText>
      <View style={styles.gap}>
        <AppText variant="display">{value}</AppText>
        {detail ? (
          <AppText tone="muted" style={styles.detail}>
            {detail}
          </AppText>
        ) : null}
      </View>
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    gap: theme.spacing.md,
  },
  gap: {
    gap: theme.spacing.xs,
  },
  detail: {
    minHeight: 22,
  },
});
