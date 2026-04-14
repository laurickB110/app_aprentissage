import { differenceInCalendarDays, format, parseISO } from 'date-fns';

import type {
  AppSettings,
  CardStatus,
  CosmeticId,
  GameProgress,
  ReviewGrade,
  RewardDrop,
} from '@/src/db/types';
import { createId } from '@/src/utils/id';

import { getRewardCandidates, normalizeUnlockedCosmetics } from './cosmetics';

export function getXpForGrade(grade: ReviewGrade, previousStatus: CardStatus): number {
  const base = grade === 'again' ? 10 : grade === 'hard' ? 14 : grade === 'good' ? 18 : 16;
  const statusBonus = previousStatus === 'review' ? 4 : previousStatus === 'relearning' ? 2 : 0;
  return base + statusBonus;
}

function xpNeededForLevel(level: number): number {
  return 60 + (level - 1) * 25;
}

export function getLevelProgress(
  totalXp: number
): Pick<GameProgress, 'level' | 'xpInLevel' | 'xpForNextLevel'> {
  let level = 1;
  let remaining = Math.max(0, totalXp);
  let threshold = xpNeededForLevel(level);

  while (remaining >= threshold) {
    remaining -= threshold;
    level += 1;
    threshold = xpNeededForLevel(level);
  }

  return {
    level,
    xpInLevel: remaining,
    xpForNextLevel: threshold,
  };
}

function getDayKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

function nextStreak(
  previousDayKey: string | null,
  currentStreak: number,
  reviewedAt: Date
): { reviewStreak: number; lastReviewDay: string } {
  const currentDayKey = getDayKey(reviewedAt);
  if (!previousDayKey) {
    return { reviewStreak: 1, lastReviewDay: currentDayKey };
  }

  if (previousDayKey === currentDayKey) {
    return { reviewStreak: currentStreak, lastReviewDay: previousDayKey };
  }

  const difference = differenceInCalendarDays(reviewedAt, parseISO(`${previousDayKey}T00:00:00`));
  if (difference === 1) {
    return { reviewStreak: currentStreak + 1, lastReviewDay: currentDayKey };
  }

  if (difference <= 0) {
    return { reviewStreak: currentStreak, lastReviewDay: previousDayKey };
  }

  return { reviewStreak: 1, lastReviewDay: currentDayKey };
}

function chooseReward(unlockedCosmetics: CosmeticId[]): RewardDrop | null {
  const candidates = getRewardCandidates(unlockedCosmetics);
  if (!candidates.length) {
    return null;
  }

  const rareCandidates = candidates.filter((entry) => entry.rarity === 'rare');
  const commonCandidates = candidates.filter((entry) => entry.rarity === 'common');
  const pool =
    rareCandidates.length > 0 && Math.random() < 0.22
      ? rareCandidates
      : commonCandidates.length > 0
        ? commonCandidates
        : candidates;
  const chosen = pool[Math.floor(Math.random() * pool.length)];

  return {
    id: createId('reward_'),
    cosmeticId: chosen.id,
    category: chosen.category,
    label: chosen.id,
    rarity: chosen.rarity === 'rare' ? 'rare' : 'common',
    unlockedAt: new Date().toISOString(),
  };
}

export function buildGameProgress(
  settings: Pick<AppSettings, 'totalXp' | 'reviewStreak' | 'bestStreak' | 'totalReviews'>,
  xpGained = 0
): GameProgress {
  const totalXp = settings.totalXp;
  const level = getLevelProgress(totalXp);

  return {
    xpGained,
    totalXp,
    level: level.level,
    xpInLevel: level.xpInLevel,
    xpForNextLevel: level.xpForNextLevel,
    reviewStreak: settings.reviewStreak,
    bestStreak: settings.bestStreak,
    totalReviews: settings.totalReviews,
  };
}

export function applyReviewProgress(
  settings: AppSettings,
  input: {
    reviewedAt: Date;
    grade: ReviewGrade;
    previousStatus: CardStatus;
    queueCompleted: boolean;
  }
): {
  patch: Partial<AppSettings>;
  progress: GameProgress;
  reward: RewardDrop | null;
} {
  const xpGained = getXpForGrade(input.grade, input.previousStatus);
  const totalXp = settings.totalXp + xpGained;
  const totalReviews = settings.totalReviews + 1;
  const streakState = nextStreak(settings.lastReviewDay, settings.reviewStreak, input.reviewedAt);
  const bestStreak = Math.max(settings.bestStreak, streakState.reviewStreak);
  const unlockedCosmetics = normalizeUnlockedCosmetics(settings.unlockedCosmetics);
  const rewardDay = getDayKey(input.reviewedAt);
  const reward =
    settings.rewardsEnabled && input.queueCompleted && settings.lastRewardDay !== rewardDay
      ? chooseReward(unlockedCosmetics)
      : null;
  const nextUnlocked = reward
    ? normalizeUnlockedCosmetics([...unlockedCosmetics, reward.cosmeticId])
    : unlockedCosmetics;
  const patch: Partial<AppSettings> = {
    totalXp,
    totalReviews,
    reviewStreak: streakState.reviewStreak,
    bestStreak,
    lastReviewDay: streakState.lastReviewDay,
    unlockedCosmetics: nextUnlocked,
  };

  if (reward) {
    patch.lastRewardDay = rewardDay;
    patch.lastReward = {
      ...reward,
      label: reward.cosmeticId,
    };
  }

  return {
    patch,
    progress: buildGameProgress(
      {
        totalXp,
        totalReviews,
        reviewStreak: streakState.reviewStreak,
        bestStreak,
      },
      xpGained
    ),
    reward: reward
      ? {
          ...reward,
          label: reward.cosmeticId,
        }
      : null,
  };
}
