import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { colors, space, touch } from './tokens';

/** A labelled row in a details card ("WHEN  Tue 30 Dec, 10:00 to 15:00   5 h"). Pressable when `onPress` is set. */
export function DetailRow({
  label,
  value,
  placeholder,
  aside,
  onPress,
  last,
}: {
  label: string;
  value?: string;
  placeholder?: string;
  aside?: string;
  onPress?: () => void;
  last?: boolean;
}) {
  const content = (
    <>
      <View style={styles.text}>
        <Text variant="label" muted>
          {label}
        </Text>
        <Text color={value ? colors.text : colors.muted} numberOfLines={2}>
          {value || placeholder}
        </Text>
      </View>
      {aside ? (
        <Text variant="caption" color={colors.brass}>
          {aside}
        </Text>
      ) : null}
    </>
  );
  const style = [styles.row, !last && styles.divider];
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value || placeholder || ''}`}
      onPress={onPress}
      style={({ pressed }) => [...style, pressed && { opacity: 0.75 }]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: touch + 16,
    paddingVertical: space.md,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  text: { flex: 1, gap: 2 },
});
