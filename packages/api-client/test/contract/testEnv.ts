/**
 * Outils des suites contre le projet Supabase de développement (code de test seulement, aucun effet sur l’application) :
 * suites indépendantes de l’ordre et de la vitesse d’exécution.
 *
 * - resetTestAccount : remet un compte de test du lot B à son état initial (`scripts/db.sh reset-account`), au début de
 *   chaque test qui suppose cet état (compte N0, sans numéro) ; plus besoin d’un `seed-staff` lancé juste avant.
 * - withSmsRetry : sur l’erreur de fréquence de Supabase (« For security purposes, you can only request this after N
 *   seconds », traduite en OTP_RESEND_TOO_SOON), attend le délai puis réessaie, deux fois au plus.
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const ROOT = join(__dirname, '..', '..', '..', '..');

export function resetTestAccount(email: string): void {
  const r = spawnSync(join(ROOT, 'scripts', 'db.sh'), ['reset-account', email], { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`remise à zéro de ${email} impossible : ${(r.stdout + r.stderr).trim().split('\n').slice(-3).join(' ')}`);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Délai d’attente d’une erreur de fréquence, en millisecondes ; null si ce n’en est pas une. */
export function rateLimitDelay(e: unknown): number | null {
  const err = e as { code?: string; message?: string };
  const seconds = /only request this after (\d+) seconds?/i.exec(err?.message ?? '')?.[1];
  if (seconds) return (Number(seconds) + 1) * 1000;
  if (err?.code === 'OTP_RESEND_TOO_SOON' || err?.code === 'over_sms_send_rate_limit') return 6_000;   // délai minimal SMS (max_frequency 5 s) + 1 s
  return null;
}
export async function retryRateLimit<T>(fn: () => Promise<T>, attempts = 2): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      const wait = rateLimitDelay(e);
      if (wait === null || i >= attempts) throw e;
      await sleep(wait);
    }
  }
}

const SMS_METHODS = new Set(['requestOtp', 'requestPhoneLink']);
/** Le même objet, dont les demandes de code SMS sont reprises après l’erreur de fréquence. */
export function withSmsRetry<T extends object>(target: T): T {
  return new Proxy(target, {
    get(obj, prop, receiver) {
      const v = Reflect.get(obj, prop, receiver) as unknown;
      if (typeof v !== 'function' || !SMS_METHODS.has(String(prop))) return typeof v === 'function' ? v.bind(obj) : v;
      return (...args: unknown[]) => retryRateLimit(() => (v as (...a: unknown[]) => Promise<unknown>).apply(obj, args));
    },
  });
}
