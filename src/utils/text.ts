import type { AppLanguage, CardSourceMeta, CardType, ImportDraftCard } from '@/src/db/types';

const PASSIVE_PROMPT_PATTERN =
  /\b(define|list|copy|memorize|study|read|describe|definis|définis|liste|copie|memorise|mémorise|etudie|étudie|lis|decris|décris)\b/i;
const MISCONCEPTION_PATTERN = /\b(mistake|confuse|avoid|not\b|myth|erreur|confond|evite|évite|mythe)\b/i;
const DRILL_VERB_PATTERN =
  /\b(step|solve|derive|convert|compute|show|work|etape|étape|resous|résous|derive|dérive|convertis|calcule|montre)\b/i;

const LEGACY_WARNING_MAP: Record<string, string> = {
  'Prompt is too long. Keep the cue short and specific.': 'warnings.promptTooLong',
  'Answer packs multiple ideas. Split it into smaller cards.': 'warnings.answerTooLong',
  'Prompt feels passive. Rewrite it as a direct question.': 'warnings.passivePrompt',
  'Questions are easier to self-test than statements.': 'warnings.qaNeedsQuestion',
  'This answer may hide more than one fact.': 'warnings.answerTooDense',
  'Make the misconception explicit so the correction is memorable.':
    'warnings.misconceptionNotExplicit',
  'Cloze cards should hide one precise idea.': 'warnings.clozeMissingGap',
  'Drills work best with a short prompt and a compact expected answer.':
    'warnings.drillPromptTooLong',
  'This looks more like a fact card than a drill. Use a direct exercise prompt.':
    'warnings.drillNeedsExerciseVerb',
};

export function normalizeWhitespace(input: string): string {
  return input.replace(/\r\n/g, '\n').replace(/\s+/g, ' ').trim();
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function fingerprintCard(front: string, back: string, type: CardType): string {
  const raw = `${normalizeWhitespace(front).toLowerCase()}|${normalizeWhitespace(back).toLowerCase()}|${type}`;
  let hash = 5381;
  for (let index = 0; index < raw.length; index += 1) {
    hash = (hash * 33) ^ raw.charCodeAt(index);
  }
  return `fp_${(hash >>> 0).toString(16)}`;
}

export function splitTags(raw: string): string[] {
  return raw
    .split(',')
    .map((tag) => normalizeWhitespace(tag))
    .filter(Boolean)
    .slice(0, 8);
}

export function serializeTags(tags: string[]): string {
  return JSON.stringify(tags);
}

export function deserializeTags(serialized: string): string[] {
  try {
    const parsed = JSON.parse(serialized);
    return Array.isArray(parsed) ? parsed.filter((entry) => typeof entry === 'string') : [];
  } catch {
    return [];
  }
}

export function serializeWarnings(warnings: string[]): string {
  return JSON.stringify(warnings);
}

export function deserializeWarnings(serialized: string): string[] {
  try {
    const parsed = JSON.parse(serialized);
    return Array.isArray(parsed) ? parsed.filter((entry) => typeof entry === 'string') : [];
  } catch {
    return [];
  }
}

export function serializeSourceMeta(sourceMeta: CardSourceMeta | null): string {
  return JSON.stringify(sourceMeta ?? {});
}

export function deserializeSourceMeta(serialized: string): CardSourceMeta | null {
  try {
    const parsed = JSON.parse(serialized);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof (parsed as CardSourceMeta).format !== 'string'
    ) {
      return null;
    }

    return parsed as CardSourceMeta;
  } catch {
    return null;
  }
}

export function clozeToPrompt(template: string): string {
  return normalizeWhitespace(template.replace(/\{\{c\d+::(.*?)(?:::(.*?))?\}\}/g, '_____'));
}

export function promptToClozeTemplate(prompt: string, answer: string): string {
  const normalizedPrompt = normalizeWhitespace(prompt);
  const normalizedAnswer = normalizeWhitespace(answer) || 'answer';
  if (normalizedPrompt.includes('_____')) {
    return normalizedPrompt.replace('_____', `{{c1::${normalizedAnswer}}}`);
  }

  return `${normalizedPrompt} {{c1::${normalizedAnswer}}}`;
}

export function extractClozeAnswers(template: string): string[] {
  const matches = [...template.matchAll(/\{\{c\d+::(.*?)(?:::(.*?))?\}\}/g)];
  return matches.map((match) => normalizeWhitespace(match[1] ?? '')).filter(Boolean);
}

export function scoreCardQuality(
  front: string,
  back: string,
  type: CardType,
  _language: AppLanguage = 'en'
): { score: number; warnings: string[] } {
  let score = 84;
  const warnings: string[] = [];
  const normalizedFront = normalizeWhitespace(front);
  const normalizedBack = normalizeWhitespace(back);
  const frontWords = normalizedFront.split(' ').filter(Boolean).length;
  const backWords = normalizedBack.split(' ').filter(Boolean).length;

  if (normalizedFront.length > 120 || frontWords > 18) {
    score -= 18;
    warnings.push('warnings.promptTooLong');
  }

  if (normalizedBack.length > 220 || backWords > 36) {
    score -= 18;
    warnings.push('warnings.answerTooLong');
  }

  if (PASSIVE_PROMPT_PATTERN.test(normalizedFront) && type === 'qa') {
    score -= 14;
    warnings.push('warnings.passivePrompt');
  }

  if (!normalizedFront.includes('?') && type === 'qa') {
    score -= 6;
    warnings.push('warnings.qaNeedsQuestion');
  }

  if (normalizedBack.split('\n').length > 3 || normalizedBack.includes(';')) {
    score -= 10;
    warnings.push('warnings.answerTooDense');
  }

  if (type === 'misconception' && !MISCONCEPTION_PATTERN.test(normalizedFront)) {
    score -= 8;
    warnings.push('warnings.misconceptionNotExplicit');
  }

  if (type === 'cloze' && !normalizedFront.includes('_____')) {
    score -= 10;
    warnings.push('warnings.clozeMissingGap');
  }

  if (type === 'drill') {
    if (frontWords > 24) {
      score -= 10;
      warnings.push('warnings.drillPromptTooLong');
    }

    if (!DRILL_VERB_PATTERN.test(normalizedFront)) {
      score -= 6;
      warnings.push('warnings.drillNeedsExerciseVerb');
    }
  }

  return {
    score: Math.max(28, Math.min(98, score)),
    warnings,
  };
}

export function normalizeWarningKey(warning: string): string {
  if (warning.startsWith('warnings.')) {
    return warning;
  }

  return LEGACY_WARNING_MAP[warning] ?? 'warnings.generic';
}

export function cardQualityKey(card: Pick<ImportDraftCard, 'qualityScore'>): string {
  if (card.qualityScore >= 86) {
    return 'quality.strong';
  }

  if (card.qualityScore >= 68) {
    return 'quality.workable';
  }

  return 'quality.needsTrim';
}
