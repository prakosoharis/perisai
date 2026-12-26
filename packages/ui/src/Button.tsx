import { ActivityIndicator, Pressable, StyleSheet, type ViewStyle } from 'react-native';
import { Text } from './Text';
import { colors, fonts, radius, touch } from './tokens';

type Kind = 'primary' | 'secondary' | 'outline' | 'danger';

export function Button({
  label,
  onPress,
  kind = 'primary',
  loading,
  disabled,
  style,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  kind?: Kind;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  accessibilityHint?: string;
}) {
  const palette = {
    primary: { bg: colors.brass, fg: colors.onBrass, border: colors.brass },
    secondary: { bg: colors.surfaceRaised, fg: colors.text, border: colors.surfaceRaised },
    outline: { bg: 'transparent', fg: colors.brass, border: colors.brass },
    danger: { bg: colors.sos, fg: '#FFFFFF', border: colors.sos },
  }[kind];
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: palette.bg, borderColor: palette.border, opacity: inactive ? 0.6 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <Text style={[styles.label, { color: palette.fg }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touch + 12,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  label: { fontFamily: fonts.bodySemibold, fontSize: 16 },
});
