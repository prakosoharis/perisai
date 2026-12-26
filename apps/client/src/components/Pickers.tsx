import {
  addDays,
  formatDay,
  hhmmOf,
  klDateTime,
  minutesOf,
  t,
  type StringKey,
} from '@perisai/shared';
import { colors, fonts, radius, space, Text, touch } from '@perisai/ui';
import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

/**
 * Date and time pickers drawn in JavaScript, in the app's own style. They need
 * no native module, so they ship to installed builds with an over-the-air update.
 */

function Chip({
  top,
  main,
  selected,
  onPress,
  width,
  label,
}: {
  top?: string;
  main: string;
  selected: boolean;
  onPress: () => void;
  width: number;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          width,
          borderColor: selected ? colors.brass : colors.border,
          backgroundColor: selected ? colors.brassSoft : colors.surface,
        },
        pressed && !selected && { opacity: 0.8 },
      ]}
    >
      {top ? (
        <Text variant="caption" color={selected ? colors.brass : colors.muted}>
          {top}
        </Text>
      ) : null}
      <Text style={styles.main} color={selected ? colors.brass : colors.text}>
        {main}
      </Text>
    </Pressable>
  );
}

const DATE_W = 68;
const TIME_W = 72;
const GAP = space.sm;

/** A row of dates from `first`, `count` days long. */
export function DateStrip({
  value,
  onChange,
  first,
  count,
}: {
  value: string;
  onChange: (date: string) => void;
  first: string;
  count: number;
}) {
  const dates = useMemo(
    () => Array.from({ length: count }, (_, i) => addDays(first, i)),
    [first, count],
  );
  const index = Math.max(0, dates.indexOf(value));
  return (
    <FlatList
      horizontal
      data={dates}
      keyExtractor={(d) => d}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.list}
      initialScrollIndex={Math.max(0, index - 1)}
      getItemLayout={(_, i) => ({ length: DATE_W + GAP, offset: (DATE_W + GAP) * i, index: i })}
      renderItem={({ item }) => {
        const [weekday, day, month] = formatDay(klDateTime(item, '12:00')).split(' ');
        return (
          <Chip
            width={DATE_W}
            top={weekday}
            main={`${day} ${month}`}
            label={formatDay(klDateTime(item, '12:00'))}
            selected={item === value}
            onPress={() => onChange(item)}
          />
        );
      }}
    />
  );
}

const TIMES = Array.from({ length: 96 }, (_, i) => hhmmOf(i * 15));

/** A row of times in 15-minute steps. */
export function TimeStrip({
  value,
  onChange,
}: {
  value: string;
  onChange: (time: string) => void;
}) {
  const index = Math.max(0, TIMES.indexOf(hhmmOf(Math.round(minutesOf(value) / 15) * 15)));
  return (
    <FlatList
      horizontal
      data={TIMES}
      keyExtractor={(d) => d}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.list}
      initialScrollIndex={Math.max(0, index - 1)}
      getItemLayout={(_, i) => ({ length: TIME_W + GAP, offset: (TIME_W + GAP) * i, index: i })}
      renderItem={({ item }) => (
        <Chip
          width={TIME_W}
          main={item}
          label={item}
          selected={item === value}
          onPress={() => onChange(item)}
        />
      )}
    />
  );
}

/** Seven day toggles, Monday first. */
export function WeekdayPicker({
  value,
  onChange,
}: {
  value: number[];
  onChange: (days: number[]) => void;
}) {
  return (
    <View style={styles.weekdays}>
      {[1, 2, 3, 4, 5, 6, 7].map((d) => {
        const on = value.includes(d);
        const short = t(`when.weekday.d${d}` as StringKey);
        return (
          <Pressable
            key={d}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={t(`when.weekdayLong.d${d}` as StringKey)}
            onPress={() => onChange(on ? value.filter((x) => x !== d) : [...value, d])}
            style={[
              styles.weekday,
              {
                borderColor: on ? colors.brass : colors.border,
                backgroundColor: on ? colors.brass : 'transparent',
              },
            ]}
          >
            <Text style={styles.weekdayText} color={on ? colors.onBrass : colors.muted}>
              {short.slice(0, 2)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: GAP, paddingRight: space.xl },
  chip: {
    minHeight: touch + 8,
    borderWidth: 1,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.sm,
  },
  main: { fontFamily: fonts.bodySemibold, fontSize: 15 },
  weekdays: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  weekday: {
    flex: 1,
    minHeight: touch,
    borderWidth: 1,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayText: { fontFamily: fonts.bodySemibold, fontSize: 14 },
});
