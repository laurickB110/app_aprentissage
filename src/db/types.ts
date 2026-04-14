export type CardType = 'qa' | 'cloze' | 'misconception' | 'drill' | 'mcq';
export type CardStatus = 'new' | 'learning' | 'review' | 'relearning';
export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy';
export type ReviewWindow = 'morning' | 'afternoon' | 'evening';
export type CardSourceFormat = 'raw' | 'relay' | 'fallback';
export type AppLanguage = 'en' | 'fr';
export type CosmeticCategory = 'theme' | 'sleeve' | 'avatar';
export type CosmeticId =
  | 'theme-classic'
  | 'theme-ember'
  | 'theme-mint'
  | 'theme-midnight'
  | 'sleeve-plain'
  | 'sleeve-grid'
  | 'sleeve-stars'
  | 'avatar-orbit'
  | 'avatar-comet'
  | 'avatar-grove';
export type BadgeId = 'badge-starter' | 'badge-steady' | 'badge-marathon';

export type CardSourceMeta = {
  format: CardSourceFormat;
  version?: string | null;
  language?: string | null;
  sourceType?: string | null;
  sourceNote?: string | null;
  sourceTitle?: string | null;
  importedAt?: string | null;
};

export type RewardDrop = {
  id: string;
  cosmeticId: CosmeticId;
  category: CosmeticCategory;
  label: string;
  rarity: 'common' | 'rare';
  unlockedAt: string;
};

export type Deck = {
  id: string;
  name: string;
  description: string;
  color: string;
  createdAt: string;
  updatedAt: string;
};

export type Card = {
  id: string;
  deckId: string;
  type: CardType;
  front: string;
  back: string;
  template: string | null;
  tags: string[];
  sourceExcerpt: string;
  sourceMeta: CardSourceMeta | null;
  difficulty: number | null;
  qualityScore: number;
  warnings: string[];
  fingerprint: string;
  status: CardStatus;
  dueAt: string;
  intervalDays: number;
  easeFactor: number;
  reps: number;
  lapses: number;
  learningStep: number;
  lastReviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  isArchived: boolean;
};

export type CardRecord = {
  id: string;
  deck_id: string;
  type: CardType;
  front: string;
  back: string;
  template: string | null;
  tags_json: string;
  source_excerpt: string;
  source_meta_json: string;
  difficulty: number | null;
  quality_score: number;
  warnings_json: string;
  fingerprint: string;
  status: CardStatus;
  due_at: string;
  interval_days: number;
  ease_factor: number;
  reps: number;
  lapses: number;
  learning_step: number;
  last_reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  is_archived: number;
};

export type ReviewLog = {
  id: string;
  cardId: string;
  grade: ReviewGrade;
  gradedAt: string;
  previousStatus: CardStatus;
  nextStatus: CardStatus;
  previousIntervalDays: number;
  nextIntervalDays: number;
};

export type AppSettings = {
  language: AppLanguage;
  dailyNewCardLimit: number;
  notificationsEnabled: boolean;
  reminderHour: number;
  reminderMinute: number;
  reviewWindow: ReviewWindow;
  onboardingComplete: boolean;
  reviewGradingHelpSeen: boolean;
  activeRecallModeEnabled: boolean;
  notificationId: string | null;
  gameModeEnabled: boolean;
  focusMode: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  confettiEnabled: boolean;
  rewardsEnabled: boolean;
  totalXp: number;
  totalReviews: number;
  reviewStreak: number;
  bestStreak: number;
  lastReviewDay: string | null;
  unlockedCosmetics: CosmeticId[];
  equippedTheme: CosmeticId;
  equippedSleeve: CosmeticId;
  equippedAvatar: CosmeticId;
  lastRewardDay: string | null;
  lastReward: RewardDrop | null;
};

export type DashboardSummary = {
  dueNowCount: number;
  dueLaterTodayCount: number;
  dueByDeck: { deckId: string; deckName: string; deckColor: string; count: number }[];
  newAvailableCount: number;
  weeklyReviewCount: number;
  retentionEstimate: number;
  nextDueAt: string | null;
};

export type DeckSummary = Deck & {
  totalCards: number;
  dueNowCount: number;
  dueLaterTodayCount: number;
  newCount: number;
  lastReviewedAt: string | null;
};

export type DeckDetail = DeckSummary & {
  cards: Card[];
};

export type SearchResult = {
  cardId: string;
  deckId: string;
  deckName: string;
  type: CardType;
  front: string;
  back: string;
  tags: string[];
  qualityScore: number;
};

export type StudyCard = Card & {
  deckName: string;
  deckColor: string;
};

export type ImportDraftCard = {
  id: string;
  type: CardType;
  front: string;
  back: string;
  template: string | null;
  tags: string[];
  sourceExcerpt: string;
  sourceMeta: CardSourceMeta | null;
  difficulty: number | null;
  qualityScore: number;
  warnings: string[];
  duplicateCardId: string | null;
};

export type ImportDraftResult = {
  cards: ImportDraftCard[];
  sourceUnits: number;
  trimmed: boolean;
  detectedFormat: CardSourceFormat | 'notes';
  deckName?: string;
  sharedTags?: string[];
  language?: string;
  source?: {
    type?: string | null;
    note?: string | null;
    title?: string | null;
  } | null;
};

export type GameProgress = {
  xpGained: number;
  totalXp: number;
  level: number;
  xpInLevel: number;
  xpForNextLevel: number;
  reviewStreak: number;
  bestStreak: number;
  totalReviews: number;
};
