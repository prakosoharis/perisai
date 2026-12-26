import { initials, t } from '@perisai/shared';
import {
  Avatar,
  Button,
  Card,
  ConnectionCard,
  DetailRow,
  Screen,
  space,
  Text,
  TopBar,
  useAuth,
} from '@perisai/ui';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { API_URL } from '@/lib/config';

export default function Account() {
  const { user, signOut } = useAuth();
  return (
    <Screen footer={<Button label={t('common.signOut')} kind="secondary" onPress={signOut} />}>
      <TopBar
        title={t('client.account')}
        onBack={() => router.back()}
        backLabel={t('client.back')}
      />
      <View style={styles.who}>
        <Avatar initials={initials(user?.displayName ?? '')} size={56} />
        <View style={styles.whoText}>
          <Text variant="heading">{user?.displayName}</Text>
          <Text variant="caption" muted>
            {[user?.email, user?.phoneMasked].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
      <Button
        kind="secondary"
        label={t('client.myBookings')}
        onPress={() => router.push('/bookings')}
      />
      <ConnectionCard apiUrl={API_URL} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  whoText: { flex: 1, gap: 2 },
});
