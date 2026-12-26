import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { colors, fonts, radius, touch } from './tokens';

/** One choice out of a few, shown side by side ("By the hour / Single trip / Repeat"). */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
}) {
  return (
    <View style={styles.track} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.key)}
            style={({ pressed }) => [
              styles.segment,
              {
                backgroundColor: on ? colors.brass : 'transparent',
                opacity: pressed && !on ? 0.7 : 1,
              },
            ]}
          >
            <Text style={styles.label} color={on ? colors.onBrass : colors.muted} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    minHeight: touch,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  label: { fontFamily: fonts.bodySemibold, fontSize: 14 },
});
