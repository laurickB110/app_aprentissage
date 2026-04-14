import { addDays, addMinutes, differenceInMinutes } from 'date-fns';

import type { CardStatus, ReviewGrade } from '@/src/db/types';

export type SchedulingCard = {
  status: CardStatus;
  dueAt: string;
  intervalDays: number;
  easeFactor: number;
  lapses: number;
  learningStep: number;
};

export type SchedulerConfig = {
  learningStepsMinutes: number[];
  relearningStepsMinutes: number[];
  graduatingIntervalDays: number;
  easyIntervalDays: number;
  startingEase: number;
  minimumEase: number;
  hardFactor: number;
  easyBonus: number;
  lapseIntervalMultiplier: number;
  minimumReviewIntervalDays: number;
  sessionRequeueGap: {
    again: number;
    hard: number;
    good: number;
  };
};

export type SchedulingResult = {
  status: CardStatus;
  dueAt: string;
  intervalDays: number;
  easeFactor: number;
  lapses: number;
  learningStep: number;
  sessionRequeueAfter: number | null;
};

export const defaultSchedulerConfig: SchedulerConfig = {
  learningStepsMinutes: [1, 10],
  relearningStepsMinutes: [10],
  graduatingIntervalDays: 1,
  easyIntervalDays: 4,
  startingEase: 2.5,
  minimumEase: 1.3,
  hardFactor: 1.2,
  easyBonus: 1.3,
  lapseIntervalMultiplier: 0.5,
  minimumReviewIntervalDays: 1,
  sessionRequeueGap: {
    again: 2,
    hard: 3,
    good: 4,
  },
};

function clampEase(easeFactor: number, config: SchedulerConfig): number {
  return Math.max(config.minimumEase, Number(easeFactor.toFixed(2)));
}

function roundInterval(days: number): number {
  return Math.max(1, Number(days.toFixed(days < 10 ? 1 : 0)));
}

function graduateReviewCard(
  intervalDays: number,
  dueDate: Date,
  easeFactor: number,
  lapses: number
): SchedulingResult {
  return {
    status: 'review',
    dueAt: dueDate.toISOString(),
    intervalDays,
    easeFactor,
    lapses,
    learningStep: 0,
    sessionRequeueAfter: null,
  };
}

export function applyGrade(
  card: SchedulingCard,
  grade: ReviewGrade,
  reviewedAt = new Date(),
  config: SchedulerConfig = defaultSchedulerConfig
): SchedulingResult {
  const currentEase = card.easeFactor || config.startingEase;
  const learningSteps =
    card.status === 'relearning' ? config.relearningStepsMinutes : config.learningStepsMinutes;
  const currentStep =
    card.status === 'new' ? 0 : Math.max(0, Math.min(card.learningStep, learningSteps.length - 1));

  if (card.status === 'new' || card.status === 'learning' || card.status === 'relearning') {
    if (grade === 'again') {
      const stepMinutes = learningSteps[0] ?? 1;
      return {
        status: card.status === 'new' ? 'learning' : card.status,
        dueAt: addMinutes(reviewedAt, stepMinutes).toISOString(),
        intervalDays: card.status === 'relearning' ? card.intervalDays : 0,
        easeFactor: currentEase,
        lapses: card.lapses,
        learningStep: 0,
        sessionRequeueAfter: config.sessionRequeueGap.again,
      };
    }

    if (grade === 'hard') {
      const nextStep = Math.min(currentStep + 1, learningSteps.length - 1);
      const hardMinutes = (learningSteps[nextStep] ?? learningSteps[currentStep] ?? 10) + 5;
      return {
        status: card.status === 'new' ? 'learning' : card.status,
        dueAt: addMinutes(reviewedAt, hardMinutes).toISOString(),
        intervalDays: card.intervalDays,
        easeFactor: currentEase,
        lapses: card.lapses,
        learningStep: currentStep,
        sessionRequeueAfter: config.sessionRequeueGap.hard,
      };
    }

    if (grade === 'good') {
      if (currentStep < learningSteps.length - 1) {
        return {
          status: card.status === 'new' ? 'learning' : card.status,
          dueAt: addMinutes(reviewedAt, learningSteps[currentStep + 1]).toISOString(),
          intervalDays: card.intervalDays,
          easeFactor: currentEase,
          lapses: card.lapses,
          learningStep: currentStep + 1,
          sessionRequeueAfter: config.sessionRequeueGap.good,
        };
      }

      const intervalDays =
        card.status === 'relearning'
          ? roundInterval(Math.max(card.intervalDays, config.graduatingIntervalDays))
          : config.graduatingIntervalDays;
      return graduateReviewCard(
        intervalDays,
        addDays(reviewedAt, intervalDays),
        currentEase,
        card.lapses
      );
    }

    const easyInterval =
      card.status === 'relearning'
        ? roundInterval(Math.max(card.intervalDays * config.easyBonus, config.easyIntervalDays))
        : config.easyIntervalDays;
    return graduateReviewCard(
      easyInterval,
      addDays(reviewedAt, easyInterval),
      clampEase(currentEase + 0.15, config),
      card.lapses
    );
  }

  if (grade === 'again') {
    const intervalDays = roundInterval(
      Math.max(config.minimumReviewIntervalDays, card.intervalDays * config.lapseIntervalMultiplier)
    );
    return {
      status: 'relearning',
      dueAt: addMinutes(reviewedAt, config.relearningStepsMinutes[0] ?? 10).toISOString(),
      intervalDays,
      easeFactor: clampEase(currentEase - 0.2, config),
      lapses: card.lapses + 1,
      learningStep: 0,
      sessionRequeueAfter: config.sessionRequeueGap.again,
    };
  }

  if (grade === 'hard') {
    const easeFactor = clampEase(currentEase - 0.15, config);
    const intervalDays = roundInterval(
      Math.max(card.intervalDays + 1, card.intervalDays * config.hardFactor)
    );
    return {
      status: 'review',
      dueAt: addDays(reviewedAt, intervalDays).toISOString(),
      intervalDays,
      easeFactor,
      lapses: card.lapses,
      learningStep: 0,
      sessionRequeueAfter: null,
    };
  }

  if (grade === 'good') {
    const intervalDays = roundInterval(
      Math.max(card.intervalDays + 1, card.intervalDays * currentEase)
    );
    return {
      status: 'review',
      dueAt: addDays(reviewedAt, intervalDays).toISOString(),
      intervalDays,
      easeFactor: currentEase,
      lapses: card.lapses,
      learningStep: 0,
      sessionRequeueAfter: null,
    };
  }

  const easyEase = clampEase(currentEase + 0.15, config);
  const easyInterval = roundInterval(
    Math.max(card.intervalDays + 2, card.intervalDays * currentEase * config.easyBonus)
  );
  return {
    status: 'review',
    dueAt: addDays(reviewedAt, easyInterval).toISOString(),
    intervalDays: easyInterval,
    easeFactor: easyEase,
    lapses: card.lapses,
    learningStep: 0,
    sessionRequeueAfter: null,
  };
}

export function shouldRequeueInSession(result: SchedulingResult, reviewedAt = new Date()): boolean {
  if (!result.sessionRequeueAfter) {
    return false;
  }

  const dueInMinutes = differenceInMinutes(new Date(result.dueAt), reviewedAt);
  return dueInMinutes <= 20;
}
