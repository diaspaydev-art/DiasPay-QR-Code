import { t, tMaybe, tn } from '@/i18n';
import type { SignalRow } from '@/lib/bo';

// Finition (T5) : libellés d’un signalement, purs et testés (test/signalements.test.ts).

/** Nature : « Trop de références inconnues », « Pièce réutilisée », sinon « Activité suspecte ». */
export const kindLabel = (r: Pick<SignalRow, 'kind'>): string => tMaybe(`sig.kind.${r.kind}`) ?? t('sig.kind.SUSPICIOUS_ACTIVITY');

/** Colonne « Compte ou dossier » : « Compte 8f2a1b3c… » ou la référence de l’opération. */
export const signalSubject = (r: Pick<SignalRow, 'source' | 'accountRef' | 'reference'>): string =>
  r.source === 'ACCOUNT' ? t('sig.account', { ref: r.accountRef ?? '—' }) : r.reference ?? '—';

/** Colonne « Détail » : « 11 échecs en une heure » ou « Même pièce que 1A2B3C4D (et n autres) ». */
export function signalDetail(r: Pick<SignalRow, 'source' | 'count' | 'window' | 'otherReference' | 'otherCount'>): string {
  if (r.source === 'ACCOUNT') return r.window === '1 hour' ? t('sig.failures.hour', { n: r.count }) : t('sig.failures', { n: r.count });
  const ref = r.otherReference ?? '—';
  return r.otherCount > 1 ? tn('sig.sameAsMore', r.otherCount - 1, { ref }) : t('sig.sameAs', { ref });
}
