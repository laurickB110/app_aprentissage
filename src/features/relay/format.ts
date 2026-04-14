import type {
  AppLanguage,
  Card,
  CardSourceMeta,
  CardType,
  ImportDraftCard,
  ImportDraftResult,
} from '@/src/db/types';
import {
  buildMcqTemplate,
  formatMcqCorrectBack,
  parseMcqTemplate,
} from '@/src/features/mcq/template';
import { normalizeLanguage } from '@/src/i18n';
import { createId } from '@/src/utils/id';
import {
  clozeToPrompt,
  extractClozeAnswers,
  fingerprintCard,
  normalizeWhitespace,
  promptToClozeTemplate,
  scoreCardQuality,
  splitTags,
} from '@/src/utils/text';

export const RELAY_SRS_V1_START = '---RELAY_SRS_V1_START---';
export const RELAY_SRS_V1_END = '---RELAY_SRS_V1_END---';
const SUPPORTED_VERSIONS = ['1.0', '1.1'] as const;
const EXPORT_VERSION = '1.1';

type RelaySource = {
  type?: string;
  note?: string;
  title?: string;
};

type RelayCard = {
  type?: 'qa' | 'cloze' | 'misconception' | 'drill' | 'mcq';
  front?: string;
  back?: string;
  cloze?: string;
  question?: string;
  options?: string[];
  correct?: number;
  explanation?: string;
  difficulty?: number;
  tags?: string[];
};

type RelayDeck = {
  version: string;
  deck: string;
  language?: string;
  source?: RelaySource;
  tags?: string[];
  cards: RelayCard[];
};

export type UniversalImportParse =
  | { ok: true; result: ImportDraftResult }
  | {
      ok: false;
      errorKey: string;
      errorParams?: Record<string, string | number>;
    };

function buildSourceMeta(
  format: CardSourceMeta['format'],
  language?: string,
  source?: RelaySource,
  version?: string
): CardSourceMeta {
  return {
    format,
    version: format === 'relay' ? (version ?? EXPORT_VERSION) : null,
    language: language ?? null,
    sourceType: source?.type ?? null,
    sourceNote: source?.note ?? null,
    sourceTitle: source?.title ?? null,
    importedAt: new Date().toISOString(),
  };
}

function clampDifficulty(value?: number): number {
  if (!value || Number.isNaN(value)) {
    return 3;
  }

  return Math.max(1, Math.min(5, Math.round(value)));
}

function buildDraftCard(
  input: {
    type: CardType;
    front: string;
    back: string;
    template?: string | null;
    sourceExcerpt: string;
    sourceMeta: CardSourceMeta;
    difficulty?: number;
    tags?: string[];
  },
  language: AppLanguage
): ImportDraftCard {
  const front = normalizeWhitespace(input.front);
  const back = normalizeWhitespace(input.back);
  const quality = scoreCardQuality(front, back, input.type, language);

  return {
    id: createId('draft_'),
    type: input.type,
    front,
    back,
    template: input.template ?? null,
    tags: input.tags ?? [],
    sourceExcerpt: input.sourceExcerpt,
    sourceMeta: input.sourceMeta,
    difficulty: clampDifficulty(input.difficulty),
    qualityScore: quality.score,
    warnings: quality.warnings,
    duplicateCardId: null,
  };
}

function extractRelayPayload(raw: string): string | null {
  const start = raw.indexOf(RELAY_SRS_V1_START);
  const end = raw.indexOf(RELAY_SRS_V1_END);
  if (start === -1 || end === -1 || end <= start) {
    return null;
  }

  return raw.slice(start + RELAY_SRS_V1_START.length, end).trim();
}

function validateRelayDeck(value: unknown): value is RelayDeck {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<RelayDeck>;
  return (
    typeof candidate.version === 'string' &&
    typeof candidate.deck === 'string' &&
    Array.isArray(candidate.cards)
  );
}

function validateRelayCard(card: unknown): card is RelayCard {
  if (!card || typeof card !== 'object') {
    return false;
  }

  return true;
}

function fromRelayCard(
  card: RelayCard,
  sourceMeta: CardSourceMeta,
  language: AppLanguage
): ImportDraftCard | null {
  const resolvedType: CardType =
    card.type === 'cloze' ||
    card.type === 'misconception' ||
    card.type === 'drill' ||
    card.type === 'mcq' ||
    card.type === 'qa'
      ? card.type
      : 'qa';

  if (resolvedType === 'cloze') {
    const template = normalizeWhitespace(card.cloze ?? '');
    if (!template || !template.includes('{{c1::')) {
      return null;
    }

    const answers = extractClozeAnswers(template);
    const fallbackBack =
      language === 'fr' ? 'Réponse masquée par le cloze.' : 'Answer hidden by cloze.';
    return buildDraftCard(
      {
        type: 'cloze',
        front: clozeToPrompt(template),
        back: normalizeWhitespace(card.back ?? (answers.join(' / ') || fallbackBack)),
        template,
        sourceExcerpt: template,
        sourceMeta,
        difficulty: card.difficulty,
        tags: card.tags ?? [],
      },
      language
    );
  }

  if (resolvedType === 'mcq') {
    const question = normalizeWhitespace(card.question ?? card.front ?? '');
    const options = (card.options ?? []).map((entry) => normalizeWhitespace(entry)).filter(Boolean);
    if (!question || options.length < 2) {
      return null;
    }

    const correctRaw = Number(card.correct ?? 0);
    const correct =
      Number.isFinite(correctRaw) && correctRaw >= 0 && correctRaw < options.length
        ? Math.round(correctRaw)
        : 0;
    const explanation = normalizeWhitespace(card.explanation ?? '');
    const template = buildMcqTemplate({
      options,
      correct,
      explanation: explanation || null,
    });
    if (!template) {
      return null;
    }

    return buildDraftCard(
      {
        type: 'mcq',
        front: question,
        back: formatMcqCorrectBack(
          { options, correct, explanation: explanation || null },
          language
        ),
        template,
        sourceExcerpt: `${question} ${options.join(' | ')}`.trim(),
        sourceMeta,
        difficulty: card.difficulty,
        tags: card.tags ?? [],
      },
      language
    );
  }

  const front = normalizeWhitespace(card.front ?? '');
  const back = normalizeWhitespace(card.back ?? '');
  if (!front || !back) {
    return null;
  }

  return buildDraftCard(
    {
      type: resolvedType,
      front,
      back,
      sourceExcerpt: `${front} ${back}`.trim(),
      sourceMeta,
      difficulty: card.difficulty,
      tags: card.tags ?? [],
    },
    language
  );
}

export function parseRelayBlock(raw: string): UniversalImportParse {
  const payload = extractRelayPayload(raw);
  if (!payload) {
    return { ok: false, errorKey: 'importErrors.relayMarkersMissing' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return { ok: false, errorKey: 'importErrors.relayInvalidJson' };
  }

  if (!validateRelayDeck(parsed)) {
    return { ok: false, errorKey: 'importErrors.relayMissingFields' };
  }

  if (!SUPPORTED_VERSIONS.includes(parsed.version as (typeof SUPPORTED_VERSIONS)[number])) {
    return {
      ok: false,
      errorKey: 'importErrors.relayUnsupportedVersion',
      errorParams: {
        version: parsed.version,
        supportedVersion: SUPPORTED_VERSIONS.join(' or '),
      },
    };
  }

  const language = normalizeLanguage(parsed.language ?? 'en');
  const sharedTags = (parsed.tags ?? []).map((tag) => normalizeWhitespace(tag)).filter(Boolean);
  const sourceMeta = buildSourceMeta('relay', language, parsed.source, parsed.version);
  const cards = parsed.cards
    .filter(validateRelayCard)
    .map((card) => fromRelayCard(card, sourceMeta, language))
    .filter((card): card is ImportDraftCard => Boolean(card))
    .map((card) => ({
      ...card,
      tags: Array.from(new Set([...sharedTags, ...card.tags])),
    }));

  return {
    ok: true,
    result: {
      cards,
      sourceUnits: parsed.cards.length,
      trimmed: false,
      detectedFormat: 'relay',
      deckName: normalizeWhitespace(parsed.deck) || 'Inbox',
      sharedTags,
      language,
      source: {
        type: parsed.source?.type ?? null,
        note: parsed.source?.note ?? null,
        title: parsed.source?.title ?? null,
      },
    },
  };
}

function parseFallbackMetadata(
  key: string,
  parts: string[],
  state: {
    deckName: string;
    language: AppLanguage;
    sharedTags: string[];
    source: RelaySource;
  }
): boolean {
  const value = normalizeWhitespace(parts.slice(1).join('|'));
  if (!value) {
    return true;
  }

  switch (key) {
    case 'deck':
      state.deckName = value;
      return true;
    case 'language':
    case 'lang':
      state.language = normalizeLanguage(value);
      return true;
    case 'tags':
      state.sharedTags = splitTags(value);
      return true;
    case 'source':
      state.source.type = value;
      return true;
    case 'source_note':
    case 'note':
      state.source.note = value;
      return true;
    case 'source_title':
    case 'title':
      state.source.title = value;
      return true;
    default:
      return false;
  }
}

export function parseFallbackDeck(raw: string, preferredLanguage: AppLanguage = 'en') {
  const lines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !line.startsWith('#'));

  if (!lines.length) {
    return { ok: false, errorKey: 'importErrors.fallbackEmpty' } satisfies UniversalImportParse;
  }

  const state = {
    deckName: 'Inbox',
    language: preferredLanguage,
    sharedTags: [] as string[],
    source: {} as RelaySource,
  };
  const sourceMeta = () => buildSourceMeta('fallback', state.language, state.source);
  const cards: ImportDraftCard[] = [];

  for (const line of lines) {
    const parts = line.split('|').map((part) => normalizeWhitespace(part));
    const key = parts[0]?.toLowerCase();
    if (!key) {
      continue;
    }

    if (parseFallbackMetadata(key, parts, state)) {
      continue;
    }

    if (key === 'qa' && parts[1] && parts[2]) {
      cards.push(
        buildDraftCard(
          {
            type: 'qa',
            front: parts[1],
            back: parts.slice(2).join(' | '),
            sourceExcerpt: line,
            sourceMeta: sourceMeta(),
            tags: state.sharedTags,
          },
          state.language
        )
      );
      continue;
    }

    if ((key === 'mis' || key === 'misconception') && parts[1] && parts[2]) {
      cards.push(
        buildDraftCard(
          {
            type: 'misconception',
            front: parts[1],
            back: parts.slice(2).join(' | '),
            sourceExcerpt: line,
            sourceMeta: sourceMeta(),
            tags: state.sharedTags,
          },
          state.language
        )
      );
      continue;
    }

    if (key === 'drill' && parts[1] && parts[2]) {
      cards.push(
        buildDraftCard(
          {
            type: 'drill',
            front: parts[1],
            back: parts.slice(2).join(' | '),
            sourceExcerpt: line,
            sourceMeta: sourceMeta(),
            tags: state.sharedTags,
          },
          state.language
        )
      );
      continue;
    }

    if (key === 'cloze' && parts[1]) {
      const template = parts[1];
      const answers = extractClozeAnswers(template);
      cards.push(
        buildDraftCard(
          {
            type: 'cloze',
            front: clozeToPrompt(template),
            back: parts[2] ? parts.slice(2).join(' | ') : answers.join(' / '),
            template,
            sourceExcerpt: line,
            sourceMeta: sourceMeta(),
            tags: state.sharedTags,
          },
          state.language
        )
      );
      continue;
    }

    if (key === 'mcq' && parts[1]) {
      const question = parts[1];
      const options: string[] = [];
      let correctIndex = 0;
      let explanation: string | null = null;

      for (const token of parts.slice(2)) {
        if (!token) {
          continue;
        }
        const match = token.match(/^([a-z_]+)\s*=\s*(.+)$/i);
        if (!match) {
          options.push(token);
          continue;
        }

        const metaKey = match[1].toLowerCase();
        const metaValue = normalizeWhitespace(match[2]);
        if (!metaValue) {
          continue;
        }

        if (metaKey === 'correct') {
          const parsed = Number(metaValue);
          if (Number.isFinite(parsed)) {
            const integer = Math.round(parsed);
            correctIndex = integer > 0 ? integer - 1 : 0;
          }
          continue;
        }

        if (metaKey === 'explanation') {
          explanation = metaValue;
        }
      }

      if (options.length < 2 || correctIndex < 0 || correctIndex >= options.length) {
        return {
          ok: false,
          errorKey: 'importErrors.fallbackInvalidLine',
          errorParams: { line },
        } satisfies UniversalImportParse;
      }

      const template = buildMcqTemplate({
        options,
        correct: correctIndex,
        explanation,
      });
      if (!template) {
        return {
          ok: false,
          errorKey: 'importErrors.fallbackInvalidLine',
          errorParams: { line },
        } satisfies UniversalImportParse;
      }

      cards.push(
        buildDraftCard(
          {
            type: 'mcq',
            front: question,
            back: formatMcqCorrectBack(
              { options, correct: correctIndex, explanation },
              state.language
            ),
            template,
            sourceExcerpt: line,
            sourceMeta: sourceMeta(),
            tags: state.sharedTags,
          },
          state.language
        )
      );
      continue;
    }

    return {
      ok: false,
      errorKey: 'importErrors.fallbackInvalidLine',
      errorParams: { line },
    } satisfies UniversalImportParse;
  }

  return {
    ok: true,
    result: {
      cards,
      sourceUnits: lines.length,
      trimmed: false,
      detectedFormat: 'fallback',
      deckName: state.deckName,
      sharedTags: state.sharedTags,
      language: state.language,
      source: {
        type: state.source.type ?? null,
        note: state.source.note ?? null,
        title: state.source.title ?? null,
      },
    },
  } satisfies UniversalImportParse;
}

export function detectUniversalFormat(raw: string): 'relay' | 'fallback' | 'notes' {
  if (raw.includes(RELAY_SRS_V1_START) && raw.includes(RELAY_SRS_V1_END)) {
    return 'relay';
  }

  const firstNonEmptyLine = raw
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean);
  if (!firstNonEmptyLine) {
    return 'notes';
  }

  if (
    /^(deck|language|lang|tags|source|source_note|source_title|qa|cloze|mis|misconception|drill|mcq)\s*\|/i.test(
      firstNonEmptyLine
    )
  ) {
    return 'fallback';
  }

  return 'notes';
}

function relayCardFromCard(card: Card): RelayCard {
  const difficulty = card.difficulty ?? 3;
  if (card.type === 'cloze') {
    return {
      type: 'cloze',
      cloze: card.template ?? promptToClozeTemplate(card.front, card.back),
      back: card.back,
      difficulty,
      tags: card.tags,
    };
  }

  if (card.type === 'mcq') {
    const parsed = parseMcqTemplate(card.template);
    if (parsed) {
      return {
        type: 'mcq',
        question: card.front,
        options: parsed.options,
        correct: parsed.correct,
        explanation: parsed.explanation ?? undefined,
        difficulty,
        tags: card.tags,
      };
    }
  }

  return {
    type: card.type,
    front: card.front,
    back: card.back,
    difficulty,
    tags: card.tags,
  };
}

function findPrimaryLanguage(cards: Card[]): string {
  const language = cards.find((card) => card.sourceMeta?.language)?.sourceMeta?.language;
  return normalizeLanguage(language ?? 'en');
}

function findCommonSource(cards: Card[]): RelaySource {
  const sourceCard = cards.find(
    (card) => card.sourceMeta?.sourceType || card.sourceMeta?.sourceNote
  );
  return {
    type: sourceCard?.sourceMeta?.sourceType ?? 'app-export',
    note: sourceCard?.sourceMeta?.sourceNote ?? 'Exported from Relay',
    title: sourceCard?.sourceMeta?.sourceTitle ?? undefined,
  };
}

export function serializeDeckToRelay(input: {
  deckName: string;
  cards: Card[];
  tags?: string[];
}): string {
  const payload: RelayDeck = {
    version: EXPORT_VERSION,
    deck: input.deckName,
    language: findPrimaryLanguage(input.cards),
    source: findCommonSource(input.cards),
    tags: input.tags ?? [],
    cards: input.cards.map(relayCardFromCard),
  };

  return `${RELAY_SRS_V1_START}\n${JSON.stringify(payload, null, 2)}\n${RELAY_SRS_V1_END}`;
}

export function buildFallbackLinePreview(cards: ImportDraftCard[]): string {
  return cards
    .map((card) => {
      if (card.type === 'mcq') {
        const parsed = parseMcqTemplate(card.template);
        if (parsed) {
          const parts = ['MCQ', card.front, ...parsed.options, `correct=${parsed.correct + 1}`];
          if (parsed.explanation) {
            parts.push(`explanation=${parsed.explanation}`);
          }
          return parts.join(' | ');
        }

        return `MCQ | ${card.front} | ${card.back}`;
      }

      if (card.type === 'cloze') {
        return `CLOZE | ${card.template ?? card.front} | ${card.back}`;
      }

      if (card.type === 'misconception') {
        return `MIS | ${card.front} | ${card.back}`;
      }

      if (card.type === 'drill') {
        return `DRILL | ${card.front} | ${card.back}`;
      }

      return `QA | ${card.front} | ${card.back}`;
    })
    .join('\n');
}

export function draftFingerprint(card: Pick<ImportDraftCard, 'front' | 'back' | 'type'>): string {
  return fingerprintCard(card.front, card.back, card.type);
}
