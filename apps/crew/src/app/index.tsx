import { formatRange, formatTime, initials, t, type JobView } from '@perisai/shared';
import { Avatar, Button, Card, colors, ConnectionCard, fonts, Screen, space, Text, useAuth, useLive } from '@perisai/ui';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { API_URL } from '@/lib/config';

function JobCard({ job }: { job: JobView }) {
  return (
    <Card highlight={job.status === 'in_progress'}>
      <View style={styles.between}>
        <View style={styles.chip}>
          <Text variant="caption" color={colors.brass} style={styles.chipText}>
            {t(`services.${job.service}`)}
          </Text>
        </View>
        <Text variant="caption" muted>
          {`${job.code}, ${t(`modes.${job.mode}`).toLowerCase()}`}
        </Text>
      </View>
      <Text variant="heading">{formatRange(job.startsAt, job.endsAt)}</Text>
      <View style={styles.grid}>
        <View style={styles.cell}>
          <Text variant="label" muted>
            Client
          </Text>
          <Text variant="bodyStrong">{job.clientLabel}</Text>
        </View>
        <View style={styles.cell}>
          <Text variant="label" muted>
            Dress code
          </Text>
          <Text variant="bodyStrong">{job.dressCode ?? '—'}</Text>
        </View>
      </View>
      <View style={[styles.lock, job.routeLocked ? styles.lockOn : styles.lockOff]}>
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
          <Path
            d={job.routeLocked ? 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3' : 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 5.8-1'}
            stroke={job.routeLocked ? colors.brass : colors.green}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
        <View style={styles.lockText}>
          <Text variant="bodyStrong">
            {job.routeLocked
              ? t('crew.routeLocked', { time: formatTime(job.routeUnlocksAt) })
              : 'Full route unlocked'}
          </Text>
          <Text variant="caption" muted>
            {job.routeLocked
              ? `For the client's safety you see the pickup area only: ${job.pickupArea}.`
              : `Pickup: ${job.pickupArea}`}
          </Text>
        </View>
      </View>
    </Card>
  );
}

export default function Home() {
  const { user, api, signOut } = useAuth();
  const { data, error } = useLive(() => api.jobs(), 5000);

  return (
    <Screen>
      <View style={styles.header}>
        <Avatar initials={initials(user?.displayName ?? '')} size={48} />
        <View style={styles.headerText}>
          <Text variant="heading">{user?.displayName}</Text>
          <Text variant="caption" muted>{`Crew ID ${user?.crewCode ?? ''}`}</Text>
        </View>
        <View style={[styles.duty, { borderColor: user?.onDuty ? colors.green : colors.border }]}>
          <View style={[styles.dot, { backgroundColor: user?.onDuty ? colors.green : colors.muted }]} />
          <Text variant="caption" color={user?.onDuty ? colors.green : colors.muted} style={styles.dutyText}>
            {user?.onDuty ? t('crew.onDuty') : t('crew.offDuty')}
          </Text>
        </View>
      </View>

      <Text variant="label" muted>
        {t('crew.myJobs')}
      </Text>
      {data?.jobs.length ? (
        data.jobs.map((job) => <JobCard key={job.id} job={job} />)
      ) : (
        <Text muted>{error ? t('auth.network') : data ? t('crew.noJobs') : t('common.loading')}</Text>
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
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chip: { backgroundColor: colors.brassSoft, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontFamily: fonts.bodySemibold },
  grid: { flexDirection: 'row', gap: space.lg, marginTop: space.xs },
  cell: { flex: 1, gap: 2 },
  lock: { flexDirection: 'row', gap: space.md, borderWidth: 1, borderRadius: 12, padding: space.md, marginTop: space.sm },
  lockOn: { borderColor: colors.brassBorder, borderStyle: 'dashed' },
  lockOff: { borderColor: colors.border },
  lockText: { flex: 1, gap: 2 },
});
