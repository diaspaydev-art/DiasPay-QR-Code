import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ERROR_CODES, withFrenchSpacing } from '@diaspay/domain';
import { en, fr } from '../src/i18n/messages';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('parité i18n', () => {
  const frKeys = Object.keys(fr).sort();
  const enKeys = Object.keys(en).sort();

  it('mêmes clés en français et en anglais', () => {
    expect(enKeys).toEqual(frKeys);
  });

  it.each([['fr', fr], ['en', en]] as const)('%s : aucune valeur vide', (_l, dict) => {
    const empty = Object.entries(dict).filter(([, v]) => v.trim() === '').map(([k]) => k);
    expect(empty).toEqual([]);
  });

  it.each([['fr', fr], ['en', en]] as const)('%s : apostrophe typographique uniquement, aucune apostrophe droite', (_l, dict) => {
    const straight = Object.entries(dict).filter(([, v]) => v.includes("'")).map(([k]) => k);
    expect(straight).toEqual([]);
  });

  it('mêmes paramètres {…} dans les deux langues', () => {
    const diff = frKeys.filter((k) => placeholders(fr[k as keyof typeof fr]).join() !== placeholders(en[k as keyof typeof en]).join());
    expect(diff).toEqual([]);
  });

  it('chaque erreur du scan et du jeton a un message localisé', () => {
    const codes = ['EQR_MALFORMED', 'UNKNOWN_REFERENCE', 'TOKEN_EXPIRED', 'TOKEN_USED', 'NOT_PAID', 'WRONG_MODE', 'PROVIDER_ONLY', 'NOT_A_PARTY', 'DEVICE_TIME_INVALID', 'NO_TOKEN', 'NOT_FOUND'];
    for (const c of codes) {
      expect(fr).toHaveProperty(`err_${c}`);
      expect(en).toHaveProperty(`err_${c}`);
    }
  });

  it('chaque code de la table des erreurs (docs/error-codes.md) a un message en français et en anglais', () => {
    const missing = Object.keys(ERROR_CODES).filter((c) => !(`err_${c}` in fr) || !(`err_${c}` in en));
    expect(missing).toEqual([]);
  });
});

// Finition (T6) : aucun texte de traduction inutilisé. Une clé est utilisée si le code la cite entre guillemets, ou si elle
// commence par un préfixe composé dynamiquement (`track_${…}`, `err_${…}`…).
describe('textes de traduction utilisés', () => {
  const read = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? read(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [readFileSync(join(dir, e.name), 'utf8')] : []);
  const src = read(join(__dirname, '..', 'src')).filter((c) => !c.startsWith('// Dictionnaires de l’application')).join('\n');
  const prefixes = [...new Set([...src.matchAll(/`([a-zA-Z]+_)\$\{/g)].map((m) => m[1]!))];
  it('chaque clé est citée par le code', () => {
    const unused = Object.keys(fr).filter((k) => !['\'', '"', '`'].some((q) => src.includes(`${q}${k}${q}`)) && !prefixes.some((p) => k.startsWith(p)));
    expect(unused).toEqual([]);
  });
});

// Finition (T6, décision Q6) : espaces insécables du français, appliquées par t() au dictionnaire, jamais à la saisie.
describe('typographie française', () => {
  const typed = withFrenchSpacing(fr);
  it('aucune espace ordinaire avant « : ; ? ! » ni à l’intérieur des guillemets', () => {
    const bad = Object.entries(typed).filter(([, v]) => / [:;?!»]/.test(v) || /« /.test(v)).map(([k]) => k);
    expect(bad).toEqual([]);
  });
  it('aucune ponctuation haute collée au mot dans la source', () => {
    const glued = Object.entries(fr).filter(([, v]) => /[^\s\d]([;?!»])|«[^\s]|[^\s\d/:]:(\s|$)/.test(v)).map(([k]) => k);
    expect(glued).toEqual([]);
  });
  it('la saisie insérée en paramètre n’est jamais modifiée', () => {
    const question = 'Pourquoi ? Le devis : 3 pages « signées »';
    expect(typed.payerAsks!.replace('{question}', question)).toContain(question);
    expect(typed.payerAsks).not.toBe(fr.payerAsks);   // le texte de traduction, lui, est corrigé
  });
});

describe('paramètres des textes (T5b)', () => {
  it('un paramètre présent deux fois est remplacé aux deux endroits', async () => {
    const { fillParams } = await import('../src/i18n/params');
    expect(fillParams('Au moins {min} caractères ({n} sur {min}).', { min: 10, n: 3 })).toBe('Au moins 10 caractères (3 sur 10).');
    expect(fillParams(fr.passwordShort, { min: 10, n: 0 })).not.toContain('{min}');
    expect(fillParams('Sans paramètre')).toBe('Sans paramètre');
  });
});
