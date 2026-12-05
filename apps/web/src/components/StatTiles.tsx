import type { IconName } from '@diaspay/ui-tokens';
import { Icon } from './Icon';

export interface StatTile { value: number | string | null; label: string; icon: IconName; tone?: 'info' | 'pending' | 'error' | 'neutral' }

/**
 * Tuiles de compteurs en tête d’un écran de traitement (maquettes W-02 à W-06). Chaque valeur est calculée sur la file
 * déjà chargée ; tant qu’elle n’est pas connue : « — ». Le délai cible reste « à fixer » (non chiffré).
 */
export function StatTiles({ items, label }: { items: StatTile[]; label: string }) {
  return (
    <section className="stats" aria-label={label}>
      {items.map((s) => (
        <div key={s.label} className="stat">
          <span className={`stat-icon ${s.tone ?? 'info'}`}><Icon name={s.icon} /></span>
          <span className="stat-text">
            <span className="stat-value">{s.value ?? '—'}</span>
            <span className="stat-label">{s.label}</span>
          </span>
        </div>
      ))}
    </section>
  );
}

/** Plus de 24 h depuis cette date (file en attente). */
export const older24h = (iso: string | null | undefined, now = Date.now()) => !!iso && now - Date.parse(iso) > 86_400_000;
