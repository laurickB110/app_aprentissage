import { useDeferredValue, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useIsFocused } from '@react-navigation/native';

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
import { getDecks, searchCards } from '@/src/db/repository';
import type { DeckSummary, SearchResult } from '@/src/db/types';
import { useTranslation } from '@/src/i18n/useTranslation';
import { useApp } from '@/src/providers/AppProvider';
import { displayDeckName } from '@/src/utils/decks';

const LEGACY_INBOX_DESCRIPTION = 'Quick-capture deck for new imports.';

export default function DecksScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const isFocused = useIsFocused();
  const { ready, refreshToken } = useApp();
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ready || !isFocused) {
      return;
    }

    let cancelled = false;
    setLoading(true);
    Promise.all([
      getDecks(db),
      deferredQuery.trim() ? searchCards(db, deferredQuery.trim()) : Promise.resolve([]),
    ])
      .then(([deckRows, searchRows]) => {
        if (!cancelled) {
          setDecks(deckRows);
          setResults(searchRows);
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
  }, [db, deferredQuery, isFocused, ready, refreshToken]);

  return (
    <Screen
      title={t('decks.title')}
      subtitle={t('decks.subtitle')}
    >
      <SurfaceCard>
        <Field
          autoCapitalize="none"
          autoCorrect={false}
          hint={t('decks.searchHint')}
          label={t('decks.searchLabel')}
          onChangeText={setQuery}
          placeholder={t('decks.searchPlaceholder')}
          returnKeyType="search"
          value={query}
        />
      </SurfaceCard>

      {!ready || (loading && decks.length === 0 && results.length === 0) ? (
        <LoadingState label={t('decks.loading')} />
      ) : decks.length === 0 ? (
        <EmptyState
          eyebrow={t('decks.emptyEyebrow')}
          title={t('decks.emptyTitle')}
          body={t('decks.emptyBody')}
          ctaLabel={t('common.importNotes')}
          onCtaPress={() => router.push('/(tabs)/import')}
        />
      ) : (
        <>
          {deferredQuery.trim() ? (
            <SurfaceCard>
              <AppText variant="label">{t('decks.searchResults')}</AppText>
              <View style={styles.searchResults}>
                {results.length === 0 ? (
                  <AppText tone="muted" style={styles.topSpace}>
                    {t('decks.searchNoMatch', { query: deferredQuery.trim() })}
                  </AppText>
                ) : (
                  results.map((result) => (
                    <Pressable
                      key={result.cardId}
                      onPress={() => router.push(`/card/${result.cardId}`)}
                      style={styles.resultRow}
                    >
                      <View style={styles.resultText}>
                        <View style={styles.resultMeta}>
                          <Pill label={displayDeckName(result.deckName, t)} tone="secondary" />
                          <QualityBadge score={result.qualityScore} />
                        </View>
                        <AppText>{result.front}</AppText>
                        <AppText tone="muted" variant="caption">
                          {result.back}
                        </AppText>
                      </View>
                    </Pressable>
                  ))
                )}
              </View>
            </SurfaceCard>
          ) : null}

          <View style={styles.sectionHeader}>
            <AppText variant="title">{t('decks.yourDecks')}</AppText>
            <ActionButton
              label={t('common.importNotes')}
              onPress={() => router.push('/(tabs)/import')}
              variant="ghost"
            />
          </View>
          <View style={styles.deckList}>
            {decks.map((deck) => (
              <Pressable key={deck.id} onPress={() => router.push(`/deck/${deck.id}`)}>
                <SurfaceCard style={styles.deckCard}>
                  <View style={styles.deckHeader}>
                    <View style={styles.deckIdentity}>
                      <View style={[styles.colorBlock, { backgroundColor: deck.color }]} />
                      <View style={styles.deckText}>
                        <AppText variant="title">{displayDeckName(deck.name, t)}</AppText>
                        <AppText tone="muted" variant="caption">
                          {(deck.description && deck.description !== LEGACY_INBOX_DESCRIPTION
                            ? deck.description
                            : '') ||
                            t(
                              deck.totalCards === 1
                                ? 'decks.totalCards_one'
                                : 'decks.totalCards_other',
                              { count: deck.totalCards }
                            )}
                        </AppText>
                      </View>
                    </View>
                    <Pill
                      label={t(
                        deck.totalCards === 1 ? 'decks.cardsPill_one' : 'decks.cardsPill_other',
                        { count: deck.totalCards }
                      )}
                    />
                  </View>
                  <View style={styles.deckMeta}>
                    <Pill label={t('decks.duePill', { count: deck.dueNowCount })} tone="accent" />
                    <Pill label={t('decks.newPill', { count: deck.newCount })} tone="secondary" />
                    {deck.dueLaterTodayCount ? (
                      <Pill
                        label={t('decks.laterPill', { count: deck.dueLaterTodayCount })}
                        tone="warning"
                      />
                    ) : null}
                  </View>
                </SurfaceCard>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
  },
  deckList: {
    gap: theme.spacing.md,
  },
  deckCard: {
    gap: theme.spacing.md,
  },
  deckHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
  },
  deckIdentity: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    flex: 1,
  },
  colorBlock: {
    width: 18,
    borderRadius: theme.radius.pill,
  },
  deckText: {
    gap: 4,
    flex: 1,
  },
  deckMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  searchResults: {
    marginTop: theme.spacing.md,
    gap: theme.spacing.md,
  },
  resultRow: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingTop: theme.spacing.md,
  },
  resultText: {
    gap: theme.spacing.xs,
  },
  resultMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginBottom: 4,
  },
  topSpace: {
    marginTop: theme.spacing.md,
  },
});
