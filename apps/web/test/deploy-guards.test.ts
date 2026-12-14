import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assertBuildEnv, buildEnvProblems } from '@/lib/buildEnv';
import { STATIC_SECURITY_HEADERS } from '@/lib/security';

// Garde-fous de mise en ligne (deploy T3).

const URL_OK = 'https://ref.supabase.co';
const jwt = (role: string) => `x.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.y`;

describe('build : variables publiques obligatoires', () => {
  it('configuration complète : aucun problème (clé publique ou ancienne clé anon)', () => {
    expect(buildEnvProblems({ NEXT_PUBLIC_SUPABASE_URL: URL_OK, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_abc' })).toEqual([]);
    expect(() => assertBuildEnv({ NEXT_PUBLIC_SUPABASE_URL: URL_OK, NEXT_PUBLIC_SUPABASE_ANON_KEY: jwt('anon') })).not.toThrow();
  });

  it('variable absente ou vide : le build s’arrête en nommant chaque variable et la documentation', () => {
    expect(() => assertBuildEnv({})).toThrow(/NEXT_PUBLIC_SUPABASE_URL manque[\s\S]*NEXT_PUBLIC_SUPABASE_ANON_KEY manque[\s\S]*docs\/deploiement-vercel\.md/);
    expect(buildEnvProblems({ NEXT_PUBLIC_SUPABASE_URL: ' ', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_abc' }))
      .toEqual(['NEXT_PUBLIC_SUPABASE_URL manque ou est vide.']);
  });

  it('adresse invalide : refusée', () => {
    expect(buildEnvProblems({ NEXT_PUBLIC_SUPABASE_URL: 'ref.supabase.co', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_abc' })[0])
      .toMatch(/n’est pas une adresse http\(s\) valide/);
  });

  it('clé secrète ou service_role : refusée avant d’être intégrée aux fichiers publics', () => {
    expect(buildEnvProblems({ NEXT_PUBLIC_SUPABASE_URL: URL_OK, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_secret_abc' })[0]).toMatch(/Clé secrète/);
    expect(buildEnvProblems({ NEXT_PUBLIC_SUPABASE_URL: URL_OK, NEXT_PUBLIC_SUPABASE_ANON_KEY: jwt('service_role') })[0]).toMatch(/service_role/);
  });

  it('next.config.ts applique le contrôle pendant `next build` seulement', () => {
    const cfg = readFileSync(join(__dirname, '..', 'next.config.ts'), 'utf8');
    expect(cfg).toMatch(/if \(phase === PHASE_PRODUCTION_BUILD\) assertBuildEnv\(process\.env\)/);
  });
});

describe('indexation et routes publiées', () => {
  it('X-Robots-Tag noindex, nofollow parmi les en-têtes posés sur toutes les réponses', () => {
    expect(STATIC_SECURITY_HEADERS.find((h) => h.key === 'X-Robots-Tag')?.value).toBe('noindex, nofollow');
  });

  it('liste fermée des routes : aucune page d’aperçu, de test ni route d’API', () => {
    const app = join(__dirname, '..', 'src', 'app');
    const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
    const routes = walk(app)
      .filter((f) => /(^|[\\/])(page|route)\.(tsx?|jsx?)$/.test(f))
      .map((f) => '/' + relative(app, f).split(sep).filter((s) => !/^\(.*\)$/.test(s)).slice(0, -1).join('/'))
      .sort();
    expect(routes).toEqual([
      '/', '/acces-refuse', '/connexion', '/connexion/second-facteur', '/dossiers', '/enrolements', '/journal',
      '/litiges', '/mot-de-passe-oublie', '/preuves', '/signalements', '/tableau-de-bord',
    ]);
  });
});
