import { t, type StringKey } from '@perisai/shared';
import {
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
} from '@perisai/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { takeHandoverPhoto, type TakenPhoto } from '@/lib/photo';

const CAMERA = 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7z';
type Kind = 'parking' | 'toll';

/** Parking or a toll the crew member paid on the job, with a photo of the receipt. */
export default function AddExpense() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { api } = useAuth();
  const [kind, setKind] = useState<Kind>('parking');
  const [amount, setAmount] = useState('');
  const [receipt, setReceipt] = useState<TakenPhoto | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function snap() {
    setMessage(null);
    try {
      const photo = await takeHandoverPhoto();
      if (photo) setReceipt(photo);
    } catch (e) {
      setMessage(
        t(
          (e as Error).message === 'camera_denied'
            ? 'crew.errors.camera_denied'
            : 'crew.errors.upload_failed',
        ),
      );
    }
  }

  async function save() {
    const sen = Math.round(Number(amount.replace(/[^\d.]/g, '')) * 100);
    if (!Number.isFinite(sen) || sen < 10 || sen > 100_000)
      return setMessage(t('crew.errors.invalid_amount'));
    setSaving(true);
    setMessage(null);
    try {
      const file = receipt
        ? Platform.OS === 'web'
          ? await (await fetch(receipt.uri)).blob()
          : { uri: receipt.uri, name: 'receipt.jpg', type: 'image/jpeg' }
        : undefined;
      await api.addExpense(code, { kind, amount: sen }, file);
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
          <Button label={t('expense.save')} loading={saving} onPress={save} />
        </>
      }
    >
      <TopBar
        title={t('expense.title')}
        onBack={() => router.back()}
        backLabel={t('client.back')}
      />
      <Text variant="caption" muted>
        {t('expense.subtitle', { code })}
      </Text>
      <Text variant="label" muted>
        {t('expense.kind')}
      </Text>
      <Segmented
        options={(['parking', 'toll'] as const).map((k) => ({
          key: k,
          label: t(`expense.kinds.${k}`),
        }))}
        value={kind}
        onChange={setKind}
      />
      <TextField
        label={t('expense.amount')}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="8.00"
      />
      <Text variant="caption" muted>
        {t('expense.amountHint')}
      </Text>
      <Text variant="label" muted>
        {t('expense.receipt')}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={receipt ? t('expense.retake') : t('expense.takeReceipt')}
        onPress={snap}
        style={({ pressed }) => [
          styles.receipt,
          !receipt && styles.receiptTodo,
          pressed && { opacity: 0.8 },
        ]}
      >
        {receipt ? (
          <Image source={{ uri: receipt.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : null}
        <View style={[styles.receiptInner, receipt && styles.shade]}>
          <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
            <Path
              d={CAMERA}
              stroke={colors.brass}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
          <Text variant="bodyStrong" color={receipt ? colors.text : colors.brass}>
            {receipt ? t('expense.retake') : t('expense.takeReceipt')}
          </Text>
        </View>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  receipt: {
    height: 180,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  receiptTodo: {
    borderColor: colors.brassBorder,
    borderStyle: 'dashed',
    backgroundColor: colors.background,
  },
  receiptInner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xs },
  shade: { backgroundColor: 'rgba(14, 22, 32, 0.55)' },
});
