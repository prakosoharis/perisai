import { needsDropoff } from '@perisai/rules';
import { t } from '@perisai/shared';
import { Button, Card, colors, Screen, space, Text, TopBar } from '@perisai/ui';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { PlaceEditor } from '@/components/PlaceEditor';
import { issueText } from '@/lib/describe';
import { checkDraft, useDraft } from '@/lib/draft';

const MAX_STOPS = 5;

export default function Route() {
  const { draft, update, options } = useDraft();
  const saved = options?.places ?? [];
  const dropoff = needsDropoff(draft.mode);
  const issue = checkDraft(draft).find((i) => i.field === 'route');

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
      <TopBar title={t('route.title')} onBack={() => router.back()} backLabel={t('client.back')} />

      <Card>
        <PlaceEditor
          title={t('route.pickup')}
          value={draft.pickup}
          saved={saved}
          onChange={(pickup) => update({ pickup })}
        />
      </Card>

      {draft.stops.map((stop, i) => (
        <Card key={i}>
          <PlaceEditor
            title={t('route.stop', { n: i + 2 })}
            value={stop}
            saved={saved}
            onChange={(p) =>
              update((d) => ({ stops: d.stops.map((s, j) => (j === i ? (p ?? s) : s)) }))
            }
            onRemove={() => update((d) => ({ stops: d.stops.filter((_, j) => j !== i) }))}
          />
        </Card>
      ))}

      {draft.stops.length < MAX_STOPS ? (
        <Button
          kind="secondary"
          label={t('route.addStop')}
          onPress={() =>
            update((d) => ({ stops: [...d.stops, { address: '', area: d.pickup?.area ?? '' }] }))
          }
        />
      ) : null}

      {dropoff ? (
        <Card>
          <PlaceEditor
            title={t('route.dropoff')}
            value={draft.dropoff}
            saved={saved}
            onChange={(p) => update({ dropoff: p })}
          />
        </Card>
      ) : null}

      <Text variant="caption" muted style={styles.note}>
        {t('route.areaNote')}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { marginTop: space.xs },
});
