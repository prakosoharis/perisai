import type { AppNotification } from '@perisai/shared';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from './auth';
import { Text } from './Text';
import { colors, radius, space } from './tokens';
import { useLive } from './useLive';

const SHOW_MS = 7000;

/**
 * Shows new notices (job assigned, crew on the way, SOS acknowledged) as a
 * banner at the top of the app. Polls through useLive, like every live view;
 * real push notifications can be added on top later.
 */
export function NotificationCenter({ onOpen }: { onOpen: (n: AppNotification) => void }) {
  const { api } = useAuth();
  const { data } = useLive(() => api.notifications(), 5000);
  const [current, setCurrent] = useState<AppNotification | null>(null);
  const seen = useRef(new Set<number>());
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (current || !data) return;
    const next = [...data.notifications].reverse().find((n) => !seen.current.has(n.id));
    if (!next) return;
    seen.current.add(next.id);
    setCurrent(next);
    api.markNotificationsRead([next.id]).catch(() => undefined);
  }, [data, current, api]);

  useEffect(() => {
    if (!current) return;
    const id = setTimeout(() => setCurrent(null), SHOW_MS);
    return () => clearTimeout(id);
  }, [current]);

  if (!current) return null;
  const urgent = current.kind === 'sos_acknowledged' || current.kind === 'backup_needed';
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + space.sm }]}>
      <Pressable
        accessibilityRole="alert"
        accessibilityLabel={`${current.title}. ${current.body}`}
        onPress={() => {
          setCurrent(null);
          onOpen(current);
        }}
        style={({ pressed }) => [
          styles.banner,
          { borderColor: urgent ? colors.sos : colors.brass, opacity: pressed ? 0.9 : 1 },
        ]}
      >
        <View style={[styles.bar, { backgroundColor: urgent ? colors.sos : colors.brass }]} />
        <View style={styles.text}>
          <Text variant="bodyStrong">{current.title}</Text>
          <Text variant="caption" muted numberOfLines={3}>
            {current.body}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.lg, right: space.lg, zIndex: 2000, elevation: 8 },
  banner: {
    flexDirection: 'row',
    gap: space.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: space.md,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  bar: { width: 4, borderRadius: 2 },
  text: { flex: 1, gap: 2 },
});
