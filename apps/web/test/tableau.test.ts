import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, chart, palette } from '@diaspay/ui-tokens';
import { t } from '@/i18n';
import type { Key } from '@/i18n';
import { PRESETS, addDays, dayLabel, formatHours, labelStep, niceMax, percent, presetRange, rate } from '@/features/tableau/model';
import { NAV_SECTIONS } from '@/components/Nav';

const nbsp = (s: string | null) => (s ?? '').replace(/[  ]/g, ' ');
const src = join(__dirname, '..', 'src');

describe('tableau de bord : calculs d’affichage', () => {
  it('jours locaux : décalage sans fuseau, y compris en fin de mois', () => {
    expect(addDays('2026-12-01', -1)).toBe('2026-11-30');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(nbsp(dayLabel('2026-11-21'))).toBe('21 nov.');
  });

  it('périodes : 14 jours laissés à la base, les autres à partir du dernier jour renvoyé', () => {
    const none = { from: '', to: '' };
    expect(presetRange('14', '2026-12-05', none)).toEqual({ from: null, to: null });
    expect(presetRange('today', '2026-12-05', none)).toEqual({ from: '2026-12-05', to: '2026-12-05' });
    expect(presetRange('7', '2026-12-05', none)).toEqual({ from: '2026-11-29', to: '2026-12-05' });
    expect(presetRange('30', '2026-12-05', none)).toEqual({ from: '2026-11-06', to: '2026-12-05' });
    expect(presetRange('7', null, none)).toEqual({ from: null, to: null });
    expect(presetRange('custom', null, { from: '2026-11-01', to: '2026-11-15' })).toEqual({ from: '2026-11-01', to: '2026-11-15' });
    for (const p of PRESETS) expect(t(`tab.preset.${p}` as Key)).not.toBe('');
  });

  it('taux et pourcentages : nuls sans dénominateur, jamais « 0 % » inventé', () => {
    expect(rate(203, 214)).toBe('94,9');
    expect(rate(0, 0)).toBeNull();
    expect(percent(58, 515)).toBe(11);
    expect(percent(1, 0)).toBeNull();
  });

  it('délai médian : minutes, heures, jours ; nul sans échantillon', () => {
    expect(nbsp(formatHours(0.5))).toBe('30 min');
    expect(nbsp(formatHours(3 + 40 / 60))).toBe('3 h 40');
    expect(nbsp(formatHours(5))).toBe('5 h');
    expect(nbsp(formatHours(53))).toBe('2 j 5 h');
    expect(nbsp(formatHours(47.99))).toBe('1 j 23 h');
    expect(formatHours(null)).toBeNull();
  });

  it('axe vertical : maximum arrondi divisible en quatre pas', () => {
    expect(niceMax(0)).toBe(4);
    expect(niceMax(102)).toBe(120);
    expect(niceMax(7)).toBe(8);
    expect(niceMax(1000)).toBe(1200);
    expect(niceMax(47) % 4).toBe(0);
    expect(labelStep(14)).toBe(2);
    expect(labelStep(30)).toBe(4);
  });
});

describe('tableau de bord : écran', () => {
  it('menu : section Pilotage en tête, vers /tableau-de-bord', () => {
    expect(NAV_SECTIONS[0]!.key).toBe('nav.section.pilotage');
    expect(NAV_SECTIONS[0]!.items[0]!.href).toBe('/tableau-de-bord');
  });

  it('libellés imposés : délai médian, montant réglé sans solde, délais cibles à fixer', () => {
    expect(nbsp(t('tab.kpi.delay'))).toBe('Délai médian jusqu’à la première décision (question, refus, contestation ou paiement)');
    expect(t('tab.kpi.settledNote')).toContain('une ligne par devise');
    expect(t('tab.queues.target')).toContain('à fixer');
    const all = Object.keys(t).length >= 0 ? (['tab.kpi.settled', 'tab.kpi.settledNote'] as Key[]).map((k) => t(k)).join(' ') : '';
    expect(all.toLowerCase()).not.toMatch(/solde|disponible/);
  });

  it('graphiques : couleurs des jetons uniquement, la première série à 3:1 sur blanc, les autres sous 3:1 donc valeurs écrites', () => {
    expect(contrastRatio(chart[0], palette.card)).toBeGreaterThanOrEqual(3);
    const code = readFileSync(join(src, 'features', 'tableau', 'charts.tsx'), 'utf8');
    expect(code).toContain('tab.curve.table');
    expect(code).not.toMatch(/fill="#|stroke="#/);
    const screen = readFileSync(join(src, 'features', 'tableau', 'TableauScreen.tsx'), 'utf8');
    expect(screen).toContain("t('tab.na')");
  });
});
