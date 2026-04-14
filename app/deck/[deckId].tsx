import { useDeferredValue, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { ActionButton } from '@/src/components/ActionButton';
import { AppText } from '@/src/components/AppText';
import { EmptyState } from '@/src/components/EmptyState';
import { Field } from '@/src/components/Field';
import { LoadingState } from '@/src/components/LoadingState';
import { Pill } from '@/src/components/Pill';
import { QualityBadge } from '@/src/components/QualityBadge';
import { Screen } from '@/src/components/Screen';
import { SurfaceCard } from '@/src/components/SurfaceCard';
import { theme } from '@/src/constants/theme';
import {
  deleteDeck,
  exportDeckToRelay,
  getDeckDetail,
  resetDeckScheduling,
} from '@/src/db/repository';
import type { DeckDetail } from '@/src/db/types';
import { useTranslation } from '@/src/i18n/useTranslation';
import { useApp } from '@/src/providers/AppProvider';
import { displayDeckName } from '@/src/utils/decks';
import { formatRelativeStudyDate } from '@/src/utils/time';
import { cardTypeLabel, cardTypeTone } from '@/src/utils/cards';

const LEGACY_INBOX_DESCRIPTION = 'Quick-capture deck for new imports.';

export default function DeckDetailScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { t, language } = useTranslation();
  const params = useLocalSearchParams<{ deckId: string }>();
  const { markNeedsRefresh, refreshToken, syncNotifications } = useApp();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [deck, setDeck] = useState<DeckDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!params.deckId) {
      return;
    }

    let cancelled = false;
    setLoading(true);
    getDeckDetail(db, params.deckId, deferredQuery)
      .then((next) => {
        if (!cancelled) {
          setDeck(next);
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
  }, [db, deferredQuery, params.deckId, refreshToken]);

  const confirmReset = () => {
    if (!deck) {
      return;
    }

    Alert.alert(
      t('deckDetail.resetTitle'),
      t('deckDetail.resetBody', { deckName: displayDeckName(deck.name, t) }),
      [
        { style: 'cancel', text: t('common.cancel') },
        {
          style: 'destructive',
          text: t('deckDetail.resetConfirm'),
          onPress: async () => {
            await resetDeckScheduling(db, deck.id);
            markNeedsRefresh();
            await syncNotifications();
          },
        },
      ]
    );
  };

  const exportDeck = async () => {
    if (!deck) {
      return;
    }

    const exported = await exportDeckToRelay(db, deck.id);
    if (!exported) {
      Alert.alert(t('deckDetail.exportFailedTitle'), t('deckDetail.exportFailedBody'));
      return;
    }

    await Clipboard.setStringAsync(exported.content);
    Alert.alert(
      t('deckDetail.exportCopiedTitle'),
      t('deckDetail.exportCopiedBody', { deckName: displayDeckName(exported.deckName, t) })
    );
  };

  const confirmDeleteDeck = () => {
    if (!deck) {
      return;
    }

    Alert.alert(
      t('deckDetail.deleteTitle'),
      t('deckDetail.deleteBody', { deckName: displayDeckName(deck.name, t) }),
      [
        { style: 'cancel', text: t('common.cancel') },
        {
          style: 'destructive',
          text: t('deckDetail.deleteConfirm'),
          onPress: async () => {
            await deleteDeck(db, deck.id);
            markNeedsRefresh();
            await syncNotifications();
            router.replace('/(tabs)/decks');
          },
        },
      ]
    );
  };

  return (
    <Screen
      title={deck ? displayDeckName(deck.name, t) : t('deckDetail.titleFallback')}
      subtitle={
        (deck?.description && deck.description !== LEGACY_INBOX_DESCRIPTION
          ? deck.description
          : '') || t('deckDetail.subtitleFallback')
      }
    >
      {loading && !deck ? (
        <LoadingState label={t('deckDetail.loading')} />
      ) : !deck ? (
        <EmptyState
          eyebrow={t('deckDetail.missingEyebrow')}
          title={t('deckDetail.missingTitle')}
          body={t('deckDetail.missingBody')}
        />
      ) : (
        <>
          <SurfaceCard>
            <View style={styles.headerRow}>
              <View style={styles.titleGroup}>
                <View style={[styles.deckStripe, { backgroundColor: deck.color }]} />
                <View style={styles.copyGroup}>
                  <AppText variant="title">{displayDeckName(deck.name, t)}</AppText>
                  <AppText tone="muted">
                    {t('deckDetail.deckSummary', {
                      total: deck.totalCards,
                      due: deck.dueNowCount,
                      new: deck.newCount,
                    })}
                  </AppText>
                </View>
              </View>
              <Pill label={t('decks.duePill', { count: deck.dueNowCount })} tone="accent" />
            </View>
            <View style={styles.actionGrid}>
              <ActionButton
                label={t('deckDetail.studyThisDeck')}
                onPress={() => router.push({ pathname: '/study', params: { deckId: deck.id } })}
              />
              <ActionButton
                label={t('common.copyRelayExport')}
                onPress={exportDeck}
                variant="secondary"
              />
              <ActionButton
                label={t('deckDetail.resetScheduling')}
                onPress={confirmReset}
                variant="ghost"
              />
              <ActionButton
                label={t('deckDetail.deleteDeck')}
                onPress={confirmDeleteDeck}
                variant="danger"
              />
            </View>
          </SurfaceCard>

          <SurfaceCard muted>
            <Field
              autoCapitalize="none"
              autoCorrect={false}
              hint={t('deckDetail.filterHint')}
              label={t('deckDetail.filterLabel')}
              onChangeText={setQuery}
              placeholder={t('deckDetail.filterPlaceholder')}
              value={query}
            />
          </SurfaceCard>

          {deck.cards.length === 0 ? (
            <EmptyState
              eyebrow={t('deckDetail.emptyEyebrow')}
              title={t('deckDetail.emptyTitle')}
              body={t('deckDetail.emptyBody')}
              ctaLabel={t('common.importNotes')}
              onCtaPress={() => router.push('/(tabs)/import')}
            />
          ) : (
            <View style={styles.cardList}>
              {deck.cards.map((card) => (
                <Pressable key={card.id} onPress={() => router.push(`/card/${card.id}`)}>
                  <SurfaceCard style={styles.cardRow}>
                    <View style={styles.cardRowHeader}>
                      <View style={styles.inlineRow}>
                        <Pill label={cardTypeLabel(card.type, t)} tone={cardTypeTone(card.type)} />
                        <QualityBadge score={card.qualityScore} />
                      </View>
                      <AppText variant="caption" tone="muted">
                        {card.status === 'new'
                          ? t('common.new')
                          : formatRelativeStudyDate(card.dueAt, t, language)}
                      </AppText>
                    </View>
                    <AppText>{card.front}</AppText>
                    <AppText tone="muted" variant="caption">
                      {card.back}
                    </AppText>
                  </SurfaceCard>
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    gap: theme.spacing.md,
  },
  titleGroup: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    alignItems: 'center',
  },
  deckStripe: {
    width: 16,
    alignSelf: 'stretch',
    borderRadius: theme.radius.pill,
  },
  copyGroup: {
    flex: 1,
    gap: theme.spacing.xs,
  },
  actionGrid: {
    marginTop: theme.spacing.md,
    gap: theme.spacing.md,
  },
  cardList: {
    gap: theme.spacing.md,
  },
  cardRow: {
    gap: theme.spacing.sm,
  },
  cardRowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
    alignItems: 'center',
  },
  inlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
});
