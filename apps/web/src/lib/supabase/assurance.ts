import type { SupabaseClient } from '@supabase/supabase-js';

import type { Aal } from '../access';

/**
 * Niveau atteignable (aal2 si l’utilisateur a un second facteur vérifié), côté serveur.
 *
 * Jamais `mfa.getAuthenticatorAssuranceLevel()` sans jeton : la bibliothèque lit alors `getSession()` et les facteurs
 * stockés dans le cookie, non vérifiés (source de l’avertissement de Supabase). `mfa.listFactors()` passe par
 * `getUser()` : le serveur d’authentification vérifie le jeton et renvoie les facteurs réels. Le niveau atteint (aal)
 * vient, lui, des claims vérifiés par `getClaims()`.
 */
export async function verifiedNextAal(supabase: { auth: Pick<SupabaseClient['auth'], 'mfa'> }): Promise<Aal> {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error || !data) return 'aal1';
  return data.all.some((f) => f.status === 'verified') ? 'aal2' : 'aal1';
}
