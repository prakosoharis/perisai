import { formatRange, formatTime, HANDOVER_SLOTS, t, type JobEventView } from '@perisai/shared';
import {
  AuthImage,
  Avatar,
  Button,
  Card,
  colors,
  radius,
  Screen,
  space,
  Text,
  TopBar,
  useAuth,
  useLive,
} from '@perisai/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { crewWord } from '@/lib/describe';
import { StyleSheet, View } from 'react-native';

function eventLabel(e: JobEventView, crewFirst: string): string {
  return t(`timeline.${e.type}`, { crew: e.by?.split(' ')[0] ?? crewFirst });
}

/** One job as its client sees it: crew, trip timeline and the car handover photos. */
export default function ClientJob() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { api } = useAuth();
  const { data, error } = useLive(() => api.job(code), 5000);
  const job = data?.job;

  if (!job) {
    return (
      <Screen>
        <TopBar onBack={() => router.back()} backLabel={t('client.back')} />
        <Text muted>{error ? t('auth.network') : t('common.loading')}</Text>
      </Screen>
    );
  }

  const crewFirst = job.crew[0]?.displayName.split(' ')[0] ?? '';
  const handover = job.handover;
  const photos = HANDOVER_SLOTS.map((slot) => handover?.photos.find((p) => p.slot === slot)).filter(
    Boolean,
  );

  return (
    <Screen>
      <TopBar
        title={t(`services.${job.service}`)}
        onBack={() => router.back()}
        backLabel={t('client.back')}
      />
      <Card>
        <View style={styles.between}>
          <Text variant="caption" muted>
            {t('requested.reference', { code: job.code })}
          </Text>
          <Text variant="caption" color={job.status === 'needs_crew' ? colors.brass : colors.green}>
            {job.status === 'needs_crew' ? t('bookingStatus.requested') : t(`status.${job.status}`)}
          </Text>
        </View>
        <Text variant="heading">{formatRange(job.startsAt, job.endsAt)}</Text>
        <Text variant="caption" muted>
          {`${t(`modes.${job.mode}`)} · ${job.pickupArea}`}
        </Text>
      </Card>

      {['en_route', 'handover', 'in_progress'].includes(job.status) ? (
        <Button label={t('live.viewLive')} onPress={() => router.push(`/trip/${job.code}`)} />
      ) : job.status === 'completed' ? (
        <Button
          label={t('client.tripSummary')}
          onPress={() => router.push(`/complete/${job.code}`)}
        />
      ) : job.status === 'scheduled' && job.crew.length ? (
        <Button
          label={t('client.meetCrew', { crew: crewWord(job.service) })}
          kind="secondary"
          onPress={() => router.push(`/meet/${job.code}`)}
        />
      ) : null}

      {job.crew.length ? (
        <Card>
          <Text variant="label" muted>
            {t('timeline.yourCrew')}
          </Text>
          {job.crew.map((c) => (
            <View key={c.id} style={styles.crew}>
              <Avatar initials={c.initials} size={40} />
              <View style={styles.flex}>
                <Text variant="bodyStrong">{c.displayName}</Text>
                <Text variant="caption" muted>
                  {c.roleTitle}
                </Text>
              </View>
            </View>
          ))}
        </Card>
      ) : null}

      <Card>
        <Text variant="label" muted>
          {t('timeline.title')}
        </Text>
        {job.events.length === 0 ? (
          <Text muted>{t('timeline.empty')}</Text>
        ) : (
          job.events.map((e, i) => (
            <View key={`${e.type}-${i}`} style={styles.event}>
              <View style={[styles.dot, i === job.events.length - 1 && styles.dotNow]} />
              <Text style={styles.flex}>{eventLabel(e, crewFirst)}</Text>
              <Text variant="caption" muted>
                {formatTime(e.at)}
              </Text>
            </View>
          ))
        )}
      </Card>

      {photos.length ? (
        <Card>
          <Text variant="label" muted>
            {t('timeline.photos')}
          </Text>
          <View style={styles.grid}>
            {photos.map((p) => (
              <View key={p!.slot} style={styles.photo}>
                <AuthImage
                  path={p!.path}
                  style={styles.photoImage}
                  accessibilityLabel={t(`handover.slots.${p!.slot}`)}
                />
                <Text variant="caption" muted>
                  {`${t(`handover.slots.${p!.slot}`)} · ${formatTime(p!.takenAt)}`}
                </Text>
              </View>
            ))}
          </View>
          {handover?.confirmedAt ? (
            <View style={styles.facts}>
              <View style={styles.flex}>
                <Text variant="label" muted>
                  {t('timeline.odometer')}
                </Text>
                <Text variant="bodyStrong">{`${handover.odometerKm?.toLocaleString('en-MY') ?? '—'} km`}</Text>
              </View>
              <View style={styles.flex}>
                <Text variant="label" muted>
                  {t('timeline.fuel')}
                </Text>
                <Text variant="bodyStrong">
                  {handover.fuel ? t(`handover.fuelLong.${handover.fuel}`) : '—'}
                </Text>
              </View>
            </View>
          ) : null}
          {handover?.marks ? (
            <View>
              <Text variant="label" muted>
                {t('timeline.marks')}
              </Text>
              <Text>{handover.marks}</Text>
            </View>
          ) : null}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.md,
  },
  crew: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  event: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 32 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.green },
  dotNow: { backgroundColor: colors.brass },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  photo: { width: '31.5%', gap: 4 },
  photoImage: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
  },
  facts: { flexDirection: 'row', gap: space.lg, marginTop: space.xs },
});
