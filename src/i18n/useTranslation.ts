import { useApp } from '@/src/providers/AppProvider';

import { normalizeLanguage, translate, type TranslationParams } from './index';

export function useTranslation() {
  const { settings } = useApp();
  const language = normalizeLanguage(settings?.language);

  return {
    language,
    t: (key: string, params: TranslationParams = {}) => translate(key, params, language),
  };
}

