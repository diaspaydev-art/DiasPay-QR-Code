import { describe, expect, it } from 'vitest';
import {
  TIMELINE_ACTORS, TIMELINE_EVENTS, WITNESS_CONSENT_VERSION, WITNESS_OUTCOMES, isWitnessDeclared, witnessAcceptError, witnessAwaited,
  witnessChangeable, witnessStatementError, witnessesPending,
} from '../src';

// Lot F (T2) : témoins, miroir de 0054.
describe('lot F : témoins', () => {
  it('quatre natures de déclaration, aucune « certification » [W-04, W-05]', () => {
    expect(WITNESS_OUTCOMES).toEqual(['CONFIRMED', 'PARTIAL', 'ANOMALY', 'REFUSED']);
    expect(isWitnessDeclared('ANOMALY')).toBe(true);
    expect(isWitnessDeclared('ACCEPTED')).toBe(false);
    expect(WITNESS_CONSENT_VERSION).toBe('temoin-2026-11-22');
  });

  it('un témoin bloquant retient le paiement jusqu’à sa déclaration ou son refus [W-06]', () => {
    expect(witnessAwaited({ status: 'INVITED', blocking: true, removed: false })).toBe(true);
    expect(witnessAwaited({ status: 'ACCEPTED', blocking: true, removed: false })).toBe(true);
    // Toute déclaration lève l’attente, même une anomalie ; un refus aussi.
    for (const status of [...WITNESS_OUTCOMES, 'DECLINED'] as const) expect(witnessAwaited({ status, blocking: true, removed: false })).toBe(false);
    // Retiré, ou « ne plus attendre » (décision C).
    expect(witnessAwaited({ status: 'INVITED', blocking: true, removed: true })).toBe(false);
    expect(witnessAwaited({ status: 'INVITED', blocking: false, removed: false })).toBe(false);
    expect(witnessesPending([
      { status: 'INVITED', blocking: true, removed: false }, { status: 'CONFIRMED', blocking: true, removed: false },
      { status: 'ACCEPTED', blocking: true, removed: false },
    ])).toBe(2);
  });

  it('le payeur retire ou n’attend plus un témoin tant qu’aucune déclaration n’est arrivée (décision C)', () => {
    expect(witnessChangeable({ status: 'INVITED', blocking: true, removed: false })).toBe(true);
    expect(witnessChangeable({ status: 'ACCEPTED', blocking: false, removed: false })).toBe(true);
    expect(witnessChangeable({ status: 'PARTIAL', blocking: true, removed: false })).toBe(false);
    expect(witnessChangeable({ status: 'DECLINED', blocking: true, removed: false })).toBe(false);
    expect(witnessChangeable({ status: 'INVITED', blocking: true, removed: true })).toBe(false);
  });

  it('acceptation : identité vérifiée, cases exclusives, « pas une certification », dans l’ordre du serveur [W-02, W-03]', () => {
    const ok = { hasLink: false, notCertification: true };
    expect(witnessAcceptError('N0', ok)).toBe('ENROLMENT_REQUIRED');
    expect(witnessAcceptError(undefined, ok)).toBe('ENROLMENT_REQUIRED');
    expect(witnessAcceptError('N1', { hasLink: null, notCertification: true })).toBe('VALIDATION');
    expect(witnessAcceptError('N1', { hasLink: false, linkDetail: 'cousin', notCertification: true })).toBe('VALIDATION');
    expect(witnessAcceptError('N1', { hasLink: true, linkDetail: 'x'.repeat(2001), notCertification: true })).toBe('VALIDATION');
    expect(witnessAcceptError('N1', { hasLink: false, notCertification: false })).toBe('CONSENT_REQUIRED');
    expect(witnessAcceptError('N1', ok)).toBeNull();
    expect(witnessAcceptError('N2', { hasLink: true, notCertification: true })).toBeNull();   // lien déclaré, précision facultative
    expect(witnessAcceptError('N3', { hasLink: true, linkDetail: 'Cousin du demandeur', notCertification: true })).toBeNull();
  });

  it('déclaration : nature connue, texte obligatoire, 3 pièces au plus [W-04]', () => {
    expect(witnessStatementError('CERTIFIED', 'Vu sur place', 0)).toBe('VALIDATION');
    expect(witnessStatementError(undefined, 'Vu sur place', 0)).toBe('VALIDATION');
    expect(witnessStatementError('CONFIRMED', '  ', 0)).toBe('REASON_REQUIRED');
    expect(witnessStatementError('CONFIRMED', 'x'.repeat(2001), 0)).toBe('VALIDATION');
    expect(witnessStatementError('PARTIAL', 'Vu sur place', 4)).toBe('TOO_MANY_FILES');
    expect(witnessStatementError('REFUSED', 'Je n’ai pas pu entrer', 3)).toBeNull();
  });

  it('chronologie : événements de témoin et acteur « témoin », sans contenu (décision F)', () => {
    for (const e of ['WITNESS_INVITED', 'WITNESS_ACCEPTED', 'WITNESS_DECLINED', 'WITNESS_DECLARED', 'WITNESS_REMOVED', 'WITNESS_WAIVED']) {
      expect(TIMELINE_EVENTS as readonly string[]).toContain(e);
    }
    expect(TIMELINE_EVENTS as readonly string[]).not.toContain('WITNESS_DOCUMENT_ADDED');
    expect(TIMELINE_ACTORS).toContain('WITNESS');
  });
});
