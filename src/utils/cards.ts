import type { CardType } from '@/src/db/types';

export function cardTypeLabel(type: CardType, translate: (key: string) => string): string {
  if (type === 'qa') {
    return translate('cardType.qa');
  }

  if (type === 'cloze') {
    return translate('cardType.cloze');
  }

  if (type === 'misconception') {
    return translate('cardType.misconception');
  }

  if (type === 'mcq') {
    return translate('cardType.mcq');
  }

  return translate('cardType.drill');
}

export function cardTypeTone(type: CardType): 'default' | 'accent' | 'secondary' | 'warning' {
  if (type === 'qa') {
    return 'accent';
  }

  if (type === 'cloze') {
    return 'secondary';
  }

  if (type === 'misconception') {
    return 'warning';
  }

  if (type === 'mcq') {
    return 'secondary';
  }

  return 'default';
}
