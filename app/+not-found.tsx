import { Stack, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ActionButton } from '@/src/components/ActionButton';
import { AppText } from '@/src/components/AppText';
import { Screen } from '@/src/components/Screen';
import { SurfaceCard } from '@/src/components/SurfaceCard';
import { theme } from '@/src/constants/theme';
import { useTranslation } from '@/src/i18n/useTranslation';

export default function NotFoundScreen() {
  const router = useRouter();
  const { t } = useTranslation();

  return (
    <Screen
      title={t('notFound.title')}
      subtitle={t('notFound.subtitle')}
      scroll={false}
    >
      <Stack.Screen options={{ title: t('notFound.stackTitle') }} />
      <View style={styles.container}>
        <SurfaceCard style={styles.card}>
          <AppText variant="title">{t('notFound.cardTitle')}</AppText>
          <AppText tone="muted">{t('notFound.cardBody')}</AppText>
          <ActionButton label={t('notFound.backToToday')} onPress={() => router.replace('/(tabs)')} />
        </SurfaceCard>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
  },
  card: {
    gap: theme.spacing.md,
  },
});
