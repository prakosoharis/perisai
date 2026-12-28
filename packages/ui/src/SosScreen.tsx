import { t, type SosStatus } from '@perisai/shared';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Button } from './Button';
import { Screen } from './Screen';
import { Text } from './Text';
import { colors, fonts, radius, space } from './tokens';

/**
 * The status of the SOS the person raised: sent (red, with Cancel), backup on
 * the way (after ops acknowledged), or closed. The same screen in both apps.
 */
export function SosScreen({
  sos,
  role,
  onCancel,
  onDone,
  cancelling,
}: {
  sos: SosStatus | null;
  role: 'crew' | 'client';
  onCancel: () => void;
  onDone: () => void;
  cancelling?: boolean;
}) {
  const state = sos?.state ?? 'sent';
  const eta = sos?.backup.length ? Math.max(...sos.backup.map((b) => b.etaMinutes)) : null;
  const names = sos?.backup.map((b) => b.name).join(' and ') ?? '';
  const ops = sos?.acknowledgedBy ?? 'Ops';
  const tone =
    state === 'sent' ? colors.sos : state === 'acknowledged' ? colors.brass : colors.green;

  const title =
    state === 'sent'
      ? t(role === 'crew' ? 'sos.sentTitle' : 'sos.clientSentTitle')
      : state === 'acknowledged'
        ? t('sos.ackTitle')
        : state === 'resolved'
          ? t('sos.resolvedTitle')
          : t('sos.cancelledTitle');
  const body =
    state === 'sent'
      ? t(role === 'crew' ? 'sos.sentBody' : 'sos.clientSentBody')
      : state === 'acknowledged'
        ? eta
          ? t('sos.ackBody', { names, minutes: eta, ops })
          : t('sos.ackNoBackup', { ops })
        : state === 'resolved'
          ? t('sos.resolvedBody')
          : t('sos.cancelledBody');

  return (
    <Screen
      footer={
        state === 'sent' ? (
          <Button
            kind="secondary"
            label={t('sos.cancel')}
            loading={cancelling}
            onPress={onCancel}
          />
        ) : (
          <Button
            kind={state === 'acknowledged' ? 'secondary' : 'primary'}
            label={t('sos.done')}
            onPress={onDone}
          />
        )
      }
      contentStyle={styles.content}
    >
      <View style={[styles.badge, { backgroundColor: tone }]} accessibilityElementsHidden>
        {sos ? (
          <Text style={styles.badgeText}>
            {state === 'sent' ? 'SOS' : state === 'acknowledged' ? '✓' : '✓'}
          </Text>
        ) : (
          <ActivityIndicator color="#fff" />
        )}
      </View>
      <Text
        variant="title"
        style={styles.centre}
        accessibilityRole="header"
        accessibilityLiveRegion="assertive"
      >
        {sos ? title : t('sos.sending')}
      </Text>
      {sos ? (
        <Text style={styles.centre} muted>
          {body}
        </Text>
      ) : null}
      {state === 'acknowledged' && sos?.backup.length ? (
        <View style={styles.team}>
          {sos.backup.map((b) => (
            <View key={b.name} style={styles.member}>
              <Text variant="bodyStrong">{b.name}</Text>
              <Text color={colors.brass}>{`${b.etaMinutes} min`}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'stretch', gap: space.lg },
  badge: {
    alignSelf: 'center',
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontFamily: fonts.headingBold, fontSize: 34, letterSpacing: 2 },
  centre: { textAlign: 'center' },
  team: {
    gap: space.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
  },
  member: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
