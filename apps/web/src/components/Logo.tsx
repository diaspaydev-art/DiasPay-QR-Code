import logo from '@/assets/brand/logo.png';
import logoInverse from '@/assets/brand/logo-inverse.png';

/**
 * Logo DiasPayQR v2 (4 décembre 2026), dérivé de l’image reçue : valable pour le pilote, remplacé par le SVG du client.
 * `inverse` : version pour fond bleu nuit (« Dias » en blanc). Servi depuis /_next/static (hors du proxy, sans
 * session). `alt` vide par défaut : le nom du bureau est écrit à côté.
 */
export function Logo({ height = 32, inverse = false, alt = '' }: { height?: number; inverse?: boolean; alt?: string }) {
  const img = inverse ? logoInverse : logo;
  return <img src={img.src} width={Math.round((height * img.width) / img.height)} height={height} alt={alt} className="logo" decoding="async" />;
}
