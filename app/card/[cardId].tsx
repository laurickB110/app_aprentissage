import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { ActionButton } from '@/src/components/ActionButton';
import { AppText } from '@/src/components/AppText';
import { Field } from '@/src/components/Field';
import { LoadingState } from '@/src/components/LoadingState';
import { Pill } from '@/src/components/Pill';
import { QualityBadge } from '@/src/components/QualityBadge';
import { Screen } from '@/src/components/Screen';
import { SurfaceCard } from '@/src/components/SurfaceCard';
import { theme } from '@/src/constants/theme';
import { deleteCard, getCard, updateCardContent } from '@/src/db/repository';
import type { Card, CardType } from '@/src/db/types';
import {
  buildMcqTemplate,
  formatMcqCorrectBack,
  parseMcqTemplate,
  splitMcqOptions,
} from '@/src/features/mcq/template';
import { useTranslation } from '@/src/i18n/useTranslation';
import { useApp } from '@/src/providers/AppProvider';
import { clozeToPrompt, normalizeWarningKey, normalizeWhitespace } from '@/src/utils/text';
import { formatRelativeStudyDate } from '@/src/utils/time';
import { cardTypeLabel, cardTypeTone } from '@/src/utils/cards';

const CARD_TYPES: CardType[] = ['qa', 'cloze', 'misconception', 'drill', 'mcq'];

export default function CardEditorScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { t, language } = useTranslation();
  const params = useLocalSearchParams<{ cardId: string }>();
  const { markNeedsRefresh, syncNotifications } = useApp();
  const [card, setCard] = useState<Card | null>(null);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [template, setTemplate] = useState('');
  const [tags, setTags] = useState('');
  const [type, setType] = useState<CardType>('qa');
  const [mcqOptions, setMcqOptions] = useState('');
  const [mcqCorrect, setMcqCorrect] = useState('1');
  const [mcqExplanation, setMcqExplanation] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!params.cardId) {
      return;
    }

    let cancelled = false;
    setLoading(true);
    getCard(db, params.cardId)
      .then((next) => {
        if (cancelled || !next) {
          return;
        }
        setCard(next);
        setFront(next.front);
        setBack(next.back);
        setTemplate(next.template ?? '');
        setTags(next.tags.join(', '));
        setType(next.type);
        const parsedMcq = parseMcqTemplate(next.template);
        setMcqOptions((parsedMcq?.options ?? []).join('\n'));
        setMcqCorrect(String((parsedMcq?.correct ?? 0) + 1));
        setMcqExplanation(parsedMcq?.explanation ?? '');
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [db, params.cardId]);

  const save = async () => {
    if (!card) {
      return;
    }

    let effectiveFront = front;
    let effectiveBack = back;
    let effectiveTemplate = template;

    if (type === 'cloze') {
      effectiveFront = clozeToPrompt(template || front);
      effectiveTemplate = template;
    } else if (type === 'mcq') {
      const options = splitMcqOptions(mcqOptions);
      const parsedCorrect = Number.parseInt(mcqCorrect, 10);
      const zeroBased = Number.isFinite(parsedCorrect) ? parsedCorrect - 1 : 0;
      const templateValue = buildMcqTemplate({
        options: options.length >= 2 ? options : ['Option A', 'Option B'],
        correct: Math.max(0, zeroBased),
        explanation: normalizeWhitespace(mcqExplanation) || null,
      });
      if (!templateValue) {
        return;
      }
      const parsed = parseMcqTemplate(templateValue);
      if (!parsed) {
        return;
      }
      effectiveTemplate = templateValue;
      effectiveBack = formatMcqCorrectBack(parsed, language);
      effectiveFront = normalizeWhitespace(front);
    }

    setSaving(true);
    try {
      const updated = await updateCardContent(db, card.id, {
        front: effectiveFront,
        back: effectiveBack,
        template: effectiveTemplate,
        type,
        tags: tags
          .split(',')
          .map((entry) => entry.trim())
          .filter(Boolean),
      });
      if (updated) {
        setCard(updated);
        markNeedsRefresh();
        await syncNotifications();
      }
      router.back();
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    if (!card) {
      return;
    }

    Alert.alert(t('cardEditor.deleteTitle'), t('cardEditor.deleteBody'), [
      { style: 'cancel', text: t('common.cancel') },
      {
        style: 'destructive',
        text: t('common.delete'),
        onPress: async () => {
          await deleteCard(db, card.id);
          markNeedsRefresh();
          await syncNotifications();
          router.back();
        },
      },
    ]);
  };

  return (
    <Screen title={t('cardEditor.title')} subtitle={t('cardEditor.subtitle')}>
      {loading || !card ? (
        <LoadingState label={t('cardEditor.loading')} />
      ) : (
        <>
          <SurfaceCard>
            <View style={styles.metaRow}>
              <View style={styles.inlineRow}>
                <Pill label={cardTypeLabel(card.type, t)} tone={cardTypeTone(card.type)} />
                <QualityBadge score={card.qualityScore} />
              </View>
              <AppText variant="caption" tone="muted">
                {card.status === 'new'
                  ? t('common.newCard')
                  : t('cardEditor.duePrefix', {
                      when: formatRelativeStudyDate(card.dueAt, t, language),
                    })}
              </AppText>
            </View>
            <View style={styles.typeRow}>
              {CARD_TYPES.map((entry) => (
                <Pill
                  key={entry}
                  label={cardTypeLabel(entry, t)}
                  onPress={() => setType(entry)}
                  selected={type === entry}
                  tone={cardTypeTone(entry)}
                />
              ))}
            </View>
            {type === 'cloze' ? (
              <>
                <Field
                  label={t('cardEditor.clozeTemplate')}
                  multiline
                  onChangeText={setTemplate}
                  value={template}
                />
                <View style={styles.previewBlock}>
                  <AppText variant="label">{t('cardEditor.promptPreview')}</AppText>
                  <AppText>{clozeToPrompt(template || front)}</AppText>
                </View>
              </>
            ) : type === 'mcq' ? (
              <>
                <Field
                  label={t('cardEditor.front')}
                  multiline
                  onChangeText={setFront}
                  value={front}
                />
                <Field
                  label={t('cardEditor.mcqOptions')}
                  multiline
                  onChangeText={setMcqOptions}
                  value={mcqOptions}
                />
                <Field
                  label={t('cardEditor.mcqCorrect')}
                  onChangeText={setMcqCorrect}
                  placeholder={t('cardEditor.mcqCorrectPlaceholder')}
                  value={mcqCorrect}
                />
                <Field
                  label={t('cardEditor.mcqExplanation')}
                  multiline
                  onChangeText={setMcqExplanation}
                  value={mcqExplanation}
                />
                <View style={styles.previewBlock}>
                  <AppText variant="label">{t('cardEditor.back')}</AppText>
                  <AppText tone="muted">
                    {formatMcqCorrectBack(
                      parseMcqTemplate(
                        buildMcqTemplate({
                          options:
                            splitMcqOptions(mcqOptions).length >= 2
                              ? splitMcqOptions(mcqOptions)
                              : ['Option A', 'Option B'],
                          correct: Math.max(0, (Number.parseInt(mcqCorrect, 10) || 1) - 1),
                          explanation: normalizeWhitespace(mcqExplanation) || null,
                        }) ?? ''
                      ) ?? { options: ['Option A', 'Option B'], correct: 0, explanation: null },
                      language
                    )}
                  </AppText>
                </View>
              </>
            ) : (
              <Field
                label={t('cardEditor.front')}
                multiline
                onChangeText={setFront}
                value={front}
              />
            )}
            {type !== 'mcq' ? (
              <Field label={t('cardEditor.back')} multiline onChangeText={setBack} value={back} />
            ) : null}
            <Field
              autoCapitalize="none"
              label={t('cardEditor.tags')}
              onChangeText={setTags}
              value={tags}
            />
            {card.warnings.length ? (
              <View style={styles.warningList}>
                {card.warnings.map((warning) => (
                  <AppText key={warning} tone="muted" variant="caption">
                    • {t(normalizeWarningKey(warning))}
                  </AppText>
                ))}
              </View>
            ) : null}
          </SurfaceCard>
          <View style={styles.actions}>
            <ActionButton label={t('cardEditor.saveChanges')} loading={saving} onPress={save} />
            <ActionButton
              label={t('cardEditor.deleteCard')}
              onPress={confirmDelete}
              variant="danger"
            />
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  inlineRow: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    flexWrap: 'wrap',
  },
  typeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.md,
  },
  previewBlock: {
    gap: theme.spacing.xs,
  },
  warningList: {
    marginTop: theme.spacing.md,
    gap: 4,
  },
  actions: {
    gap: theme.spacing.md,
  },
});
