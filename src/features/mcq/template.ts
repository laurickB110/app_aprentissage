import type { AppLanguage } from '@/src/db/types';
import { normalizeWhitespace } from '@/src/utils/text';

const MAX_OPTIONS = 8;

export type McqTemplateData = {
  options: string[];
  correct: number;
  explanation?: string | null;
};

function sanitizeOptions(options: string[]): string[] {
  return options
    .map((option) => normalizeWhitespace(option))
    .filter(Boolean)
    .slice(0, MAX_OPTIONS);
}

function clampCorrectIndex(correct: number, optionsLength: number): number {
  if (optionsLength <= 0) {
    return 0;
  }
  if (!Number.isFinite(correct)) {
    return 0;
  }
  return Math.max(0, Math.min(optionsLength - 1, Math.round(correct)));
}

export function isValidMcqTemplateData(value: unknown): value is McqTemplateData {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<McqTemplateData>;
  if (!Array.isArray(candidate.options)) {
    return false;
  }
  if (candidate.options.length < 2) {
    return false;
  }
  if (typeof candidate.correct !== 'number' || !Number.isFinite(candidate.correct)) {
    return false;
  }
  return candidate.correct >= 0 && candidate.correct < candidate.options.length;
}

export function parseMcqTemplate(template: string | null | undefined): McqTemplateData | null {
  if (!template) {
    return null;
  }

  try {
    const parsed = JSON.parse(template);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    const options = sanitizeOptions((parsed as Partial<McqTemplateData>).options ?? []);
    const correct = clampCorrectIndex(
      Number((parsed as Partial<McqTemplateData>).correct ?? 0),
      options.length
    );
    const explanationRaw = (parsed as Partial<McqTemplateData>).explanation;
    const explanation =
      typeof explanationRaw === 'string' ? normalizeWhitespace(explanationRaw) : null;
    if (options.length < 2) {
      return null;
    }

    return {
      options,
      correct,
      explanation,
    };
  } catch {
    return null;
  }
}

export function buildMcqTemplate(data: McqTemplateData): string | null {
  const options = sanitizeOptions(data.options);
  if (options.length < 2) {
    return null;
  }

  const correct = clampCorrectIndex(data.correct, options.length);
  const explanation = normalizeWhitespace(data.explanation ?? '') || null;
  return JSON.stringify({
    options,
    correct,
    explanation,
  });
}

export function mcqOptionLetter(index: number): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (index >= 0 && index < alphabet.length) {
    return alphabet[index];
  }
  return String(index + 1);
}

export function formatMcqCorrectBack(data: McqTemplateData, language: AppLanguage): string {
  const option = data.options[data.correct] ?? '';
  const prefix = language === 'fr' ? 'Réponse correcte' : 'Correct answer';
  return `${prefix}: ${mcqOptionLetter(data.correct)}) ${option}`;
}

export function splitMcqOptions(text: string): string[] {
  return text
    .split('\n')
    .map((line) => normalizeWhitespace(line))
    .filter(Boolean)
    .slice(0, MAX_OPTIONS);
}
