import { describe, expect, it } from 'vitest';
import { rateLimitDelay, retryRateLimit, withSmsRetry } from './contract/testEnv';

describe('suites indépendantes de la vitesse : erreur de fréquence de Supabase', () => {
  it('délai lu dans le message, sinon délai minimal pour OTP_RESEND_TOO_SOON ; autre erreur : aucun', () => {
    expect(rateLimitDelay({ message: 'For security purposes, you can only request this after 3 seconds.' })).toBe(4_000);
    expect(rateLimitDelay({ code: 'OTP_RESEND_TOO_SOON', message: 'Patientez' })).toBe(6_000);
    expect(rateLimitDelay({ code: 'OTP_WRONG' })).toBeNull();
  });
  it('réessaie deux fois au plus, seulement sur l’erreur de fréquence', async () => {
    let n = 0;
    const flaky = () => { n++; return n < 2 ? Promise.reject({ message: 'you can only request this after 0 seconds' }) : Promise.resolve('ok'); };
    expect(await retryRateLimit(flaky)).toBe('ok');
    let m = 0;
    await expect(retryRateLimit(() => { m++; return Promise.reject({ code: 'OTP_WRONG' }); })).rejects.toMatchObject({ code: 'OTP_WRONG' });
    expect(m).toBe(1);
  });
  it('seules les demandes de code SMS sont reprises', async () => {
    let calls = 0;
    const api = withSmsRetry({ requestOtp: async () => { calls++; if (calls < 2) throw { message: 'only request this after 0 seconds' }; return 'sent'; },
      verifyOtp: async () => { throw { message: 'only request this after 0 seconds' }; } });
    expect(await api.requestOtp()).toBe('sent');
    await expect(api.verifyOtp()).rejects.toBeTruthy();
  });
});
