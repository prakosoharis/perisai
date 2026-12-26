import { Pressable, StyleSheet } from 'react-native';
import { Text } from './Text';
import { colors, fonts, radius, touch } from './tokens';

/** A selectable chip, e.g. "Me / Someone else / Children" or an area name. */
export function Pill({
  label,
  selected,
  onPress,
  accessibilityHint,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityHint?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.pill,
        {
          borderColor: selected ? colors.brass : colors.border,
          backgroundColor: selected ? colors.brassSoft : 'transparent',
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <Text style={styles.label} color={selected ? colors.brass : colors.muted}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: touch - 4,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontFamily: fonts.bodyMedium, fontSize: 14 },
});
