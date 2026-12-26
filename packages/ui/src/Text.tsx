import { Text as RNText, type TextProps } from 'react-native';
import { colors, fonts } from './tokens';

type Variant = 'title' | 'heading' | 'body' | 'bodyStrong' | 'label' | 'caption';

const styles: Record<Variant, { fontFamily: string; fontSize: number; lineHeight: number; letterSpacing?: number }> = {
  title: { fontFamily: fonts.heading, fontSize: 26, lineHeight: 32 },
  heading: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.bodySemibold, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: fonts.bodySemibold, fontSize: 12, lineHeight: 16, letterSpacing: 0.8 },
  caption: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
};

export interface AppTextProps extends TextProps {
  variant?: Variant;
  color?: string;
  muted?: boolean;
}

/** Text with the brand fonts. Respects the phone's dynamic text size (capped so layouts hold). */
export function Text({ variant = 'body', color, muted, style, ...rest }: AppTextProps) {
  const base = styles[variant];
  return (
    <RNText
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[
        base,
        { color: color ?? (muted ? colors.muted : colors.text) },
        variant === 'label' && { textTransform: 'uppercase' },
        style,
      ]}
    />
  );
}
