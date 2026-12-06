/**
 * Calculs d’affichage du tableau de bord (fonctions pures, testées dans test/tableau.test.ts). Aucune règle métier :
 * la base compte, l’écran présente. Les dates sont des jours locaux AAAA-MM-JJ (fuseau du réglage dashboard_timezone).
 */

export type Preset = 'today' | '7' | '14' | '30' | 'custom';
export const PRESETS: Preset[] = ['today', '7', '14', '30', 'custom'];

/** Décale un jour AAAA-MM-JJ de `delta` jours (calcul en UTC : aucun décalage de fuseau). */
export function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) + delta * 86_400_000);
  return t.toISOString().slice(0, 10);
}

/**
 * Bornes envoyées à bo_dashboard. « 14 jours » (par défaut) laisse la base choisir (aujourd’hui dans son fuseau) ;
 * les autres choix partent du dernier jour connu (`today`, renvoyé par la base). Sans `today` : bornes nulles.
 */
export function presetRange(preset: Preset, today: string | null, custom: { from: string; to: string }): { from: string | null; to: string | null } {
  if (preset === 'custom') return { from: custom.from || null, to: custom.to || null };
  if (!today || preset === '14') return { from: null, to: null };
  const span = preset === 'today' ? 1 : Number(preset);
  return { from: addDays(today, 1 - span), to: today };
}

/** Pourcentage entier (« 11 ») ; nul quand le total est nul. */
export const percent = (part: number, total: number): number | null => (total > 0 ? Math.round((part * 100) / total) : null);

/** Taux à une décimale (« 95,1 ») ; nul quand le total est nul. */
export function rate(part: number, total: number): string | null {
  if (total <= 0) return null;
  return (Math.round((part * 1000) / total) / 10).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** Durée en heures décimales : « 40 min », « 3 h 40 », « 2 j 5 h » ; nulle : null. */
export function formatHours(hours: number | null): string | null {
  if (hours == null || !Number.isFinite(hours)) return null;
  const min = Math.round(hours * 60);
  if (min < 60) return `${min}\u00a0min`;
  if (min < 24 * 60) {
    const h = Math.floor(min / 60); const m = min % 60;
    return m ? `${h}\u00a0h\u00a0${String(m).padStart(2, '0')}` : `${h}\u00a0h`;
  }
  const d = Math.floor(min / 1440); const h = Math.floor((min % 1440) / 60);
  return h ? `${d}\u00a0j\u00a0${h}\u00a0h` : `${d}\u00a0j`;
}

/** Graduation de l’axe vertical : quatre pas égaux, chacun « rond » (1, 2, 3, 4, 5, 6 ou 8 × 10ⁿ, entier). */
export function niceMax(max: number): number {
  const raw = Math.max(1, max / 4);
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 3, 4, 5, 6, 8, 10].map((k) => k * pow).find((v) => v >= raw) ?? 10 * pow;
  return 4 * Math.max(1, Math.ceil(step));
}

/** Plus grande valeur d’une liste (au moins 1, pour des barres proportionnelles sans division par zéro). */
export const maxOf = (values: number[]): number => Math.max(1, ...values);

/** Libellé court d’un jour AAAA-MM-JJ : « 21 nov. » (sans décalage de fuseau). */
export function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1));
}

/** Pas des libellés de l’axe horizontal : au plus `max` libellés. */
export const labelStep = (count: number, max = 8): number => Math.max(1, Math.ceil(count / max));
