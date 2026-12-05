import { describe, expect, it } from 'vitest';
import { backoffice, callouts, chart, chips, contrastRatio, neutralTint, palette, semantic, statusDot } from '../src';

// Charte v2 (4 décembre 2026). Texte courant : 4,5:1 au moins ; éléments graphiques : 3:1 au moins.
describe('contraste WCAG AA (4,5 minimum pour le texte courant)', () => {
  const pairs: Array<[string, string, string]> = [
    ['texte sur fond d’écran', semantic.text, semantic.background],
    ['texte sur carte', semantic.text, semantic.surface],
    ['texte secondaire sur fond d’écran', semantic.textMuted, semantic.background],
    ['texte secondaire sur carte', semantic.textMuted, semantic.surface],
    ['texte secondaire sur ciel', semantic.textMuted, palette.sky],
    ['blanc sur bleu nuit (bouton principal)', semantic.onPrimary, semantic.primary],
    ['blanc sur bleu nuit appuyé', semantic.onPrimary, semantic.primaryPressed],
    ['bleu nuit sur jaune (bouton d’appel)', semantic.onAccent, semantic.accent],
    ['bleu nuit sur blanc (titres, bouton secondaire)', palette.navy, palette.card],
    ['bleu nuit sur fond d’écran', palette.navy, palette.background],
    ['bleu nuit sur ciel (choix sélectionné)', palette.navy, palette.sky],
    ['lien bleu action sur blanc', semantic.link, palette.card],
    ['lien bleu action sur fond d’écran', semantic.link, palette.background],
    ['vert « payée » sur blanc', semantic.success, palette.card],
    ['erreur sur blanc', semantic.error, palette.card],
    ['erreur sur fond d’écran', semantic.error, palette.background],
    ['blanc sur rouge de refus (bouton)', palette.card, palette.redText],
    ['jaune sur bleu nuit (« QR », compteurs, bouton jaune)', palette.yellow, palette.navy],
    ['segment inactif (bleu nuit sur gris clair)', palette.navy, neutralTint],
    ...Object.entries(chips).map(([k, c]): [string, string, string] => [`pastille de statut ${k}`, c.fg, c.bg]),
    ...Object.entries(callouts).map(([k, c]): [string, string, string] => [`encadré ${k}`, c.fg, c.bg]),
    // Bureau de contrôle.
    ['tableau : texte sur ligne choisie', semantic.text, backoffice.rowSelected],
    ['tableau : texte secondaire sur ligne choisie', semantic.textMuted, backoffice.rowSelected],
    ['empreinte sur blanc', backoffice.hashText, palette.card],
    ['empreinte sur fond d’écran', backoffice.hashText, palette.background],
    ['légende du visionneur', semantic.textMuted, backoffice.viewerBg],
    ['menu : blanc sur bleu nuit', palette.card, backoffice.sideBg],
    ['menu : titre de section sur bleu nuit', backoffice.sideSection, backoffice.sideBg],
    ['menu : texte secondaire sur bleu nuit', backoffice.sideMuted, backoffice.sideBg],
  ];
  it.each(pairs)('%s', (_name, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('contraste WCAG AA (3 minimum pour les éléments graphiques)', () => {
  const pairs: Array<[string, string, string]> = [
    ['icône d’erreur sur blanc', semantic.errorIcon, palette.card],
    ['icône d’erreur sur rouge clair', semantic.errorIcon, palette.errorTint],
    ['point « vérifié » sur blanc', statusDot.active, palette.card],
    ['point « à examiner » sur blanc', statusDot.review, palette.card],
    ['point « erreur » sur blanc', statusDot.error, palette.card],
    ['point désactivé sur blanc', statusDot.draft, palette.card],
    ['icône bleu nuit sur pastille ciel', palette.navy, palette.sky],
    ['segment actif de la barre de progression', palette.navy, palette.background],
    ['contour bleu nuit du focus sur fond clair', palette.navy, palette.background],
    ['anneau de focus clair sur bleu nuit', palette.focus, palette.navy],
    ['trait jaune de l’onglet actif sur bleu nuit', palette.yellow, palette.navy],
  ];
  it.each(pairs)('%s', (_name, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(3);
  });
});

describe('règles de la charte', () => {
  it('jamais de texte jaune sur fond clair : le jaune est sous 3:1 sur blanc, décor seulement', () => {
    expect(contrastRatio(palette.yellow, palette.card)).toBeLessThan(3);
  });

  it('anneau de focus #8FB0F0 : sous 3:1 sur fond clair, il est doublé d’un contour bleu nuit (voir le test ci-dessus)', () => {
    expect(contrastRatio(palette.focus, palette.card)).toBeLessThan(3);
  });

  it('graphiques : quatre couleurs dans l’ordre validé ; seule la première atteint 3:1, les valeurs sont donc toujours écrites', () => {
    expect(chart).toEqual(['#257DE0', '#F47230', '#00B894', '#F2A600']);
    expect(contrastRatio(chart[0], palette.card)).toBeGreaterThanOrEqual(3);
    expect(chart.slice(1).every((c) => contrastRatio(c, palette.card) < 3)).toBe(true);
  });
});
