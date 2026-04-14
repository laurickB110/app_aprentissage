import { Text, type StyleProp, type TextProps, type TextStyle } from 'react-native';

import { theme } from '@/src/constants/theme';

type AppTextProps = TextProps & {
  tone?: 'default' | 'muted' | 'inverse' | 'accent';
  variant?: 'body' | 'label' | 'caption' | 'title' | 'headline' | 'display';
};

const variantStyles: Record<NonNullable<AppTextProps['variant']>, TextStyle> = {
  body: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 15,
    lineHeight: 22,
  },
  label: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  caption: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 12,
    lineHeight: 16,
  },
  title: {
    fontFamily: 'Newsreader_600SemiBold',
    fontSize: 24,
    lineHeight: 29,
  },
  headline: {
    fontFamily: 'Newsreader_700Bold',
    fontSize: 32,
    lineHeight: 36,
  },
  display: {
    fontFamily: 'Newsreader_700Bold',
    fontSize: 44,
    lineHeight: 46,
  },
};

const toneStyles: Record<NonNullable<AppTextProps['tone']>, TextStyle> = {
  default: { color: theme.colors.text },
  muted: { color: theme.colors.textMuted },
  inverse: { color: theme.colors.white },
  accent: { color: theme.colors.primary },
};

export function AppText({
  variant = 'body',
  tone = 'default',
  style,
  children,
  ...props
}: AppTextProps) {
  const mergedStyle: StyleProp<TextStyle> = [variantStyles[variant], toneStyles[tone], style];

  return (
    <Text {...props} style={mergedStyle}>
      {children}
    </Text>
  );
}
