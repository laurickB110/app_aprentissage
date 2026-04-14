import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { ActionButton } from '@/src/components/ActionButton';
import { AppText } from '@/src/components/AppText';
import { EmptyState } from '@/src/components/EmptyState';
import { Field } from '@/src/components/Field';
import { Pill } from '@/src/components/Pill';
import { QualityBadge } from '@/src/components/QualityBadge';
import { Screen } from '@/src/components/Screen';
import { SurfaceCard } from '@/src/components/SurfaceCard';
import { theme } from '@/src/constants/theme';
import { annotateDraftDuplicates, saveImportedCards } from '@/src/db/repository';
import type { AppLanguage, CardType, ImportDraftCard, ImportDraftResult } from '@/src/db/types';
import { generateDraftCards, updateDraftCard } from '@/src/features/import/parser';
import {
  buildMcqTemplate,
  formatMcqCorrectBack,
  parseMcqTemplate,
  splitMcqOptions,
} from '@/src/features/mcq/template';
import {
  detectUniversalFormat,
  parseFallbackDeck,
  parseRelayBlock,
} from '@/src/features/relay/format';
import { normalizeLanguage } from '@/src/i18n';
import { useTranslation } from '@/src/i18n/useTranslation';
import { useApp } from '@/src/providers/AppProvider';
import { cardTypeLabel, cardTypeTone } from '@/src/utils/cards';
import { SYSTEM_INBOX_NAME } from '@/src/utils/decks';
import { normalizeWarningKey, normalizeWhitespace, splitTags } from '@/src/utils/text';

const CARD_TYPES: CardType[] = ['qa', 'cloze', 'misconception', 'drill', 'mcq'];

type MessageState = {
  key: string;
  params?: Record<string, string | number>;
};

function buildRelayAiPrompt(language: AppLanguage, deckName: string, tags: string[]): string {
  const effectiveDeck = (deckName.trim() || SYSTEM_INBOX_NAME).replace(/"/g, "'");
  const effectiveTags = JSON.stringify(tags);

  if (language === 'fr') {
    return `Tu es un générateur de cartes d’étude basé sur le rappel actif et la répétition espacée.

Transforme la conversation ci-dessus en export RELAY_SRS_V1 strictement importable.

Règles qualité (obligatoires) :
- Une idée par carte.
- Préférer le rappel actif.
- Ajouter des cartes "erreur fréquente" quand pertinent.
- Utiliser des cartes QCM (mcq) quand c’est utile.
- Découper toute carte trop longue.

Types supportés :
- qa
- cloze
- misconception
- drill
- mcq

Sortie :
- Retourner UNIQUEMENT un bloc entre marqueurs, sans texte hors bloc :
---RELAY_SRS_V1_START---
(JSON)
---RELAY_SRS_V1_END---

Schéma JSON attendu :
{
  "version": "1.1",
  "deck": "${effectiveDeck}",
  "language": "fr",
  "source": {"type":"chat","note":"optionnel"},
  "tags": ${effectiveTags},
  "cards": [
    {
      "type": "qa",
      "front": "Question",
      "back": "Réponse",
      "difficulty": 2
    },
    {
      "type": "cloze",
      "cloze": "Le modèle {{c1::sur-apprend}} sur le training set.",
      "back": "sur-apprend",
      "difficulty": 2
    },
    {
      "type": "mcq",
      "question": "Quel symptôme indique souvent un overfitting ?",
      "options": [
        "training accuracy faible",
        "validation loss augmente",
        "dataset trop grand",
        "modèle trop simple"
      ],
      "correct": 1,
      "explanation": "Quand la validation se dégrade mais pas le training.",
      "difficulty": 2
    }
  ]
}

Contraintes :
- Si type absent, utiliser "qa".
- Pour "cloze", utiliser {{c1::...}}.
- Pour "mcq", "correct" est l’index (0-based) dans "options".
- Aucune sortie markdown ou commentaire hors bloc.`;
  }

  return `You are a flashcard generator focused on active recall and spaced repetition.

Convert the conversation above into a strict RELAY_SRS_V1 export.

Quality rules (mandatory):
- One concept per card.
- Prefer retrieval-first prompts.
- Add misconception cards when relevant.
- Use multiple-choice cards (mcq) when appropriate.
- Split long cards into smaller cards.

Supported card types:
- qa
- cloze
- misconception
- drill
- mcq

Output rules:
- Return ONLY one block between markers, with no extra text:
---RELAY_SRS_V1_START---
(JSON)
---RELAY_SRS_V1_END---

Expected schema:
{
  "version": "1.1",
  "deck": "${effectiveDeck}",
  "language": "en",
  "source": {"type":"chat","note":"optional"},
  "tags": ${effectiveTags},
  "cards": [
    {
      "type": "qa",
      "front": "Question",
      "back": "Answer",
      "difficulty": 2
    },
    {
      "type": "cloze",
      "cloze": "Validation data helps prevent {{c1::overfitting}}.",
      "back": "overfitting",
      "difficulty": 2
    },
    {
      "type": "mcq",
      "question": "Which symptom often indicates overfitting?",
      "options": [
        "low training accuracy",
        "validation loss increases",
        "dataset is too large",
        "model is too simple"
      ],
      "correct": 1,
      "explanation": "Validation degrades while training stays strong.",
      "difficulty": 2
    }
  ]
}

Constraints:
- If type is missing, default to "qa".
- "cloze" must use {{c1::...}}.
- For "mcq", "correct" is the 0-based index in "options".
- Do not output markdown or commentary outside the block.`;
}

function formatLabel(
  format: ImportDraftResult['detectedFormat'],
  t: (key: string, params?: Record<string, string | number>) => string
): string {
  if (format === 'relay') {
    return t('format.relayName');
  }

  if (format === 'fallback') {
    return t('common.lineFormat');
  }

  return t('common.rawNotes');
}

async function parseImport(rawText: string, language: AppLanguage) {
  const detected = detectUniversalFormat(rawText);
  if (detected === 'relay') {
    return parseRelayBlock(rawText);
  }

  if (detected === 'fallback') {
    return parseFallbackDeck(rawText, language);
  }

  return { ok: true, result: generateDraftCards(rawText, language) } as const;
}

function languageLabel(
  code: string,
  t: (key: string, params?: Record<string, string | number>) => string
): string {
  return normalizeLanguage(code) === 'fr' ? t('common.french') : t('common.english');
}

export default function ImportScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { t, language: appLanguage } = useTranslation();
  const { markNeedsRefresh, syncNotifications } = useApp();
  const [rawText, setRawText] = useState('');
  const [deckName, setDeckName] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [cards, setCards] = useState<ImportDraftCard[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [sourceUnits, setSourceUnits] = useState(0);
  const [trimmed, setTrimmed] = useState(false);
  const [message, setMessage] = useState<MessageState | null>(null);
  const [detectedFormat, setDetectedFormat] =
    useState<ImportDraftResult['detectedFormat']>('notes');
  const [language, setLanguage] = useState<AppLanguage>(appLanguage);
  const [sourceSummary, setSourceSummary] = useState<string | null>(null);

  const sharedTags = useMemo(() => splitTags(tagInput), [tagInput]);
  const duplicateCount = cards.filter((card) => Boolean(card.duplicateCardId)).length;

  const hydratePreview = async (result: ImportDraftResult) => {
    const annotated = await annotateDraftDuplicates(db, result.cards);
    setCards(annotated);
    setSourceUnits(result.sourceUnits);
    setTrimmed(result.trimmed);
    setDetectedFormat(result.detectedFormat);
    setEditingId(annotated[0]?.id ?? null);
    setDeckName(result.deckName && result.deckName !== SYSTEM_INBOX_NAME ? result.deckName : '');
    setTagInput((result.sharedTags ?? []).join(', '));
    setLanguage(normalizeLanguage(result.language ?? appLanguage));
    setSourceSummary(
      result.source?.type
        ? `${result.source.type}${result.source.title ? ` · ${result.source.title}` : ''}`
        : null
    );
    setMessage(
      annotated.length
        ? {
            key: 'import.builtDraftMessage',
            params: {
              cardsCount: annotated.length,
              cardsWord:
                annotated.length === 1 ? t('common.cardsUnit_one') : t('common.cardsUnit_other'),
              unitsCount: result.sourceUnits,
              unitsWord:
                result.sourceUnits === 1
                  ? t('common.sourceUnit_one')
                  : t('common.sourceUnit_other'),
            },
          }
        : result.detectedFormat === 'notes'
          ? { key: 'import.noCardsFromNotes' }
          : { key: 'import.noCardsFromStructured' }
    );
  };

  const generatePreview = async () => {
    if (!rawText.trim()) {
      setCards([]);
      setMessage({ key: 'import.pasteFirst' });
      return;
    }

    setIsGenerating(true);
    setMessage(null);
    try {
      const parsed = await parseImport(rawText, appLanguage);
      if (!parsed.ok) {
        setCards([]);
        setDetectedFormat(detectUniversalFormat(rawText));
        setMessage({
          key: parsed.errorKey,
          params: parsed.errorParams,
        });
        return;
      }

      await hydratePreview(parsed.result);
    } finally {
      setIsGenerating(false);
    }
  };

  const updateCard = (
    cardId: string,
    patch: Partial<Pick<ImportDraftCard, 'front' | 'back' | 'type' | 'template'>>
  ) => {
    setCards((current) =>
      current.map((card) =>
        card.id === cardId ? updateDraftCard(card, patch, normalizeLanguage(language)) : card
      )
    );
  };

  const updateMcqCard = (
    card: ImportDraftCard,
    patch: {
      optionsText?: string;
      correctInput?: string;
      explanation?: string;
    }
  ) => {
    const parsed = parseMcqTemplate(card.template);
    const baseOptions = parsed?.options ?? ['Option A', 'Option B'];
    const nextOptions = patch.optionsText ? splitMcqOptions(patch.optionsText) : baseOptions;
    const safeOptions = nextOptions.length >= 2 ? nextOptions : baseOptions;

    const previousCorrect = parsed?.correct ?? 0;
    const requestedCorrect = patch.correctInput
      ? Math.max(0, Number.parseInt(patch.correctInput, 10) - 1)
      : previousCorrect;
    const nextCorrect = Number.isFinite(requestedCorrect)
      ? Math.min(safeOptions.length - 1, requestedCorrect)
      : previousCorrect;
    const nextExplanation =
      patch.explanation !== undefined
        ? normalizeWhitespace(patch.explanation) || null
        : (parsed?.explanation ?? null);

    const template = buildMcqTemplate({
      options: safeOptions,
      correct: nextCorrect,
      explanation: nextExplanation,
    });
    if (!template) {
      return;
    }

    updateCard(card.id, {
      template,
      back: formatMcqCorrectBack(
        {
          options: safeOptions,
          correct: nextCorrect,
          explanation: nextExplanation,
        },
        normalizeLanguage(language)
      ),
    });
  };

  const removeCard = (cardId: string) => {
    setCards((current) => current.filter((card) => card.id !== cardId));
    if (editingId === cardId) {
      setEditingId(null);
    }
  };

  const pasteClipboard = async () => {
    const clipboard = await Clipboard.getStringAsync();
    if (!clipboard.trim()) {
      setMessage({ key: 'import.clipboardEmpty' });
      return;
    }

    setRawText(clipboard);
    setMessage({ key: 'import.clipboardPasted' });
  };

  const copyAiPrompt = async () => {
    const prompt = buildRelayAiPrompt(appLanguage, deckName, sharedTags);
    await Clipboard.setStringAsync(prompt);
    setMessage({ key: 'import.aiPromptCopied' });
  };

  const saveCards = async () => {
    if (!cards.length) {
      setMessage({ key: 'import.saveNeedCards' });
      return;
    }

    setIsSaving(true);
    try {
      const result = await saveImportedCards(db, {
        deckName: deckName || SYSTEM_INBOX_NAME,
        sharedTags,
        cards,
      });
      markNeedsRefresh();
      await syncNotifications();
      if (result.inserted === 0) {
        Alert.alert(t('import.saveNothingNewTitle'), t('import.saveNothingNewBody'));
        return;
      }

      Alert.alert(
        t('import.saveSuccessTitle'),
        result.duplicates
          ? t('import.saveSuccessBodyWithDuplicates', {
              inserted: result.inserted,
              duplicates: result.duplicates,
              cardsWord:
                result.duplicates === 1 ? t('common.cardsUnit_one') : t('common.cardsUnit_other'),
            })
          : t('import.saveSuccessBodyNoDuplicates', {
              inserted: result.inserted,
              cardsWord:
                result.inserted === 1 ? t('common.cardsUnit_one') : t('common.cardsUnit_other'),
              deckName: deckName || t('common.inbox'),
            })
      );
      setRawText('');
      setDeckName('');
      setCards([]);
      setMessage(null);
      router.push(`/deck/${result.deckId}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Screen title={t('import.title')} subtitle={t('import.subtitle')}>
      <SurfaceCard style={styles.formCard}>
        <Field
          autoCapitalize="sentences"
          label={t('import.pasteLabel')}
          multiline
          onChangeText={setRawText}
          placeholder={t('import.examplePlaceholder')}
          value={rawText}
        />
        <Field
          label={t('import.deckNameLabel')}
          onChangeText={setDeckName}
          placeholder={t('import.deckNamePlaceholder')}
          value={deckName}
        />
        <Field
          autoCapitalize="none"
          label={t('import.sharedTagsLabel')}
          onChangeText={setTagInput}
          placeholder={t('import.sharedTagsPlaceholder')}
          value={tagInput}
        />
        <View style={styles.actionStack}>
          <ActionButton
            fullWidth
            label={t('import.pasteClipboard')}
            onPress={pasteClipboard}
            variant="ghost"
          />
          <ActionButton
            fullWidth
            label={t('import.copyAiPrompt')}
            onPress={copyAiPrompt}
            variant="secondary"
          />
          <ActionButton
            fullWidth
            disabled={!rawText.trim().length}
            label={isGenerating ? t('import.generatingPreview') : t('import.generatePreview')}
            loading={isGenerating}
            onPress={generatePreview}
          />
        </View>
        <AppText tone="muted" variant="caption">
          {t('import.aiPromptHint')}
        </AppText>
        <AppText tone="muted">{t('import.supportedInputs')}</AppText>
      </SurfaceCard>

      {message ? (
        <SurfaceCard muted>
          <View style={styles.previewMeta}>
            <View style={styles.previewBadges}>
              <Pill label={formatLabel(detectedFormat, t)} tone="accent" />
              <Pill
                label={t('import.langPill', { language: languageLabel(language, t) })}
                tone="secondary"
              />
              {duplicateCount ? (
                <Pill
                  label={t(
                    duplicateCount === 1
                      ? 'import.duplicatePill_one'
                      : 'import.duplicatePill_other',
                    { count: duplicateCount }
                  )}
                  tone="warning"
                />
              ) : null}
            </View>
          </View>
          <AppText variant="label">{t('import.statusTitle')}</AppText>
          <AppText tone="muted">
            {t(message.key, message.params)}
            {trimmed ? t('import.trimmedSuffix') : ''}
          </AppText>
          {sourceSummary ? (
            <AppText tone="muted" variant="caption">
              {t('import.sourceLabel', { source: sourceSummary })}
            </AppText>
          ) : null}
        </SurfaceCard>
      ) : null}

      {!cards.length ? (
        <EmptyState
          eyebrow={t('common.previewFirst')}
          title={t('import.previewEmptyTitle')}
          body={t('import.previewEmptyBody')}
        />
      ) : (
        <>
          <SurfaceCard>
            <View style={styles.previewHeader}>
              <View style={styles.previewCopy}>
                <AppText variant="title">{t('import.previewTitle')}</AppText>
                <AppText tone="muted">
                  {t('import.previewMeta', {
                    cardsCount: cards.length,
                    cardsWord:
                      cards.length === 1 ? t('common.cardsUnit_one') : t('common.cardsUnit_other'),
                    unitsCount: sourceUnits,
                    unitsWord:
                      sourceUnits === 1 ? t('common.sourceUnit_one') : t('common.sourceUnit_other'),
                  })}
                </AppText>
              </View>
              <ActionButton
                label={t('import.saveCards')}
                loading={isSaving}
                onPress={saveCards}
                variant="secondary"
              />
            </View>
            <View style={styles.tagRow}>
              <Pill label={formatLabel(detectedFormat, t)} tone="accent" />
              {sharedTags.map((tag) => (
                <Pill key={tag} label={tag} />
              ))}
            </View>
          </SurfaceCard>

          <View style={styles.previewList}>
            {cards.map((card, index) => {
              const isEditing = editingId === card.id;
              return (
                <SurfaceCard key={card.id} muted={isEditing} style={styles.previewCard}>
                  <View style={styles.previewMeta}>
                    <View style={styles.previewBadges}>
                      <Pill label={`${index + 1}`} tone="secondary" />
                      <Pill label={cardTypeLabel(card.type, t)} tone={cardTypeTone(card.type)} />
                      <QualityBadge score={card.qualityScore} />
                      {card.duplicateCardId ? (
                        <Pill label={t('import.duplicateBadge')} tone="warning" />
                      ) : null}
                    </View>
                    <View style={styles.inlineActions}>
                      <Pressable onPress={() => setEditingId(isEditing ? null : card.id)}>
                        <AppText variant="caption" tone="accent">
                          {isEditing ? t('common.close') : t('common.edit')}
                        </AppText>
                      </Pressable>
                      <Pressable onPress={() => removeCard(card.id)}>
                        <AppText variant="caption" tone="accent">
                          {t('common.delete')}
                        </AppText>
                      </Pressable>
                    </View>
                  </View>

                  {isEditing ? (
                    <View style={styles.editor}>
                      <View style={styles.typeRow}>
                        {CARD_TYPES.map((type) => (
                          <Pill
                            key={type}
                            label={cardTypeLabel(type, t)}
                            onPress={() => updateCard(card.id, { type })}
                            selected={card.type === type}
                            tone={cardTypeTone(type)}
                          />
                        ))}
                      </View>
                      {card.type === 'cloze' ? (
                        <>
                          <Field
                            label={t('import.clozeTemplateLabel')}
                            multiline
                            onChangeText={(value) => updateCard(card.id, { template: value })}
                            value={card.template ?? ''}
                          />
                          <View style={styles.cardCopy}>
                            <AppText variant="label">{t('import.promptPreviewLabel')}</AppText>
                            <AppText>{card.front}</AppText>
                          </View>
                        </>
                      ) : card.type === 'mcq' ? (
                        <>
                          <Field
                            label={t('import.frontLabel')}
                            multiline
                            onChangeText={(value) => updateCard(card.id, { front: value })}
                            value={card.front}
                          />
                          <Field
                            label={t('import.mcqOptionsLabel')}
                            multiline
                            onChangeText={(value) => updateMcqCard(card, { optionsText: value })}
                            value={(parseMcqTemplate(card.template)?.options ?? []).join('\n')}
                          />
                          <Field
                            label={t('import.mcqCorrectLabel')}
                            onChangeText={(value) => updateMcqCard(card, { correctInput: value })}
                            placeholder={t('import.mcqCorrectPlaceholder')}
                            value={String((parseMcqTemplate(card.template)?.correct ?? 0) + 1)}
                          />
                          <Field
                            label={t('import.mcqExplanationLabel')}
                            multiline
                            onChangeText={(value) => updateMcqCard(card, { explanation: value })}
                            value={parseMcqTemplate(card.template)?.explanation ?? ''}
                          />
                        </>
                      ) : (
                        <Field
                          label={t('import.frontLabel')}
                          multiline
                          onChangeText={(value) => updateCard(card.id, { front: value })}
                          value={card.front}
                        />
                      )}
                      {card.type !== 'mcq' ? (
                        <Field
                          label={t('import.backLabel')}
                          multiline
                          onChangeText={(value) => updateCard(card.id, { back: value })}
                          value={card.back}
                        />
                      ) : (
                        <View style={styles.cardCopy}>
                          <AppText variant="label">{t('import.backLabel')}</AppText>
                          <AppText tone="muted">{card.back}</AppText>
                        </View>
                      )}
                    </View>
                  ) : (
                    <View style={styles.cardCopy}>
                      <AppText variant="label">{t('import.frontLabel')}</AppText>
                      <AppText>{card.front}</AppText>
                      <AppText variant="label">{t('import.backLabel')}</AppText>
                      <AppText tone="muted">{card.back}</AppText>
                      {card.type === 'mcq' && parseMcqTemplate(card.template) ? (
                        <View style={styles.mcqPreviewList}>
                          {(parseMcqTemplate(card.template)?.options ?? []).map(
                            (option, optionIndex) => (
                              <AppText
                                key={`${card.id}-option-${optionIndex}`}
                                tone="muted"
                                variant="caption"
                              >
                                {optionIndex + 1}. {option}
                              </AppText>
                            )
                          )}
                          {parseMcqTemplate(card.template)?.explanation ? (
                            <AppText tone="muted" variant="caption">
                              {t('import.mcqExplanationPrefix', {
                                explanation: parseMcqTemplate(card.template)?.explanation ?? '',
                              })}
                            </AppText>
                          ) : null}
                        </View>
                      ) : null}
                      {card.template ? (
                        <>
                          <AppText variant="label">{t('import.templateLabel')}</AppText>
                          <AppText tone="muted" variant="caption">
                            {card.template}
                          </AppText>
                        </>
                      ) : null}
                    </View>
                  )}

                  {card.warnings.length ? (
                    <View style={styles.warningList}>
                      {card.warnings.map((warning) => (
                        <AppText key={`${card.id}-${warning}`} tone="muted" variant="caption">
                          • {t(normalizeWarningKey(warning))}
                        </AppText>
                      ))}
                    </View>
                  ) : null}
                </SurfaceCard>
              );
            })}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  formCard: {
    gap: theme.spacing.md,
  },
  actionStack: {
    width: '100%',
    gap: theme.spacing.md,
  },
  previewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
    alignItems: 'center',
  },
  previewCopy: {
    flex: 1,
    gap: theme.spacing.xs,
  },
  previewList: {
    gap: theme.spacing.md,
  },
  previewCard: {
    gap: theme.spacing.md,
  },
  previewMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
    alignItems: 'center',
  },
  previewBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    flex: 1,
  },
  inlineActions: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  typeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  editor: {
    gap: theme.spacing.md,
  },
  cardCopy: {
    gap: theme.spacing.xs,
  },
  mcqPreviewList: {
    marginTop: theme.spacing.xs,
    gap: 4,
  },
  warningList: {
    gap: 4,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.md,
  },
});
