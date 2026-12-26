import { brand } from '@perisai/config';

/** Phone design tokens. Colours come from the brand config so a rebrand is one file. */
export const colors = {
  ...brand.colors.phone,
  surfaceRaised: '#1A2533',
  brassSoft: '#2B2413',
  brassBorder: '#8A6A33',
  greenSoft: '#12291F',
  sosSoft: '#2A1412',
};

/** Font family names as registered with expo-font in each app's root layout. */
export const fonts = {
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemibold: 'Inter_600SemiBold',
  heading: 'SpaceGrotesk_600SemiBold',
  headingBold: 'SpaceGrotesk_700Bold',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 };
/** Minimum touch target, per the design brief. */
export const touch = 44;
