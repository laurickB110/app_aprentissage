import { I18n } from 'i18n-js';

import type { AppLanguage } from '@/src/db/types';
import en from '@/src/locales/en.json';
import fr from '@/src/locales/fr.json';

type Primitive = string | number | boolean | null | undefined;
export type TranslationParams = Record<string, Primitive>;

const i18n = new I18n({
  en,
  fr,
});

i18n.enableFallback = true;
i18n.defaultLocale = 'en';
i18n.locale = 'en';

export function normalizeLanguage(language: string | null | undefined): AppLanguage {
  return language === 'fr' ? 'fr' : 'en';
}

export function translate(
  key: string,
  params: TranslationParams = {},
  language?: string | null
): string {
  const locale = normalizeLanguage(language);
  const value = i18n.t(key, { ...params, locale });
  return typeof value === 'string' ? value : String(value);
}

