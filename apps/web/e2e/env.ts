import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** Variables d’un fichier .env.local sans les afficher (guillemets simples ou doubles autour de la valeur retirés). */
function load(file: string): Record<string, string> {
  if (!existsSync(file)) return {};
  return Object.fromEntries(readFileSync(file, 'utf8').split('\n')
    .map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).replace(/^export\s+/, '').trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^(['"])(.*)\1$/, '$2')]));
}
const rootFile = load(join(here, '..', '..', '..', '.env.local'));
const webFile = load(join(here, '..', '.env.local'));
const files = { ...rootFile, ...webFile };
const vars = { ...files, ...process.env } as Record<string, string | undefined>;

export const SUPABASE_URL = vars.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY = vars.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

/**
 * Mot de passe des comptes de test : un seul endroit pour toutes les suites, E2E_STAFF_PASSWORD de l’environnement
 * s’il est fourni, sinon celui du .env.local à la racine (comme scripts/test-env.sh). Celui de apps/web/.env.local
 * n’est jamais retenu. Arrêt immédiat s’il manque.
 */
const password = process.env.E2E_STAFF_PASSWORD || rootFile.E2E_STAFF_PASSWORD || '';
if (!password) {
  throw new Error('E2E_STAFF_PASSWORD absent de l’environnement et du .env.local à la racine (voir .env.example).');
}
if (webFile.E2E_STAFF_PASSWORD !== undefined && webFile.E2E_STAFF_PASSWORD !== password) {
  console.warn('Attention : apps/web/.env.local définit une autre valeur de E2E_STAFF_PASSWORD ; elle est ignorée.');
}
export const STAFF_PASSWORD = password;

/** Comptes du personnel de test (supabase/seed-staff.sql). */
export const STAFF = {
  A: { email: 'validateur.a@diaspay.test', name: 'Validateur A (test)' },
  B: { email: 'validateur.b@diaspay.test', name: 'Validateur B (test)' },
  ADMIN: { email: 'administrateur@diaspay.test', name: 'Administratrice (test)' },
  PARTY: { email: 'validateur.partie@diaspay.test', name: 'Validateur partie (test)', phone: '+33639980014' },
  USER: { email: 'utilisateur@diaspay.test', name: 'Utilisateur ordinaire (test)' },
} as const;
