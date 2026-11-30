import { featuredTrancheIndex } from '@diaspay/domain';
import type { Tracking } from '@diaspay/domain';
import { placeIn } from '@diaspay/api-client';
import type { Tranche, Transaction, TxFilter } from '@diaspay/api-client';
import { trackingOf } from './tracking';

// Finition (T2) : ligne de l’onglet Transactions selon F3-02. Logique pure, testée (test/finition.test.ts).

/** Filtres de l’onglet (F3-02) : Toutes, À payer, Envoyées. */
export const TX_TAB_FILTERS: readonly TxFilter[] = ['ALL', 'TO_PAY', 'SENT'];
/** Filtre reçu en paramètre de route (retour après l’envoi d’un dossier : « SENT »). */
export const isTxTabFilter = (v: unknown): v is TxFilter => (TX_TAB_FILTERS as readonly unknown[]).includes(v);

/** Place de l’utilisateur, affichée sous le titre : « À payer par vous », « Envoyée à … », prestataire. */
export type RowPlace = { kind: 'TO_PAY' } | { kind: 'SENT_TO'; name: string } | { kind: 'SENT' } | { kind: 'PROVIDER' } | { kind: 'NONE' };

export interface TxRowModel {
  /** Échéance mise en avant (même règle que le tableau du demandeur : question, retard, prochaine). */
  tranche: Tranche | undefined;
  /** Rang de l’échéance (1-based) et nombre d’échéances : titre « Scolarité, échéance 1 sur 3 » si plus d’une. */
  seq: number;
  count: number;
  place: RowPlace;
  tracking: Tracking | null;
  /** Montant affiché à droite : celui de l’échéance mise en avant, sinon le total. */
  amountMinor: number;
  /** Preuve de jalon à examiner (règle EVIDENCE_REVIEW, simulateur) : pastille dédiée à la place du suivi. */
  evidence: boolean;
}

export function txRow(tx: Transaction, userId: string | undefined, now: Date): TxRowModel {
  const i = featuredTrancheIndex(tx.tranches, now);
  const tranche = tx.tranches[i];
  const p = placeIn(tx, userId);
  const name = tx.payerName?.trim();
  const place: RowPlace = p.payer ? { kind: 'TO_PAY' }
    : p.initiator ? (name ? { kind: 'SENT_TO', name } : { kind: 'SENT' })
    : p.provider ? { kind: 'PROVIDER' } : { kind: 'NONE' };
  const evidence = tx.tranches.some((r) => r.status === 'PAID' && r.fundsState === 'HELD' && r.releaseMode === 'EVIDENCE_REVIEW' && r.evidenceCount > 0 && !r.confirmedAt);
  return {
    tranche, seq: i + 1, count: tx.tranches.length, place,
    tracking: tranche ? trackingOf(tx, tranche, now) : null,
    amountMinor: tranche?.amountMinor ?? tx.amount.amountMinor,
    evidence,
  };
}
