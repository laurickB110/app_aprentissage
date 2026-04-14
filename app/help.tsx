import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ActionButton } from '@/src/components/ActionButton';
import { AppText } from '@/src/components/AppText';
import { Pill } from '@/src/components/Pill';
import { Screen } from '@/src/components/Screen';
import { SurfaceCard } from '@/src/components/SurfaceCard';
import {
  cardWritingTipKeys,
  importTipKeys,
  schedulingTipKeys,
  studyPrincipleKeys,
} from '@/src/constants/help';
import { theme } from '@/src/constants/theme';
import { useTranslation } from '@/src/i18n/useTranslation';

export default function HelpScreen() {
  const router = useRouter();
  const { t } = useTranslation();

  return (
    <Screen
      title={t('help.title')}
      subtitle={t('help.subtitle')}
    >
      <SurfaceCard style={styles.block}>
        <AppText variant="label" tone="accent">
          {t('help.cardDesign')}
        </AppText>
        <View style={styles.list}>
          {cardWritingTipKeys.map((tipKey) => (
            <AppText key={tipKey}>• {t(tipKey)}</AppText>
          ))}
        </View>
      </SurfaceCard>

      <SurfaceCard muted style={styles.block}>
        <AppText variant="label">{t('help.studyFlow')}</AppText>
        <View style={styles.list}>
          {studyPrincipleKeys.map((tipKey) => (
            <AppText key={tipKey}>• {t(tipKey)}</AppText>
          ))}
        </View>
      </SurfaceCard>

      <SurfaceCard style={styles.block}>
        <AppText variant="label">{t('help.gradeMeaning')}</AppText>
        <View style={styles.gradeRow}>
          <Pill label={t('grades.again')} tone="warning" />
          <Pill label={t('grades.hard')} />
          <Pill label={t('grades.good')} tone="secondary" />
          <Pill label={t('grades.easy')} tone="accent" />
        </View>
        <AppText tone="muted">{t('help.gradeMeaningBody')}</AppText>
      </SurfaceCard>

      <SurfaceCard muted style={styles.block}>
        <AppText variant="label">{t('help.schedulingWorks')}</AppText>
        <View style={styles.list}>
          {schedulingTipKeys.map((tipKey) => (
            <AppText key={tipKey}>• {t(tipKey)}</AppText>
          ))}
        </View>
      </SurfaceCard>

      <SurfaceCard style={styles.block}>
        <AppText variant="label" tone="accent">
          {t('help.universalImport')}
        </AppText>
        <View style={styles.list}>
          {importTipKeys.map((tipKey) => (
            <AppText key={tipKey}>• {t(tipKey)}</AppText>
          ))}
        </View>
        <AppText tone="muted">{t('help.gameModeBody')}</AppText>
      </SurfaceCard>

      <ActionButton label={t('help.backToSettings')} onPress={() => router.back()} variant="ghost" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: theme.spacing.md,
  },
  list: {
    gap: theme.spacing.sm,
  },
  gradeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
});
