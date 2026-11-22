import { useSyncExternalStore } from 'react';
import { DomainError } from '@diaspay/domain';
import { API_MODE, CONFIGURED, createAuthApi } from './backend';
import type { AuthApi, IdTokenSignIn, Persona, PrimaryRole, Profile, Session } from '@diaspay/api-client';
import { applyLocale } from '../i18n';
import { getCurrentUser, mockApi, setCurrentUser, setPersona } from './api';
import { loadLocale, loadOnboardingSeen, loadSession, saveOnboardingSeen, saveSession } from './storage';
import { startRoute } from '../lib/flow';
import type { StartRoute } from '../lib/flow';

export interface AuthState {
  /** État chargé depuis l’appareil. */
  ready: boolean;
  session: Session | null;
  onboardingSeen: boolean;
  /** Lot B (T5) : réglage require_phone du serveur (étape du téléphone imposée). Défaut : exigé. */
  phoneRequired: boolean;
}

// Implémentation choisie à la racine (EXPO_PUBLIC_API) : MockAuth ou SupabaseAuth, derrière AuthApi (bootstrap).
// Avant, ou sans configuration complète : toute opération échoue (CONFIG_MISSING), jamais de repli sur le simulateur.
let authApi: AuthApi = new Proxy({} as AuthApi, {
  get: () => () => Promise.reject(new DomainError('CONFIG_MISSING', 'Configuration du serveur manquante')),
});

let state: AuthState = { ready: false, session: null, onboardingSeen: false, phoneRequired: true };
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const getState = () => state;

/**
 * Simulateur seulement (démonstration) : profil de démonstration initial d’après le rôle principal. Lot A (T5) : les
 * écrans décident d’après la place de l’utilisateur dans chaque opération (placeIn), jamais d’après ce rôle.
 */
export const personaForRole = (role: PrimaryRole): Persona => (role === 'PROVIDER' ? 'PROVIDER' : 'PAYER');

function set(patch: Partial<AuthState>) {
  state = { ...state, ...patch };
  const role = state.session?.profile?.primaryRole;
  if (role && mockApi) setPersona(personaForRole(role));
  // La simulation filtre les brouillons par utilisateur : à la déconnexion, plus aucun brouillon n’est visible.
  const s = state.session;
  const u = getCurrentUser();
  if (s?.userId !== u?.id || (role && role !== u?.role) || s?.profile?.fullName !== u?.name || (s?.phone || undefined) !== u?.phone
      || s?.smsVerifiedAt !== u?.smsVerifiedAt) {
    setCurrentUser(s ? { id: s.userId, role: role ?? 'PAYER', name: s.profile?.fullName, phone: s.phone || undefined,
      ...(s.smsVerifiedAt ? { smsVerifiedAt: s.smsVerifiedAt } : {}) } : null);
  }
  listeners.forEach((f) => f());
}

/** Lot B (T5) : le réglage require_phone n’est lu que si la session n’a pas de numéro ; en cas d’échec, exigé. */
async function readPhoneRequired(session: Session | null): Promise<boolean> {
  if (!session || session.phone) return state.phoneRequired;
  try { return await authApi.phoneRequired(); } catch { return true; }
}

async function commit(session: Session | null): Promise<Session | null> {
  await saveSession(session);
  set({ session, phoneRequired: await readPhoneRequired(session) });
  return session;
}

/** Destination après une connexion (lot B : étape du téléphone si nécessaire). */
export function afterSignIn(session: Session | null): StartRoute {
  return startRoute({ session, onboardingSeen: true, phoneRequired: state.phoneRequired });
}

let booting: Promise<void> | null = null;
/** Charge la session, la langue et le drapeau de présentation. Idempotent. */
export function bootstrap(): Promise<void> {
  booting ??= (async () => {
    // Simulateur seulement (EXPO_PUBLIC_API=mock) : son état (dossiers soumis, alertes, journal) est rechargé avant le
    // premier écran. En mode Supabase, rien du simulateur n’est chargé (lot A, T4).
    const [cached, onboardingSeen, locale] = await Promise.all([loadSession(), loadOnboardingSeen(), loadLocale(), mockApi?.hydrate().catch(() => false)]);
    if (locale) applyLocale(locale);
    if (!CONFIGURED) { set({ ready: true, session: null, onboardingSeen }); return; }
    authApi = createAuthApi(cached);
    let session = cached;
    if (API_MODE === 'supabase') {
      // Session Supabase (stockage chiffré) ; hors connexion, le dernier profil connu reste affiché.
      try { session = await authApi.getSession(); await saveSession(session); } catch { session = cached; }
    }
    set({ ready: true, session, onboardingSeen, phoneRequired: await readPhoneRequired(session) });
  })();
  return booting;
}

export function useSession(): AuthState {
  return useSyncExternalStore(subscribe, getState, getState);
}

export const requestOtp = (phone: string) => authApi.requestOtp(phone);
export const verifyOtp = async (phone: string, code: string) => commit(await authApi.verifyOtp(phone, code));
// Lot B (T3) : e-mail et mot de passe, codes reçus par e-mail (jamais de lien).
export const signUpWithEmail = (email: string, password: string) => authApi.signUpWithEmail(email, password);
export const verifyEmailCode = async (email: string, code: string) => commit(await authApi.verifyEmailCode(email, code));
export const resendEmailCode = (email: string) => authApi.resendEmailCode(email);
export const signInWithPassword = async (email: string, password: string) => commit(await authApi.signInWithPassword(email, password));
export const requestPasswordReset = (email: string) => authApi.requestPasswordReset(email);
export const resetPassword = async (email: string, code: string, password: string) => commit(await authApi.resetPassword(email, code, password));
// Lot B (T4) : Google et Apple, jeton d’identité obtenu par le module natif.
export const signInWithIdToken = async (input: IdTokenSignIn) => commit(await authApi.signInWithIdToken(input));
// Lot B (T5) : numéro ajouté après coup (code SMS) ; le compte devient partie des demandes qui l’attendaient.
export const requestPhoneLink = (phone: string) => authApi.requestPhoneLink(phone);
export const verifyPhoneLink = async (phone: string, code: string) => commit(await authApi.verifyPhoneLink(phone, code));
export const saveProfile = async (p: Profile) => commit(await authApi.saveProfile(p));
export const setBiometric = async (enabled: boolean) => commit(await authApi.setBiometric(enabled));
export const setPreferences = async (p: { biometricEnabled?: boolean; pushEnabled?: boolean }) => commit(await authApi.setPreferences(p));
export async function signOut() {
  await authApi.signOut();
  await commit(null);
}
export async function markOnboardingSeen() {
  await saveOnboardingSeen();
  set({ onboardingSeen: true });
}
