import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { AppText } from '@/src/components/AppText';
import { theme } from '@/src/constants/theme';

type FieldProps = TextInputProps & {
  label: string;
  hint?: string;
};

export function Field({ label, hint, style, multiline, ...props }: FieldProps) {
  return (
    <View style={styles.wrapper}>
      <View style={styles.labelRow}>
        <AppText variant="label">{label}</AppText>
        {hint ? (
          <AppText variant="caption" tone="muted">
            {hint}
          </AppText>
        ) : null}
      </View>
      <TextInput
        multiline={multiline}
        placeholderTextColor={theme.colors.textMuted}
        style={[styles.input, multiline && styles.multiline, style]}
        {...props}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: theme.spacing.xs,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  input: {
    minHeight: 52,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
    color: theme.colors.text,
    fontFamily: 'Manrope_500Medium',
    fontSize: 15,
  },
  multiline: {
    minHeight: 170,
    textAlignVertical: 'top',
  },
});
