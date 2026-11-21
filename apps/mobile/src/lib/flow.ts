import type { Session } from '@diaspay/api-client';

export type StartRoute = '/slides' | '/login' | '/add-phone' | '/profile-setup' | '/home';

/** Lot B (T5) : le compte doit-il encore vérifier un numéro (réglage require_phone, critère C-05) ? */
export const needsPhone = (session: Session | null, phoneRequired: boolean): boolean => !!session && phoneRequired && !session.phone;

/**
 * Destination après l’écran de lancement ou une connexion.
 * Première ouverture → présentation ; présentation vue sans session → choix du mode de connexion ;
 * lot B : session sans numéro vérifié (e-mail, Google, Apple) et require_phone → étape du téléphone, avant le profil ;
 * session sans profil (abandon) → profil ; session avec profil → onglets.
 */
export function startRoute({ session, onboardingSeen, phoneRequired = true }: { session: Session | null; onboardingSeen: boolean; phoneRequired?: boolean }): StartRoute {
  if (!session) return onboardingSeen ? '/login' : '/slides';
  if (needsPhone(session, phoneRequired)) return '/add-phone';
  return session.profile ? '/home' : '/profile-setup';
}

/** Accès aux écrans connectés de l’étape du téléphone. */
export const canSetup = (session: Session | null): boolean => !!session;
/** Accès au profil initial et à la biométrie : après l’étape du téléphone. */
export const canSetupProfile = (session: Session | null, phoneRequired = true): boolean => !!session && !needsPhone(session, phoneRequired);
/** Accès aux onglets et aux écrans de transaction. */
export const canUseApp = (session: Session | null, phoneRequired = true): boolean => !!session?.profile && !needsPhone(session, phoneRequired);

/**
 * Étapes de la création du compte (indicateur « Étape n sur total ») : le téléphone, quand il a fallu l’ajouter
 * (compte entré par e-mail, Google ou Apple), puis le profil et la biométrie.
 */
export function setupSteps(session: Session | null): { phone: number; profile: number; biometrics: number; total: number } {
  const withPhone = !!session?.email;
  return withPhone ? { phone: 1, profile: 2, biometrics: 3, total: 3 } : { phone: 0, profile: 1, biometrics: 2, total: 2 };
}
