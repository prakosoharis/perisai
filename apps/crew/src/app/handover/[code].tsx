import {
  FUEL_LEVELS,
  formatTime,
  HANDOVER_SLOTS,
  t,
  type FuelLevel,
  type HandoverSlot,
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

export default function Handover() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { api } = useAuth();
  const { data, refresh } = useLive(() => api.job(code), 10_000);
  const [uploading, setUploading] = useState<HandoverSlot | null>(null);
  const [odometer, setOdometer] = useState('');
  const [fuel, setFuel] = useState<FuelLevel | null>(null);
  const [marks, setMarks] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const job = data?.job;
  const handover = job?.handover;
  const confirmed = !!handover?.confirmedAt;
  const count = handover?.photos.length ?? 0;

  async function capture(slot: HandoverSlot) {
    if (confirmed || uploading) return;
    setMessage(null);
    try {
      const photo = await takeHandoverPhoto();
      if (!photo) return;
      setUploading(slot);
      // The apps send the file by its uri; a browser needs the bytes as a Blob.
      const file =
        Platform.OS === 'web'
          ? await (await fetch(photo.uri)).blob()
          : { uri: photo.uri, name: `${slot}.jpg`, type: 'image/jpeg' };
      await api.uploadHandoverPhoto(code, slot, file, {
        takenAt: photo.takenAt,
        ...photo.coords,
      });
      await refresh();
    } catch (e) {
      const reason = (e as Error).message === 'camera_denied' ? 'camera_denied' : 'upload_failed';
      const c = (e as { code?: string }).code;
      const fromServer = c ? t(`crew.errors.${c}` as StringKey) : 'undefined';
      setMessage(fromServer !== 'undefined' ? fromServer : t(`crew.errors.${reason}`));
    } finally {
      setUploading(null);
    }
  }

  async function confirm() {
    const km = Number(odometer.replace(/[^\d]/g, ''));
    if (!odometer || !Number.isFinite(km)) return setMessage(t('handover.needOdometer'));
    if (!fuel) return setMessage(t('handover.needFuel'));
    setSaving(true);
    setMessage(null);
    try {
      await api.confirmHandover(code, { odometerKm: km, fuel, marks: marks.trim() || undefined });
      router.back();
    } catch (e) {
      const c = (e as { code?: string }).code ?? '';
      const text = t(`crew.errors.${c}` as StringKey);
      setMessage(text === 'undefined' ? t('auth.network') : text);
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
          {confirmed ? (
            <Button label={t('handover.done')} kind="secondary" onPress={() => router.back()} />
          ) : count < 6 ? (
            <Button
              label={t('handover.more', { count: 6 - count })}
              kind="secondary"
              disabled
              onPress={() => undefined}
            />
          ) : (
            <Button label={t('handover.confirm')} loading={saving} onPress={confirm} />
          )}
        </>
      }
    >
      <TopBar
        title={t('handover.title')}
        onBack={() => router.back()}
        backLabel={t('client.back')}
      />
      <Text variant="caption" muted>
        {t('handover.subtitle', { code, vehicle: job?.vehicle ? `, ${job.vehicle}` : '' })}
      </Text>

      <View style={styles.progressHead}>
        <Text variant="bodyStrong">{t('handover.progress', { count })}</Text>
        <Text variant="caption" muted>
          {t('handover.stamped')}
        </Text>
      </View>
      <View style={styles.bar}>
        <View style={[styles.barFill, { width: `${(count / 6) * 100}%` }]} />
      </View>

      <View style={styles.grid}>
        {HANDOVER_SLOTS.map((slot) => {
          const photo = handover?.photos.find((p) => p.slot === slot);
          const busy = uploading === slot;
          return (
            <Pressable
              key={slot}
              accessibilityRole="button"
              accessibilityLabel={`${t(`handover.slots.${slot}`)}, ${photo ? t('handover.taken', { time: formatTime(photo.takenAt) }) : t('handover.tap')}`}
              disabled={confirmed || !!uploading || !job}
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

      {confirmed ? (
        <View style={styles.summary}>
          <Text variant="label" muted>
            {t('handover.odometer')}
          </Text>
          <Text variant="heading">{`${handover?.odometerKm?.toLocaleString('en-MY') ?? '—'} km`}</Text>
          <Text variant="label" muted>
            {t('handover.fuel')}
          </Text>
          <Text>{handover?.fuel ? t(`handover.fuelLong.${handover.fuel}`) : '—'}</Text>
          {handover?.marks ? (
            <>
              <Text variant="label" muted>
                {t('handover.marks')}
              </Text>
              <Text>{handover.marks}</Text>
            </>
          ) : null}
        </View>
      ) : (
        <>
          <TextField
            label={t('handover.odometer')}
            value={odometer}
            onChangeText={setOdometer}
            keyboardType="number-pad"
            placeholder="31870"
          />
          <Text variant="caption" muted>
            {t('handover.odometerHint')}
          </Text>
          <Text variant="label" muted>
            {t('handover.fuel')}
          </Text>
          <Segmented
            options={FUEL_LEVELS.map((f) => ({ key: f, label: t(`handover.fuelLevels.${f}`) }))}
            value={fuel ?? ('' as FuelLevel)}
            onChange={setFuel}
          />
          <TextField
            label={t('handover.marks')}
            value={marks}
            onChangeText={setMarks}
            placeholder={t('handover.marksPlaceholder')}
            multiline
            maxLength={500}
          />
        </>
      )}
      <Text variant="caption" muted>
        {t('handover.keepNote', { client: job?.clientLabel ?? '' })}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  progressHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  bar: { height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  barFill: { height: 4, backgroundColor: colors.brass },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: {
    width: '31.5%',
    aspectRatio: 0.95,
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
  summary: {
    gap: 4,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
