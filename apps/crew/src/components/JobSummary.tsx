import { formatMoney, formatRange, t, type JobView } from '@perisai/shared';
import { Card, colors, fonts, space, Text } from '@perisai/ui';
import { StyleSheet, View } from 'react-native';

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.cell}>
      <Text variant="label" muted>
        {label}
      </Text>
      <Text variant="bodyStrong">{value}</Text>
    </View>
  );
}

/** The job card from the design: service, time, client, dress code, vehicle and pay. */
export function JobSummary({ job, compact }: { job: JobView; compact?: boolean }) {
  return (
    <Card highlight={['en_route', 'handover', 'in_progress'].includes(job.status)}>
      <View style={styles.between}>
        <View style={styles.chip}>
          <Text variant="caption" color={colors.brass} style={styles.chipText}>
            {t(`services.${job.service}`)}
          </Text>
        </View>
        <Text variant="caption" muted>
          {`${job.code}, ${t(`modes.${job.mode}`).toLowerCase()}`}
        </Text>
      </View>
      <Text variant="heading">{formatRange(job.startsAt, job.endsAt)}</Text>
      <View style={styles.grid}>
        <Cell label={t('crew.client')} value={job.clientLabel} />
        <Cell label={t('crew.dressCode')} value={job.dressCode ?? '—'} />
        {compact ? null : (
          <>
            <Cell label={t('crew.vehicle')} value={job.vehicle ?? '—'} />
            <Cell
              label={t('crew.yourPay')}
              value={formatMoney(job.crewPay ?? 0, { whole: true })}
            />
          </>
        )}
      </View>
      {compact ? (
        <Text variant="caption" color={job.status === 'needs_crew' ? colors.muted : colors.brass}>
          {t(`status.${job.status}`)}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.sm,
  },
  chip: {
    backgroundColor: colors.brassSoft,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: { fontFamily: fonts.bodySemibold },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md, marginTop: space.xs },
  cell: { width: '50%', gap: 2, paddingRight: space.sm },
});
