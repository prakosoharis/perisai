import { brand } from '@perisai/config';
import type { BookingIssue } from '@perisai/rules';
import { formatMoney, formatRange, initials, RIDERS, t, BOOKING_MODES } from '@perisai/shared';
import {
  Avatar,
  Button,
  Card,
  colors,
  DetailRow,
  fonts,
  Logo,
  Pill,
  Screen,
  Segmented,
  space,
  Text,
  TextField,
  useAuth,
  useLive,
} from '@perisai/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ServiceCards } from '@/components/ServiceCards';
import {
  crewWord,
  estimateLabel,
  issueText,
  routeSummary,
  whenSummary,
  whenTag,
} from '@/lib/describe';
import { checkDraft, useDraft } from '@/lib/draft';

function Licence() {
  return (
    <View style={styles.licence}>
      <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
        <Path
          d="M12 3l8 3v6c0 5-3.5 8-8 9c-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5l4.5-5"
          stroke={colors.green}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      <Text variant="caption" muted style={styles.licenceText}>
        {brand.licenceText}
      </Text>
    </View>
  );
}

/** The client's next booking, above the form, so a request just made stays in view. */
function NextBooking() {
  const { api } = useAuth();
  const { data } = useLive(() => api.bookings(), 10_000);
  const next = data?.bookings.find((b) => b.next);
  const due = data?.past.find((p) => p.invoice?.status === 'unpaid');
  const dueStrip = due?.invoice ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('client.invoiceDue', { number: due.invoice.number, total: formatMoney(due.invoice.total) })}, ${t('client.unpaid')}`}
      onPress={() => router.push(`/complete/${due.code}`)}
      style={({ pressed }) => [styles.next, pressed && { opacity: 0.8 }]}
    >
      <View style={styles.nextText}>
        <Text variant="label" color={colors.brass}>
          {t('client.unpaid')}
        </Text>
        <Text variant="bodyStrong" numberOfLines={1}>
          {t('client.invoiceDue', {
            number: due.invoice.number,
            total: formatMoney(due.invoice.total),
          })}
        </Text>
      </View>
      <Text variant="bodyStrong" color={colors.brass}>
        {t('client.payNow')}
      </Text>
    </Pressable>
  ) : null;
  if (!next?.next) return dueStrip;
  const who = next.next.crew.length ? next.next.crew.join(', ') : t(`bookingStatus.${next.status}`);
  return (
    <>
      {dueStrip}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('client.next')}: ${t(`services.${next.service}`)}, ${formatRange(next.next.startsAt, next.next.endsAt)}, ${who}`}
        onPress={() =>
          router.push(
            ['en_route', 'handover', 'in_progress'].includes(next.next!.status)
              ? `/trip/${next.next!.code}`
              : next.next!.crew.length
                ? `/meet/${next.next!.code}`
                : `/job/${next.next!.code}`,
          )
        }
        style={({ pressed }) => [styles.next, pressed && { opacity: 0.8 }]}
      >
        <View style={styles.nextText}>
          <Text variant="label" color={colors.brass}>
            {t('client.next')}
          </Text>
          <Text variant="bodyStrong" numberOfLines={1}>
            {`${t(`services.${next.service}`)} · ${formatRange(next.next.startsAt, next.next.endsAt)}`}
          </Text>
          <Text variant="caption" muted numberOfLines={1}>
            {who}
          </Text>
        </View>
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
          <Path
            d="M9 5l7 7l-7 7"
            stroke={colors.muted}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </Pressable>
    </>
  );
}

export default function Book() {
  const { user } = useAuth();
  const { draft, update, options, optionsError, estimate, submit } = useDraft();
  const [sending, setSending] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [serverIssues, setServerIssues] = useState<BookingIssue[] | null>(null);
  const [networkError, setNetworkError] = useState(false);
  const firstName = user?.displayName.split(' ')[0] ?? '';

  // Schedule problems (e.g. too soon) show at once; the rest after the first try.
  const issues =
    serverIssues ?? checkDraft(draft).filter((i) => attempted || i.field === 'schedule');
  const crew = crewWord(draft.service);

  async function onRequest() {
    setAttempted(true);
    setServerIssues(null);
    setNetworkError(false);
    setSending(true);
    const result = await submit();
    setSending(false);
    if (result.ok) {
      setAttempted(false);
      router.push('/requested');
    } else if (result.network) {
      setNetworkError(true);
    } else {
      setServerIssues(result.issues);
    }
  }

  const change = (patch: Parameters<typeof update>[0]) => {
    setServerIssues(null);
    update(patch);
  };

  return (
    <Screen
      footer={
        <>
          {networkError || optionsError ? (
            <Text variant="caption" color={colors.danger}>
              {t('auth.network')}
            </Text>
          ) : null}
          {issues[0] ? (
            <Text variant="caption" color={colors.danger} accessibilityLiveRegion="polite">
              {issueText(issues[0].code)}
            </Text>
          ) : null}
          <View style={styles.estimate}>
            <Text muted>{estimate ? estimateLabel(estimate, draft) : t('common.loading')}</Text>
            <Text style={styles.price}>
              {estimate ? formatMoney(estimate.total, { whole: true }) : ''}
            </Text>
          </View>
          <Button
            label={sending ? t('book.sending') : t(`book.cta.${draft.service}`)}
            loading={sending}
            disabled={!options}
            onPress={onRequest}
          />
          <Licence />
        </>
      }
    >
      <View style={styles.header}>
        <Logo />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('client.account')}
          onPress={() => router.push('/account')}
          hitSlop={6}
        >
          <Avatar initials={initials(user?.displayName ?? '')} size={44} />
        </Pressable>
      </View>

      <View style={styles.greeting}>
        <Text muted>{t('client.hello', { name: firstName })}</Text>
        <Text variant="title" accessibilityRole="header">
          {t('client.howCanWeHelp')}
        </Text>
      </View>

      <NextBooking />

      <View style={styles.section}>
        <ServiceCards value={draft.service} onChange={(service) => change({ service })} />
        <Text variant="caption" muted>
          {t(`book.serviceNote.${draft.service}`)}
        </Text>
      </View>

      <View style={styles.section}>
        <Text variant="label" muted>
          {t('book.howDoYouNeedUs')}
        </Text>
        <Segmented
          options={BOOKING_MODES.map((m) => ({ key: m, label: t(`modes.${m}`) }))}
          value={draft.mode}
          onChange={(mode) => change({ mode })}
        />
      </View>

      <View style={styles.section}>
        <Text variant="label" muted>
          {t('book.whoIsRiding')}
        </Text>
        <View style={styles.pills}>
          {RIDERS.map((r) => (
            <Pill
              key={r}
              label={t(`riders.${r}`)}
              selected={draft.rider === r}
              onPress={() => change({ rider: r })}
            />
          ))}
        </View>
        <Text variant="caption" muted>
          {t(`book.riderNote.${draft.rider}`, { crew })}
        </Text>

        {draft.rider === 'someone_else' ? (
          <Card>
            <TextField
              label={t('book.guestName')}
              value={draft.passenger.name}
              onChangeText={(name) => change((d) => ({ passenger: { ...d.passenger, name } }))}
              autoCapitalize="words"
            />
            <TextField
              label={t('book.guestPhone')}
              value={draft.passenger.phone}
              onChangeText={(phone) => change((d) => ({ passenger: { ...d.passenger, phone } }))}
              keyboardType="phone-pad"
              placeholder="+60 12 345 6789"
            />
          </Card>
        ) : null}

        {draft.rider === 'children' ? (
          <Card>
            {draft.children.map((child, i) => (
              <View key={i} style={styles.child}>
                <TextField
                  label={t('book.childName')}
                  value={child.name}
                  onChangeText={(name) =>
                    change((d) => ({
                      children: d.children.map((c, j) => (j === i ? { ...c, name } : c)),
                    }))
                  }
                  autoCapitalize="words"
                />
                <TextField
                  label={t('book.childSchool')}
                  value={child.school}
                  onChangeText={(school) =>
                    change((d) => ({
                      children: d.children.map((c, j) => (j === i ? { ...c, school } : c)),
                    }))
                  }
                  autoCapitalize="words"
                />
                {draft.children.length > 1 ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      change((d) => ({ children: d.children.filter((_, j) => j !== i) }))
                    }
                    hitSlop={10}
                  >
                    <Text variant="caption" color={colors.brass}>
                      {t('book.removeChild')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
            {draft.children.length < 6 ? (
              <Button
                kind="secondary"
                label={t('book.addChild')}
                onPress={() =>
                  change((d) => ({ children: [...d.children, { name: '', school: '' }] }))
                }
              />
            ) : null}
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>{t('book.femaleOfficer')}</Text>
              <Switch
                accessibilityLabel={t('book.femaleOfficer')}
                value={draft.femaleOfficer}
                onValueChange={(femaleOfficer) => change({ femaleOfficer })}
                trackColor={{ true: colors.green, false: colors.border }}
                thumbColor={colors.text}
              />
            </View>
          </Card>
        ) : null}
      </View>

      <Card style={styles.details}>
        <DetailRow
          label={t('book.when')}
          value={whenSummary(draft)}
          aside={whenTag(draft)}
          onPress={() => router.push('/when')}
        />
        <DetailRow
          label={t('book.route')}
          value={routeSummary(draft)}
          placeholder={t('book.chooseRoute')}
          aside={t('book.edit')}
          onPress={() => router.push('/route')}
        />
        <View style={styles.note}>
          <Text variant="label" muted>
            {t('book.note')}
          </Text>
          <TextInput
            accessibilityLabel={t('book.note')}
            value={draft.note}
            onChangeText={(note) => change({ note })}
            placeholder={t('book.notePlaceholder')}
            placeholderTextColor={colors.muted}
            multiline
            maxLength={500}
            maxFontSizeMultiplier={1.6}
            style={styles.noteInput}
          />
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greeting: { gap: space.xs },
  section: { gap: space.sm },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  child: { gap: space.sm, paddingBottom: space.sm },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    gap: space.md,
  },
  switchLabel: { flex: 1 },
  details: { paddingVertical: space.xs, gap: 0 },
  note: { paddingVertical: space.md, gap: 2 },
  noteInput: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 15,
    minHeight: 44,
    paddingVertical: space.xs,
  },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1,
    borderColor: colors.brassBorder,
    backgroundColor: colors.brassSoft,
    borderRadius: 12,
    padding: space.md,
  },
  nextText: { flex: 1, gap: 2 },
  estimate: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  price: { fontFamily: fonts.heading, fontSize: 24, lineHeight: 30, color: colors.text },
  licence: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  licenceText: { flexShrink: 1 },
});
