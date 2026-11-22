import { describe, it } from 'vitest';
import { SupabaseAuth, createDiasPayClient } from '../../src';
import { authContractSuite } from './auth.contract';
import { resetTestAccount, withSmsRetry } from './testEnv';

/**
 * Lot B : contrat de l’authentification contre le projet Supabase de développement (`pnpm test:supabase`).
 * Compte e-mail confirmé, sans numéro : lotb.contrat@diaspay.test, créé et remis à zéro par `scripts/db.sh seed-staff`
 * (mot de passe : variable d’environnement E2E_STAFF_PASSWORD, fournie par celui qui lance la suite ; jamais lue dans un
 * fichier par le test). Sans le projet (URL et clé), la suite est ignorée ; projet fourni sans mot de passe : arrêt immédiat.
 */
const URL = process.env.SUPABASE_TEST_URL;
const KEY = process.env.SUPABASE_TEST_ANON_KEY;

const PASSWORD = process.env.E2E_STAFF_PASSWORD;
if (URL && KEY && !PASSWORD) {
  throw new Error('E2E_STAFF_PASSWORD absent de l’environnement. Depuis la racine : ( set -a; . ./.env.local; set +a; pnpm test:supabase )');
}

if (URL && KEY && PASSWORD) {
  authContractSuite({
    name: 'Supabase (SupabaseAuth)',
    make: async () => {
      const mem = new Map<string, string>();
      const sb = createDiasPayClient({
        url: URL, anonKey: KEY,
        storage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, v); }, removeItem: (k) => { mem.delete(k); } },
      });
      return withSmsRetry(new SupabaseAuth(sb, { get: async () => null, set: async () => undefined }));
    },
    // Compte e-mail du contrat remis sans numéro au début des tests qui le supposent (indépendant de l’ordre des suites).
    reset: async () => { resetTestAccount('lotb.contrat@diaspay.test'); },
    account: { email: 'lotb.contrat@diaspay.test', password: PASSWORD },
    canReceiveEmail: false,
    // Numéros de test à code fixe (supabase/config.toml) : 21 réservé au compte e-mail du contrat, 11 au payeur du contrat.
    phones: { free: '+33639980021', taken: '+33639980011' },
    smsCode: () => '123456',
    timeout: 30_000,
  });
}
else {
  describe('contrat AuthApi (lot B, e-mail) : Supabase', () => {
    it.skip('ignoré : SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY et E2E_STAFF_PASSWORD requis', () => undefined);
  });
}
