import { Image } from 'react-native';

/**
 * Logo DiasPayQR v2 (4 décembre 2026). Images dérivées du logo reçu (docs/maquette/charte-v2/logo) :
 * valables pour l’application de test, remplacées par le SVG du client avant toute soumission aux boutiques.
 *
 * - `full` : logo complet, sur fond blanc ou très clair uniquement ;
 * - `inverse` : logo complet sur fond bleu nuit (« Dias » en blanc) ;
 * - `symbol` : symbole « P » seul.
 *
 * `size` est la hauteur affichée ; la largeur suit les proportions de l’image.
 * Sans `accessibilityLabel`, le logo est décoratif (caché aux lecteurs d’écran).
 */
const SOURCES = {
  full: { src: require('../../assets/brand/logo.png'), ratio: 2126 / 689 },
  inverse: { src: require('../../assets/brand/logo-inverse.png'), ratio: 2126 / 689 },
  symbol: { src: require('../../assets/brand/symbol.png'), ratio: 667 / 628 },
} as const;

export type LogoVariant = keyof typeof SOURCES;

export function Logo({ size = 72, variant = 'symbol', accessibilityLabel }: { size?: number; variant?: LogoVariant; accessibilityLabel?: string }) {
  const { src, ratio } = SOURCES[variant];
  const a11y = accessibilityLabel
    ? { accessible: true, accessibilityRole: 'image' as const, accessibilityLabel }
    : { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };
  return <Image source={src} style={{ height: size, width: Math.round(size * ratio) }} resizeMode="contain" {...a11y} />;
}
