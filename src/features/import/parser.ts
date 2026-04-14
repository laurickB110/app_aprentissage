import type { AppLanguage, CardType, ImportDraftCard, ImportDraftResult } from '@/src/db/types';
import {
  buildMcqTemplate,
  formatMcqCorrectBack,
  parseMcqTemplate,
  splitMcqOptions,
} from '@/src/features/mcq/template';
import { createId } from '@/src/utils/id';
import {
  clozeToPrompt,
  normalizeWhitespace,
  promptToClozeTemplate,
  scoreCardQuality,
} from '@/src/utils/text';

const MAX_SOURCE_UNITS = 80;
const MAX_PASTE_LENGTH = 20000;

function sanitizeLine(rawLine: string): string {
  return rawLine
    .replace(/^\s*[-*•]\s*/, '')
    .replace(/^\s*\d+[.)]\s*/, '')
    .trim();
}

function splitIntoUnits(rawText: string): { units: string[]; trimmed: boolean } {
  const trimmed = rawText.length > MAX_PASTE_LENGTH;
  const safeText = rawText.slice(0, MAX_PASTE_LENGTH);
  const lines = safeText
    .split(/\n+/)
    .map(sanitizeLine)
    .filter((line) => line.length > 0);

  const units: string[] = [];
  for (const line of lines) {
    if (line.length > 240 && /[.!?]/.test(line)) {
      units.push(
        ...line
          .split(/(?<=[.!?])\s+/)
          .map(normalizeWhitespace)
          .filter(Boolean)
      );
    } else {
      units.push(normalizeWhitespace(line));
    }
  }

  return {
    units: units.slice(0, MAX_SOURCE_UNITS),
    trimmed: trimmed || units.length > MAX_SOURCE_UNITS,
  };
}

function pickLocalized(language: AppLanguage, en: string, fr: string): string {
  return language === 'fr' ? fr : en;
}

function buildQaCard(
  front: string,
  back: string,
  sourceExcerpt: string,
  language: AppLanguage,
  tags: string[] = []
): ImportDraftCard {
  const quality = scoreCardQuality(front, back, 'qa', language);
  return {
    id: createId('draft_'),
    type: 'qa',
    front,
    back,
    template: null,
    tags,
    sourceExcerpt,
    sourceMeta: {
      format: 'raw',
      language,
      importedAt: new Date().toISOString(),
    },
    difficulty: 3,
    qualityScore: quality.score,
    warnings: quality.warnings,
    duplicateCardId: null,
  };
}

function buildClozeCard(
  prompt: string,
  answer: string,
  sourceExcerpt: string,
  language: AppLanguage,
  tags: string[] = []
): ImportDraftCard {
  const quality = scoreCardQuality(prompt, answer, 'cloze', language);
  return {
    id: createId('draft_'),
    type: 'cloze',
    front: prompt,
    back: answer,
    template: null,
    tags,
    sourceExcerpt,
    sourceMeta: {
      format: 'raw',
      language,
      importedAt: new Date().toISOString(),
    },
    difficulty: 3,
    qualityScore: quality.score,
    warnings: quality.warnings,
    duplicateCardId: null,
  };
}

function buildMisconceptionCard(
  front: string,
  back: string,
  sourceExcerpt: string,
  language: AppLanguage,
  tags: string[] = []
): ImportDraftCard {
  const quality = scoreCardQuality(front, back, 'misconception', language);
  return {
    id: createId('draft_'),
    type: 'misconception',
    front,
    back,
    template: null,
    tags,
    sourceExcerpt,
    sourceMeta: {
      format: 'raw',
      language,
      importedAt: new Date().toISOString(),
    },
    difficulty: 3,
    qualityScore: quality.score,
    warnings: quality.warnings,
    duplicateCardId: null,
  };
}

function buildDrillCard(
  front: string,
  back: string,
  sourceExcerpt: string,
  language: AppLanguage,
  tags: string[] = []
): ImportDraftCard {
  const quality = scoreCardQuality(front, back, 'drill', language);
  return {
    id: createId('draft_'),
    type: 'drill',
    front,
    back,
    template: null,
    tags,
    sourceExcerpt,
    sourceMeta: {
      format: 'raw',
      language,
      importedAt: new Date().toISOString(),
    },
    difficulty: 3,
    qualityScore: quality.score,
    warnings: quality.warnings,
    duplicateCardId: null,
  };
}

function titleCaseTerm(rawTerm: string): string {
  const term = normalizeWhitespace(rawTerm.replace(/[_*`]/g, ''));
  return term.charAt(0).toUpperCase() + term.slice(1);
}

function generateFromDefinition(unit: string, language: AppLanguage): ImportDraftCard[] {
  const colonMatch = unit.match(/^([^:]{2,60}):\s+(.{3,240})$/);
  if (colonMatch) {
    const [, rawTerm, rawDefinition] = colonMatch;
    const term = titleCaseTerm(rawTerm);
    const definition = normalizeWhitespace(rawDefinition);
    return [
      buildQaCard(
        pickLocalized(language, `What is ${term}?`, `Qu’est-ce que ${term} ?`),
        definition,
        unit,
        language
      ),
      buildClozeCard(
        pickLocalized(language, `_____ is ${definition}`, `_____ est ${definition}`),
        term,
        unit,
        language,
        ['cloze']
      ),
    ];
  }

  const definitionMatch = unit.match(
    /^([A-Z][A-Za-z0-9\s()/,-]{1,60})\s+(is|are|means|refers to|describes)\s+(.{3,220})$/i
  );
  if (!definitionMatch) {
    return [];
  }

  const [, rawTerm, , rawDefinition] = definitionMatch;
  const term = titleCaseTerm(rawTerm);
  const definition = normalizeWhitespace(rawDefinition.replace(/[.]+$/, ''));
  return [
    buildQaCard(
      pickLocalized(language, `What is ${term}?`, `Qu’est-ce que ${term} ?`),
      definition,
      unit,
      language
    ),
    buildClozeCard(
      `${term} ${unit.slice(term.length).replace(rawDefinition, '_____')}`,
      definition,
      unit,
      language,
      ['cloze']
    ),
  ];
}

function generateFromCauseEffect(unit: string, language: AppLanguage): ImportDraftCard[] {
  const causeMatch = unit.match(
    /^(.{4,80})\s+(causes|leads to|results in|prevents)\s+(.{3,120})$/i
  );
  if (!causeMatch) {
    return [];
  }

  const [, left, verb, right] = causeMatch;
  const prompt =
    verb.toLowerCase() === 'prevents'
      ? pickLocalized(
          language,
          `What does ${normalizeWhitespace(left)} prevent?`,
          `Que prévient ${normalizeWhitespace(left)} ?`
        )
      : pickLocalized(
          language,
          `What does ${normalizeWhitespace(left)} ${verb.toLowerCase()}?`,
          `Que provoque ${normalizeWhitespace(left)} ?`
        );

  return [buildQaCard(prompt, normalizeWhitespace(right.replace(/[.]+$/, '')), unit, language)];
}

function generateFromIfThen(unit: string, language: AppLanguage): ImportDraftCard[] {
  const match = unit.match(/^if\s+(.{3,80}),\s*(?:then\s+)?(.{3,120})$/i);
  if (!match) {
    return [];
  }

  const [, condition, outcome] = match;
  return [
    buildQaCard(
      pickLocalized(
        language,
        `What happens if ${normalizeWhitespace(condition)}?`,
        `Que se passe-t-il si ${normalizeWhitespace(condition)} ?`
      ),
      normalizeWhitespace(outcome),
      unit,
      language
    ),
  ];
}

function generateMistake(unit: string, language: AppLanguage): ImportDraftCard[] {
  if (/don['’]t confuse/i.test(unit)) {
    const match = unit.match(/don['’]t confuse\s+(.{2,40})\s+with\s+(.{2,40})/i);
    if (match) {
      const [, first, second] = match;
      return [
        buildMisconceptionCard(
          pickLocalized(
            language,
            `Common mistake: confusing ${normalizeWhitespace(first)} with ${normalizeWhitespace(second)}.`,
            `Erreur fréquente : confondre ${normalizeWhitespace(first)} avec ${normalizeWhitespace(second)}.`
          ),
          pickLocalized(
            language,
            `Separate them clearly. ${normalizeWhitespace(first)} and ${normalizeWhitespace(second)} are different ideas.`,
            `Distingue-les clairement. ${normalizeWhitespace(first)} et ${normalizeWhitespace(second)} sont deux idées différentes.`
          ),
          unit,
          language,
          ['misconception']
        ),
      ];
    }
  }

  if (/common mistake|avoid|not\b|erreur|évite|confond/i.test(unit)) {
    return [
      buildMisconceptionCard(
        pickLocalized(
          language,
          `Common mistake: ${normalizeWhitespace(unit.replace(/[.]+$/, ''))}`,
          `Erreur fréquente : ${normalizeWhitespace(unit.replace(/[.]+$/, ''))}`
        ),
        pickLocalized(
          language,
          'Rewrite this note into a precise correction before saving.',
          'Réécris cette note en correction précise avant d’enregistrer.'
        ),
        unit,
        language,
        ['misconception']
      ),
    ];
  }

  return [];
}

function generateDrill(unit: string, language: AppLanguage): ImportDraftCard[] {
  const match = unit.match(
    /^(steps|process|procedure|algorithm|workflow)\s*(?:for|to)?\s*:?(.{3,90})$/i
  );
  if (match) {
    const [, label, target] = match;
    return [
      buildDrillCard(
        pickLocalized(
          language,
          `Work through the ${label.toLowerCase()} for ${normalizeWhitespace(target)}.`,
          `Déroule les ${label.toLowerCase()} pour ${normalizeWhitespace(target)}.`
        ),
        pickLocalized(
          language,
          'List the key steps in order and verify the expected output.',
          'Liste les étapes clés dans l’ordre et vérifie le résultat attendu.'
        ),
        unit,
        language,
        ['drill']
      ),
    ];
  }

  if (
    /solve|calculate|derive|convert|translate|work out|résous|calcule|dérive|convertis/i.test(unit)
  ) {
    return [
      buildDrillCard(
        unit,
        pickLocalized(
          language,
          'Show the expected steps and final answer.',
          'Montre les étapes attendues et la réponse finale.'
        ),
        unit,
        language,
        ['drill']
      ),
    ];
  }

  return [];
}

function generateFallback(unit: string, language: AppLanguage): ImportDraftCard[] {
  const wordCount = unit.split(' ').filter(Boolean).length;
  if (wordCount < 5 || wordCount > 22) {
    return [];
  }

  const match = unit.match(/^([A-Z][A-Za-z0-9\s()/,-]{1,50})\s+([a-z].{3,160})$/);
  if (!match) {
    return [];
  }

  const [, subject, remainder] = match;
  if (remainder.includes('_____')) {
    return [];
  }

  return [
    buildClozeCard(
      `${titleCaseTerm(subject)} _____`,
      normalizeWhitespace(remainder.replace(/[.]+$/, '')),
      unit,
      language
    ),
  ];
}

function chooseBestCards(cards: ImportDraftCard[]): ImportDraftCard[] {
  const seen = new Set<string>();
  const chosen: ImportDraftCard[] = [];
  const sorted = [...cards].sort((left, right) => right.qualityScore - left.qualityScore);
  for (const card of sorted) {
    const key = `${card.type}|${card.front.toLowerCase()}|${card.back.toLowerCase()}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    chosen.push(card);
    if (chosen.length >= 2) {
      break;
    }
  }
  return chosen;
}

function generateCardsForUnit(unit: string, language: AppLanguage): ImportDraftCard[] {
  const buckets = [
    ...generateMistake(unit, language),
    ...generateDrill(unit, language),
    ...generateFromDefinition(unit, language),
    ...generateFromCauseEffect(unit, language),
    ...generateFromIfThen(unit, language),
    ...generateFallback(unit, language),
  ];

  return chooseBestCards(buckets);
}

export function generateDraftCards(
  rawText: string,
  language: AppLanguage = 'en'
): ImportDraftResult {
  const cleaned = rawText.trim();
  if (!cleaned) {
    return {
      cards: [],
      sourceUnits: 0,
      trimmed: false,
      detectedFormat: 'notes',
      deckName: 'Inbox',
      sharedTags: [],
      language,
      source: null,
    };
  }

  const { units, trimmed } = splitIntoUnits(cleaned);
  const cards = units.flatMap((unit) => generateCardsForUnit(unit, language)).slice(0, 60);

  return {
    cards,
    sourceUnits: units.length,
    trimmed,
    detectedFormat: 'notes',
    deckName: 'Inbox',
    sharedTags: [],
    language,
    source: null,
  };
}

export function updateDraftCard(
  card: ImportDraftCard,
  patch: Partial<Pick<ImportDraftCard, 'front' | 'back' | 'type' | 'tags' | 'template'>>,
  language: AppLanguage = 'en'
): ImportDraftCard {
  const nextType: CardType = patch.type ?? card.type;
  const patchFront = normalizeWhitespace(patch.front ?? card.front);
  const patchBack = normalizeWhitespace(patch.back ?? card.back);
  let template: string | null = null;
  let front = patchFront;
  let back = patchBack;

  if (nextType === 'cloze') {
    template =
      normalizeWhitespace(
        patch.template ??
          card.template ??
          promptToClozeTemplate(patch.front ?? card.front, patch.back ?? card.back)
      ) || null;
    front = clozeToPrompt(template ?? promptToClozeTemplate(patchFront, back));
  } else if (nextType === 'mcq') {
    const existing = parseMcqTemplate(patch.template ?? card.template);
    const fallbackOptions = existing?.options ?? splitMcqOptions(card.back).slice(0, 4);
    const options =
      fallbackOptions.length >= 2
        ? fallbackOptions
        : language === 'fr'
          ? ['Option A', 'Option B']
          : ['Option A', 'Option B'];
    template =
      buildMcqTemplate({
        options,
        correct: existing?.correct ?? 0,
        explanation: existing?.explanation ?? null,
      }) ?? null;
    const parsed = parseMcqTemplate(template);
    if (parsed) {
      back = patch.back ? patchBack : formatMcqCorrectBack(parsed, language);
    }
  }

  const quality = scoreCardQuality(front, back, nextType, language);
  return {
    ...card,
    ...patch,
    front,
    back,
    template,
    type: nextType,
    qualityScore: quality.score,
    warnings: quality.warnings,
  };
}
