import { iconPaths } from '@diaspay/ui-tokens';
import type { IconName } from '@diaspay/ui-tokens';

/**
 * Icône au trait (charte v2, jeu partagé avec l’application). Couleur héritée du texte (currentColor) : aucune couleur ni
 * style en ligne (CSP stricte). Décorative : le texte voisin ou le libellé du bouton porte le sens.
 */
export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"
      strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>
      <path d={iconPaths[name]} />
    </svg>
  );
}
