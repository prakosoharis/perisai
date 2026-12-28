import {
  formatDay,
  formatMoney,
  formatRange,
  formatTime,
  t,
  type BookingSummary,
  type PastTrip,
} from '@perisai/shared';
import { Card, colors, Screen, space, Text, TopBar, useAuth, useLive } from '@perisai/ui';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

function BookingCard({ b }: { b: BookingSummary }) {
  const crew = b.next?.crew.length ? b.next.crew.join(', ') : null;
  return (
    <Card highlight={b.status === 'requested'}>
      <View style={styles.between}>
        <Text variant="bodyStrong">{t(`services.${b.service}`)}</Text>
        <Text variant="caption" color={b.status === 'confirmed' ? colors.green : colors.brass}>
          {t(`bookingStatus.${b.status}`)}
        </Text>
      </View>
      {b.next ? <Text>{formatRange(b.next.startsAt, b.next.endsAt)}</Text> : null}
      <Text variant="caption" muted>
        {[
          t(`modes.${b.mode}`),
          b.pickupArea,
          b.jobCount > 1 ? t('requested.trips', { count: b.jobCount }) : null,
          crew,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <View style={styles.between}>
        <Text variant="caption" muted>
          {b.next ? t('requested.reference', { code: b.next.code }) : ''}
        </Text>
        <Text variant="bodyStrong">{formatMoney(b.estimate, { whole: true })}</Text>
      </View>
    </Card>
  );
}

function PastCard({ p }: { p: PastTrip }) {
  const status = p.invoice
    ? p.invoice.status === 'paid'
      ? t('client.paid')
      : t('client.unpaid')
    : t('client.coveredByPlan');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t(`services.${p.service}`)}, ${p.code}, ${status}`}
      onPress={() => router.push(`/complete/${p.code}`)}
      style={({ pressed }) => pressed && { opacity: 0.85 }}
    >
      <Card highlight={p.invoice?.status === 'unpaid'}>
        <View style={styles.between}>
          <Text variant="bodyStrong">{t(`services.${p.service}`)}</Text>
          <Text
            variant="caption"
            color={p.invoice?.status === 'unpaid' ? colors.brass : colors.green}
          >
            {status}
          </Text>
        </View>
        <Text variant="caption" muted>
          {`${formatDay(p.completedAt)}, ${formatTime(p.completedAt)} · ${p.code}`}
        </Text>
        {p.invoice ? (
          <View style={styles.between}>
            <Text variant="caption" muted>
              {p.invoice.number}
            </Text>
            <Text variant="bodyStrong">{formatMoney(p.invoice.total)}</Text>
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}

export default function Bookings() {
  const { api } = useAuth();
  const { data, error } = useLive(() => api.bookings(), 5000);
  return (
    <Screen>
      <TopBar
        title={t('client.myBookings')}
        onBack={() => router.back()}
        backLabel={t('client.back')}
      />
      {data?.bookings.length ? (
        data.bookings.map((b) =>
          b.next ? (
            <Pressable
              key={b.id}
              accessibilityRole="button"
              accessibilityLabel={`${t(`services.${b.service}`)}, ${b.next.code}`}
              onPress={() =>
                router.push(
                  b.next!.crew.length && b.next!.status === 'scheduled'
                    ? `/meet/${b.next!.code}`
                    : `/job/${b.next!.code}`,
                )
              }
              style={({ pressed }) => pressed && { opacity: 0.85 }}
            >
              <BookingCard b={b} />
            </Pressable>
          ) : (
            <BookingCard key={b.id} b={b} />
          ),
        )
      ) : (
        <Text muted>
          {error ? t('auth.network') : data ? t('client.noBookings') : t('common.loading')}
        </Text>
      )}
      {data?.past.length ? (
        <>
          <Text variant="label" muted style={styles.section}>
            {t('client.pastTrips')}
          </Text>
          {data.past.map((p) => (
            <PastCard key={p.code} p={p} />
          ))}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.md },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.md,
  },
});
