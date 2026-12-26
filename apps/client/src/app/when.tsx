import { scheduleWindows } from '@perisai/rules';
import { klDateString, minutesOf, t, type Schedule } from '@perisai/shared';
import { Button, Card, colors, Pill, Screen, space, Text, TopBar } from '@perisai/ui';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { DateStrip, TimeStrip, WeekdayPicker } from '@/components/Pickers';
import { issueText, repeatEnd, dayLabel, whenTag } from '@/lib/describe';
import { checkDraft, toRequest, useDraft } from '@/lib/draft';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="label" muted>
        {title}
      </Text>
      {children}
    </View>
  );
}

export default function When() {
  const { draft, update, options } = useDraft();
  const today = klDateString(new Date());
  const days = (options?.rules.maxDaysAhead ?? 60) + 1;
  const maxWeeks = options?.rules.maxRepeatWeeks ?? 8;
  const issue = checkDraft(draft).find((i) => i.field === 'schedule');

  let summary = whenTag(draft);
  if (draft.mode === 'hourly' && minutesOf(draft.hourly.end) <= minutesOf(draft.hourly.start)) {
    summary = `${summary} · ${t('when.nextDay')}`;
  }
  if (draft.mode === 'repeat') {
    const schedule = toRequest(draft).schedule;
    const jobs = scheduleWindows(schedule as Schedule).length;
    summary = `${dayLabel(draft.repeat.from)} – ${dayLabel(repeatEnd(draft))} · ${t('when.jobs', { count: jobs })}`;
  }

  return (
    <Screen
      footer={
        <>
          {issue ? (
            <Text variant="caption" color={colors.danger} accessibilityLiveRegion="polite">
              {issueText(issue.code)}
            </Text>
          ) : null}
          <Button label={t('client.done')} onPress={() => router.back()} />
        </>
      }
    >
      <TopBar title={t('when.title')} onBack={() => router.back()} backLabel={t('client.back')} />

      {draft.mode === 'hourly' ? (
        <>
          <Section title={t('when.date')}>
            <DateStrip
              first={today}
              count={days}
              value={draft.hourly.date}
              onChange={(date) => update((d) => ({ hourly: { ...d.hourly, date } }))}
            />
          </Section>
          <Section title={t('when.start')}>
            <TimeStrip
              value={draft.hourly.start}
              onChange={(start) => update((d) => ({ hourly: { ...d.hourly, start } }))}
            />
          </Section>
          <Section title={t('when.end')}>
            <TimeStrip
              value={draft.hourly.end}
              onChange={(end) => update((d) => ({ hourly: { ...d.hourly, end } }))}
            />
          </Section>
        </>
      ) : null}

      {draft.mode === 'single_trip' ? (
        <>
          <Section title={t('when.date')}>
            <DateStrip
              first={today}
              count={days}
              value={draft.single.date}
              onChange={(date) => update((d) => ({ single: { ...d.single, date } }))}
            />
          </Section>
          <Section title={t('when.pickup')}>
            <TimeStrip
              value={draft.single.pickup}
              onChange={(pickup) => update((d) => ({ single: { ...d.single, pickup } }))}
            />
          </Section>
        </>
      ) : null}

      {draft.mode === 'repeat' ? (
        <>
          <Section title={t('when.days')}>
            <WeekdayPicker
              value={draft.repeat.weekdays}
              onChange={(weekdays) => update((d) => ({ repeat: { ...d.repeat, weekdays } }))}
            />
          </Section>
          {draft.repeat.slots.map((slot, i) => (
            <Card key={i}>
              <View style={styles.slotHeader}>
                <Text variant="label" muted>
                  {t('when.time', { n: i + 1 })}
                </Text>
                {i > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    hitSlop={10}
                    onPress={() =>
                      update((d) => ({
                        repeat: { ...d.repeat, slots: d.repeat.slots.slice(0, 1) },
                      }))
                    }
                  >
                    <Text variant="caption" color={colors.brass}>
                      {t('when.removeTime')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              <Text variant="caption" muted>
                {t('when.start')}
              </Text>
              <TimeStrip
                value={slot.start}
                onChange={(start) =>
                  update((d) => ({
                    repeat: {
                      ...d.repeat,
                      slots: d.repeat.slots.map((s, j) => (j === i ? { ...s, start } : s)),
                    },
                  }))
                }
              />
              <Text variant="caption" muted>
                {t('when.end')}
              </Text>
              <TimeStrip
                value={slot.end}
                onChange={(end) =>
                  update((d) => ({
                    repeat: {
                      ...d.repeat,
                      slots: d.repeat.slots.map((s, j) => (j === i ? { ...s, end } : s)),
                    },
                  }))
                }
              />
            </Card>
          ))}
          {draft.repeat.slots.length < 2 ? (
            <Button
              kind="secondary"
              label={t('when.addTime')}
              onPress={() =>
                update((d) => ({
                  repeat: {
                    ...d.repeat,
                    slots: [...d.repeat.slots, { start: '13:30', end: '14:30' }],
                  },
                }))
              }
            />
          ) : null}
          <Section title={t('when.startsOn')}>
            <DateStrip
              first={today}
              count={days}
              value={draft.repeat.from}
              onChange={(from) => update((d) => ({ repeat: { ...d.repeat, from } }))}
            />
          </Section>
          <Section title={t('when.length')}>
            <View style={styles.pills}>
              {Array.from({ length: maxWeeks }, (_, i) => i + 1).map((w) => (
                <Pill
                  key={w}
                  label={w === 1 ? t('when.oneWeek') : t('when.weeks', { weeks: w })}
                  selected={draft.repeat.weeks === w}
                  onPress={() => update((d) => ({ repeat: { ...d.repeat, weeks: w } }))}
                />
              ))}
            </View>
          </Section>
        </>
      ) : null}

      <Text variant="caption" color={colors.brass}>
        {summary}
      </Text>
      <Text variant="caption" muted>
        {t('when.klTime')}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  slotHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
