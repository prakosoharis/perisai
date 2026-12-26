import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { colors, fonts } from './tokens';

export function Avatar({ initials, size = 48 }: { initials: string; size?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <Text style={[styles.text, { fontSize: size * 0.36 }]} color={colors.onBrass}>
        {initials}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { backgroundColor: colors.brass, alignItems: 'center', justifyContent: 'center' },
  text: { fontFamily: fonts.headingBold },
});
