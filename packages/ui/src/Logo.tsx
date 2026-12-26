import { brand } from '@perisai/config';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Text } from './Text';
import { colors, fonts } from './tokens';

/** Brand mark and wordmark from packages/config. */
export function Logo({ suffix }: { suffix?: string }) {
  return (
    <View style={styles.row} accessibilityRole="header" accessibilityLabel={brand.apps.client.name}>
      <Svg width={22} height={22} viewBox={brand.logo.viewBox} fill="none">
        <Path d={brand.logo.path} stroke={colors.brass} strokeWidth={brand.logo.strokeWidth} strokeLinejoin="round" />
      </Svg>
      <Text style={styles.word}>{brand.wordmark}</Text>
      {suffix ? (
        <Text variant="caption" muted>
          {suffix}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  word: { fontFamily: fonts.headingBold, fontSize: 18, letterSpacing: 2.5 },
});
