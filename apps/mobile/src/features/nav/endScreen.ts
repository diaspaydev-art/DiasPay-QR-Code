import { useCallback, useRef } from 'react';
import { Platform } from 'react-native';
import { router, useNavigation, usePreventRemove } from 'expo-router';

/** Onglets principaux (groupe `(tabs)`). */
export type TabName = 'home' | 'transactions' | 'scan' | 'alerts' | 'profile';
/** Destination d’un écran de fin : l’onglet d’origine (par défaut), ou un onglet imposé avec ses paramètres. */
export type EndTarget = { tab?: TabName; params?: Record<string, string> };

type NavRoute = { name: string; state?: { index?: number; routes: ReadonlyArray<{ name: string }> } };
type NavState = { routes: ReadonlyArray<NavRoute> };
/** Adresse d’un onglet, avec ses paramètres (Expo Router). */
export type TabHref = { pathname: `/${TabName}`; params?: Record<string, string> };
/** Sortie d’un écran de fin : retour jusqu’aux onglets (dismissTo), ou pile qui repart des onglets (dismissAll + replace). */
export type ExitPlan = { kind: 'dismissTo' | 'restart'; href: TabHref };

/** Retour système (bouton ou geste d’Android, balayage d’iPhone) : actions qui retirent l’écran pour revenir en arrière. */
const BACK_ACTIONS = new Set(['GO_BACK', 'POP', 'POP_TO_TOP']);
export const isSystemBack = (action: { type: string }) => BACK_ACTIONS.has(action.type);
const TABS: ReadonlyArray<TabName> = ['home', 'transactions', 'scan', 'alerts', 'profile'];

/**
 * Sortie d’un écran de fin (correctifs-rc3, point 3), avec l’API publique d’Expo Router :
 * - les onglets sont dans l’historique : `router.dismissTo` jusqu’à l’onglet (l’onglet d’origine, celui qui était ouvert,
 *   sauf onglet imposé) ; tout ce qui est au-dessus, formulaires envoyés compris, est retiré ;
 * - sinon (compte prêt, juste après l’inscription) : `router.dismissAll` puis `router.replace`, la pile repart de l’accueil.
 * (Un RESET partiel n’est plus accepté par la version installée : « Partial states can no longer be completed during render ».)
 */
export function exitPlan(state: NavState, target: EndTarget = {}): ExitPlan {
  const tabs = state.routes.find((r) => r.name === '(tabs)');
  const focused = tabs?.state ? tabs.state.routes[tabs.state.index ?? 0]?.name : undefined;
  const origin = TABS.find((n) => n === focused) ?? 'home';
  const tab = target.tab ?? origin;
  const href: TabHref = { pathname: `/${tab}`, ...(target.params ? { params: target.params } : {}) };
  return { kind: tabs ? 'dismissTo' : 'restart', href };
}

function runExit(plan: ExitPlan) {
  if (plan.kind === 'dismissTo') { router.dismissTo(plan.href); return; }
  if (router.canDismiss()) router.dismissAll();
  router.replace(plan.href);
}

/**
 * Écran de fin (demande envoyée, paiement confirmé, reçu après paiement, vente terminée, compte prêt, identité vérifiée…).
 * Sur téléphone, le retour système et le balayage d’iPhone mènent à la même destination que « Retour » (usePreventRemove,
 * Expo Router 58) ; les autres départs (bouton vers un autre écran) passent sans changement. Sur le web, rien n’est
 * intercepté (le crochet bloquerait aussi le rechargement de la page).
 * Renvoie la fonction de sortie, à donner au « Retour » de l’écran et à ses boutons « Revenir à l’accueil ».
 */
export function useEndScreen(target: EndTarget = {}, enabled = true): (() => void) & { previous: () => void } {
  const navigation = useNavigation();
  const disableRef = useRef<() => void>(() => undefined);
  const targetRef = useRef(target);
  targetRef.current = target;
  // Appelée sans argument utile (un appui transmet son événement) : la destination vient toujours de `target`.
  const leave = useCallback(() => {
    disableRef.current();
    runExit(exitPlan(navigation.getState() as NavState, targetRef.current));
  }, [navigation]);
  disableRef.current = usePreventRemove(enabled && Platform.OS !== 'web', ({ data, repeat }) => {
    if (isSystemBack(data.action)) { leave(); return; }
    disableRef.current();
    repeat();
  });
  // Retour voulu à l’écran précédent (qui n’est pas un formulaire), sans détour par les onglets.
  const previous = useCallback(() => { disableRef.current(); navigation.goBack(); }, [navigation]);
  return Object.assign(leave, { previous });
}

/** Sortie vers une destination précise depuis n’importe quel écran (bouton « Aller à l’accueil »), sans formulaire derrière. */
export function useExitTo(): (target: EndTarget) => void {
  const navigation = useNavigation();
  return useCallback((target: EndTarget) => runExit(exitPlan(navigation.getState() as NavState, target)), [navigation]);
}
