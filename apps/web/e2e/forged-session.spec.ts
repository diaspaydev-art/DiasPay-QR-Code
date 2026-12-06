import { createHmac, randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';

import { STAFF, SUPABASE_KEY, SUPABASE_URL } from './env';
import { staffClient } from './fixtures';
import { signIn } from './helpers';

/**
 * Critère B-01 : un cookie de session falsifié ne donne accès à rien. Le proxy et les pages vérifient l’identité par
 * getClaims() (signature du jeton ou serveur d’authentification) et le second facteur par getUser(), jamais par le
 * contenu du cookie (getSession). Trois falsifications, toutes au nom du validateur A, niveau aal2 :
 *  - jeton non signé (alg « none ») ;
 *  - jeton signé avec une clé inventée ;
 *  - vrai jeton d’un utilisateur ordinaire dont le contenu est réécrit (signature d’origine conservée).
 * Chacune : toutes les pages du bureau renvoient à la connexion, et l’API refuse le jeton.
 */
const VALIDATOR_A = 'd5000000-0000-4000-8000-000000000001';
const PAGES = ['/tableau-de-bord', '/dossiers', '/enrolements', '/preuves', '/litiges', '/signalements', '/journal'];
const COOKIE = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;

const b64 = (v: unknown) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');

function claims() {
  const now = Math.floor(Date.now() / 1000);
  return {
    iss: `${SUPABASE_URL}/auth/v1`, aud: 'authenticated', role: 'authenticated', sub: VALIDATOR_A,
    email: STAFF.A.email, aal: 'aal2', amr: [{ method: 'totp', timestamp: now }], session_id: crypto.randomUUID(),
    iat: now, exp: now + 3600,
  };
}

/** Cookie de session tel que l’écrit @supabase/ssr (base64url du JSON de la session), avec un utilisateur inventé. */
function sessionCookie(accessToken: string): string {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return 'base64-' + b64({
    access_token: accessToken, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'falsifie',
    user: {
      id: VALIDATOR_A, aud: 'authenticated', role: 'authenticated', email: STAFF.A.email,
      app_metadata: { provider: 'email' }, user_metadata: {},
      factors: [{ id: crypto.randomUUID(), factor_type: 'totp', status: 'verified' }],
    },
  });
}

async function forgedTokens(): Promise<Record<string, string>> {
  const unsigned = `${b64({ alg: 'none', typ: 'JWT' })}.${b64(claims())}.`;
  const head = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(claims())}`;
  const inventedKey = `${head}.${createHmac('sha256', randomBytes(32)).update(head).digest('base64url')}`;
  // Vrai jeton d’un utilisateur ordinaire, contenu réécrit, signature d’origine.
  const user = await staffClient(STAFF.USER.email);
  const real = (await user.auth.getSession()).data.session!.access_token;
  const [h, p, sig] = real.split('.');
  const rewritten = `${h}.${b64({ ...JSON.parse(Buffer.from(p!, 'base64url').toString()), sub: VALIDATOR_A, email: STAFF.A.email, aal: 'aal2' })}.${sig}`;
  await user.auth.signOut({ scope: 'local' });
  return { 'non signé': unsigned, 'clé inventée': inventedKey, 'contenu réécrit': rewritten };
}

test('B-01 : le nom du cookie de session est bien celui que le test falsifie', async ({ page, context }) => {
  await signIn(page, STAFF.A.email);
  const names = (await context.cookies()).map((c) => c.name);
  expect(names.some((n) => n === COOKIE || n.startsWith(`${COOKIE}.`))).toBe(true);
});

test('B-01 : un cookie de session falsifié ne donne accès à aucune page ni à l’API', async ({ page, context, baseURL }) => {
  for (const [label, token] of Object.entries(await forgedTokens())) {
    await context.clearCookies();
    await context.addCookies([{ name: COOKIE, value: sessionCookie(token), url: baseURL!, httpOnly: false, sameSite: 'Lax' }]);
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page, `${label} : ${path}`).toHaveURL(/\/connexion(\?|$)/);
      await expect(page.getByRole('navigation')).toHaveCount(0);   // aucun écran du personnel rendu
    }
    // API : le même jeton est refusé par la base (aucune ligne, aucun droit de validateur).
    const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const rpc = await fetch(`${SUPABASE_URL}/rest/v1/rpc/is_validator`, { method: 'POST', headers, body: '{}' });
    expect(rpc.status, `${label} : is_validator`).toBe(401);
    const rows = await fetch(`${SUPABASE_URL}/rest/v1/bo_dossiers?select=id&limit=1`, { headers });
    expect(rows.status, `${label} : bo_dossiers`).toBe(401);
  }
});
