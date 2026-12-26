import { areas } from '@perisai/config';
import { t, type SavedPlace } from '@perisai/shared';
import { colors, Pill, space, Text, TextField } from '@perisai/ui';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { PlaceDraft } from '@/lib/draft';

/**
 * Picks one place on the route: a saved place in one tap, or a typed address
 * with its area (the area is all crew see until the route unlocks).
 */
export function PlaceEditor({
  title,
  value,
  onChange,
  saved,
  onRemove,
}: {
  title: string;
  value: PlaceDraft | null;
  onChange: (p: PlaceDraft | null) => void;
  saved: SavedPlace[];
  onRemove?: () => void;
}) {
  const other = !!value && !value.placeId;
  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text variant="label" muted>
          {title}
        </Text>
        {onRemove ? (
          <Pressable accessibilityRole="button" onPress={onRemove} hitSlop={10}>
            <Text variant="caption" color={colors.brass}>
              {t('route.removeStop')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.pills}>
        {saved.map((p) => (
          <Pill
            key={p.id}
            label={p.label}
            selected={value?.placeId === p.id}
            onPress={() =>
              onChange({ placeId: p.id, label: p.label, address: p.address, area: p.area })
            }
          />
        ))}
        <Pill
          label={t('route.other')}
          selected={other}
          onPress={() => onChange(other ? value : { address: '', area: value?.area ?? '' })}
        />
      </View>
      {value?.placeId ? (
        <Text variant="caption" muted>
          {value.address}
        </Text>
      ) : null}
      {other ? (
        <>
          <TextField
            label={t('route.address')}
            placeholder={t('route.addressPlaceholder')}
            value={value.address}
            onChangeText={(address) => onChange({ ...value, address })}
            autoCapitalize="words"
            returnKeyType="done"
          />
          <Text variant="label" muted>
            {t('route.area')}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.areas}
          >
            {areas.map((a) => (
              <Pill
                key={a.key}
                label={a.name}
                selected={value.area === a.key}
                onPress={() => onChange({ ...value, area: a.key })}
              />
            ))}
          </ScrollView>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  areas: { gap: space.sm, paddingRight: space.xl },
});
