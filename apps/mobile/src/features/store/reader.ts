import { decodePresentation } from '@diaspay/domain';

/**
 * Lot E (T4) : lecteur du client (F9-02b). Seul un QR de présentation DPP1 est envoyé au serveur ; tout autre texte (lien,
 * eQR, référence nue, autre QR) donne un message neutre et n’envoie rien. Aucune saisie manuelle.
 */
export type ReaderOutcome = { kind: 'claim'; reference: string } | { kind: 'notDiasPay' };

export function readScanned(text: string): ReaderOutcome {
  const reference = decodePresentation(text);
  return reference ? { kind: 'claim', reference } : { kind: 'notDiasPay' };
}

/** Refus explicites de la prise en charge (claimPresentation), avec un message propre au lecteur ; le reste : OTHER. */
export const READER_ERRORS = ['TOKEN_EXPIRED', 'TOKEN_REVOKED', 'TOKEN_USED', 'UNKNOWN_REFERENCE', 'NOT_PAYABLE', 'TOO_MANY_ATTEMPTS'] as const;
export type ReaderError = (typeof READER_ERRORS)[number] | 'OTHER';

export function readerError(code: string | undefined): ReaderError {
  return (READER_ERRORS as readonly string[]).includes(code ?? '') ? (code as ReaderError) : 'OTHER';
}

/**
 * Anti-rebond : la caméra signale le même QR plusieurs fois par seconde. Un texte déjà traité n’est relu qu’après `ms`
 * (2 s), pour qu’un même QR refusé ne soit pas renvoyé en boucle au serveur (chaque échec compte dans la limite horaire).
 */
export function shouldHandle(last: { text: string; at: number } | null, text: string, at: number, ms = 2000): boolean {
  return !last || last.text !== text || at - last.at >= ms;
}

/**
 * Lot E (T7) : état de l’écran de décision F9-03. Après « Refuser », l’écran reste affiché avec la confirmation
 * (« Vente refusée. Le commerçant en est informé. ») jusqu’à ce que le client le quitte : `refusedHere` la montre dès la
 * réponse du serveur, avant même la relecture de la demande ; une demande déjà refusée la montre aussi à la réouverture.
 */
export type StoreDecisionState = 'OPEN' | 'REFUSED' | 'PAID' | 'PAYING' | 'CLOSED';
export function storeDecisionState(status: string | undefined, refusedHere: boolean): StoreDecisionState {
  if (refusedHere || status === 'REJECTED') return 'REFUSED';
  if (status === 'SUBMITTED') return 'OPEN';
  if (status === 'PAID' || status === 'REFUNDED') return 'PAID';
  if (status === 'ACCEPTED') return 'PAYING';
  return 'CLOSED';
}
