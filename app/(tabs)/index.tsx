import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useIsFocused } from '@react-navigation/native';

import { ActionButton } from '@/src/components/ActionButton';
import { AppText } from '@/src/components/AppText';
import { EmptyState } from '@/src/components/EmptyState';
import { LoadingState } from '@/src/components/LoadingState';
import { MetricCard } from '@/src/components/MetricCard';
import { Pill } from '@/src/components/Pill';
import { ProgressBar } from '@/src/components/ProgressBar';
import { Screen } from '@/src/components/Screen';
import { SurfaceCard } from '@/src/components/SurfaceCard';
import { theme } from '@/src/constants/theme';
import { getDashboardSummary } from '@/src/db/repository';
import type { DashboardSummary } from '@/src/db/types';
import { getThemeSkin } from '@/src/features/game/cosmetics';
import { buildGameProgress } from '@/src/features/game/progression';
import { useTranslation } from '@/src/i18n/useTranslation';
import { useApp } from '@/src/providers/AppProvider';
import { displayDeckName } from '@/src/utils/decks';
import { dueWindowLabel, formatRelativeStudyDate } from '@/src/utils/time';

export default function TodayScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const isFocused = useIsFocused();
  const { ready, settings, refreshToken } = useApp();
  const { t } = useTranslation();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const progress = settings ? buildGameProgress(settings) : null;
  const skin = getThemeSkin(settings?.equippedTheme ?? 'theme-classic');

  useEffect(() => {
    if (!ready || !settings || !isFocused) {
      return;
    }

    let cancelled = false;
    setLoading(true);
    getDashboardSummary(db, settings)
      .then((next) => {
        if (!cancelled) {
          setSummary(next);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [db, isFocused, ready, refreshToken, settings]);

  const startStudy = (deckId?: string) => {
    router.push({
      pathname: '/study',
      params: deckId ? { deckId } : {},
    });
  };

  if (!ready || !settings || (loading && !summary)) {
    return (
      <Screen
        title={t('today.title')}
        subtitle={t('today.subtitle')}
        headerAside={
          settings ? <Pill label={dueWindowLabel(settings.reviewWindow, t)} tone="accent" /> : null
        }
      >
        <LoadingState label={t('today.loading')} />
      </Screen>
    );
  }

  if (!summary) {
    return (
      <Screen
        title={t('today.title')}
        subtitle={t('today.subtitle')}
      >
        <EmptyState
          eyebrow={t('today.summaryEyebrow')}
          title={t('today.summaryTitle')}
          body={t('today.summaryBody')}
        />
      </Screen>
    );
  }

  return (
    <Screen
      title={t('today.title')}
      subtitle={t('today.subtitle')}
      headerAside={
        settings ? <Pill label={dueWindowLabel(settings.reviewWindow, t)} tone="accent" /> : null
      }
    >
      {summary.dueNowCount + summary.newAvailableCount === 0 ? (
        <EmptyState
          eyebrow={t('today.clearEyebrow')}
          title={t('today.clearTitle')}
          body={
            summary.dueLaterTodayCount > 0
              ? t(
                  summary.dueLaterTodayCount === 1
                    ? 'today.clearBodyLater_one'
                    : 'today.clearBodyLater_other',
                  { count: summary.dueLaterTodayCount }
                )
              : t('today.clearBodyNone')
          }
          ctaLabel={t('common.importNotes')}
          onCtaPress={() => router.push('/(tabs)/import')}
        />
      ) : (
        <>
          <View style={styles.metricsRow}>
            <MetricCard
              detail={
                summary.dueLaterTodayCount
                  ? t('today.moreLaterToday', { count: summary.dueLaterTodayCount })
                  : t('today.readyNow')
              }
              label={t('today.dueNowLabel')}
              value={String(summary.dueNowCount)}
            />
            <MetricCard
              detail={t('today.maxPerDay', { count: settings.dailyNewCardLimit })}
              label={t('today.newTodayLabel')}
              value={String(summary.newAvailableCount)}
            />
          </View>

          <SurfaceCard style={styles.hero}>
            <View style={styles.heroCopy}>
              <AppText variant="label" tone="accent">
                {t('today.reviewFlow')}
              </AppText>
              <AppText variant="title">
                {summary.dueNowCount > 0
                  ? t(
                      summary.dueNowCount === 1
                        ? 'today.reviewCardsWaiting_one'
                        : 'today.reviewCardsWaiting_other',
                      { count: summary.dueNowCount }
                    )
                  : t(
                      summary.newAvailableCount === 1
                        ? 'today.newCardsReady_one'
                        : 'today.newCardsReady_other',
                      { count: summary.newAvailableCount }
                    )}
              </AppText>
              <AppText tone="muted">
                {t('today.gradeLegend')}
              </AppText>
            </View>
            {settings.gameModeEnabled && !settings.focusMode && progress ? (
              <View
                style={[
                  styles.progressPanel,
                  { backgroundColor: skin.highlight, borderColor: skin.border },
                ]}
              >
                <View style={styles.progressHeader}>
                  <AppText variant="label">{t('today.levelPill', { level: progress.level })}</AppText>
                  <Pill
                    label={t(
                      settings.reviewStreak === 1 ? 'today.streakPill_one' : 'today.streakPill_other',
                      { count: settings.reviewStreak }
                    )}
                    tone="secondary"
                  />
                </View>
                <ProgressBar
                  color={skin.accent}
                  max={progress.xpForNextLevel}
                  trackColor={skin.accentSoft}
                  value={progress.xpInLevel}
                />
              </View>
            ) : null}
            <ActionButton
              fullWidth
              label={summary.dueNowCount > 0 ? t('today.startSession') : t('today.startNewCards')}
              onPress={() => startStudy()}
            />
            <View style={styles.metaRow}>
              <Pill
                label={t('today.weeklyReviewsPill', { count: summary.weeklyReviewCount })}
                tone="secondary"
              />
              <Pill label={t('today.retentionPill', { count: summary.retentionEstimate })} tone="warning" />
              {settings.focusMode ? <Pill label={t('today.focusModePill')} /> : null}
            </View>
          </SurfaceCard>

          <SurfaceCard muted>
            <AppText variant="label">{t('today.deckPressure')}</AppText>
            {summary.dueByDeck.length === 0 ? (
              <AppText tone="muted" style={styles.gapTop}>
                {t('today.deckPressureEmpty')}
              </AppText>
            ) : (
              <View style={styles.deckList}>
                {summary.dueByDeck.map((entry) => (
                  <Pressable
                    key={entry.deckId}
                    onPress={() => startStudy(entry.deckId)}
                    style={styles.deckRow}
                  >
                    <View style={styles.deckInfo}>
                      <View style={[styles.colorDot, { backgroundColor: entry.deckColor }]} />
                      <View style={styles.deckText}>
                        <AppText>{displayDeckName(entry.deckName, t)}</AppText>
                        <AppText tone="muted" variant="caption">
                          {t('today.dueNowCount', { count: entry.count })}
                        </AppText>
                      </View>
                    </View>
                    <Pill label={t('common.study')} />
                  </Pressable>
                ))}
              </View>
            )}
          </SurfaceCard>

          <SurfaceCard>
            <AppText variant="label">{t('today.nextReviewCue')}</AppText>
            <AppText variant="title">
              {summary.nextDueAt
                ? formatRelativeStudyDate(summary.nextDueAt, t, settings.language)
                : t('time.nothingPendingAfterToday')}
            </AppText>
            <AppText tone="muted">{t('today.nextReviewBody')}</AppText>
          </SurfaceCard>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  metricsRow: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  hero: {
    gap: theme.spacing.md,
    backgroundColor: '#fff7f1',
  },
  heroCopy: {
    gap: theme.spacing.sm,
  },
  progressPanel: {
    borderWidth: 1,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
    alignItems: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  deckList: {
    gap: theme.spacing.sm,
    marginTop: theme.spacing.md,
  },
  deckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  deckInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    flex: 1,
  },
  deckText: {
    gap: 2,
    flex: 1,
  },
  colorDot: {
    width: 12,
    height: 12,
    borderRadius: 999,
  },
  gapTop: {
    marginTop: theme.spacing.md,
  },
});
