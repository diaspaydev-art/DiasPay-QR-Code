import { describe, expect, it } from 'vitest';
import { DEFAULT_MODULES, SALE_MODULE, SALE_MODULE_CODE, checkSaleInput, decodePresentation, encodePresentation, presentationSecondsLeft, withoutSaleModule } from '../src';

// Lot E (T2) : vente d’un commerçant et QR de présentation DPP1.
describe('lot E : module des ventes', () => {
  it('RETAIL : fermé à l’assistant, règlement direct, sans bénéficiaire ni pièce (miroir de 0053)', () => {
    expect(SALE_MODULE).toMatchObject({ code: 'RETAIL', enabled: false, settlementMode: 'DIRECT', beneficiaryMode: 'NONE', requiredDocuments: [], multiplePayers: false });
    expect(DEFAULT_MODULES.some((m) => m.code === SALE_MODULE_CODE)).toBe(false);
  });
  it('absent de la liste des types de besoin', () => {
    expect(withoutSaleModule([...DEFAULT_MODULES, SALE_MODULE]).map((m) => m.code)).toEqual(DEFAULT_MODULES.map((m) => m.code));
  });
  it('saisie : montant entier positif, détail de 3 à 200 caractères, client facultatif', () => {
    expect(checkSaleInput({ amountMinor: 12_500, detail: '  Sac de riz ', payerPhone: ' ' })).toEqual({ amountMinor: 12_500, detail: 'Sac de riz' });
    expect(checkSaleInput({ amountMinor: 1, detail: 'abc', payerPhone: '+237699000099' }).payerPhone).toBe('+237699000099');
    for (const bad of [{ amountMinor: 0, detail: 'abc' }, { amountMinor: 1.5, detail: 'abc' }, { amountMinor: 100, detail: ' ab ' }, { amountMinor: 100, detail: 'x'.repeat(201) }]) {
      expect(() => checkSaleInput(bad)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    }
  });
});

describe('lot E : QR de présentation DPP1', () => {
  const ref = '0123456789abcdef0123456789abcdef';
  it('encodage : DPP1:<référence>, sans montant, nom ni lien', () => {
    expect(encodePresentation(ref.toUpperCase())).toBe(`DPP1:${ref}`);
    expect(() => encodePresentation('abc')).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
  });
  it('lecture : seule la forme DPP1 est acceptée, le reste donne null (message neutre)', () => {
    expect(decodePresentation(` DPP1:${ref.toUpperCase()} `)).toBe(ref);
    for (const other of [ref, `DPP2:${ref}`, `DPP1:${ref}0`, `https://diaspay.app/p/${ref}`, 'DPQ1:0123456789abcdef01:K1:sig', `DPP1:${ref}:x`, '']) {
      expect(decodePresentation(other)).toBeNull();
    }
  });
  it('compte à rebours : secondes restantes, jamais négatives', () => {
    const now = new Date('2026-11-22T10:00:00.000Z');
    expect(presentationSecondsLeft('2026-11-22T10:01:30.000Z', now)).toBe(90);
    expect(presentationSecondsLeft('2026-11-22T10:00:00.400Z', now)).toBe(1);
    expect(presentationSecondsLeft('2026-11-22T09:59:00.000Z', now)).toBe(0);
  });
});
