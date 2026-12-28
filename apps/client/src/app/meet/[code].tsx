import { brand } from '@perisai/config';
import { formatRange, formatTime, t, type CrewProfile } from '@perisai/shared';
import {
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
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { crewWord } from '@/lib/describe';

const CHECK = 'M5 12.5l4.5 4.5L19 7.5';
const LOCK = 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3';
const years = (n: number) => (n === 1 ? t('meet.yearOne') : t('meet.yearsSecurity', { count: n }));

function Profile({ p }: { p: CrewProfile }) {
  return (
    <Card>
      <View style={styles.who}>
        <Avatar initials={p.initials} size={56} />
        <View style={styles.flex}>
          <Text variant="heading">{p.name}</Text>
          <Text variant="caption" color={colors.brass}>
            {p.roleTitle}
          </Text>
        </View>
      </View>
      {p.bio ? <Text muted>{p.bio}</Text> : null}
      <View style={styles.stats}>
        <View style={styles.stat}>
          <Text variant="heading">{years(p.yearsSecurity)}</Text>
          <Text variant="caption" muted>
            {t('meet.inSecurity')}
          </Text>
        </View>
        <View style={styles.stat}>
          <Text variant="heading">{years(p.yearsCompany)}</Text>
          <Text variant="caption" muted>
            {t('meet.withCompany', { company: brand.companyName })}
          </Text>
        </View>
      </View>
      <View style={styles.chips}>
        {[...p.certifications, p.languages.join(', ')].filter(Boolean).map((c) => (
          <View key={c} style={styles.chip}>
            <Text variant="caption">{c}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

/** Meet your driver: who is coming, once ops has confirmed the crew. No ratings are shown. */
export default function Meet() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { api } = useAuth();
  const { data, error } = useLive(() => api.tripSummary(code), 15_000);
  const s = data?.summary;

  if (!s) {
    return (
      <Screen>
        <TopBar onBack={() => router.back()} backLabel={t('client.back')} />
        <Text muted>{error ? t('auth.network') : t('common.loading')}</Text>
      </Screen>
    );
  }

  const word = crewWord(s.service);
  const atDoor = formatTime(new Date(new Date(s.startsAt).getTime() - 15 * 60_000));
  const range = formatRange(s.startsAt, s.endsAt);
  const one = s.crew.length === 1 ? s.crew[0]! : null;
  const live = ['en_route', 'handover', 'in_progress'].includes(s.status);

  return (
    <Screen
      footer={
        s.crew.length ? (
          <Button
            label={live ? t('live.viewLive') : t('meet.viewTrip')}
            onPress={() => router.push(live ? `/trip/${s.code}` : `/job/${s.code}`)}
          />
        ) : undefined
      }
    >
      <TopBar
        onBack={() => router.back()}
        backLabel={t('client.back')}
        right={
          s.crew.length ? (
            <View style={styles.badge}>
              <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                <Path
                  d={CHECK}
                  stroke={colors.green}
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
              <Text variant="caption" color={colors.green}>
                {t('meet.confirmed')}
              </Text>
            </View>
          ) : undefined
        }
      />
      <Text variant="title" accessibilityRole="header">
        {one ? t('meet.title', { crew: word }) : t('meet.titleTeam')}
      </Text>
      {s.crew.length === 0 ? (
        <Text muted>{t('meet.waiting')}</Text>
      ) : (
        <>
          <Text muted>
            {one
              ? t('meet.when', { range, name: one.name.split(' ')[0]!, time: atDoor })
              : t('meet.whenTeam', { range, time: atDoor })}
          </Text>
          {s.crew.map((p) => (
            <Profile key={p.id} p={p} />
          ))}
          <View style={styles.note}>
            <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
              <Path
                d={LOCK}
                stroke={colors.muted}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
            <Text variant="caption" muted style={styles.flex}>
              {t('meet.live')}
            </Text>
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.greenSoft,
  },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stats: { flexDirection: 'row', gap: space.sm },
  stat: {
    flex: 1,
    gap: 2,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
