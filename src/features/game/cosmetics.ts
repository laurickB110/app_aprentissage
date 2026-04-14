import type { AppSettings, BadgeId, CosmeticCategory, CosmeticId } from '@/src/db/types';

export type CosmeticDefinition = {
  id: CosmeticId;
  category: CosmeticCategory;
  labelKey: string;
  descriptionKey: string;
  rarity: 'starter' | 'common' | 'rare';
};

export type ThemeSkin = {
  accent: string;
  accentSoft: string;
  card: string;
  highlight: string;
  border: string;
};

export const STARTER_COSMETICS: CosmeticId[] = ['theme-classic', 'sleeve-plain', 'avatar-orbit'];

export const COSMETICS: CosmeticDefinition[] = [
  {
    id: 'theme-classic',
    category: 'theme',
    labelKey: 'cosmetics.theme.classic.label',
    descriptionKey: 'cosmetics.theme.classic.description',
    rarity: 'starter',
  },
  {
    id: 'theme-ember',
    category: 'theme',
    labelKey: 'cosmetics.theme.ember.label',
    descriptionKey: 'cosmetics.theme.ember.description',
    rarity: 'common',
  },
  {
    id: 'theme-mint',
    category: 'theme',
    labelKey: 'cosmetics.theme.mint.label',
    descriptionKey: 'cosmetics.theme.mint.description',
    rarity: 'common',
  },
  {
    id: 'theme-midnight',
    category: 'theme',
    labelKey: 'cosmetics.theme.midnight.label',
    descriptionKey: 'cosmetics.theme.midnight.description',
    rarity: 'rare',
  },
  {
    id: 'sleeve-plain',
    category: 'sleeve',
    labelKey: 'cosmetics.sleeve.plain.label',
    descriptionKey: 'cosmetics.sleeve.plain.description',
    rarity: 'starter',
  },
  {
    id: 'sleeve-grid',
    category: 'sleeve',
    labelKey: 'cosmetics.sleeve.grid.label',
    descriptionKey: 'cosmetics.sleeve.grid.description',
    rarity: 'common',
  },
  {
    id: 'sleeve-stars',
    category: 'sleeve',
    labelKey: 'cosmetics.sleeve.stars.label',
    descriptionKey: 'cosmetics.sleeve.stars.description',
    rarity: 'rare',
  },
  {
    id: 'avatar-orbit',
    category: 'avatar',
    labelKey: 'cosmetics.avatar.orbit.label',
    descriptionKey: 'cosmetics.avatar.orbit.description',
    rarity: 'starter',
  },
  {
    id: 'avatar-comet',
    category: 'avatar',
    labelKey: 'cosmetics.avatar.comet.label',
    descriptionKey: 'cosmetics.avatar.comet.description',
    rarity: 'common',
  },
  {
    id: 'avatar-grove',
    category: 'avatar',
    labelKey: 'cosmetics.avatar.grove.label',
    descriptionKey: 'cosmetics.avatar.grove.description',
    rarity: 'rare',
  },
];

export const BADGES: Record<BadgeId, { labelKey: string; descriptionKey: string }> = {
  'badge-starter': {
    labelKey: 'cosmetics.badges.starter.label',
    descriptionKey: 'cosmetics.badges.starter.description',
  },
  'badge-steady': {
    labelKey: 'cosmetics.badges.steady.label',
    descriptionKey: 'cosmetics.badges.steady.description',
  },
  'badge-marathon': {
    labelKey: 'cosmetics.badges.marathon.label',
    descriptionKey: 'cosmetics.badges.marathon.description',
  },
};

const THEME_SKINS: Record<Extract<CosmeticId, `theme-${string}`>, ThemeSkin> = {
  'theme-classic': {
    accent: '#cf5a44',
    accentSoft: '#f1b58d',
    card: '#fff7f1',
    highlight: '#f8e4d8',
    border: '#e5c5b5',
  },
  'theme-ember': {
    accent: '#b8522f',
    accentSoft: '#f3c08b',
    card: '#fff2e6',
    highlight: '#f8d6bf',
    border: '#dfb196',
  },
  'theme-mint': {
    accent: '#2f705a',
    accentSoft: '#c8ead9',
    card: '#f3fbf7',
    highlight: '#dff2e9',
    border: '#b6dcc9',
  },
  'theme-midnight': {
    accent: '#315377',
    accentSoft: '#d5e1ee',
    card: '#f2f6fb',
    highlight: '#e0eaf5',
    border: '#b7c8da',
  },
};

export function getDefaultUnlockedCosmetics(): CosmeticId[] {
  return [...STARTER_COSMETICS];
}

export function normalizeUnlockedCosmetics(input: CosmeticId[] | null | undefined): CosmeticId[] {
  const deduped = new Set<CosmeticId>([...STARTER_COSMETICS, ...(input ?? [])]);
  return COSMETICS.map((entry) => entry.id).filter((entry) => deduped.has(entry));
}

export function getCosmetic(id: CosmeticId): CosmeticDefinition {
  return COSMETICS.find((entry) => entry.id === id) ?? COSMETICS[0];
}

type TranslateFn = (key: string) => string;

export function getCosmeticLabel(id: CosmeticId, translate: TranslateFn): string {
  return translate(getCosmetic(id).labelKey);
}

export function getBadgeLabel(id: BadgeId, translate: TranslateFn): string {
  return translate(BADGES[id].labelKey);
}

export function getCosmeticsByCategory(category: CosmeticCategory): CosmeticDefinition[] {
  return COSMETICS.filter((entry) => entry.category === category);
}

export function getThemeSkin(themeId: CosmeticId): ThemeSkin {
  if (themeId in THEME_SKINS) {
    return THEME_SKINS[themeId as Extract<CosmeticId, `theme-${string}`>];
  }

  return THEME_SKINS['theme-classic'];
}

export function getAvatarGlyph(avatarId: CosmeticId): string {
  if (avatarId === 'avatar-comet') {
    return 'C';
  }

  if (avatarId === 'avatar-grove') {
    return 'G';
  }

  return 'O';
}

export function getRewardCandidates(unlockedCosmetics: CosmeticId[]): CosmeticDefinition[] {
  const unlocked = new Set(normalizeUnlockedCosmetics(unlockedCosmetics));
  return COSMETICS.filter((entry) => entry.rarity !== 'starter' && !unlocked.has(entry.id));
}

export function getSleeveAccentLabel(sleeveId: CosmeticId, translate: TranslateFn): string {
  if (sleeveId === 'sleeve-grid') {
    return translate('cosmetics.sleeve.grid.label');
  }

  if (sleeveId === 'sleeve-stars') {
    return translate('cosmetics.sleeve.stars.label');
  }

  return translate('cosmetics.sleeve.plain.label');
}

export function getBadgeIds(
  settings: Pick<AppSettings, 'reviewStreak' | 'totalReviews'>
): BadgeId[] {
  const badges: BadgeId[] = [];

  if (settings.totalReviews >= 20) {
    badges.push('badge-starter');
  }

  if (settings.reviewStreak >= 7) {
    badges.push('badge-steady');
  }

  if (settings.totalReviews >= 150) {
    badges.push('badge-marathon');
  }

  return badges;
}
