import { describe, expect, it } from 'vitest';
import { NBSP, frenchSpacing, withFrenchSpacing } from '../src/typography';

describe('typographie française (finition, Q6)', () => {
  it('espace insécable avant « : ; ? ! » et à l’intérieur des guillemets', () => {
    expect(frenchSpacing('Motif : obligatoire ; vraiment ? Oui !')).toBe(`Motif${NBSP}: obligatoire${NBSP}; vraiment${NBSP}? Oui${NBSP}!`);
    expect(frenchSpacing('Sous « Envoyées »')).toBe(`Sous «${NBSP}Envoyées${NBSP}»`);
  });
  it('rien d’autre ne change : heures, adresses, paramètres, ponctuation collée', () => {
    expect(frenchSpacing('10:30, https://diaspay.app, {name} : {status}')).toBe(`10:30, https://diaspay.app, {name}${NBSP}: {status}`);
    expect(frenchSpacing('Déjà insécable : oui')).toBe('Déjà insécable : oui');
  });
  it('idempotent ; dictionnaire entier', () => {
    const once = frenchSpacing('Payer ? « Oui »');
    expect(frenchSpacing(once)).toBe(once);
    expect(withFrenchSpacing({ a: 'Total : 3', b: 'Rien' })).toEqual({ a: `Total${NBSP}: 3`, b: 'Rien' });
  });
});
