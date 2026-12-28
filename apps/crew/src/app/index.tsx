import { initials, t } from '@perisai/shared';
import {
  Avatar,
  Button,
  colors,
  ConnectionCard,
  fonts,
  Screen,
  space,
  Text,
  useAuth,
  useLive,
} from '@perisai/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { JobSummary } from '@/components/JobSummary';
import { API_URL } from '@/lib/config';
import { useLocationSharing } from '@/lib/location';

export default function Home() {
  const { user, api, signOut, setUser } = useAuth();
  const { data, error } = useLive(() => api.jobs(), 5000);
  const [switching, setSwitching] = useState(false);
  const onDuty = !!user?.onDuty;
  const liveJob =
    data?.jobs.some((j) => ['en_route', 'handover', 'in_progress'].includes(j.status)) ?? false;
  const location = useLocationSharing(onDuty && liveJob);

  async function toggleDuty() {
    setSwitching(true);
    try {
      const res = await api.setDuty(!onDuty);
      setUser(res.user);
    } finally {
      setSwitching(false);
    }
  }

  return (
    <Screen>
      <View style={styles.header}>
        <Avatar initials={initials(user?.displayName ?? '')} size={48} />
        <View style={styles.headerText}>
          <Text variant="heading">{user?.displayName}</Text>
          <Text variant="caption" muted>
            {t('crew.crewId', { code: user?.crewCode ?? '' })}
          </Text>
        </View>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: onDuty, busy: switching }}
          accessibilityLabel={t('crew.duty')}
          accessibilityHint={onDuty ? t('crew.goOffDuty') : t('crew.goOnDuty')}
          disabled={switching}
          onPress={toggleDuty}
          style={({ pressed }) => [
            styles.duty,
            {
              borderColor: onDuty ? colors.green : colors.border,
              opacity: pressed || switching ? 0.7 : 1,
            },
          ]}
        >
          <View style={[styles.dot, { backgroundColor: onDuty ? colors.green : colors.muted }]} />
          <Text
            variant="caption"
            color={onDuty ? colors.green : colors.muted}
            style={styles.dutyText}
          >
            {onDuty ? t('crew.onDuty') : t('crew.offDuty')}
          </Text>
        </Pressable>
      </View>

      {location.sharing ? (
        <View style={styles.sharing} accessibilityLiveRegion="polite">
          <View style={[styles.dot, { backgroundColor: colors.green }]} />
          <Text variant="caption" color={colors.green} style={styles.flex}>
            {t('crew.sharingLocation')}
          </Text>
        </View>
      ) : location.denied ? (
        <Text variant="caption" color={colors.danger}>
          {t('crew.locationNeeded')}
        </Text>
      ) : null}

      <Text variant="label" muted>
        {t('crew.myJobs')}
      </Text>
      {data?.jobs.length ? (
        data.jobs.map((job) => (
          <Pressable
            key={job.id}
            accessibilityRole="button"
            accessibilityLabel={`${t(`services.${job.service}`)}, ${job.code}`}
            onPress={() => router.push(`/job/${job.code}`)}
            style={({ pressed }) => pressed && { opacity: 0.85 }}
          >
            <JobSummary job={job} compact />
          </Pressable>
        ))
      ) : (
        <Text muted>
          {error ? t('auth.network') : data ? t('crew.noJobs') : t('common.loading')}
        </Text>
      )}

      <ConnectionCard apiUrl={API_URL} />
      <Button label={t('common.signOut')} kind="secondary" onPress={signOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headerText: { flex: 1 },
  duty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    minHeight: 44,
  },
  dutyText: { fontFamily: fonts.bodySemibold },
  dot: { width: 8, height: 8, borderRadius: 4 },
  flex: { flex: 1 },
  sharing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.greenSoft,
    borderRadius: 12,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
});
