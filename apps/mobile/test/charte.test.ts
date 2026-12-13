import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { palette } from '@diaspay/ui-tokens';

// Charte v2 (T2) : jetons seuls, polices embarquées, logo et icônes de la marque DiasPayQR.

const root = join(__dirname, '..');
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

describe('charte v2 : aucune couleur écrite en dur', () => {
  it('le code de l’application (écrans, composants, reçu PDF) ne contient ni #hex ni rgb() : tout passe par @diaspay/ui-tokens', () => {
    const offenders = walk(join(root, 'src'))
      .filter((f) => /\.(ts|tsx)$/.test(f))
      .flatMap((f) =>
        readFileSync(f, 'utf8')
          .split('\n')
          .map((line, i) => ({ f, i: i + 1, line: line.replace(/&#\d+;/g, '') }))
          .filter(({ line }) => /#[0-9A-Fa-f]{3}(?:[0-9A-Fa-f]{3})?\b|rgba?\(/.test(line) && !/^\s*(\/\/|\*)/.test(line)),
      )
      .map(({ f, i }) => `${f.slice(root.length + 1)}:${i}`);
    expect(offenders).toEqual([]);
  });

  it('app.json (non importable depuis les jetons) : fond de l’écran de lancement et de l’icône Android = blanc de la charte', () => {
    const app = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo;
    const splash = app.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-splash-screen')[1];
    expect(splash.backgroundColor).toBe(palette.card);
    expect(splash.image).toBe('./assets/splash-icon.png');
    expect(app.android.adaptiveIcon.backgroundColor).toBe(palette.card);
    expect(app.icon).toBe('./assets/icon.png');
  });
});

describe('charte v2 : polices et logo', () => {
  it('Poppins 600, 700 et 700 italique embarquée avec sa licence SIL OFL 1.1, chargée dans la famille « Poppins »', () => {
    const dir = join(root, 'assets/fonts');
    for (const f of ['Poppins-SemiBold.ttf', 'Poppins-Bold.ttf', 'Poppins-BoldItalic.ttf']) expect(existsSync(join(dir, f))).toBe(true);
    expect(readFileSync(join(dir, 'OFL.txt'), 'utf8')).toContain('SIL Open Font License, Version 1.1');
    const layout = readFileSync(join(root, 'src/app/_layout.tsx'), 'utf8');
    expect(layout).toMatch(/fontFamily: 'Poppins'/);
    expect(layout).toMatch(/Poppins-SemiBold\.ttf'\), weight: 600/);
    expect(layout).toMatch(/Poppins-Bold\.ttf'\), weight: 700/);
  });

  it('logo v2 : versions claire, inversée et symbole ; plus aucune trace de l’ancien logo vert', () => {
    for (const f of ['logo.png', 'logo-inverse.png', 'symbol.png']) expect(existsSync(join(root, 'assets/brand', f))).toBe(true);
    expect(existsSync(join(root, 'assets/logo.svg'))).toBe(false);
    const logo = readFileSync(join(root, 'src/ui/Logo.tsx'), 'utf8');
    expect(logo).not.toMatch(/react-native-svg/);
  });
});
