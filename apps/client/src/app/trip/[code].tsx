import { formatTime, t, type JobView, type LiveTrip } from '@perisai/shared';
import {
  Avatar,
  confirmAsync,
  Button,
  Card,
  colors,
  fonts,
  notify,
  radius,
  space,
  Text,
  useAuth,
  useLive,
} from '@perisai/ui';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import TripMap from '@/components/TripMap';

const STALE_SECONDS = 120;

function headline(trip: LiveTrip, job: JobView | undefined): string {
  const crew = job?.crew[0]?.displayName.split(' ')[0] ?? '';
  if (!trip.next) return t('live.ended');
  const pickedUp = trip.next.seq > 1 || job?.status === 'in_progress';
  return pickedUp
    ? t('live.headingTo', {
        n: trip.next.seq,
        place: trip.next.label.replace(/^Stop \d+, /, '') || trip.next.area,
      })
    : t('live.onTheWay', { crew });
}

/** The client's live trip: map with the crew moving, next stop and ETA, crew card, share link and timeline. */
export default function LiveTripScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { api } = useAuth();
  const { data: live } = useLive(() => api.liveTrip(code), 4000);
  const { data: jobData } = useLive(() => api.job(code), 10_000);
  const [shared, setShared] = useState(false);
  const [now, setNow] = useState(Date.now());
  const trip = live?.trip;
  const job = jobData?.job;

  // The "updated N s ago" label ticks between polls.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const crew = job?.crew[0];
  const age = trip?.position
    ? Math.max(0, Math.round((now - new Date(trip.position.at).getTime()) / 1000))
    : null;
  const fresh = age !== null && age < STALE_SECONDS;

  async function emergency() {
    const ok = await confirmAsync(
      t('sos.confirmTitle'),
      t('sos.confirmBody'),
      t('sos.confirmOk'),
      t('sos.confirmCancel'),
    );
    if (!ok) return;
    try {
      await api.raiseSos({ job: code });
      router.push('/sos');
    } catch {
      notify(t('sos.failed'), t('live.emergencyBody'));
    }
  }

  async function shareTrip() {
    const { url } = await api.shareTrip(code);
    const message = t('live.shareMessage', { url });
    if (Platform.OS === 'web') {
      const nav = globalThis.navigator as Navigator | undefined;
      if (nav?.share) await nav.share({ text: message }).catch(() => undefined);
      else {
        await Clipboard.setStringAsync(url);
        notify(t('live.linkCopied'), t('live.linkCopiedBody'));
      }
    } else {
      await Share.share({ message });
    }
    setShared(true);
  }

  return (
    <View style={styles.screen}>
      <View style={styles.map}>
        {trip ? (
          <TripMap
            stops={trip.stops.map((s) => ({ lat: s.lat, lng: s.lng, label: s.label }))}
            position={trip.position ? { ...trip.position, initials: crew?.initials ?? '' } : null}
            nextIndex={trip.next ? trip.next.seq - 1 : null}
            dom={{ scrollEnabled: false, style: { flex: 1 } }}
          />
        ) : null}
        <SafeAreaView edges={['top']} style={styles.overlay} pointerEvents="box-none">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('client.back')}
            onPress={() => router.back()}
            style={styles.back}
          >
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
              <Path
                d="M15 5l-7 7l7 7"
                stroke={colors.text}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </Pressable>
          {trip?.position ? (
            <View style={styles.liveChip} accessibilityLiveRegion="polite">
              <View
                style={[styles.dot, { backgroundColor: fresh ? colors.green : colors.muted }]}
              />
              <Text variant="caption" style={styles.liveText}>
                {fresh
                  ? `${t('live.liveUpdated', { seconds: age ?? 0 })}${trip.position.source === 'simulated' ? ` · ${t('live.simulated')}` : ''}`
                  : t('live.lastSeen', { time: formatTime(trip.position.at) })}
              </Text>
            </View>
          ) : null}
        </SafeAreaView>
      </View>

      <SafeAreaView edges={['bottom']} style={styles.sheet}>
        <ScrollView contentContainerStyle={styles.sheetContent}>
          <View style={styles.handle} />
          {trip ? (
            <>
              <Text variant="heading" accessibilityRole="header">
                {headline(trip, job)}
              </Text>
              {trip.next?.etaMinutes ? (
                <Text color={colors.green}>{t('live.eta', { minutes: trip.next.etaMinutes })}</Text>
              ) : !trip.position && trip.live ? (
                <Text muted>{t('live.noPosition')}</Text>
              ) : null}
            </>
          ) : (
            <Text muted>{t('common.loading')}</Text>
          )}

          {crew ? (
            <View style={styles.crew}>
              <Avatar initials={crew.initials} size={48} />
              <View style={styles.flex}>
                <Text variant="bodyStrong">
                  {t('live.yourCrew', {
                    crew: crew.displayName,
                    role:
                      job?.service === 'private_driver'
                        ? t('book.crewWord.private_driver')
                        : t('book.crewWord.close_protection'),
                  })}
                </Text>
                <Text variant="caption" muted>
                  {crew.roleTitle}
                </Text>
              </View>
            </View>
          ) : null}

          <View style={styles.actions}>
            <Button
              kind="secondary"
              label={t('live.call')}
              style={styles.action}
              onPress={() => notify(t('live.callTitle'), t('live.callBody'))}
            />
            <Button
              kind="secondary"
              label={t('live.message')}
              style={styles.action}
              onPress={() => notify(t('live.callTitle'), t('live.callBody'))}
            />
            <Button
              kind={shared ? 'outline' : 'secondary'}
              label={shared ? t('live.shared') : t('live.share')}
              style={styles.action}
              onPress={shareTrip}
            />
          </View>

          {job?.events.length ? (
            <Card>
              {job.events.map((e, i) => (
                <View key={`${e.type}-${i}`} style={styles.event}>
                  <View style={[styles.eventDot, i === job.events.length - 1 && styles.eventNow]} />
                  <Text style={styles.flex}>
                    {t(`timeline.${e.type}`, { crew: e.by?.split(' ')[0] ?? '' })}
                  </Text>
                  <Text variant="caption" muted>
                    {formatTime(e.at)}
                  </Text>
                </View>
              ))}
              {trip?.stops
                .filter((s) => trip.next && s.seq >= trip.next.seq)
                .map((s) => (
                  <View key={s.seq} style={styles.event}>
                    <View style={[styles.eventDot, styles.eventLater]} />
                    <Text muted style={styles.flex}>
                      {s.label}
                    </Text>
                  </View>
                ))}
            </Card>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('live.emergency')}
              onPress={emergency}
              style={({ pressed }) => [styles.emergency, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.emergencyText}>{t('live.emergency')}</Text>
            </Pressable>
            <Button
              kind="secondary"
              label={t('live.summary')}
              style={styles.action}
              onPress={() => router.push(`/job/${code}`)}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  map: { height: '42%', minHeight: 260 },
  overlay: {
    // Above Leaflet's panes on the web (they use z-index up to 1000).
    zIndex: 1100,
    elevation: 4,
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(14, 22, 32, 0.85)',
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(14, 22, 32, 0.85)',
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  liveText: { fontFamily: fonts.bodySemibold, color: colors.text },
  dot: { width: 8, height: 8, borderRadius: 4 },
  sheet: {
    flex: 1,
    marginTop: -16,
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  sheetContent: { padding: space.xl, paddingTop: space.md, gap: space.lg },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  crew: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', gap: space.sm },
  action: { flex: 1, paddingHorizontal: 8 },
  event: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 30 },
  eventDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.green },
  eventNow: { backgroundColor: colors.brass },
  eventLater: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.muted },
  emergency: {
    flex: 1,
    minHeight: 56,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.sos,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emergencyText: { color: '#F08A80', fontFamily: fonts.bodySemibold, fontSize: 16 },
});
