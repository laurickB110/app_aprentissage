import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { useIsFocused } from '@react-navigation/native';

import { AppText } from '@/src/components/AppText';
import { LoadingState } from '@/src/components/LoadingState';
import { MetricCard } from '@/src/components/MetricCard';
import { Pill } from '@/src/components/Pill';
import { ProgressBar } from '@/src/components/ProgressBar';
import { Screen } from '@/src/components/Screen';
import { SurfaceCard } from '@/src/components/SurfaceCard';
import { theme } from '@/src/constants/theme';
import { getDashboardSummary, getDecks } from '@/src/db/repository';
import type { DashboardSummary, DeckSummary } from '@/src/db/types';
import {
  getBadgeLabel,
  getBadgeIds,
  getThemeSkin,
  normalizeUnlockedCosmetics,
} from '@/src/features/game/cosmetics';
import { buildGameProgress } from '@/src/features/game/progression';
import { useTranslation } from '@/src/i18n/useTranslation';
import { useApp } from '@/src/providers/AppProvider';
import { displayDeckName } from '@/src/utils/decks';

export default function StatsScreen() {
  const db = useSQLiteContext();
  const isFocused = useIsFocused();
  const { ready, settings, refreshToken } = useApp();
  const { t } = useTranslation();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ready || !settings || !isFocused) {
      return;
    }

    let cancelled = false;
    setLoading(true);
    Promise.all([getDashboardSummary(db, settings), getDecks(db)])
      .then(([nextSummary, nextDecks]) => {
        if (!cancelled) {
          setSummary(nextSummary);
          setDecks(nextDecks);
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

  const progress = settings ? buildGameProgress(settings) : null;
  const badges = settings ? getBadgeIds(settings) : [];
  const unlockedCount = settings
    ? normalizeUnlockedCosmetics(settings.unlockedCosmetics).length
    : 0;
  const skin = getThemeSkin(settings?.equippedTheme ?? 'theme-classic');

  return (
    <Screen
      title={t('stats.title')}
      subtitle={t('stats.subtitle')}
    >
      {!ready || !settings || (loading && !summary) ? (
        <LoadingState label={t('stats.loading')} />
      ) : summary ? (
        <>
          <View style={styles.metricsRow}>
            <MetricCard
              label={t('stats.dueToday')}
              value={String(summary.dueNowCount + summary.dueLaterTodayCount)}
            />
            <MetricCard label={t('stats.thisWeek')} value={String(summary.weeklyReviewCount)} />
          </View>

          {progress ? (
            <SurfaceCard
              style={[
                styles.progressCard,
                { backgroundColor: skin.highlight, borderColor: skin.border },
              ]}
            >
              <View style={styles.progressHeader}>
                <View style={styles.progressCopy}>
                  <AppText variant="label" tone="accent">
                    {t('stats.progression')}
                  </AppText>
                  <AppText variant="title">{t('stats.level', { level: progress.level })}</AppText>
                  <AppText tone="muted">
                    {t('stats.streakAndReviews', {
                      streak: settings.reviewStreak,
                      reviews: settings.totalReviews,
                      xp: settings.totalXp,
                    })}
                  </AppText>
                </View>
                <Pill label={t('stats.cosmeticsPill', { count: unlockedCount })} tone="secondary" />
              </View>
              <ProgressBar
                color={skin.accent}
                max={progress.xpForNextLevel}
                trackColor={skin.accentSoft}
                value={progress.xpInLevel}
              />
              <View style={styles.badgeRow}>
                {badges.length === 0 ? (
                  <AppText tone="muted" variant="caption">
                    {t('stats.noBadges')}
                  </AppText>
                ) : (
                  badges.map((badge) => <Pill key={badge} label={getBadgeLabel(badge, t)} tone="warning" />)
                )}
              </View>
            </SurfaceCard>
          ) : null}

          <SurfaceCard style={styles.retentionCard}>
            <AppText variant="label">{t('stats.retentionEstimate')}</AppText>
            <AppText variant="display">{summary.retentionEstimate}%</AppText>
            <AppText tone="muted">{t('stats.retentionBody')}</AppText>
          </SurfaceCard>

          <SurfaceCard>
            <AppText variant="label">{t('stats.queueBalance')}</AppText>
            <View style={styles.balanceRow}>
              <Pill label={t('stats.dueNowPill', { count: summary.dueNowCount })} tone="accent" />
              <Pill label={t('stats.newPill', { count: summary.newAvailableCount })} tone="secondary" />
              <Pill label={t('stats.laterPill', { count: summary.dueLaterTodayCount })} tone="warning" />
            </View>
            <AppText tone="muted">{t('stats.queueBalanceBody')}</AppText>
          </SurfaceCard>

          <SurfaceCard muted>
            <AppText variant="label">{t('stats.deckSpread')}</AppText>
            <View style={styles.deckList}>
              {decks.map((deck) => (
                <View key={deck.id} style={styles.deckRow}>
                  <View style={styles.deckIdentity}>
                    <View style={[styles.dot, { backgroundColor: deck.color }]} />
                    <AppText>{displayDeckName(deck.name, t)}</AppText>
                  </View>
                  <View style={styles.deckPills}>
                    <Pill label={t('decks.duePill', { count: deck.dueNowCount })} />
                    <Pill label={t('stats.totalPill', { count: deck.totalCards })} tone="secondary" />
                  </View>
                </View>
              ))}
            </View>
          </SurfaceCard>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  metricsRow: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  progressCard: {
    gap: theme.spacing.md,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
    alignItems: 'flex-start',
  },
  progressCopy: {
    flex: 1,
    gap: theme.spacing.xs,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  retentionCard: {
    gap: theme.spacing.md,
  },
  balanceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginVertical: theme.spacing.md,
  },
  deckList: {
    gap: theme.spacing.md,
    marginTop: theme.spacing.md,
  },
  deckRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
    alignItems: 'center',
  },
  deckIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    flex: 1,
  },
  deckPills: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
});
