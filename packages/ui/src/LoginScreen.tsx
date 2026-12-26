import { ApiError, t } from '@perisai/shared';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useAuth } from './auth';
import { Button } from './Button';
import { Logo } from './Logo';
import { Screen } from './Screen';
import { Text } from './Text';
import { TextField } from './TextField';
import { colors, space } from './tokens';

/** Sign-in screen shared by both mobile apps. */
export function LoginScreen({ subtitle, suffix, footer }: { subtitle: string; suffix?: string; footer?: string }) {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
    } catch (e) {
      if (e instanceof ApiError) {
        setError(e.code === 'wrong_app' ? t('auth.wrongApp') : t('auth.wrongDetails'));
      } else {
        setError(t('auth.network'));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        footer={
          <>
            <Button label={t('common.signIn')} onPress={submit} loading={busy} disabled={!email || !password} />
            {footer ? (
              <Text variant="caption" muted style={styles.center}>
                {footer}
              </Text>
            ) : null}
          </>
        }
      >
        <Logo suffix={suffix} />
        <View style={styles.head}>
          <Text variant="title">{t('common.signIn')}</Text>
          <Text muted>{subtitle}</Text>
        </View>
        <TextField
          label={t('common.email')}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="username"
          returnKeyType="next"
        />
        <TextField
          label={t('common.password')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        {error ? (
          <Text accessibilityRole="alert" color={colors.danger}>
            {error}
          </Text>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background },
  head: { gap: space.xs, marginTop: space.xl },
  center: { textAlign: 'center' },
});
