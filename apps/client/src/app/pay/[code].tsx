import { brand } from '@perisai/config';
import { FPX_BANKS, formatMoney, t } from '@perisai/shared';
import {
  Button,
  Card,
  colors,
  radius,
  Screen,
  space,
  Text,
  TopBar,
  touch,
  useAuth,
  useLive,
} from '@perisai/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

type Bank = (typeof FPX_BANKS)[number];
const CHECK = 'M5 12.5l4.5 4.5L19 7.5';

/** The demo note on every FPX step: nothing here is a real payment, and no bank sign-in is ever asked for. */
function DemoNote() {
  return (
    <View style={styles.demo} accessibilityRole="text">
      <Text variant="caption" color={colors.brass}>
        {t('fpx.demoNote')}
      </Text>
    </View>
  );
}

/**
 * Mocked FPX: choose a bank, approve on a stand-in bank page, see the receipt.
 * It never asks for bank credentials; the server records a demo payment.
 */
export default function PayInvoice() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { api } = useAuth();
  const { data, error } = useLive(() => api.tripSummary(code), 60_000);
  const [bank, setBank] = useState<Bank | null>(null);
  const [step, setStep] = useState<'bank' | 'approve' | 'done'>('bank');
  const [paying, setPaying] = useState(false);
  const [reference, setReference] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const invoice = data?.summary.invoice;

  if (!invoice) {
    return (
      <Screen>
        <TopBar onBack={() => router.back()} backLabel={t('client.back')} />
        <Text muted>
          {error ? t('auth.network') : data ? t('complete.notYet') : t('common.loading')}
        </Text>
      </Screen>
    );
  }

  async function approve() {
    if (!bank || !invoice) return;
    setPaying(true);
    setMessage(null);
    try {
      const res = await api.payInvoice(invoice.id, bank);
      setReference(res.invoice.reference);
      setStep('done');
    } catch {
      setMessage(t('fpx.failed'));
    } finally {
      setPaying(false);
    }
  }

  const total = formatMoney(invoice.total);

  if (step === 'done' || (invoice.status === 'paid' && step === 'bank')) {
    return (
      <Screen footer={<Button label={t('fpx.backToTrip')} onPress={() => router.back()} />}>
        <View style={styles.success}>
          <View style={styles.tick}>
            <Svg width={30} height={30} viewBox="0 0 24 24" fill="none">
              <Path
                d={CHECK}
                stroke={colors.background}
                strokeWidth={2.6}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </View>
          <Text variant="title" accessibilityRole="header">
            {t('fpx.successTitle')}
          </Text>
          <Text muted style={styles.centre}>
            {t('fpx.successBody', { total, number: invoice.number })}
          </Text>
        </View>
        {reference ? (
          <Card>
            <Text variant="caption" muted>
              {t('fpx.fpxReference')}
            </Text>
            <Text variant="bodyStrong" selectable>
              {reference}
            </Text>
          </Card>
        ) : null}
        <DemoNote />
      </Screen>
    );
  }

  if (step === 'approve' && bank) {
    return (
      <Screen
        footer={
          <>
            {message ? (
              <Text variant="caption" color={colors.danger} accessibilityLiveRegion="polite">
                {message}
              </Text>
            ) : null}
            <Button label={t('fpx.approve')} loading={paying} onPress={approve} />
            <Button label={t('fpx.cancel')} kind="secondary" onPress={() => setStep('bank')} />
          </>
        }
      >
        <TopBar
          title={t('fpx.bankTitle', { bank })}
          onBack={() => setStep('bank')}
          backLabel={t('client.back')}
        />
        <DemoNote />
        <Text muted>{t('fpx.bankIntro')}</Text>
        <Card>
          <View style={styles.row}>
            <Text muted>{t('fpx.merchant')}</Text>
            <Text variant="bodyStrong">{brand.companyName}</Text>
          </View>
          <View style={styles.row}>
            <Text muted>{t('fpx.reference')}</Text>
            <Text variant="bodyStrong">{invoice.number}</Text>
          </View>
          <View style={[styles.row, styles.totalRow]}>
            <Text muted>{t('fpx.amount')}</Text>
            <Text variant="heading">{total}</Text>
          </View>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <Button
          label={bank ? t('fpx.continue', { bank }) : t('fpx.chooseBank')}
          disabled={!bank}
          onPress={() => setStep('approve')}
        />
      }
    >
      <TopBar title={t('fpx.title')} onBack={() => router.back()} backLabel={t('client.back')} />
      <DemoNote />
      <Card>
        <View style={styles.row}>
          <Text muted>{invoice.number}</Text>
          <Text variant="heading">{total}</Text>
        </View>
      </Card>
      <Text variant="label" muted>
        {t('fpx.chooseBank')}
      </Text>
      <View style={styles.banks} accessibilityRole="radiogroup">
        {FPX_BANKS.map((b) => {
          const selected = bank === b;
          return (
            <Pressable
              key={b}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={b}
              onPress={() => setBank(b)}
              style={({ pressed }) => [
                styles.bank,
                selected && styles.bankOn,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.flex} color={selected ? colors.text : colors.muted}>
                {b}
              </Text>
              <View style={[styles.radio, selected && styles.radioOn]}>
                {selected ? <View style={styles.radioDot} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centre: { textAlign: 'center' },
  demo: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.brassBorder,
    backgroundColor: colors.brassSoft,
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: space.md,
  },
  totalRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.sm },
  banks: { gap: space.sm },
  bank: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: touch + 8,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  bankOn: { borderColor: colors.brass },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.brass },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brass },
  success: { alignItems: 'center', gap: space.md, paddingTop: space.xxl },
  tick: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
