import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

// correctifs-rc3 (3) : écrans de fin. Retour système d’Android et balayage d’iPhone : onglet d’origine, jamais un formulaire.
const platform = { OS: 'ios' as string };
vi.mock('react-native-web', async (orig) => {
  const rn = await orig<Record<string, unknown>>();
  return { ...rn, Platform: new Proxy(rn.Platform as object, { get: (t, k) => (k === 'OS' ? platform.OS : Reflect.get(t, k)) }) };
});
type Cb = (e: { data: { action: { type: string } }; repeat: () => void }) => void;
const nav = { goBack: vi.fn(), state: { routes: [{ name: '(tabs)' }, { name: 'need' }, { name: 'need-done/[txId]' }] } as { routes: Array<{ name: string; state?: { index?: number; routes: Array<{ name: string }> } }> }, dispatch: vi.fn(), getState: () => nav.state };
const prevent = { on: false, cb: undefined as Cb | undefined, disable: vi.fn() };
const router = { dismissTo: vi.fn(), dismissAll: vi.fn(), replace: vi.fn(), canDismiss: vi.fn(() => true) };
vi.mock('expo-router', () => ({
  router,
  useNavigation: () => nav,
  usePreventRemove: (on: boolean, cb: Cb) => { prevent.on = on; prevent.cb = cb; return prevent.disable; },
}));

const { exitPlan, isSystemBack, useEndScreen } = await import('../src/features/nav/endScreen');

let leave: (() => void) & { previous?: () => void } = () => undefined;
function Probe({ target, enabled }: { target?: Parameters<typeof useEndScreen>[0]; enabled?: boolean }) { leave = useEndScreen(target, enabled); return null; }

beforeEach(() => { Object.values(router).forEach((f) => f.mockClear()); nav.dispatch.mockClear(); nav.goBack.mockClear(); prevent.disable.mockClear(); platform.OS = 'ios'; nav.state = { routes: [{ name: '(tabs)', state: { index: 1, routes: [{ name: 'home' }, { name: 'transactions' }] } }, { name: 'need' }, { name: 'need-done/[txId]' }] }; });

describe('exitPlan', () => {
  it('onglets dans l’historique : retour jusqu’à l’onglet d’origine (celui qui était ouvert), tout le reste retiré', () => {
    expect(exitPlan(nav.state)).toEqual({ kind: 'dismissTo', href: { pathname: '/transactions' } });
    const fromHome = { routes: [{ name: '(tabs)', state: { index: 0, routes: [{ name: 'home' }, { name: 'transactions' }] } }, { name: 'sale/[trancheId]' }] };
    expect(exitPlan(fromHome)).toEqual({ kind: 'dismissTo', href: { pathname: '/home' } });
    expect(exitPlan({ routes: [{ name: '(tabs)' }, { name: 'receipt/[trancheId]' }] })).toEqual({ kind: 'dismissTo', href: { pathname: '/home' } });
  });
  it('onglet imposé avec paramètres (demande envoyée → Envoyées)', () => {
    expect(exitPlan(nav.state, { tab: 'transactions', params: { filter: 'SENT', focus: 'tx-1' } }))
      .toEqual({ kind: 'dismissTo', href: { pathname: '/transactions', params: { filter: 'SENT', focus: 'tx-1' } } });
  });
  it('sans onglet dans l’historique (compte prêt après l’inscription) : la pile repart de l’accueil', () => {
    const s = { routes: [{ name: '(auth)/login' }, { name: '(auth)/phone' }, { name: '(auth)/ready' }] };
    expect(exitPlan(s, { tab: 'home' })).toEqual({ kind: 'restart', href: { pathname: '/home' } });
  });
  it('retour système : GO_BACK, POP, POP_TO_TOP ; pas un remplacement ni une navigation', () => {
    for (const type of ['GO_BACK', 'POP', 'POP_TO_TOP']) expect(isSystemBack({ type })).toBe(true);
    for (const type of ['REPLACE', 'NAVIGATE', 'RESET', 'POP_TO']) expect(isSystemBack({ type })).toBe(false);
  });
});

describe('useEndScreen', () => {
  it('iPhone et Android : le retour système est retenu et mène aux onglets, sans revenir au formulaire', () => {
    for (const os of ['ios', 'android']) {
      platform.OS = os; nav.dispatch.mockClear();
      renderToStaticMarkup(<Probe target={{ tab: 'transactions', params: { filter: 'SENT' } }} />);
      expect(prevent.on).toBe(true);
      const repeat = vi.fn();
      prevent.cb!({ data: { action: { type: 'GO_BACK' } }, repeat });
      expect(repeat).not.toHaveBeenCalled();   // l’écran précédent (formulaire) n’est jamais rejoint
      expect(prevent.disable).toHaveBeenCalled();
      expect(router.dismissTo).toHaveBeenCalledWith({ pathname: '/transactions', params: { filter: 'SENT' } });
      router.dismissTo.mockClear();
    }
  });
  it('un bouton vers un autre écran (remplacement) passe sans détour', () => {
    renderToStaticMarkup(<Probe />);
    const repeat = vi.fn();
    prevent.cb!({ data: { action: { type: 'REPLACE' } }, repeat });
    expect(prevent.disable).toHaveBeenCalled();
    expect(repeat).toHaveBeenCalled();
    expect(router.dismissTo).not.toHaveBeenCalled();
  });
  it('« Retour » de l’écran : même sortie que le retour système', () => {
    renderToStaticMarkup(<Probe />);
    leave();
    expect(router.dismissTo).toHaveBeenCalledWith({ pathname: '/transactions' });
  });
  it('compte prêt : la pile repart de l’accueil, sans écran d’inscription derrière', () => {
    nav.state = { routes: [{ name: '(auth)/login' }, { name: '(auth)/phone' }, { name: '(auth)/ready' }] };
    renderToStaticMarkup(<Probe target={{ tab: 'home' }} />);
    prevent.cb!({ data: { action: { type: 'GO_BACK' } }, repeat: vi.fn() });
    expect(router.dismissAll).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith({ pathname: '/home' });
    expect(router.dismissAll.mock.invocationCallOrder[0]).toBeLessThan(router.replace.mock.invocationCallOrder[0]!);
  });
  it('reçu après paiement : « Retour » revient à la demande (écran précédent), sans détour ni blocage', () => {
    renderToStaticMarkup(<Probe />);
    (leave as unknown as { previous: () => void }).previous();
    expect(prevent.disable).toHaveBeenCalled();
    expect(nav.goBack).toHaveBeenCalled();
    expect(router.dismissTo).not.toHaveBeenCalled();
  });
  it('écran qui n’est pas (encore) une fin, et web : rien n’est retenu', () => {
    renderToStaticMarkup(<Probe enabled={false} />);
    expect(prevent.on).toBe(false);
    platform.OS = 'web';
    renderToStaticMarkup(<Probe />);
    expect(prevent.on).toBe(false);
  });
});

describe('écrans de fin branchés', () => {
  const src = (p: string) => readFileSync(join(__dirname, '../src/app', p), 'utf8');
  const ends: Array<[string, RegExp]> = [
    ['need-done/[txId].tsx', /useEndScreen\(\{ tab: 'transactions'/],
    ['provider/sent/[txId].tsx', /useEndScreen\(\)/],
    ['(auth)/ready.tsx', /useEndScreen\(\{ tab: 'home' \}\)/],
    ['pay/status/[trancheId].tsx', /useEndScreen\(\{\}, !!v && payPhase\(v\) === 'PAID'\)/],
    ['receipt/[trancheId].tsx', /useEndScreen\(\{\}, end === '1'\)/],
    ['sale/[trancheId].tsx', /useEndScreen\(\{\}, stage === 'PAID'/],
    ['verify/status.tsx', /useEndScreen\(\{\}, c\?\.status === 'APPROVED'\)/],
  ];
  it.each(ends)('%s : crochet de fin, sans « Retour » codé vers /home', (file, hook) => {
    const s = src(file);
    expect(s).toMatch(hook);
    expect(s).not.toMatch(/TopBar onBack=\{\(\) => router\.replace\('\/home'\)\}/);
  });
  it('le reçu ouvert après un paiement est marqué comme fin', () => {
    expect(src('pay/status/[trancheId].tsx')).toContain("params: { trancheId: v.trancheId, end: '1' }");
  });
  it('contestation ouverte : le formulaire est retiré de la pile à l’envoi (retour à la demande)', () => {
    expect(src('dispute/[trancheId].tsx')).toMatch(/await api\.openDispute[\s\S]*router\.back\(\)/);
  });
  it('balayage d’iPhone permis sur les écrans de fin (il est retenu par le crochet)', () => {
    const layout = src('_layout.tsx');
    expect(layout).not.toMatch(/name="need-done\/\[txId\]" options=\{\{[^}]*gestureEnabled: false/);
    expect(layout).not.toMatch(/name="\(auth\)\/ready" options=\{\{[^}]*gestureEnabled: false/);
  });
});
