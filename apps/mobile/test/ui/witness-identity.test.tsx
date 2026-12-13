import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { ReactElement } from 'react';

// correctifs-rc3 (2) : carte du témoin en texte agrandi. Le facteur de taille du texte vient de useWindowDimensions.
const dims = { width: 390, height: 844, scale: 3, fontScale: 1 };
vi.mock('react-native-web', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useWindowDimensions: () => dims }));
vi.mock('expo-router', () => ({ router: { back: vi.fn(), canGoBack: () => true, replace: vi.fn() } }));
vi.mock('../../src/ui/Logo', () => ({ Logo: () => null }));
vi.mock('../../src/i18n', () => ({ useI18n: () => ({ t: (k: string) => k, locale: 'fr' }), setLocale: vi.fn() }));

const { WitnessIdentity, STACK_FONT_SCALE } = await import('../../src/features/witness/WitnessIdentity');
const { Chip } = await import('../../src/ui');

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const html = (el: ReactElement) => renderToStaticMarkup(<SafeAreaProvider initialMetrics={metrics}>{el}</SafeAreaProvider>);
const NAME = 'Emmanuel-Christophe Mbarga Ndongo (test e2e)';
const card = () => html(<WitnessIdentity initials="EM" name={NAME} sub="Témoin, identité vérifiée" chip={<Chip kind="pending" label="Invité, pas encore de réponse" />} />);

/** Le bloc `<div …data-testid="id"…>…</div>` entier (divs imbriqués compris). */
function block(markup: string, id: string): string {
  const start = markup.lastIndexOf('<div', markup.indexOf(`data-testid="${id}"`));
  let depth = 0;
  const re = /<div\b|<\/div>/g;
  re.lastIndex = start;
  for (let m = re.exec(markup); m; m = re.exec(markup)) {
    depth += m[0] === '</div>' ? -1 : 1;
    if (depth === 0) return markup.slice(start, re.lastIndex);
  }
  throw new Error(`bloc ${id} non fermé`);
}

describe('WitnessIdentity (texte agrandi)', () => {
  it('taille normale : la pastille est à droite, hors de la colonne du nom', () => {
    dims.fontScale = 1;
    const h = card();
    expect(block(h, 'witness-identity-text')).not.toContain('Invité, pas encore de réponse');
    expect(block(h, 'witness-identity')).toContain('Invité, pas encore de réponse');
  });
  it('grande taille de police : le nom reste entier, la pastille passe à la ligne sous le rôle', () => {
    dims.fontScale = 2;
    expect(2).toBeGreaterThanOrEqual(STACK_FONT_SCALE);
    const h = card();
    const text = block(h, 'witness-identity-text');
    expect(text).toContain(NAME);   // jamais tronqué (aucune limite de lignes sur le nom)
    expect(text.indexOf('Invité, pas encore de réponse')).toBeGreaterThan(text.indexOf('Témoin, identité vérifiée'));
    expect(count(h, 'data-testid="witness-identity-chip"')).toBe(1);
    const nameTag = h.slice(h.lastIndexOf('<div', h.indexOf(NAME)), h.indexOf(NAME));
    expect(nameTag).not.toMatch(/-webkit-line-clamp|text-overflow:\s*ellipsis/);
  });
});
const count = (s: string, needle: string) => s.split(needle).length - 1;
