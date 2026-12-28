import {
  addDays,
  formatDay,
  formatMoney,
  formatTime,
  klDateString,
  RETURN_SLOTS,
  t,
} from '@perisai/shared';
import {
  AuthImage,
  Button,
  Card,
  colors,
  radius,
  Screen,
  space,
  Text,
  TextField,
  TopBar,
  touch,
  useAuth,
  useLive,
} from '@perisai/ui';
import * as Linking from 'expo-linking';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { crewWord } from '@/lib/describe';
import { useDraft } from '@/lib/draft';
import { uuid } from '@/lib/uuid';

const CHECK = 'M5 12.5l4.5 4.5L19 7.5';
const STAR = 'M12 3l2.7 5.6l6.1 0.9l-4.4 4.3l1 6.1L12 17l-5.4 2.9l1-6.1L3.2 9.5l6.1-0.9z';

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text variant="caption" muted>
        {label}
      </Text>
      <Text variant="bodyStrong">{value}</Text>
    </View>
  );
}

/** Trip complete: the car return report, the invoice (PDF, FPX), a private rating and the preferred driver. */
export default function TripComplete() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { api } = useAuth();
  const { update } = useDraft();
  const { data, error, refresh } = useLive(() => api.tripSummary(code), 15_000);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [preferred, setPreferred] = useState<boolean | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const s = data?.summary;

  // Back from the FPX screens: show the invoice as paid straight away.
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  if (!s) {
    return (
      <Screen>
        <TopBar onBack={() => router.back()} backLabel={t('client.back')} />
        <Text muted>{error ? t('auth.network') : t('common.loading')}</Text>
      </Screen>
    );
  }

  const first = s.crew[0];
  const firstName = first?.name.split(' ')[0] ?? '';
  const word = crewWord(s.service);
  const report = s.returnReport;
  const invoice = s.invoice;
  const isPreferred = preferred ?? s.preferred;
  const when = s.completedAt ? `${formatDay(s.completedAt)}, ${formatTime(s.completedAt)}` : '';

  async function openPdf(id: string) {
    setMessage(null);
    // A browser only lets a page open a tab straight from the tap, so open it first.
    const tab = Platform.OS === 'web' ? window.open('', '_blank') : null;
    try {
      const { url } = await api.invoicePdfLink(id);
      if (tab) tab.location.href = url;
      else if (Platform.OS === 'web') window.location.href = url;
      else await Linking.openURL(url);
    } catch {
      tab?.close();
      setMessage(t('complete.pdfFailed'));
    }
  }

  async function sendRating() {
    if (!stars) return;
    setSending(true);
    try {
      await api.rateTrip(code, { stars, comment: comment.trim() || undefined });
      await refresh();
    } catch {
      setMessage(t('auth.network'));
    } finally {
      setSending(false);
    }
  }

  async function togglePreferred() {
    const next = !isPreferred;
    setPreferred(next);
    try {
      await api.setPreferred(code, next);
    } catch {
      setPreferred(!next);
      setMessage(t('auth.network'));
    }
  }

  function bookAgain() {
    update({
      requestId: uuid(),
      service: s!.service,
      mode: s!.mode === 'repeat' ? 'hourly' : s!.mode,
      hourly: {
        date: addDays(klDateString(new Date()), 1),
        start: formatTime(s!.startsAt),
        end: formatTime(s!.endsAt),
      },
    });
    router.dismissTo('/');
  }

  if (s.status !== 'completed') {
    return (
      <Screen>
        <TopBar onBack={() => router.back()} backLabel={t('client.back')} />
        <Text muted>{t('complete.notYet')}</Text>
      </Screen>
    );
  }

  const rated = s.rating !== null;
  const shownStars = rated ? s.rating! : stars;

  return (
    <Screen>
      <TopBar onBack={() => router.back()} backLabel={t('client.back')} />
      <View style={styles.header}>
        <View style={styles.tick}>
          <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
            <Path
              d={CHECK}
              stroke={colors.background}
              strokeWidth={2.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
        <View style={styles.flex}>
          <Text variant="title" accessibilityRole="header">
            {t('complete.title')}
          </Text>
          <Text variant="caption" muted>
            {report ? t('complete.subtitle', { when }) : t('complete.subtitleNoCar', { when })}
          </Text>
        </View>
      </View>

      {report ? (
        <Card>
          <View style={styles.between}>
            <Text variant="label" muted>
              {t('complete.returnReport')}
            </Text>
            <Text variant="caption" color={report.newMarks ? colors.brass : colors.green}>
              {report.newMarks ? t('complete.newMarks') : t('complete.noNewMarks')}
            </Text>
          </View>
          <View style={styles.photos}>
            {RETURN_SLOTS.map((slot) => {
              const p = report.photos.find((x) => x.slot === slot);
              return (
                <View key={slot} style={styles.photo}>
                  {p ? (
                    <AuthImage
                      path={p.path}
                      style={styles.photoImage}
                      accessibilityLabel={`${t(`handover.slots.${slot}`)}, ${formatTime(p.takenAt)}`}
                    />
                  ) : (
                    <View style={styles.photoImage} />
                  )}
                  <Text variant="caption" muted style={styles.centre}>
                    {t(`handover.slots.${slot}`)}
                  </Text>
                </View>
              );
            })}
          </View>
          {report.newMarks ? <Text>{report.newMarks}</Text> : null}
          <View style={styles.facts}>
            <Fact
              label={t('complete.fuel')}
              value={
                report.fuelAtHandover && report.fuelAtHandover !== report.fuel
                  ? t('complete.fuelChange', {
                      from: t(`handover.fuelLevels.${report.fuelAtHandover}`),
                      to: t(`handover.fuelLevels.${report.fuel}`),
                    })
                  : t(`handover.fuelLevels.${report.fuel}`)
              }
            />
            <Fact
              label={t('complete.distance')}
              value={report.distanceKm !== null ? `${report.distanceKm} km` : '—'}
            />
            <Fact label={t('complete.keysHanded')} value={formatTime(report.keysHandedAt)} />
          </View>
        </Card>
      ) : null}

      {invoice ? (
        <Card highlight={invoice.status === 'unpaid'}>
          <View style={styles.between}>
            <View style={styles.flex}>
              <Text variant="bodyStrong">{t('complete.invoice', { number: invoice.number })}</Text>
              <Text variant="caption" muted>
                {invoice.status === 'paid' && invoice.paidAt
                  ? t('complete.paidOn', {
                      when: `${formatDay(invoice.paidAt)}, ${formatTime(invoice.paidAt)}`,
                    })
                  : t('complete.invoiceSent')}
              </Text>
            </View>
            <View
              style={[
                styles.status,
                invoice.status === 'paid' ? styles.statusPaid : styles.statusDue,
              ]}
            >
              <Text
                variant="caption"
                color={invoice.status === 'paid' ? colors.green : colors.brass}
              >
                {invoice.status === 'paid' ? t('client.paid') : t('client.unpaid')}
              </Text>
            </View>
          </View>
          {invoice.lines.map((l, i) => (
            <View key={i} style={styles.line}>
              <Text style={styles.flex} muted>
                {l.label}
              </Text>
              <Text>{formatMoney(l.amount)}</Text>
            </View>
          ))}
          <View style={[styles.line, styles.totalLine]}>
            <Text variant="bodyStrong" style={styles.flex}>
              {t('complete.total')}
            </Text>
            <Text variant="heading">{formatMoney(invoice.total)}</Text>
          </View>
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button
                label={t('complete.downloadPdf')}
                kind="secondary"
                onPress={() => openPdf(invoice.id)}
              />
            </View>
            <View style={styles.flex}>
              {invoice.status === 'paid' ? (
                <View style={styles.paid}>
                  <Text variant="bodyStrong" color={colors.background}>
                    {t('complete.paid')}
                  </Text>
                </View>
              ) : (
                <Button
                  label={t('complete.payFpx')}
                  onPress={() => router.push(`/pay/${s.code}`)}
                />
              )}
            </View>
          </View>
        </Card>
      ) : s.coveredByPlan ? (
        <Card>
          <Text muted>{t('complete.coveredByPlan')}</Text>
        </Card>
      ) : null}

      {message ? (
        <Text variant="caption" color={colors.danger} accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}

      {first ? (
        <Card>
          <Text variant="bodyStrong">
            {s.crew.length === 1
              ? t('complete.howWas', { name: firstName })
              : t('complete.howWasTeam')}
          </Text>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable
                key={n}
                accessibilityRole="button"
                accessibilityLabel={t('complete.rate', { n })}
                accessibilityState={{ selected: n <= shownStars, disabled: rated }}
                disabled={rated}
                onPress={() => setStars(n)}
                style={styles.star}
              >
                <Svg
                  width={30}
                  height={30}
                  viewBox="0 0 24 24"
                  fill={n <= shownStars ? colors.brass : 'none'}
                >
                  <Path d={STAR} stroke={colors.brass} strokeWidth={1.5} strokeLinejoin="round" />
                </Svg>
              </Pressable>
            ))}
          </View>
          {rated ? (
            <Text variant="caption" muted>
              {t('complete.thanks')}
            </Text>
          ) : stars > 0 ? (
            <>
              <TextField
                label={t('complete.commentLabel')}
                value={comment}
                onChangeText={setComment}
                placeholder={t('complete.commentPlaceholder')}
                multiline
                maxLength={500}
              />
              <Button
                label={t('complete.sendRating')}
                kind="secondary"
                loading={sending}
                onPress={sendRating}
              />
            </>
          ) : null}
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: isPreferred }}
            accessibilityLabel={t('complete.preferred', { name: firstName, crew: word })}
            onPress={togglePreferred}
            style={({ pressed }) => [styles.toggleRow, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.flex}>
              {t('complete.preferred', { name: firstName, crew: word })}
            </Text>
            <View style={[styles.track, isPreferred && styles.trackOn]}>
              <View style={[styles.knob, isPreferred && styles.knobOn]} />
            </View>
          </Pressable>
        </Card>
      ) : null}

      <Pressable
        accessibilityRole="button"
        onPress={bookAgain}
        style={({ pressed }) => [styles.again, pressed && { opacity: 0.7 }]}
      >
        <Text variant="bodyStrong" color={colors.brass}>
          {t('complete.bookAgain')}
        </Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centre: { textAlign: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  tick: {
    width: 48,
    height: 48,
    borderRadius: 24,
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
  photos: { flexDirection: 'row', gap: space.sm },
  photo: { flex: 1, gap: 4 },
  photoImage: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
  },
  facts: { flexDirection: 'row', gap: space.sm },
  fact: {
    flex: 1,
    gap: 2,
    padding: space.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
  },
  status: { paddingHorizontal: space.md, paddingVertical: 4, borderRadius: radius.pill },
  statusDue: { backgroundColor: colors.brassSoft },
  statusPaid: { backgroundColor: colors.greenSoft },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: space.md, paddingVertical: 2 },
  totalLine: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: space.sm,
    marginTop: space.xs,
  },
  buttons: { flexDirection: 'row', gap: space.sm },
  paid: {
    minHeight: touch + 12,
    borderRadius: radius.md,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stars: { flexDirection: 'row', gap: space.xs },
  star: { minWidth: touch, minHeight: touch, alignItems: 'center', justifyContent: 'center' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch },
  track: {
    width: 46,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#2E3D50',
    padding: 3,
    justifyContent: 'center',
  },
  trackOn: { backgroundColor: colors.green },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.text },
  knobOn: { alignSelf: 'flex-end' },
  again: { minHeight: touch, alignItems: 'center', justifyContent: 'center' },
});
