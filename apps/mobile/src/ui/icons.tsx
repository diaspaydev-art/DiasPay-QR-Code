import Svg, { Path } from 'react-native-svg';
import { iconPaths, palette } from '@diaspay/ui-tokens';
import type { IconName } from '@diaspay/ui-tokens';

export type { IconName };
import { svgA11y } from './svgA11y';

/** Jeu d’icônes au trait (24 × 24). Sans `accessibilityLabel`, l’icône est décorative. */
export const ICONS = iconPaths;


export function Icon({ name, size = 24, color = palette.ink, strokeWidth = 1.8, accessibilityLabel }: {
  name: IconName; size?: number; color?: string; strokeWidth?: number; accessibilityLabel?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      {...svgA11y(accessibilityLabel)}>
      <Path d={ICONS[name]} />
    </Svg>
  );
}
