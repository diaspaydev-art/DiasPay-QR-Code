import { isNormalizablePhone, levelRank, messageError, witnessAwaited, witnessChangeable } from '@diaspay/domain';
import type { WitnessStatus } from '@diaspay/domain';
import type { PayerWitness, RequestView, WitnessView } from '@diaspay/api-client';

// Lot F : témoins (parcours 10). Logique pure des écrans, testée (test/lotf.test.ts).

/** P6 : le payeur peut ajouter un témoin tant que la demande attend sa décision (mêmes conditions que designate_witness). */
export function canAddWitness(v: RequestView): boolean {
  return v.txStatus === 'ACTIVE' && !v.onHold && !v.disputeOpen && (v.status === 'SUBMITTED' || v.status === 'INFO_REQUESTED');
}

/** Témoins montrés au payeur : un témoin retiré disparaît de la carte (il reste dans l’historique). */
export const shownWitnesses = (v: RequestView): PayerWitness[] => v.witnesses.filter((w) => !w.removed);

/**
 * Finition (T3, liste de contrôle point 77) : témoins dont la réponse est signalée en haut de l’espace de vérification,
 * à la déclaration (toute nature) et au refus de l’invitation seulement (décision Q3) ; jamais à la simple acceptation.
 */
export const witnessNotices = (v: RequestView): PayerWitness[] => shownWitnesses(v).filter((w) => w.status === 'DECLINED' || !!w.declaredAt);

/** Ton du bandeau : alerte dès qu’une réponse signale une anomalie, ne peut pas confirmer, ou déclare un lien ; vert si tout confirme. */
export function noticeTone(list: readonly PayerWitness[]): 'ok' | 'wait' | 'alert' {
  if (list.some((w) => w.hasLink || w.status === 'ANOMALY' || w.status === 'REFUSED')) return 'alert';
  return list.length > 0 && list.every((w) => w.status === 'CONFIRMED') ? 'ok' : 'wait';
}

/** Libellé de la pastille : invitation, réponse ou nature de la déclaration (jamais « certifié », W-05). */
export const witnessStatusKey = (s: WitnessStatus): string => `witnessStatus_${s}`;
/** Ton de la pastille : confirme (vert), en partie ou en attente (jaune), anomalie ou ne peut pas confirmer (alerte). */
export function witnessTone(s: WitnessStatus): 'ok' | 'wait' | 'alert' | 'neutral' {
  if (s === 'CONFIRMED') return 'ok';
  if (s === 'ANOMALY' || s === 'REFUSED') return 'alert';
  if (s === 'PARTIAL' || s === 'INVITED' || s === 'ACCEPTED') return 'wait';
  return 'neutral';
}

export interface WitnessCardActions { stopWaiting: boolean; remove: boolean; awaited: boolean; anotherWitness: boolean }
/**
 * Actions du payeur sur un témoin (décision C) : ne plus attendre (témoin bloquant sans réponse), retirer (tant qu’aucune
 * déclaration n’est arrivée) ; refus du témoin : le payeur peut en désigner un autre (variante du parcours 10).
 */
export function witnessActions(w: PayerWitness, v: RequestView): WitnessCardActions {
  const open = canAddWitness(v);
  const state = { status: w.status, blocking: w.blocking, removed: w.removed };
  return {
    awaited: witnessAwaited(state),
    stopWaiting: open && witnessAwaited(state),
    remove: open && witnessChangeable(state),
    anotherWitness: open && w.status === 'DECLINED',
  };
}

/** Identité vérifiée du témoin (N1 au moins : exigée dès l’acceptation, décision E). */
export const witnessVerified = (level: string | undefined): boolean => levelRank(level as never) >= 1;

/** F10-01 : formulaire « Ajouter un témoin » ; null : prêt à envoyer. */
export function designateFormError(phone: string, subject: string): 'phone' | 'subject' | null {
  if (!isNormalizablePhone(phone.trim())) return 'phone';
  if (messageError(subject)) return 'subject';
  return null;
}

/** Témoin : invitations ouvertes en premier (à répondre ou à déclarer), puis les autres. */
export function invitationStage(w: WitnessView): 'ANSWER' | 'DECLARE' | 'DONE' | 'CLOSED' {
  if (w.status === 'INVITED') return w.open ? 'ANSWER' : 'CLOSED';
  if (w.status === 'ACCEPTED') return w.open ? 'DECLARE' : 'CLOSED';
  return 'DONE';
}
