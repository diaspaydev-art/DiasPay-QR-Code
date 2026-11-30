import { describe, expect, it } from 'vitest';

import { kindLabel, signalDetail, signalSubject } from '@/features/signalements/labels';

// Finition (T5) : libellés de l’écran « Signalements » (maquette « Bureau signalements »).
const account = { source: 'ACCOUNT' as const, kind: 'REFERENCE_FAILURES', accountRef: '8f2a1b3c', reference: null, count: 11, window: '1 hour', otherReference: null, otherCount: 0 };
const doc = { source: 'DOCUMENT' as const, kind: 'DOCUMENT_REUSED', accountRef: null, reference: '2604AB12', count: 0, window: null, otherReference: '2477CD34', otherCount: 1 };

describe('signalements : libellés', () => {
  it('nature de l’événement, comme la maquette', () => {
    expect(kindLabel(account)).toBe('Trop de références inconnues');
    expect(kindLabel(doc)).toBe('Pièce réutilisée');
    expect(kindLabel({ kind: 'AUTRE_RAISON' })).toBe('Activité suspecte');   // raison inconnue : libellé générique, jamais le code
  });
  it('compte ou dossier', () => {
    expect(signalSubject(account)).toBe('Compte 8f2a1b3c…');
    expect(signalSubject(doc)).toBe('2604AB12');
  });
  it('détail : échecs en une heure ; même pièce qu’une autre opération (et combien d’autres)', () => {
    expect(signalDetail(account)).toBe('11 échecs en une heure');
    expect(signalDetail({ ...account, window: null })).toBe('11 échecs');
    expect(signalDetail(doc)).toBe('Même pièce que 2477CD34');
    expect(signalDetail({ ...doc, otherCount: 2 })).toBe('Même pièce que 2477CD34 et 1 autre opération');
    expect(signalDetail({ ...doc, otherCount: 4 })).toBe('Même pièce que 2477CD34 et 3 autres opérations');
  });
});
