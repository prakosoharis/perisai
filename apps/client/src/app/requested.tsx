import { formatMoney, formatRange, t } from '@perisai/shared';
import { Button, Card, colors, fonts, Screen, space, Text } from '@perisai/ui';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { crewWord } from '@/lib/describe';
import { useDraft } from '@/lib/draft';

/** Shown right after a booking is made, until ops confirms the crew. */
export default function Requested() {
  const { lastBooking: b } = useDraft();
  return (
    <Screen
      footer={
        <>
          <Button label={t('requested.backToBook')} onPress={() => router.dismissTo('/')} />
          <Button
            kind="secondary"
            label={t('requested.viewBookings')}
            onPress={() => router.replace('/bookings')}
          />
        </>
      }
    >
      <View style={styles.hero}>
        <View style={styles.check}>
          <Svg width={28} height={28} viewBox="0 0 24 24" fill="none">
            <Path
              d="M5 12.5l4.5 4.5L19 7.5"
              stroke={colors.background}
              strokeWidth={2.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
        <Text variant="title" accessibilityRole="header">
          {t('requested.title')}
        </Text>
        {b ? <Text muted>{t('requested.body', { crew: crewWord(b.service) })}</Text> : null}
      </View>

      {b ? (
        <Card>
          <View style={styles.between}>
            <Text variant="bodyStrong">{t(`services.${b.service}`)}</Text>
            <Text variant="caption" color={colors.brass}>
              {t(`bookingStatus.${b.status}`)}
            </Text>
          </View>
          {b.next ? <Text>{formatRange(b.next.startsAt, b.next.endsAt)}</Text> : null}
          <Text variant="caption" muted>
            {[
              t(`modes.${b.mode}`),
              b.pickupArea,
              b.jobCount > 1 ? t('requested.trips', { count: b.jobCount }) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <View style={[styles.between, styles.total]}>
            <Text variant="caption" muted>
              {b.next ? t('requested.reference', { code: b.next.code }) : ''}
            </Text>
            <Text style={styles.price}>{formatMoney(b.estimate, { whole: true })}</Text>
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: space.md, marginTop: space.xl },
  check: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.md,
  },
  total: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: space.sm,
    marginTop: space.xs,
  },
  price: { fontFamily: fonts.heading, fontSize: 20, color: colors.text },
});
