import { describe, expect, it } from 'vitest';

import { applyGrade, defaultSchedulerConfig } from '@/src/features/scheduler/scheduler';

describe('scheduler', () => {
  const reviewedAt = new Date('2026-03-04T10:00:00.000Z');

  it('keeps new cards in learning before graduation', () => {
    const result = applyGrade(
      {
        status: 'new',
        dueAt: reviewedAt.toISOString(),
        intervalDays: 0,
        easeFactor: defaultSchedulerConfig.startingEase,
        lapses: 0,
        learningStep: 0,
      },
      'good',
      reviewedAt
    );

    expect(result.status).toBe('learning');
    expect(result.learningStep).toBe(1);
    expect(result.sessionRequeueAfter).toBe(4);
  });

  it('graduates a learning card to review on good', () => {
    const result = applyGrade(
      {
        status: 'learning',
        dueAt: reviewedAt.toISOString(),
        intervalDays: 0,
        easeFactor: 2.5,
        lapses: 0,
        learningStep: 1,
      },
      'good',
      reviewedAt
    );

    expect(result.status).toBe('review');
    expect(result.intervalDays).toBe(1);
    expect(result.sessionRequeueAfter).toBeNull();
  });

  it('reduces ease and moves review cards into relearning on again', () => {
    const result = applyGrade(
      {
        status: 'review',
        dueAt: reviewedAt.toISOString(),
        intervalDays: 12,
        easeFactor: 2.5,
        lapses: 1,
        learningStep: 0,
      },
      'again',
      reviewedAt
    );

    expect(result.status).toBe('relearning');
    expect(result.intervalDays).toBe(6);
    expect(result.easeFactor).toBe(2.3);
    expect(result.lapses).toBe(2);
  });

  it('grows review intervals more on easy than on good', () => {
    const card = {
      status: 'review' as const,
      dueAt: reviewedAt.toISOString(),
      intervalDays: 8,
      easeFactor: 2.5,
      lapses: 0,
      learningStep: 0,
    };

    const good = applyGrade(card, 'good', reviewedAt);
    const easy = applyGrade(card, 'easy', reviewedAt);

    expect(easy.intervalDays).toBeGreaterThan(good.intervalDays);
    expect(easy.easeFactor).toBeGreaterThan(good.easeFactor);
  });
});
