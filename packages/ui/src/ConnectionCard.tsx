import { t } from '@perisai/shared';
import Constants from 'expo-constants';
import { Platform, StyleSheet, View } from 'react-native';
import { useAuth } from './auth';
import { Card } from './Card';
import { Text } from './Text';
import { isExpoGo } from './runtime';
import { colors } from './tokens';
import { useLive } from './useLive';

/** Small status card for checking a build on a phone: server reachable, API URL, app version. */
export function ConnectionCard({ apiUrl }: { apiUrl: string }) {
  const { api } = useAuth();
  const { data, error, updatedAt } = useLive(() => api.health(), 10_000);
  const ok = !!data && !error;
  return (
    <Card>
      <View style={styles.row}>
        <Text variant="label" muted>
          {t('system.apiStatus')}
        </Text>
        <View style={styles.status}>
          <View style={[styles.dot, { backgroundColor: ok ? colors.green : colors.sos }]} />
          <Text variant="caption" color={ok ? colors.green : colors.danger}>
            {ok ? t('system.apiOk') : updatedAt || error ? t('system.apiDown') : t('common.loading')}
          </Text>
        </View>
      </View>
      <Text variant="caption" muted selectable>
        {apiUrl || 'EXPO_PUBLIC_API_URL is not set'}
      </Text>
      <Text variant="caption" muted>
        {`${Constants.expoConfig?.name ?? ''} ${Constants.expoConfig?.version ?? ''} · ${Platform.OS} ${String(Platform.Version)}`}
      </Text>
      {isExpoGo ? (
        <Text variant="caption" color={colors.brass}>
          {t('system.expoGo')}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
