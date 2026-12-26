import { brand } from '@perisai/config';
import { formatRange, initials, t, type JobView } from '@perisai/shared';
import { Avatar, Button, Card, colors, ConnectionCard, Logo, Screen, space, Text, useAuth, useLive } from '@perisai/ui';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { API_URL } from '@/lib/config';

function BookingCard({ job }: { job: JobView }) {
  const crew = job.crew.map((c) => c.displayName).join(', ');
  return (
    <Card>
      <View style={styles.between}>
        <Text variant="bodyStrong">{t(`services.${job.service}`)}</Text>
        <Text variant="caption" color={colors.brass}>
          {t(`status.${job.status}`)}
        </Text>
      </View>
      <Text muted>{formatRange(job.startsAt, job.endsAt)}</Text>
      <Text variant="caption" muted>
        {`${t(`modes.${job.mode}`)} · ${job.pickupArea}${crew ? ` · ${crew}` : ''}`}
      </Text>
    </Card>
  );
}

export default function Home() {
  const { user, api, signOut } = useAuth();
  const { data, error } = useLive(() => api.jobs(), 5000);
  const firstName = user?.displayName.split(' ')[0] ?? '';

  return (
    <Screen
      footer={
        <View style={styles.licence}>
          <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
            <Path
              d="M12 3l8 3v6c0 5-3.5 8-8 9c-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5l4.5-5"
              stroke={colors.green}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
          <Text variant="caption" muted>
            {brand.licenceText}
          </Text>
        </View>
      }
    >
      <View style={styles.between}>
        <Logo />
        <Avatar initials={initials(user?.displayName ?? '')} size={44} />
      </View>

      <View style={styles.greeting}>
        <Text muted>{t('client.hello', { name: firstName })}</Text>
        <Text variant="title">How can we help today?</Text>
      </View>

      <Text variant="label" muted>
        Your bookings
      </Text>
      {data?.jobs.length ? (
        data.jobs.map((job) => <BookingCard key={job.id} job={job} />)
      ) : (
        <Text muted>{error ? t('auth.network') : data ? 'No upcoming bookings.' : t('common.loading')}</Text>
      )}

      <ConnectionCard apiUrl={API_URL} />
      <Text variant="caption" muted>
        {t('client.signedInAs', { name: user?.displayName ?? '' })}
      </Text>
      <Button label={t('common.signOut')} kind="secondary" onPress={signOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md },
  greeting: { gap: space.xs, marginTop: space.sm },
  licence: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
});
