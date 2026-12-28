import {
  FUEL_LEVELS,
  formatTime,
  RETURN_SLOTS,
  t,
  type FuelLevel,
  type ReturnSlot,
  type StringKey,
} from '@perisai/shared';
import {
  AuthImage,
  Button,
  colors,
  radius,
  Screen,
  Segmented,
  space,
  Text,
  TextField,
  TopBar,
  useAuth,
  useLive,
} from '@perisai/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { takeHandoverPhoto } from '@/lib/photo';

const CAMERA = 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7z';
const CHECK = 'M5 12.5l4.5 4.5L19 7.5';

/** The end of a job with the client's car: four photos, odometer, fuel, new marks, keys back. */
export default function CarReturn() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { api } = useAuth();
  const { data, refresh } = useLive(() => api.job(code), 10_000);
  const [uploading, setUploading] = useState<ReturnSlot | null>(null);
  const [odometer, setOdometer] = useState('');
  const [fuel, setFuel] = useState<FuelLevel | null>(null);
  const [marks, setMarks] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const job = data?.job;
  const handover = job?.handover;
  const done = job?.status === 'completed';
  const photos = handover?.returnPhotos ?? [];
  const count = photos.length;

  function errorText(e: unknown, fallback: string) {
    const c = (e as { code?: string }).code;
    if (c === 'photos_missing') return t('carReturn.photosMissing');
    const fromServer = c ? t(`crew.errors.${c}` as StringKey) : 'undefined';
    return fromServer !== 'undefined' ? fromServer : fallback;
  }

  async function capture(slot: ReturnSlot) {
    if (done || uploading) return;
    setMessage(null);
    try {
      const photo = await takeHandoverPhoto();
      if (!photo) return;
      setUploading(slot);
      // The apps send the file by its uri; a browser needs the bytes as a Blob.
      const file =
        Platform.OS === 'web'
          ? await (await fetch(photo.uri)).blob()
          : { uri: photo.uri, name: `return-${slot}.jpg`, type: 'image/jpeg' };
      await api.uploadReturnPhoto(code, slot, file, { takenAt: photo.takenAt, ...photo.coords });
      await refresh();
    } catch (e) {
      const reason = (e as Error).message === 'camera_denied' ? 'camera_denied' : 'upload_failed';
      setMessage(errorText(e, t(`crew.errors.${reason}`)));
    } finally {
      setUploading(null);
    }
  }

  async function confirm() {
    const km = Number(odometer.replace(/[^\d]/g, ''));
    if (!odometer || !Number.isFinite(km)) return setMessage(t('handover.needOdometer'));
    const startKm = handover?.odometerKm;
    if (startKm != null && km < startKm) {
      return setMessage(t('carReturn.lowerThanHandover', { km: startKm.toLocaleString('en-MY') }));
    }
    if (!fuel) return setMessage(t('handover.needFuel'));
    setSaving(true);
    setMessage(null);
    try {
      await api.confirmReturn(code, { odometerKm: km, fuel, newMarks: marks.trim() || undefined });
      router.back();
    } catch (e) {
      setMessage(errorText(e, t('auth.network')));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen
      footer={
        <>
          {message ? (
            <Text variant="caption" color={colors.danger} accessibilityLiveRegion="polite">
              {message}
            </Text>
          ) : null}
          {done ? (
            <Button label={t('crew.jobDone')} kind="secondary" onPress={() => router.back()} />
          ) : count < RETURN_SLOTS.length ? (
            <Button
              label={t('carReturn.more', { count: RETURN_SLOTS.length - count })}
              kind="secondary"
              disabled
              onPress={() => undefined}
            />
          ) : (
            <Button label={t('carReturn.confirm')} loading={saving} onPress={confirm} />
          )}
        </>
      }
    >
      <TopBar
        title={t('carReturn.title')}
        onBack={() => router.back()}
        backLabel={t('client.back')}
      />
      <Text variant="caption" muted>
        {t('carReturn.subtitle', { code, vehicle: job?.vehicle ? `, ${job.vehicle}` : '' })}
      </Text>

      <View style={styles.progressHead}>
        <Text variant="bodyStrong">{t('carReturn.progress', { count })}</Text>
        <Text variant="caption" muted>
          {t('handover.stamped')}
        </Text>
      </View>
      <View style={styles.bar}>
        <View style={[styles.barFill, { width: `${(count / RETURN_SLOTS.length) * 100}%` }]} />
      </View>

      <View style={styles.grid}>
        {RETURN_SLOTS.map((slot) => {
          const photo = photos.find((p) => p.slot === slot);
          const busy = uploading === slot;
          return (
            <Pressable
              key={slot}
              accessibilityRole="button"
              accessibilityLabel={`${t(`handover.slots.${slot}`)}, ${photo ? t('handover.taken', { time: formatTime(photo.takenAt) }) : t('handover.tap')}`}
              disabled={done || !!uploading || !job}
              onPress={() => capture(slot)}
              style={({ pressed }) => [
                styles.tile,
                photo ? styles.tileDone : styles.tileTodo,
                pressed && { opacity: 0.8 },
              ]}
            >
              {photo ? (
                <AuthImage
                  path={photo.path}
                  style={StyleSheet.absoluteFill}
                  resizeMode="cover"
                  accessibilityIgnoresInvertColors
                />
              ) : null}
              <View style={[styles.tileInner, photo && styles.tileShade]}>
                {busy ? (
                  <ActivityIndicator color={colors.brass} />
                ) : (
                  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                    <Path
                      d={photo ? CHECK : CAMERA}
                      stroke={photo ? colors.green : colors.brass}
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                )}
                <Text variant="bodyStrong">{t(`handover.slots.${slot}`)}</Text>
                <Text variant="caption" color={photo ? colors.text : colors.brass}>
                  {busy
                    ? t('handover.uploading')
                    : photo
                      ? t('handover.taken', { time: formatTime(photo.takenAt) })
                      : t('handover.tap')}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {handover?.odometerKm != null && handover.fuel ? (
        <Text variant="caption" muted>
          {t('carReturn.atHandover', {
            km: handover.odometerKm.toLocaleString('en-MY'),
            fuel: t(`handover.fuelLong.${handover.fuel}`).toLowerCase(),
          })}
        </Text>
      ) : null}

      {done ? null : (
        <>
          <TextField
            label={t('handover.odometer')}
            value={odometer}
            onChangeText={setOdometer}
            keyboardType="number-pad"
            placeholder={handover?.odometerKm != null ? String(handover.odometerKm + 30) : '31900'}
          />
          <Text variant="label" muted>
            {t('handover.fuel')}
          </Text>
          <Segmented
            options={FUEL_LEVELS.map((f) => ({ key: f, label: t(`handover.fuelLevels.${f}`) }))}
            value={fuel ?? ('' as FuelLevel)}
            onChange={setFuel}
          />
          <TextField
            label={t('carReturn.newMarks')}
            value={marks}
            onChangeText={setMarks}
            placeholder={t('carReturn.newMarksPlaceholder')}
            multiline
            maxLength={500}
          />
          <Text variant="caption" muted>
            {t('carReturn.keysNote', { client: (job?.clientLabel ?? '').replace(/\.$/, '') })}
          </Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  progressHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  bar: { height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  barFill: { height: 4, backgroundColor: colors.brass },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: {
    width: '48.5%',
    aspectRatio: 1.3,
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  tileTodo: {
    borderColor: colors.brassBorder,
    borderStyle: 'dashed',
    backgroundColor: colors.background,
  },
  tileDone: { borderColor: colors.border, backgroundColor: colors.surface },
  tileInner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, padding: space.xs },
  tileShade: { backgroundColor: 'rgba(14, 22, 32, 0.62)' },
});
