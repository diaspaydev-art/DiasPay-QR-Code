import { assertPublicKey } from '@diaspay/api-client';

/**
 * Garde-fou du build (deploy T3) : les deux variables publiques sont intégrées au JavaScript par `next build` ;
 * sans elles, le bureau serait déployé mais chaque page échouerait (proxy). Appelé par next.config.ts pendant
 * `next build` seulement : le build échoue avec un message clair plutôt que de publier un bureau inutilisable,
 * ou une clé secrète dans les fichiers publics.
 */
export const REQUIRED_PUBLIC_ENV = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'] as const;

export function buildEnvProblems(env: Record<string, string | undefined>): string[] {
  const problems: string[] = [];
  for (const name of REQUIRED_PUBLIC_ENV) if (!env[name]?.trim()) problems.push(`${name} manque ou est vide.`);
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (url) {
    let ok = false;
    try { ok = /^https?:$/.test(new URL(url).protocol); } catch { ok = false; }
    if (!ok) problems.push('NEXT_PUBLIC_SUPABASE_URL n’est pas une adresse http(s) valide (Supabase : Project Settings → API → Project URL).');
  }
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (key) {
    try { assertPublicKey(key); } catch (e) { problems.push(`NEXT_PUBLIC_SUPABASE_ANON_KEY : ${(e as Error).message}`); }
  }
  return problems;
}

export function assertBuildEnv(env: Record<string, string | undefined>): void {
  const problems = buildEnvProblems(env);
  if (problems.length === 0) return;
  throw new Error(
    ['Build du bureau de contrôle arrêté : configuration incomplète.', ...problems.map((p) => `  - ${p}`),
      'Déclarer les variables dans Vercel (Settings → Environment Variables) ou dans apps/web/.env.local : voir docs/deploiement-vercel.md.']
      .join('\n'),
  );
}
