/**
 * Lot B (T2) : boutons « Continuer avec Google » et « Continuer avec Apple » (critère C-04 du livrable 13).
 * Un bouton ne s’affiche que si les identifiants de son fournisseur sont configurés (variables publiques, sans secret) :
 *  - Google : identifiant client « Web » (obligatoire pour obtenir le jeton d’identité), plus l’identifiant iOS sur iPhone ;
 *    pas de web (la bibliothèque gratuite ne couvre qu’Android et iOS) ;
 *  - Apple : iOS seulement, quand le fournisseur est configuré côté Supabase (EXPO_PUBLIC_APPLE_SIGN_IN=1) ; l’écran
 *    vérifie en plus AppleAuthentication.isAvailableAsync().
 * Logique pure, testée (apps/mobile/test/lotb.test.ts).
 */
export interface SocialEnv {
  googleWebClientId?: string;
  googleIosClientId?: string;
  appleSignIn?: string;
}

export interface SocialProviders { google: boolean; apple: boolean }

export function socialProviders(os: string, env: SocialEnv): SocialProviders {
  const web = !!env.googleWebClientId?.trim();
  const ios = !!env.googleIosClientId?.trim();
  return {
    google: os === 'android' ? web : os === 'ios' ? web && ios : false,
    apple: os === 'ios' && env.appleSignIn?.trim() === '1',
  };
}

/**
 * Schéma d’adresse iOS exigé par le module Google (plugin de configuration) : l’identifiant client iOS inversé.
 * « 123-abc.apps.googleusercontent.com » → « com.googleusercontent.apps.123-abc ». Vide ou mal formé : null.
 */
export function googleIosUrlScheme(iosClientId: string | undefined): string | null {
  const m = /^([\w-]+)\.apps\.googleusercontent\.com$/.exec(iosClientId?.trim() ?? '');
  return m ? `com.googleusercontent.apps.${m[1]}` : null;
}

/** Valeurs lues au build (accès statique exigé par Expo pour les variables EXPO_PUBLIC_*). */
export const SOCIAL_ENV: SocialEnv = {
  googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  appleSignIn: process.env.EXPO_PUBLIC_APPLE_SIGN_IN,
};
