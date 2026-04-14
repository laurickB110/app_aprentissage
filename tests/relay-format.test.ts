import { describe, expect, it } from 'vitest';

import type { Card } from '@/src/db/types';
import {
  RELAY_SRS_V1_END,
  RELAY_SRS_V1_START,
  detectUniversalFormat,
  parseFallbackDeck,
  parseRelayBlock,
  serializeDeckToRelay,
} from '@/src/features/relay/format';

describe('RELAY parser', () => {
  it('parses a RELAY block with supported card types', () => {
    const raw = `${RELAY_SRS_V1_START}
{
  "version": "1.1",
  "deck": "Bio",
  "language": "fr",
  "source": {"type": "chat", "note": "Claude export"},
  "tags": ["bio"],
  "cards": [
    {"type": "qa", "front": "What is ATP?", "back": "The cell's main energy currency.", "difficulty": 2, "tags": ["metabolism"]},
    {"type": "cloze", "cloze": "La mitochondrie produit {{c1::ATP}}.", "back": "ATP"},
    {"type": "misconception", "front": "Common mistake: confusing diffusion with osmosis.", "back": "Osmosis is diffusion of water across a semipermeable membrane."},
    {"type": "drill", "front": "Solve for x: 2x + 4 = 12", "back": "Subtract 4, then divide by 2. x = 4."},
    {"type": "mcq", "question": "Quel symptôme indique souvent un overfitting ?", "options": ["training accuracy faible", "validation loss augmente", "dataset trop grand", "modèle trop simple"], "correct": 1, "explanation": "Validation se dégrade."}
  ]
}
${RELAY_SRS_V1_END}`;

    const result = parseRelayBlock(raw);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.result.deckName).toBe('Bio');
    expect(result.result.detectedFormat).toBe('relay');
    expect(result.result.cards).toHaveLength(5);
    expect(result.result.cards[1].type).toBe('cloze');
    expect(result.result.cards[1].template).toContain('{{c1::ATP}}');
    expect(result.result.cards[1].front).toContain('_____');
    expect(result.result.cards[2].type).toBe('misconception');
    expect(result.result.cards[3].type).toBe('drill');
    expect(result.result.cards[4].type).toBe('mcq');
  });

  it('rejects unsupported RELAY versions', () => {
    const raw = `${RELAY_SRS_V1_START}
{"version":"9.9","deck":"Oops","cards":[]}
${RELAY_SRS_V1_END}`;

    const result = parseRelayBlock(raw);

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }

    expect(result.errorKey).toBe('importErrors.relayUnsupportedVersion');
  });

  it('parses fallback lines with metadata', () => {
    const raw = `
DECK | Docker
LANG | fr
TAGS | devops, containers
QA | What does docker build create? | An image.
CLOZE | Docker {{c1::images}} are instantiated as containers. | images
MIS | Common mistake: treating containers like full VMs. | Containers share the host kernel.
DRILL | Write the command to list running containers. | docker ps
MCQ | Which command lists running containers? | docker ps | docker images | docker build . | docker init | correct=1 | explanation=Use docker ps to list running containers.
    `;

    const result = parseFallbackDeck(raw, 'fr');

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.result.deckName).toBe('Docker');
    expect(result.result.sharedTags).toEqual(['devops', 'containers']);
    expect(result.result.cards).toHaveLength(5);
    expect(result.result.cards[1].front).toContain('_____');
    expect(result.result.cards[2].type).toBe('misconception');
    expect(result.result.cards[4].type).toBe('mcq');
  });

  it('defaults missing relay card type to qa', () => {
    const raw = `${RELAY_SRS_V1_START}
{
  "version": "1.1",
  "deck": "Fallback type",
  "cards": [
    {"front": "What is overfitting?", "back": "Good train score, worse validation score."}
  ]
}
${RELAY_SRS_V1_END}`;

    const result = parseRelayBlock(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.result.cards[0].type).toBe('qa');
  });

  it('detects formats correctly', () => {
    expect(detectUniversalFormat(`${RELAY_SRS_V1_START}\n{}\n${RELAY_SRS_V1_END}`)).toBe('relay');
    expect(detectUniversalFormat('QA | Question? | Answer')).toBe('fallback');
    expect(detectUniversalFormat('Some plain notes without a schema')).toBe('notes');
  });

  it('serializes cards back to RELAY', () => {
    const cards: Card[] = [
      {
        id: 'card_1',
        deckId: 'deck_1',
        type: 'qa',
        front: 'What is spaced repetition?',
        back: 'A review method that increases intervals over time.',
        template: null,
        tags: ['memory'],
        sourceExcerpt: '',
        sourceMeta: { format: 'relay', language: 'fr', sourceType: 'chat' },
        difficulty: 3,
        qualityScore: 91,
        warnings: [],
        fingerprint: 'fp_1',
        status: 'review',
        dueAt: new Date().toISOString(),
        intervalDays: 4,
        easeFactor: 2.5,
        reps: 3,
        lapses: 0,
        learningStep: 0,
        lastReviewedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isArchived: false,
      },
      {
        id: 'card_2',
        deckId: 'deck_1',
        type: 'mcq',
        front: 'Which symptom often indicates overfitting?',
        back: 'Correct answer: B) validation loss increases',
        template: JSON.stringify({
          options: [
            'low training accuracy',
            'validation loss increases',
            'dataset is too large',
            'model is too simple',
          ],
          correct: 1,
          explanation: 'Validation worsens while training remains strong.',
        }),
        tags: ['ml'],
        sourceExcerpt: '',
        sourceMeta: { format: 'relay', language: 'en', sourceType: 'chat' },
        difficulty: 2,
        qualityScore: 88,
        warnings: [],
        fingerprint: 'fp_2',
        status: 'review',
        dueAt: new Date().toISOString(),
        intervalDays: 3,
        easeFactor: 2.4,
        reps: 4,
        lapses: 1,
        learningStep: 0,
        lastReviewedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isArchived: false,
      },
    ];

    const output = serializeDeckToRelay({ deckName: 'Memory', cards });

    expect(output).toContain(RELAY_SRS_V1_START);
    expect(output).toContain(RELAY_SRS_V1_END);
    expect(output).toContain('"deck": "Memory"');
    expect(output).toContain('"version": "1.1"');
    expect(output).toContain('"type": "qa"');
    expect(output).toContain('"type": "mcq"');
    expect(output).toContain('"question": "Which symptom often indicates overfitting?"');
  });
});
