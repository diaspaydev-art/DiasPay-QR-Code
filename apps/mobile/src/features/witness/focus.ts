/**
 * Refonte v2 (T9f) : après l’invitation d’un témoin, l’espace de vérification défile jusqu’à sa carte, dont l’état
 * (« Invité, pas encore de réponse ») est sinon sous le pied fixe des décisions. Signal à usage unique, posé par l’écran
 * d’invitation juste avant le retour, lu une fois par l’espace de vérification.
 */
let pending: string | null = null;

export function requestWitnessFocus(trancheId: string): void { pending = trancheId; }

/** Vrai une seule fois pour la demande indiquée. */
export function takeWitnessFocus(trancheId: string): boolean {
  if (pending !== trancheId) return false;
  pending = null;
  return true;
}
