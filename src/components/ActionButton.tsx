import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/src/components/AppText';
import { theme } from '@/src/constants/theme';

type ActionButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
};

export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  fullWidth = false,
}: ActionButtonProps) {
  const buttonStyle =
    variant === 'secondary'
      ? styles.secondaryButton
      : variant === 'ghost'
        ? styles.ghostButton
        : variant === 'danger'
          ? styles.dangerButton
          : styles.primaryButton;
  const labelStyle =
    variant === 'secondary'
      ? styles.secondaryLabel
      : variant === 'ghost'
        ? styles.ghostLabel
        : variant === 'danger'
          ? styles.dangerLabel
          : styles.primaryLabel;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        buttonStyle,
        fullWidth && styles.fullWidth,
        pressed && !disabled && styles.pressed,
        (disabled || loading) && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'ghost' ? theme.colors.text : theme.colors.white} />
      ) : (
        <View style={styles.row}>
          <AppText tone={variant === 'ghost' ? 'default' : 'inverse'} style={labelStyle}>
            {label}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: theme.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  fullWidth: {
    width: '100%',
  },
  primaryButton: {
    backgroundColor: theme.colors.primary,
  },
  secondaryButton: {
    backgroundColor: theme.colors.secondary,
  },
  ghostButton: {
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  dangerButton: {
    backgroundColor: theme.colors.danger,
  },
  primaryLabel: {
    fontFamily: 'Manrope_700Bold',
  },
  secondaryLabel: {
    fontFamily: 'Manrope_700Bold',
  },
  ghostLabel: {
    fontFamily: 'Manrope_700Bold',
    color: theme.colors.text,
  },
  dangerLabel: {
    fontFamily: 'Manrope_700Bold',
  },
  pressed: {
    opacity: 0.9,
    transform: [{ translateY: 1 }],
  },
  disabled: {
    opacity: 0.45,
  },
});
