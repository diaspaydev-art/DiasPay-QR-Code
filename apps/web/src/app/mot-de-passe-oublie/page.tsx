'use client';
import { useState } from 'react';
import Link from 'next/link';

import { AuthShell } from '@/components/AuthShell';
import { t } from '@/i18n';
import { browserClient } from '@/lib/supabase/browser';

const MIN_LENGTH = 12;

/**
 * Mot de passe oublié du personnel (lot B : code à 6 chiffres, jamais de lien). Même réponse que l’adresse corresponde
 * à un compte ou non ; le code et le nouveau mot de passe se saisissent ici, puis la session est fermée.
 */
export default function MotDePasseOublie() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function request(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    await browserClient().auth.resetPasswordForEmail(email.trim()).catch(() => undefined);
    setBusy(false);
    setSent(true);
  }

  async function reset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(code)) { setError(t('reset.codeFormat')); return; }
    if (pw.length < MIN_LENGTH) { setError(t('reset.tooShort')); return; }
    if (pw !== pw2) { setError(t('reset.mismatch')); return; }
    setBusy(true);
    const sb = browserClient();
    const { error: e1 } = await sb.auth.verifyOtp({ email: email.trim(), token: code, type: 'recovery' });
    if (e1) { setBusy(false); setError(t('reset.invalidCode')); return; }
    const { error: e2 } = await sb.auth.updateUser({ password: pw });
    if (e2) { setBusy(false); setError(t('reset.failed')); return; }
    await sb.auth.signOut();
    window.location.assign('/connexion?motif=mot-de-passe');
  }

  return (
    <AuthShell title={t('forgot.title')}>
      {!sent ? (
        <form onSubmit={request}>
          <p className="muted">{t('forgot.help')}</p>
          <div className="field">
            <label className="field-label" htmlFor="email">{t('login.email')}</label>
            <input id="email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{t('forgot.submit')}</button>
        </form>
      ) : (
        <form onSubmit={reset} noValidate>
          <p className="banner ok" role="status">{t('forgot.sent')}</p>
          <div className="field">
            <label className="field-label" htmlFor="code">{t('reset.code')}</label>
            <input id="code" className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required autoFocus />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="pw">{t('reset.password')}</label>
            <input id="pw" className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} aria-describedby="pw-help" required />
            <span id="pw-help" className="field-help">{t('reset.tooShort')}</span>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="pw2">{t('reset.confirm')}</label>
            <input id="pw2" className="input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required />
          </div>
          {error ? <p className="banner err" role="alert">{error}</p> : null}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{t('reset.submit')}</button>
        </form>
      )}
      <Link href="/connexion" className="btn-link">{t('forgot.back')}</Link>
    </AuthShell>
  );
}
