import type { PropsWithChildren, ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';

import { AppText } from '@/src/components/AppText';
import { theme } from '@/src/constants/theme';
import { useTranslation } from '@/src/i18n/useTranslation';

type ScreenProps = PropsWithChildren<{
  title: string;
  subtitle?: string;
  headerAside?: ReactNode;
  scroll?: boolean;
  contentStyle?: ViewStyle | ViewStyle[];
}>;

export function Screen({
  title,
  subtitle,
  headerAside,
  scroll = true,
  contentStyle,
  children,
}: ScreenProps) {
  const { t } = useTranslation();
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={[styles.scrollContent, contentStyle]}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.scrollContent, styles.flex, contentStyle]}>{children}</View>
  );

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <LinearGradient
        colors={[theme.colors.background, theme.colors.backgroundAlt]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.gradient}
      >
        <View style={styles.header}>
          <View style={styles.headerText}>
            <AppText variant="label" tone="accent">
              {t('app.name')}
            </AppText>
            <AppText variant="headline">{title}</AppText>
            {subtitle ? (
              <AppText style={styles.subtitle} tone="muted">
                {subtitle}
              </AppText>
            ) : null}
          </View>
          {headerAside}
        </View>
        {body}
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  gradient: {
    flex: 1,
  },
  header: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.md,
    gap: theme.spacing.md,
  },
  headerText: {
    gap: theme.spacing.xs,
  },
  subtitle: {
    maxWidth: 560,
  },
  scrollContent: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.md,
  },
  flex: {
    flex: 1,
  },
});
