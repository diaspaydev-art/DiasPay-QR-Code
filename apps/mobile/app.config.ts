import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Lot B (T4, décision 3 de T1) : configuration dynamique par-dessus app.json, qui reste la base inchangée.
 * Les modules natifs de Google et d’Apple ne sont déclarés que si leurs identifiants existent (variables publiques,
 * sans secret, apps/mobile/.env.example) :
 *  - Google : le plugin exige le schéma d’adresse iOS, dérivé de EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ; sans lui, rien
 *    n’est déclaré (Android n’a besoin d’aucun réglage natif : le module est lié automatiquement) ;
 *  - Apple : EXPO_PUBLIC_APPLE_SIGN_IN=1 ajoute le plugin et le droit « Sign in with Apple » (sans compte Apple
 *    Developer qui l’autorise, la signature de l’application échouerait).
 * Aucune adresse d’entrée nouvelle : le schéma diaspay:// reste limité à tranche/<id> (+native-intent.tsx) ; le schéma
 * iOS de Google ne sert qu’au retour de son propre écran de connexion.
 */
export function googleIosUrlScheme(iosClientId: string | undefined): string | null {
  const m = /^([\w-]+)\.apps\.googleusercontent\.com$/.exec(iosClientId?.trim() ?? '');
  return m ? `com.googleusercontent.apps.${m[1]}` : null;
}

export function withSocialProviders(config: ExpoConfig, env: Record<string, string | undefined>): ExpoConfig {
  const plugins = [...(config.plugins ?? [])];
  const ios = { ...config.ios };
  const scheme = googleIosUrlScheme(env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
  if (env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() && scheme) {
    plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme: scheme }]);
  }
  if (env.EXPO_PUBLIC_APPLE_SIGN_IN?.trim() === '1') {
    plugins.push('expo-apple-authentication');
    ios.usesAppleSignIn = true;
  }
  return { ...config, plugins, ios };
}

export default ({ config }: ConfigContext): ExpoConfig => withSocialProviders(config as ExpoConfig, process.env);
