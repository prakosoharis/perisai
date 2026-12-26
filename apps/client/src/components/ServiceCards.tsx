import { SERVICES, t, type ServiceKey } from '@perisai/shared';
import { colors, fonts, radius, space, Text } from '@perisai/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/** Icons from the design: steering wheel, padlock, shield. */
const ICONS: Record<ServiceKey, string> = {
  private_driver:
    'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5zM3.6 11l6 1M14.4 12l6-1M12 14.5V21',
  secure_escort: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3M12 15v2',
  close_protection: 'M12 3l8 3v6c0 5-3.5 8-8 9c-4.5-1-8-4-8-9V6z',
};

export function ServiceCards({
  value,
  onChange,
}: {
  value: ServiceKey;
  onChange: (s: ServiceKey) => void;
}) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {SERVICES.map((s) => {
        const on = s === value;
        return (
          <Pressable
            key={s}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={t(`services.${s}`)}
            onPress={() => onChange(s)}
            style={({ pressed }) => [
              styles.card,
              {
                borderColor: on ? colors.brass : colors.border,
                backgroundColor: on ? colors.surfaceRaised : colors.surface,
              },
              pressed && !on && { opacity: 0.8 },
            ]}
          >
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
              <Path
                d={ICONS[s]}
                stroke={on ? colors.brass : colors.muted}
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
            <Text style={styles.title}>{t(`services.${s}`)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm },
  card: {
    flex: 1,
    minHeight: 86,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: space.md,
    justifyContent: 'space-between',
    gap: space.sm,
  },
  title: { fontFamily: fonts.bodySemibold, fontSize: 14, lineHeight: 18 },
});
