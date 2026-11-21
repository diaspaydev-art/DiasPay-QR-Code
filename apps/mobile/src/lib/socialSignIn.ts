import { AuthError } from '@diaspay/api-client';
import type { IdTokenSignIn } from '@diaspay/api-client';

/**
 * Lot B (T4) : obtention du jeton d’identité auprès des modules natifs de Google et d’Apple, sans redirection ni adresse
 * de retour. Logique pure, les modules étant injectés : testée avec des simulacres (apps/mobile/test/lotb.test.ts).
 * Le câblage des vrais modules est dans nativeProviders.ts (rien sur le web : nativeProviders.web.ts).
 * Annulation par l’utilisateur : null, sans erreur affichée.
 */

/** Sous-ensemble utilisé de @react-native-google-signin/google-signin (API « Original », version gratuite). */
export interface GoogleModule {
  configure(o: { webClientId: string; iosClientId?: string }): void;
  hasPlayServices(o?: { showPlayServicesUpdateDialog?: boolean }): Promise<boolean>;
  signIn(): Promise<{ type: string; data: { idToken: string | null; user: { name: string | null } } | null }>;
  signOut(): Promise<unknown>;
}

/** Sous-ensemble utilisé d’expo-apple-authentication. */
export interface AppleModule {
  signInAsync(o: { requestedScopes: number[]; nonce?: string }): Promise<{
    identityToken: string | null;
    fullName: { givenName?: string | null; middleName?: string | null; familyName?: string | null } | null;
  }>;
  scopes: { FULL_NAME: number; EMAIL: number };
}

export interface CryptoDeps {
  /** Octets aléatoires sûrs (expo-crypto), en hexadécimal. */
  randomHex(bytes: number): string;
  /** Empreinte SHA-256 en hexadécimal (expo-crypto). */
  sha256(text: string): Promise<string>;
}

const CANCEL_CODES = new Set(['ERR_REQUEST_CANCELED', 'ERR_CANCELED', 'SIGN_IN_CANCELLED', '12501', '-5']);
const isCancel = (e: unknown) => CANCEL_CODES.has(String((e as { code?: unknown })?.code ?? ''));

/**
 * Google : jeton d’identité émis pour l’identifiant client « Web » (audience vérifiée par Supabase). La version gratuite
 * de la bibliothèque ne transmet pas de nonce : « Skip nonce check » côté Supabase (décision B-2, risque connu).
 */
export async function googleIdToken(g: GoogleModule, ids: { webClientId: string; iosClientId?: string }): Promise<IdTokenSignIn | null> {
  g.configure({ webClientId: ids.webClientId, ...(ids.iosClientId ? { iosClientId: ids.iosClientId } : {}) });
  try {
    await g.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Choix du compte à chaque fois (pas de reconnexion silencieuse sur le compte précédent).
    await g.signOut().catch(() => undefined);
    const r = await g.signIn();
    if (r.type !== 'success' || !r.data) return null;
    if (!r.data.idToken) throw new AuthError('ID_TOKEN_INVALID', 'Jeton Google absent (identifiant Web manquant ?)');
    return { provider: 'google', token: r.data.idToken, ...(r.data.user.name ? { fullName: r.data.user.name } : {}) };
  } catch (e) {
    if (isCancel(e)) return null;
    if (e instanceof AuthError) throw e;
    if (String((e as { code?: unknown })?.code ?? '').includes('PLAY_SERVICES')) throw new AuthError('PROVIDER_UNAVAILABLE', 'Services Google indisponibles');
    throw new AuthError('PROVIDER_UNAVAILABLE', 'Connexion Google impossible');
  }
}

/**
 * Apple : un nonce brut neuf à chaque connexion ; Apple reçoit son empreinte SHA-256, Supabase le nonce brut et vérifie
 * la correspondance (skip_nonce_check = false). Le nom n’est donné qu’à la première connexion.
 */
export async function appleIdToken(a: AppleModule, crypto: CryptoDeps): Promise<IdTokenSignIn | null> {
  const nonce = crypto.randomHex(32);
  const hashed = await crypto.sha256(nonce);
  try {
    const c = await a.signInAsync({ requestedScopes: [a.scopes.FULL_NAME, a.scopes.EMAIL], nonce: hashed });
    if (!c.identityToken) throw new AuthError('ID_TOKEN_INVALID', 'Jeton Apple absent');
    const name = [c.fullName?.givenName, c.fullName?.middleName, c.fullName?.familyName].filter(Boolean).join(' ').trim();
    return { provider: 'apple', token: c.identityToken, nonce, ...(name ? { fullName: name } : {}) };
  } catch (e) {
    if (isCancel(e)) return null;
    if (e instanceof AuthError) throw e;
    throw new AuthError('PROVIDER_UNAVAILABLE', 'Connexion Apple impossible');
  }
}
