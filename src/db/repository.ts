import { addDays, endOfDay, format, isAfter, startOfDay, subDays } from 'date-fns';
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getDefaultUnlockedCosmetics,
  normalizeUnlockedCosmetics,
} from '@/src/features/game/cosmetics';
import { buildMcqTemplate, parseMcqTemplate } from '@/src/features/mcq/template';
import { applyReviewProgress } from '@/src/features/game/progression';
import {
  applyGrade,
  defaultSchedulerConfig,
  shouldRequeueInSession,
} from '@/src/features/scheduler/scheduler';
import { serializeDeckToRelay } from '@/src/features/relay/format';
import type {
  AppSettings,
  Card,
  CardRecord,
  DashboardSummary,
  Deck,
  DeckDetail,
  DeckSummary,
  ImportDraftCard,
  RewardDrop,
  ReviewGrade,
  ReviewLog,
  SearchResult,
  StudyCard,
} from '@/src/db/types';
import { createId } from '@/src/utils/id';
import {
  deserializeSourceMeta,
  deserializeTags,
  deserializeWarnings,
  fingerprintCard,
  normalizeWhitespace,
  scoreCardQuality,
  serializeSourceMeta,
  serializeTags,
  serializeWarnings,
  slugify,
} from '@/src/utils/text';

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'en',
  dailyNewCardLimit: 12,
  notificationsEnabled: false,
  reminderHour: 19,
  reminderMinute: 30,
  reviewWindow: 'evening',
  onboardingComplete: false,
  reviewGradingHelpSeen: false,
  activeRecallModeEnabled: false,
  notificationId: null,
  gameModeEnabled: true,
  focusMode: false,
  soundEnabled: false,
  hapticsEnabled: true,
  confettiEnabled: true,
  rewardsEnabled: true,
  totalXp: 0,
  totalReviews: 0,
  reviewStreak: 0,
  bestStreak: 0,
  lastReviewDay: null,
  unlockedCosmetics: getDefaultUnlockedCosmetics(),
  equippedTheme: 'theme-classic',
  equippedSleeve: 'sleeve-plain',
  equippedAvatar: 'avatar-orbit',
  lastRewardDay: null,
  lastReward: null,
};

type CountRow = {
  count: number;
};

type DueDeckRow = {
  deckId: string;
  deckName: string;
  deckColor: string;
  count: number;
};

type SummaryRow = {
  id: string;
  name: string;
  description: string;
  color: string;
  created_at: string;
  updated_at: string;
  totalCards: number;
  dueNowCount: number;
  dueLaterTodayCount: number;
  newCount: number;
  lastReviewedAt: string | null;
};

type SearchRow = {
  cardId: string;
  deckId: string;
  deckName: string;
  type: SearchResult['type'];
  front: string;
  back: string;
  tags_json: string;
  quality_score: number;
};

type JoinedStudyRow = CardRecord & {
  deck_name: string;
  deck_color: string;
};

type SettingRow = {
  key: keyof AppSettings;
  value: string;
};

const BOOLEAN_SETTINGS = new Set<keyof AppSettings>([
  'notificationsEnabled',
  'onboardingComplete',
  'reviewGradingHelpSeen',
  'activeRecallModeEnabled',
  'gameModeEnabled',
  'focusMode',
  'soundEnabled',
  'hapticsEnabled',
  'confettiEnabled',
  'rewardsEnabled',
]);

const NUMBER_SETTINGS = new Set<keyof AppSettings>([
  'dailyNewCardLimit',
  'reminderHour',
  'reminderMinute',
  'totalXp',
  'totalReviews',
  'reviewStreak',
  'bestStreak',
]);

const JSON_SETTINGS = new Set<keyof AppSettings>(['unlockedCosmetics', 'lastReward']);

const NULLABLE_STRING_SETTINGS = new Set<keyof AppSettings>([
  'notificationId',
  'lastReviewDay',
  'lastRewardDay',
]);

function normalizedTemplateForType(
  type: Card['type'],
  template: string | null | undefined
): string | null {
  if (type === 'cloze') {
    return normalizeWhitespace(template ?? '') || null;
  }

  if (type === 'mcq') {
    const parsed = parseMcqTemplate(template);
    return parsed ? buildMcqTemplate(parsed) : null;
  }

  return null;
}

function fingerprintSeedForCard(
  type: Card['type'],
  front: string,
  template: string | null
): string {
  if ((type === 'cloze' || type === 'mcq') && template) {
    return template;
  }
  return front;
}

function mapCard(record: CardRecord): Card {
  return {
    id: record.id,
    deckId: record.deck_id,
    type: record.type,
    front: record.front,
    back: record.back,
    template: record.template,
    tags: deserializeTags(record.tags_json),
    sourceExcerpt: record.source_excerpt,
    sourceMeta: deserializeSourceMeta(record.source_meta_json),
    difficulty: record.difficulty,
    qualityScore: record.quality_score,
    warnings: deserializeWarnings(record.warnings_json),
    fingerprint: record.fingerprint,
    status: record.status,
    dueAt: record.due_at,
    intervalDays: record.interval_days,
    easeFactor: record.ease_factor,
    reps: record.reps,
    lapses: record.lapses,
    learningStep: record.learning_step,
    lastReviewedAt: record.last_reviewed_at,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
    isArchived: Boolean(record.is_archived),
  };
}

function mapDeckRow(row: SummaryRow): DeckSummary {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    color: row.color,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    totalCards: row.totalCards ?? 0,
    dueNowCount: row.dueNowCount ?? 0,
    dueLaterTodayCount: row.dueLaterTodayCount ?? 0,
    newCount: row.newCount ?? 0,
    lastReviewedAt: row.lastReviewedAt,
  };
}

function castStoredValue<T>(key: keyof AppSettings, rawValue: string): T {
  if (BOOLEAN_SETTINGS.has(key)) {
    return (rawValue === 'true') as T;
  }

  if (NUMBER_SETTINGS.has(key)) {
    return Number(rawValue) as T;
  }

  if (JSON_SETTINGS.has(key)) {
    if (rawValue === 'null') {
      return null as T;
    }

    try {
      return JSON.parse(rawValue) as T;
    } catch {
      return DEFAULT_SETTINGS[key] as T;
    }
  }

  if (NULLABLE_STRING_SETTINGS.has(key)) {
    return (rawValue === 'null' ? null : rawValue) as T;
  }

  return rawValue as T;
}

function serializeSettingValue(
  key: keyof AppSettings,
  value: AppSettings[keyof AppSettings]
): string {
  if (value === null) {
    return 'null';
  }

  if (JSON_SETTINGS.has(key)) {
    return JSON.stringify(value);
  }

  return String(value);
}

export async function ensureBaseData(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  const inbox = await db.getFirstAsync<Deck>('SELECT * FROM decks WHERE name = ?', 'Inbox');
  if (inbox) {
    return;
  }

  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO decks (id, name, description, color, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    createId('deck_'),
    'Inbox',
    '',
    '#cf5a44',
    now,
    now
  );
}

export async function getSettings(db: SQLiteDatabase): Promise<AppSettings> {
  const rows = await db.getAllAsync<SettingRow>('SELECT key, value FROM settings');
  const loaded: AppSettings = { ...DEFAULT_SETTINGS };

  for (const row of rows) {
    loaded[row.key] = castStoredValue(row.key, row.value);
  }

  loaded.unlockedCosmetics = normalizeUnlockedCosmetics(loaded.unlockedCosmetics);
  if (!loaded.unlockedCosmetics.includes(loaded.equippedTheme)) {
    loaded.equippedTheme = DEFAULT_SETTINGS.equippedTheme;
  }
  if (!loaded.unlockedCosmetics.includes(loaded.equippedSleeve)) {
    loaded.equippedSleeve = DEFAULT_SETTINGS.equippedSleeve;
  }
  if (!loaded.unlockedCosmetics.includes(loaded.equippedAvatar)) {
    loaded.equippedAvatar = DEFAULT_SETTINGS.equippedAvatar;
  }
  if (loaded.language !== 'fr' && loaded.language !== 'en') {
    loaded.language = DEFAULT_SETTINGS.language;
  }

  return loaded;
}

export async function updateSettings(
  db: SQLiteDatabase,
  patch: Partial<AppSettings>
): Promise<AppSettings> {
  const entries = Object.entries(patch) as [keyof AppSettings, AppSettings[keyof AppSettings]][];
  await db.withTransactionAsync(async () => {
    for (const [key, value] of entries) {
      await db.runAsync(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        key,
        serializeSettingValue(key, value)
      );
    }
  });

  return getSettings(db);
}

export async function getDecks(db: SQLiteDatabase): Promise<DeckSummary[]> {
  const now = new Date();
  const nowIso = now.toISOString();
  const endOfTodayIso = endOfDay(now).toISOString();
  const rows = await db.getAllAsync<SummaryRow>(
    `
      SELECT
        decks.id,
        decks.name,
        decks.description,
        decks.color,
        decks.created_at,
        decks.updated_at,
        COUNT(CASE WHEN cards.id IS NOT NULL AND cards.is_archived = 0 THEN 1 END) AS totalCards,
        COUNT(CASE
          WHEN cards.id IS NOT NULL
            AND cards.is_archived = 0
            AND cards.status IN ('learning', 'review', 'relearning')
            AND cards.due_at <= ?
          THEN 1
        END) AS dueNowCount,
        COUNT(CASE
          WHEN cards.id IS NOT NULL
            AND cards.is_archived = 0
            AND cards.status IN ('learning', 'review', 'relearning')
            AND cards.due_at > ?
            AND cards.due_at <= ?
          THEN 1
        END) AS dueLaterTodayCount,
        COUNT(CASE
          WHEN cards.id IS NOT NULL
            AND cards.is_archived = 0
            AND cards.status = 'new'
          THEN 1
        END) AS newCount,
        MAX(cards.last_reviewed_at) AS lastReviewedAt
      FROM decks
      LEFT JOIN cards ON cards.deck_id = decks.id
      GROUP BY decks.id
      ORDER BY dueNowCount DESC, totalCards DESC, decks.updated_at DESC, decks.name ASC
    `,
    nowIso,
    nowIso,
    endOfTodayIso
  );

  return rows.map(mapDeckRow);
}

export async function getDeckDetail(
  db: SQLiteDatabase,
  deckId: string,
  searchQuery = ''
): Promise<DeckDetail | null> {
  const [deck] = (await getDecks(db)).filter((entry) => entry.id === deckId);
  if (!deck) {
    return null;
  }

  const query = `%${normalizeWhitespace(searchQuery)}%`;
  const rows = await db.getAllAsync<CardRecord>(
    `
      SELECT *
      FROM cards
      WHERE deck_id = ?
        AND is_archived = 0
        AND (? = '%%' OR front LIKE ? OR back LIKE ? OR tags_json LIKE ?)
      ORDER BY
        CASE status
          WHEN 'learning' THEN 0
          WHEN 'relearning' THEN 1
          WHEN 'review' THEN 2
          ELSE 3
        END,
        due_at ASC,
        created_at DESC
    `,
    deckId,
    query,
    query,
    query,
    query
  );

  return {
    ...deck,
    cards: rows.map(mapCard),
  };
}

export async function getCard(db: SQLiteDatabase, cardId: string): Promise<Card | null> {
  const row = await db.getFirstAsync<CardRecord>('SELECT * FROM cards WHERE id = ?', cardId);
  return row ? mapCard(row) : null;
}

export async function getDashboardSummary(
  db: SQLiteDatabase,
  settings: AppSettings
): Promise<DashboardSummary> {
  const now = new Date();
  const nowIso = now.toISOString();
  const endOfTodayIso = endOfDay(now).toISOString();
  const weekStartIso = startOfDay(subDays(now, 6)).toISOString();
  const readyRow = await db.getFirstAsync<CountRow>(
    `
      SELECT COUNT(*) AS count
      FROM cards
      WHERE is_archived = 0
        AND status IN ('learning', 'review', 'relearning')
        AND due_at <= ?
    `,
    nowIso
  );
  const laterRow = await db.getFirstAsync<CountRow>(
    `
      SELECT COUNT(*) AS count
      FROM cards
      WHERE is_archived = 0
        AND status IN ('learning', 'review', 'relearning')
        AND due_at > ?
        AND due_at <= ?
    `,
    nowIso,
    endOfTodayIso
  );
  const newRow = await db.getFirstAsync<CountRow>(
    `SELECT COUNT(*) AS count FROM cards WHERE is_archived = 0 AND status = 'new'`
  );
  const weeklyRow = await db.getFirstAsync<CountRow>(
    `SELECT COUNT(*) AS count FROM review_logs WHERE graded_at >= ?`,
    weekStartIso
  );
  const retentionRows = await db.getFirstAsync<{ total: number; successes: number }>(
    `
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN grade = 'again' THEN 0 ELSE 1 END) AS successes
      FROM review_logs
      WHERE graded_at >= ?
    `,
    addDays(now, -30).toISOString()
  );
  const dueByDeck = await db.getAllAsync<DueDeckRow>(
    `
      SELECT
        decks.id AS deckId,
        decks.name AS deckName,
        decks.color AS deckColor,
        COUNT(cards.id) AS count
      FROM cards
      JOIN decks ON decks.id = cards.deck_id
      WHERE cards.is_archived = 0
        AND cards.status IN ('learning', 'review', 'relearning')
        AND cards.due_at <= ?
      GROUP BY decks.id
      ORDER BY count DESC, decks.name ASC
      LIMIT 4
    `,
    nowIso
  );
  const nextReview = await db.getFirstAsync<{ due_at: string }>(
    `
      SELECT due_at
      FROM cards
      WHERE is_archived = 0
        AND status IN ('learning', 'review', 'relearning')
        AND due_at > ?
      ORDER BY due_at ASC
      LIMIT 1
    `,
    nowIso
  );

  return {
    dueNowCount: readyRow?.count ?? 0,
    dueLaterTodayCount: laterRow?.count ?? 0,
    dueByDeck,
    newAvailableCount: Math.min(settings.dailyNewCardLimit, newRow?.count ?? 0),
    weeklyReviewCount: weeklyRow?.count ?? 0,
    retentionEstimate: retentionRows?.total
      ? Math.round(((retentionRows.successes ?? 0) / retentionRows.total) * 100)
      : 0,
    nextDueAt: nextReview?.due_at ?? null,
  };
}

export async function searchCards(
  db: SQLiteDatabase,
  searchQuery: string,
  limit = 24
): Promise<SearchResult[]> {
  const query = `%${normalizeWhitespace(searchQuery)}%`;
  if (query === '%%') {
    return [];
  }

  const rows = await db.getAllAsync<SearchRow>(
    `
      SELECT
        cards.id AS cardId,
        cards.deck_id AS deckId,
        decks.name AS deckName,
        cards.type AS type,
        cards.front AS front,
        cards.back AS back,
        cards.tags_json AS tags_json,
        cards.quality_score AS quality_score
      FROM cards
      JOIN decks ON decks.id = cards.deck_id
      WHERE cards.is_archived = 0
        AND (cards.front LIKE ? OR cards.back LIKE ? OR cards.tags_json LIKE ? OR decks.name LIKE ?)
      ORDER BY cards.updated_at DESC
      LIMIT ?
    `,
    query,
    query,
    query,
    query,
    limit
  );

  return rows.map((row) => ({
    cardId: row.cardId,
    deckId: row.deckId,
    deckName: row.deckName,
    type: row.type,
    front: row.front,
    back: row.back,
    tags: deserializeTags(row.tags_json),
    qualityScore: row.quality_score,
  }));
}

export async function ensureDeck(
  db: SQLiteDatabase,
  deckName: string,
  description = '',
  color = '#cf5a44'
): Promise<Deck> {
  const normalizedName = normalizeWhitespace(deckName) || 'Inbox';
  const existing = await db.getFirstAsync<{
    id: string;
    name: string;
    description: string;
    color: string;
    created_at: string;
    updated_at: string;
  }>('SELECT * FROM decks WHERE lower(name) = lower(?) LIMIT 1', normalizedName);

  if (existing) {
    return {
      id: existing.id,
      name: existing.name,
      description: existing.description,
      color: existing.color,
      createdAt: existing.created_at,
      updatedAt: existing.updated_at,
    };
  }

  const now = new Date().toISOString();
  const id = `${slugify(normalizedName) || 'deck'}-${createId('')}`;
  await db.runAsync(
    `INSERT INTO decks (id, name, description, color, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    id,
    normalizedName,
    description,
    color,
    now,
    now
  );

  return {
    id,
    name: normalizedName,
    description,
    color,
    createdAt: now,
    updatedAt: now,
  };
}

export async function annotateDraftDuplicates(
  db: SQLiteDatabase,
  cards: ImportDraftCard[]
): Promise<ImportDraftCard[]> {
  if (cards.length === 0) {
    return cards;
  }

  const fingerprints = cards.map((card) =>
    fingerprintCard(
      fingerprintSeedForCard(
        card.type,
        card.front,
        normalizedTemplateForType(card.type, card.template)
      ),
      card.back,
      card.type
    )
  );
  const placeholders = fingerprints.map(() => '?').join(', ');
  const rows = await db.getAllAsync<{ id: string; fingerprint: string }>(
    `
      SELECT id, fingerprint
      FROM cards
      WHERE is_archived = 0
        AND fingerprint IN (${placeholders})
    `,
    ...fingerprints
  );
  const matches = new Map(rows.map((row) => [row.fingerprint, row.id]));

  return cards.map((card) => ({
    ...card,
    duplicateCardId:
      matches.get(
        fingerprintCard(
          fingerprintSeedForCard(
            card.type,
            card.front,
            normalizedTemplateForType(card.type, card.template)
          ),
          card.back,
          card.type
        )
      ) ?? null,
  }));
}

export async function exportDeckToRelay(
  db: SQLiteDatabase,
  deckId: string
): Promise<{ deckName: string; content: string } | null> {
  const detail = await getDeckDetail(db, deckId);
  if (!detail) {
    return null;
  }

  const sharedTags = Array.from(new Set(detail.cards.flatMap((card) => card.tags))).slice(0, 12);
  return {
    deckName: detail.name,
    content: serializeDeckToRelay({
      deckName: detail.name,
      cards: detail.cards,
      tags: sharedTags,
    }),
  };
}

export async function saveImportedCards(
  db: SQLiteDatabase,
  input: {
    deckName: string;
    deckDescription?: string;
    deckColor?: string;
    sharedTags: string[];
    cards: ImportDraftCard[];
  }
): Promise<{ inserted: number; duplicates: number; deckId: string }> {
  const deck = await ensureDeck(db, input.deckName, input.deckDescription, input.deckColor);
  const timestamp = new Date().toISOString();
  let inserted = 0;
  let duplicates = 0;

  await db.withTransactionAsync(async () => {
    for (const draft of input.cards) {
      const front = normalizeWhitespace(draft.front);
      const back = normalizeWhitespace(draft.back);
      const template = normalizedTemplateForType(draft.type, draft.template);
      const tags = Array.from(new Set([...input.sharedTags, ...draft.tags]));
      const quality = scoreCardQuality(front, back, draft.type);
      const result = await db.runAsync(
        `
          INSERT OR IGNORE INTO cards (
            id,
            deck_id,
            type,
            front,
            back,
            template,
            tags_json,
            source_excerpt,
            source_meta_json,
            difficulty,
            quality_score,
            warnings_json,
            fingerprint,
            status,
            due_at,
            interval_days,
            ease_factor,
            reps,
            lapses,
            learning_step,
            created_at,
            updated_at,
            is_archived
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        createId('card_'),
        deck.id,
        draft.type,
        front,
        back,
        template,
        serializeTags(tags),
        draft.sourceExcerpt,
        serializeSourceMeta(draft.sourceMeta),
        draft.difficulty ?? 3,
        quality.score,
        serializeWarnings(Array.from(new Set([...draft.warnings, ...quality.warnings]))),
        fingerprintCard(fingerprintSeedForCard(draft.type, front, template), back, draft.type),
        'new',
        timestamp,
        0,
        defaultSchedulerConfig.startingEase,
        0,
        0,
        0,
        timestamp,
        timestamp,
        0
      );

      if (result.changes > 0) {
        inserted += 1;
      } else {
        duplicates += 1;
      }
    }
  });

  await db.runAsync(`UPDATE decks SET updated_at = ? WHERE id = ?`, timestamp, deck.id);
  return { inserted, duplicates, deckId: deck.id };
}

export async function updateCardContent(
  db: SQLiteDatabase,
  cardId: string,
  patch: Partial<Pick<Card, 'front' | 'back' | 'type' | 'tags' | 'template'>>
): Promise<Card | null> {
  const existing = await getCard(db, cardId);
  if (!existing) {
    return null;
  }

  const front = normalizeWhitespace(patch.front ?? existing.front);
  const back = normalizeWhitespace(patch.back ?? existing.back);
  const type = patch.type ?? existing.type;
  const tags = patch.tags ?? existing.tags;
  const template = normalizedTemplateForType(type, patch.template ?? existing.template ?? null);
  const quality = scoreCardQuality(front, back, type);
  const updatedAt = new Date().toISOString();

  await db.runAsync(
    `
      UPDATE cards
      SET
        front = ?,
        back = ?,
        type = ?,
        template = ?,
        tags_json = ?,
        quality_score = ?,
        warnings_json = ?,
        fingerprint = ?,
        updated_at = ?
      WHERE id = ?
    `,
    front,
    back,
    type,
    template,
    serializeTags(tags),
    quality.score,
    serializeWarnings(quality.warnings),
    fingerprintCard(fingerprintSeedForCard(type, front, template), back, type),
    updatedAt,
    cardId
  );

  return getCard(db, cardId);
}

export async function deleteCard(db: SQLiteDatabase, cardId: string): Promise<void> {
  await db.runAsync(`DELETE FROM cards WHERE id = ?`, cardId);
}

export async function deleteDeck(db: SQLiteDatabase, deckId: string): Promise<void> {
  await db.runAsync(`DELETE FROM decks WHERE id = ?`, deckId);
}

export async function resetDeckScheduling(db: SQLiteDatabase, deckId: string): Promise<void> {
  const now = new Date().toISOString();
  await db.runAsync(
    `
      UPDATE cards
      SET
        status = 'new',
        due_at = ?,
        interval_days = 0,
        ease_factor = ?,
        reps = 0,
        lapses = 0,
        learning_step = 0,
        last_reviewed_at = NULL,
        updated_at = ?
      WHERE deck_id = ?
    `,
    now,
    defaultSchedulerConfig.startingEase,
    now,
    deckId
  );
}

export async function buildStudySession(
  db: SQLiteDatabase,
  settings: AppSettings,
  deckId?: string
): Promise<StudyCard[]> {
  const nowIso = new Date().toISOString();
  const deckClause = deckId ? 'AND cards.deck_id = ?' : '';
  const params = deckId ? [nowIso, deckId] : [nowIso];
  const reviewRows = await db.getAllAsync<JoinedStudyRow>(
    `
      SELECT cards.*, decks.name AS deck_name, decks.color AS deck_color
      FROM cards
      JOIN decks ON decks.id = cards.deck_id
      WHERE cards.is_archived = 0
        AND cards.status IN ('learning', 'review', 'relearning')
        AND cards.due_at <= ?
        ${deckClause}
      ORDER BY cards.due_at ASC, cards.updated_at ASC
      LIMIT 200
    `,
    ...params
  );

  const newParams = deckId ? [deckId, settings.dailyNewCardLimit] : [settings.dailyNewCardLimit];
  const newRows = await db.getAllAsync<JoinedStudyRow>(
    `
      SELECT cards.*, decks.name AS deck_name, decks.color AS deck_color
      FROM cards
      JOIN decks ON decks.id = cards.deck_id
      WHERE cards.is_archived = 0
        AND cards.status = 'new'
        ${deckId ? 'AND cards.deck_id = ?' : ''}
      ORDER BY cards.created_at ASC
      LIMIT ?
    `,
    ...newParams
  );

  return [...reviewRows, ...newRows].map((row) => ({
    ...mapCard(row),
    deckName: row.deck_name,
    deckColor: row.deck_color,
  }));
}

export async function gradeCard(
  db: SQLiteDatabase,
  cardId: string,
  grade: ReviewGrade,
  options: { queueCompleted?: boolean; reviewedAt?: Date } = {}
): Promise<{
  card: Card;
  requeueAfter: number | null;
  progress: ReturnType<typeof applyReviewProgress>['progress'];
  reward: RewardDrop | null;
}> {
  const card = await getCard(db, cardId);
  if (!card) {
    throw new Error('Card not found');
  }
  const settings = await getSettings(db);

  const reviewedAt = options.reviewedAt ?? new Date();
  const next = applyGrade(
    {
      status: card.status,
      dueAt: card.dueAt,
      intervalDays: card.intervalDays,
      easeFactor: card.easeFactor,
      lapses: card.lapses,
      learningStep: card.learningStep,
    },
    grade,
    reviewedAt
  );
  const reviewedAtIso = reviewedAt.toISOString();
  const progression = applyReviewProgress(settings, {
    reviewedAt,
    grade,
    previousStatus: card.status,
    queueCompleted: Boolean(options.queueCompleted),
  });
  const settingEntries = Object.entries(progression.patch) as [
    keyof AppSettings,
    AppSettings[keyof AppSettings],
  ][];

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `
        UPDATE cards
        SET
          status = ?,
          due_at = ?,
          interval_days = ?,
          ease_factor = ?,
          reps = ?,
          lapses = ?,
          learning_step = ?,
          last_reviewed_at = ?,
          updated_at = ?
        WHERE id = ?
      `,
      next.status,
      next.dueAt,
      next.intervalDays,
      next.easeFactor,
      card.reps + 1,
      next.lapses,
      next.learningStep,
      reviewedAtIso,
      reviewedAtIso,
      card.id
    );

    await db.runAsync(
      `
        INSERT INTO review_logs (
          id,
          card_id,
          grade,
          graded_at,
          previous_status,
          next_status,
          previous_interval_days,
          next_interval_days
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      createId('log_'),
      card.id,
      grade,
      reviewedAtIso,
      card.status,
      next.status,
      card.intervalDays,
      next.intervalDays
    );

    for (const [key, value] of settingEntries) {
      await db.runAsync(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        key,
        serializeSettingValue(key, value)
      );
    }
  });

  const updated = await getCard(db, card.id);
  if (!updated) {
    throw new Error('Unable to reload card after review');
  }

  return {
    card: updated,
    requeueAfter: shouldRequeueInSession(next, reviewedAt) ? next.sessionRequeueAfter : null,
    progress: progression.progress,
    reward: progression.reward,
  };
}

export async function getUpcomingReminderCandidates(
  db: SQLiteDatabase,
  limit = 120
): Promise<Date[]> {
  const rows = await db.getAllAsync<{ due_at: string }>(
    `
      SELECT due_at
      FROM cards
      WHERE is_archived = 0
        AND status IN ('learning', 'review', 'relearning')
      ORDER BY due_at ASC
      LIMIT ?
    `,
    limit
  );

  const uniqueDates: Date[] = [];
  const seenKeys = new Set<string>();
  for (const row of rows) {
    const dueDate = new Date(row.due_at);
    if (isAfter(dueDate, endOfDay(addDays(new Date(), 45)))) {
      continue;
    }

    const key = format(dueDate, 'yyyy-MM-dd');
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      uniqueDates.push(startOfDay(dueDate));
    }
  }

  return uniqueDates;
}

export async function countDueOnDate(db: SQLiteDatabase, day: Date): Promise<number> {
  const startIso = startOfDay(day).toISOString();
  const endIso = endOfDay(day).toISOString();
  const row = await db.getFirstAsync<CountRow>(
    `
      SELECT COUNT(*) AS count
      FROM cards
      WHERE is_archived = 0
        AND status IN ('learning', 'review', 'relearning')
        AND due_at >= ?
        AND due_at <= ?
    `,
    startIso,
    endIso
  );
  return row?.count ?? 0;
}

export function toReviewLog(_row: ReviewLog): ReviewLog {
  return _row;
}
