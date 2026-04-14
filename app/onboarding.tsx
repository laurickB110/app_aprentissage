import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ActionButton } from '@/src/components/ActionButton';
import { AppText } from '@/src/components/AppText';
import { Pill } from '@/src/components/Pill';
import { Screen } from '@/src/components/Screen';
import { SurfaceCard } from '@/src/components/SurfaceCard';
import { theme } from '@/src/constants/theme';
import { useTranslation } from '@/src/i18n/useTranslation';
import { useApp } from '@/src/providers/AppProvider';

export default function OnboardingScreen() {
  const router = useRouter();
  const { saveSettings } = useApp();
  const { t } = useTranslation();

  const markReady = async () => {
    await saveSettings({ onboardingComplete: true });
  };

  const finish = async () => {
    await markReady();
    router.replace('/(tabs)');
  };

  return (
    <Screen
      title={t('onboarding.title')}
      subtitle={t('onboarding.subtitle')}
    >
      <SurfaceCard style={styles.hero}>
        <AppText variant="label" tone="accent">
          {t('onboarding.eyebrow')}
        </AppText>
        <AppText variant="headline">{t('onboarding.headline')}</AppText>
        <AppText tone="muted">{t('onboarding.body')}</AppText>
        <View style={styles.pillRow}>
          <Pill label={t('onboarding.pillSpacedRepetition')} tone="accent" />
          <Pill label={t('onboarding.pillActiveRecall')} tone="secondary" />
          <Pill label={t('onboarding.pillOneIdea')} tone="warning" />
          <Pill label={t('onboarding.pillFocusMode')} />
        </View>
      </SurfaceCard>

      <SurfaceCard muted style={styles.listCard}>
        <AppText variant="title">{t('onboarding.protectTitle')}</AppText>
        <AppText>• {t('onboarding.protect1')}</AppText>
        <AppText>• {t('onboarding.protect2')}</AppText>
        <AppText>• {t('onboarding.protect3')}</AppText>
        <AppText>• {t('onboarding.protect4')}</AppText>
        <AppText>• {t('onboarding.protect5')}</AppText>
      </SurfaceCard>

      <View style={styles.actions}>
        <ActionButton label={t('onboarding.openApp')} onPress={finish} />
        <ActionButton
          label={t('onboarding.importFirst')}
          onPress={async () => {
            await markReady();
            router.replace('/(tabs)/import');
          }}
          variant="ghost"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    gap: theme.spacing.md,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  listCard: {
    gap: theme.spacing.sm,
  },
  actions: {
    gap: theme.spacing.md,
  },
});
