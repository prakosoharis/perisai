import { isLive, nextCrewActions } from '@perisai/rules';
import {
  formatMoney,
  formatTime,
  t,
  type CrewAction,
  type JobView,
  type StringKey,
} from '@perisai/shared';
import {
  Button,
  Card,
  colors,
  fonts,
  radius,
  Screen,
  space,
  Text,
  TopBar,
  touch,
  useAuth,
  useLive,
} from '@perisai/ui';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Location from 'expo-location';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { JobSummary } from '@/components/JobSummary';
import { useRaiseSos } from '@/lib/sos';

const LOCK = 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3';
const CHECK = 'M5 12.5l4.5 4.5L19 7.5';

function progressOf(job: JobView) {
  return {
    status: job.status,
    startsAt: new Date(job.startsAt),
    needsHandover: job.handover !== null,
    events: job.events.map((e) => e.type),
    photos: job.handover?.photos.length ?? 0,
  };
}

function ChecklistRow({
  label,
  done,
  aside,
  onPress,
}: {
  label: string;
  done: boolean;
  aside?: string;
  onPress?: () => void;
}) {
  const body = (
    <>
      <View style={[styles.tick, done && styles.tickDone]}>
        {done ? (
          <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
            <Path
              d={CHECK}
              stroke={colors.background}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        ) : null}
      </View>
      <Text style={styles.checkLabel} color={done ? colors.muted : colors.text}>
        {label}
      </Text>
      {aside ? (
        <Text variant="bodyStrong" color={colors.brass}>
          {aside}
        </Text>
      ) : null}
    </>
  );
  if (!onPress) return <View style={styles.checkRow}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}${aside ? `, ${aside}` : ''}`}
      onPress={onPress}
      style={({ pressed }) => [styles.checkRow, styles.checkRowActive, pressed && { opacity: 0.8 }]}
    >
      {body}
    </Pressable>
  );
}

async function position(): Promise<{ lat: number; lng: number } | undefined> {
  try {
    const { granted } = await Location.getForegroundPermissionsAsync();
    if (!granted) return undefined;
    const last = await Location.getLastKnownPositionAsync({ maxAge: 300_000 });
    return last ? { lat: last.coords.latitude, lng: last.coords.longitude } : undefined;
  } catch {
    return undefined;
  }
}

export default function JobScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { api } = useAuth();
  const { data, error, refresh } = useLive(() => api.job(code), 5000);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const job = data?.job;
  const { raise: raiseSos, sending: sendingSos } = useRaiseSos(code);
  const showExpenses = !!data && (isLive(data.job.status) || data.job.status === 'completed');
  const { data: expenseData, refresh: refreshExpenses } = useLive(
    () => api.expenses(code),
    10_000,
    showExpenses,
  );
  // Back from the add-expense or return screen: show what changed straight away.
  useFocusEffect(
    useCallback(() => {
      void refresh();
      if (showExpenses) void refreshExpenses();
    }, [refresh, refreshExpenses, showExpenses]),
  );
  const expenses = expenseData?.expenses ?? [];

  async function act(action: CrewAction) {
    setBusy(true);
    setMessage(null);
    try {
      await api.crewAction(code, action, await position());
      await refresh();
    } catch (e) {
      const c = (e as { code?: string }).code ?? '';
      const text = t(`crew.errors.${c}` as StringKey);
      setMessage(text === 'undefined' ? t('auth.network') : text);
    } finally {
      setBusy(false);
    }
  }

  if (!job) {
    return (
      <Screen>
        <TopBar onBack={() => router.back()} backLabel={t('client.back')} />
        <Text muted>{error ? t('auth.network') : t('common.loading')}</Text>
      </Screen>
    );
  }

  const progress = progressOf(job);
  const actions = nextCrewActions(progress, new Date());
  const primary = actions.find((a) => a !== 'arrived' && a !== 'handover') ?? actions[0];
  const has = (type: string) => job.events.some((e) => e.type === type);
  const arriveBy = formatTime(new Date(new Date(job.startsAt).getTime() - 15 * 60_000));
  const photos = job.handover?.photos.length ?? 0;
  const handoverDone = !!job.handover?.confirmedAt;
  const returnCount = job.handover?.returnPhotos.length ?? 0;

  return (
    <Screen
      footer={
        <>
          {message ? (
            <Text variant="caption" color={colors.danger} accessibilityLiveRegion="polite">
              {message}
            </Text>
          ) : null}
          {primary === 'return' ? (
            <Button
              label={t('crew.actions.return')}
              onPress={() => router.push(`/return/${job.code}`)}
            />
          ) : primary && primary !== 'handover' ? (
            <Button
              label={t(`crew.actions.${primary}`)}
              loading={busy}
              onPress={() => act(primary)}
            />
          ) : primary === 'handover' ? (
            <Button
              label={t('crew.actions.handover')}
              onPress={() => router.push(`/handover/${job.code}`)}
            />
          ) : job.status === 'completed' ? (
            <Text muted style={styles.centre}>
              {t('crew.jobDone')}
            </Text>
          ) : job.status === 'scheduled' ? (
            <Text muted style={styles.centre}>
              {t('crew.startsFrom', { time: formatTime(job.routeUnlocksAt) })}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('crew.sos')}
            onPress={raiseSos}
            disabled={sendingSos}
            style={({ pressed }) => [styles.sos, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.sosText}>{t('crew.sos')}</Text>
          </Pressable>
        </>
      }
    >
      <TopBar title={job.code} onBack={() => router.back()} backLabel={t('client.back')} />
      <JobSummary job={job} />

      {job.routeLocked ? (
        <View style={[styles.lock, styles.lockOn]}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
            <Path
              d={LOCK}
              stroke={colors.brass}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
          <View style={styles.lockText}>
            <Text variant="bodyStrong">
              {t('crew.routeLocked', { time: formatTime(job.routeUnlocksAt) })}
            </Text>
            <Text variant="caption" muted>
              {t('crew.routeLockedNote', { area: job.pickupArea })}
            </Text>
          </View>
        </View>
      ) : (
        <Card>
          <Text variant="label" color={colors.green}>
            {job.stops.length === 1
              ? t('crew.routeUnlockedOne')
              : t('crew.routeUnlocked', { count: job.stops.length })}
          </Text>
          {job.stops.map((s) => (
            <View key={s.seq} style={styles.stop}>
              <View style={styles.stopNo}>
                <Text variant="caption" style={styles.stopNoText}>
                  {s.seq}
                </Text>
              </View>
              <View style={styles.stopText}>
                <Text variant="bodyStrong">{s.label}</Text>
                <Text variant="caption" muted selectable>
                  {s.address ?? s.area}
                </Text>
              </View>
            </View>
          ))}
          {job.note ? (
            <Text variant="caption" muted>
              {job.note}
            </Text>
          ) : null}
        </Card>
      )}

      {job.passenger || job.children?.length || job.clientPhoneMasked ? (
        <Card>
          {job.passenger ? (
            <View style={styles.row}>
              <Text variant="label" muted>
                {t('crew.guest')}
              </Text>
              <Text>{`${job.passenger.name}${job.passenger.phoneMasked ? ` · ${job.passenger.phoneMasked}` : ''}`}</Text>
            </View>
          ) : null}
          {job.children?.length ? (
            <View style={styles.row}>
              <Text variant="label" muted>
                {t('crew.children')}
              </Text>
              {job.children.map((c) => (
                <Text key={c.name}>{c.school ? `${c.name}, ${c.school}` : c.name}</Text>
              ))}
            </View>
          ) : null}
          {job.clientPhoneMasked ? (
            <View style={styles.row}>
              <Text variant="label" muted>
                {t('crew.phone')}
              </Text>
              <Text>{job.clientPhoneMasked}</Text>
              <Text variant="caption" muted>
                {t('crew.callNote')}
              </Text>
            </View>
          ) : null}
        </Card>
      ) : null}

      <Text variant="label" muted>
        {t('crew.beforeYouStart')}
      </Text>
      <ChecklistRow
        label={t('crew.arriveEarly', { time: arriveBy })}
        done={has('arrived')}
        aside={
          actions.includes('arrived') && primary !== 'arrived'
            ? t('crew.actions.arrived')
            : undefined
        }
        onPress={actions.includes('arrived') ? () => act('arrived') : undefined}
      />
      {job.handover ? (
        <ChecklistRow
          label={
            photos > 0 && !handoverDone
              ? `${t('crew.handoverPhotos')} · ${t('crew.handoverCount', { count: photos })}`
              : t('crew.handoverPhotos')
          }
          done={handoverDone}
          aside={actions.includes('handover') ? t('crew.start') : undefined}
          onPress={
            actions.includes('handover') || handoverDone
              ? () => router.push(`/handover/${job.code}`)
              : undefined
          }
        />
      ) : null}
      <ChecklistRow label={t('crew.checkIn')} done={has('checked_in')} />

      {showExpenses ? (
        <>
          <View style={styles.sectionHead}>
            <Text variant="label" muted>
              {t('crew.expenses')}
            </Text>
            {isLive(job.status) ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('expense.title')}
                onPress={() => router.push(`/expense/${job.code}`)}
                hitSlop={8}
                style={({ pressed }) => [styles.addButton, pressed && { opacity: 0.8 }]}
              >
                <Text variant="bodyStrong" color={colors.brass}>
                  {`+ ${t('crew.expenseAdd')}`}
                </Text>
              </Pressable>
            ) : null}
          </View>
          {expenses.length === 0 ? (
            <Text variant="caption" muted>
              {t('crew.expenseNone')}
            </Text>
          ) : (
            <Card>
              {expenses.map((e) => (
                <View key={e.id} style={styles.expense}>
                  <View style={styles.expenseText}>
                    <Text>{t(`expense.kinds.${e.kind}`)}</Text>
                    <Text variant="caption" muted>
                      {`${formatTime(e.at)} · ${e.receiptPath ? t('crew.expenseReceipt') : t('crew.expenseNoReceipt')}`}
                    </Text>
                  </View>
                  <Text variant="bodyStrong">{formatMoney(e.amount)}</Text>
                </View>
              ))}
            </Card>
          )}
        </>
      ) : null}

      {job.handover && handoverDone ? (
        <>
          <Text variant="label" muted>
            {t('crew.atTheEnd')}
          </Text>
          <ChecklistRow
            label={
              returnCount > 0 && job.status !== 'completed'
                ? `${t('crew.returnPhotos')} · ${t('crew.returnCount', { count: returnCount })}`
                : t('crew.returnPhotos')
            }
            done={job.status === 'completed'}
            aside={actions.includes('return') ? t('crew.start') : undefined}
            onPress={
              actions.includes('return') || job.status === 'completed'
                ? () => router.push(`/return/${job.code}`)
                : undefined
            }
          />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  lock: {
    flexDirection: 'row',
    gap: space.md,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: space.lg,
  },
  lockOn: { borderColor: colors.brassBorder, borderStyle: 'dashed' },
  lockText: { flex: 1, gap: 4 },
  stop: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start', paddingVertical: 4 },
  stopNo: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.brassSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopNoText: { color: colors.brass, fontFamily: fonts.bodySemibold },
  stopText: { flex: 1, gap: 2 },
  row: { gap: 2 },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: touch + 12,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surface,
  },
  checkRowActive: { borderColor: colors.brass },
  tick: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickDone: { backgroundColor: colors.green, borderColor: colors.green },
  checkLabel: { flex: 1 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addButton: {
    minHeight: touch,
    minWidth: touch,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  expense: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 4 },
  expenseText: { flex: 1, gap: 2 },
  centre: { textAlign: 'center' },
  sos: {
    minHeight: 60,
    borderRadius: radius.lg,
    backgroundColor: colors.sos,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sosText: { color: '#FFFFFF', fontFamily: fonts.headingBold, fontSize: 20, letterSpacing: 2 },
});
