import { StyleSheet, View } from 'react-native';

import { AppText } from '@/src/components/AppText';
import { theme } from '@/src/constants/theme';
import { useTranslation } from '@/src/i18n/useTranslation';
import { cardQualityKey } from '@/src/utils/text';

export function QualityBadge({ score }: { score: number }) {
  const { t } = useTranslation();
  const label = t(cardQualityKey({ qualityScore: score }));
  const style = score >= 86 ? styles.strong : score >= 68 ? styles.workable : styles.trim;

  return (
    <View style={[styles.base, style]}>
      <AppText variant="caption">{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: theme.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
  },
  strong: {
    backgroundColor: theme.colors.secondarySoft,
    borderColor: '#bfded1',
  },
  workable: {
    backgroundColor: '#f4ebd7',
    borderColor: '#dec89d',
  },
  trim: {
    backgroundColor: '#f4dbd2',
    borderColor: '#d2a08e',
  },
});
