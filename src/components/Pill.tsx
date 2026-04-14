import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/src/components/AppText';
import { theme } from '@/src/constants/theme';

type PillProps = {
  label: string;
  tone?: 'default' | 'accent' | 'secondary' | 'warning';
  selected?: boolean;
  onPress?: () => void;
};

export function Pill({ label, tone = 'default', selected = false, onPress }: PillProps) {
  const backgroundStyle =
    tone === 'accent'
      ? styles.accent
      : tone === 'secondary'
        ? styles.secondary
        : tone === 'warning'
          ? styles.warning
          : styles.default;

  const content = (
    <View style={[styles.base, backgroundStyle, selected && styles.selected]}>
      <AppText variant="caption">{label}</AppText>
    </View>
  );

  if (!onPress) {
    return content;
  }

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: theme.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  default: {
    backgroundColor: theme.colors.card,
  },
  accent: {
    backgroundColor: theme.colors.primarySoft,
  },
  secondary: {
    backgroundColor: theme.colors.secondarySoft,
  },
  warning: {
    backgroundColor: '#f4ddb5',
  },
  selected: {
    borderColor: theme.colors.text,
  },
  pressed: {
    opacity: 0.8,
  },
});
