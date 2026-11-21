/**
 * Lot B (T2, T3) : configuration d’authentification versionnée (supabase/config.toml et supabase/templates).
 * Critère T-03 du livrable 13 : aucun message externe ne contient de lien. Critère C-02 : code à 6 chiffres, jamais de
 * lien ; mot de passe d’au moins 10 caractères. Ces réglages sont appliqués au projet hébergé par `supabase config push`.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..', '..');
const config = readFileSync(join(ROOT, 'supabase', 'config.toml'), 'utf8');
const TEMPLATES = join(ROOT, 'supabase', 'templates');
/** Variables de Supabase qui produisent une adresse : interdites dans un modèle. */
const LINK_VARIABLES = ['.ConfirmationURL', '.SiteURL', '.RedirectTo', '.TokenHash'];

/** Valeur d’une clé dans une section du fichier (lecture simple : clé = valeur sur une ligne). */
function value(section: string, key: string): string | undefined {
  const start = config.indexOf(`[${section}]\n`);
  if (start < 0) return undefined;
  const body = config.slice(start + section.length + 3).split(/\n\[/)[0] ?? '';
  const line = body.split('\n').find((l) => l.trim().startsWith(`${key} =`));
  return line?.split('=').slice(1).join('=').trim().replace(/^"|"$/g, '');
}

describe('lot B : configuration d’authentification', () => {
  it('mot de passe d’au moins 10 caractères, confirmation de l’adresse par code à 6 chiffres', () => {
    expect(value('auth', 'minimum_password_length')).toBe('10');
    expect(value('auth.email', 'enable_confirmations')).toBe('true');
    expect(value('auth.email', 'otp_length')).toBe('6');
    expect(value('auth.email', 'max_frequency')).toBe('60s');
  });

  it('chaque modèle d’e-mail d’authentification est versionné', () => {
    for (const t of ['confirmation', 'recovery', 'magic_link', 'email_change', 'reauthentication', 'invite']) {
      expect(value(`auth.email.template.${t}`, 'content_path')).toBe(`./supabase/templates/${t}.html`);
    }
  });

  it('aucun modèle ne contient de lien ; tous portent le code et la mention, en français et en anglais', () => {
    const files = readdirSync(TEMPLATES).filter((f) => f.endsWith('.html'));
    expect(files.length).toBe(6);
    for (const f of files) {
      const html = readFileSync(join(TEMPLATES, f), 'utf8');
      for (const v of LINK_VARIABLES) expect(html, `${f} : ${v}`).not.toContain(v);
      expect(html, f).not.toMatch(/https?:\/\/|www\.|href=|src=|mailto:/i);
      expect(html, f).toContain('{{ .Token }}');
      expect(html, f).toContain('DiasPay n’envoie jamais de lien.');
      expect(html, f).toContain('DiasPay never sends links.');
    }
  });

  it('Google et Apple : connexion native seulement, nonce vérifié pour Apple', () => {
    expect(value('auth.external.google', 'redirect_uri')).toBe('');
    expect(value('auth.external.apple', 'redirect_uri')).toBe('');
    expect(value('auth.external.apple', 'skip_nonce_check')).toBe('false');
    // Décision B-2 : la bibliothèque gratuite de Google ne transmet pas de nonce (risque connu, pilote).
    expect(value('auth.external.google', 'skip_nonce_check')).toBe('true');
    // Aucun identifiant en clair : variables d’environnement seulement.
    expect(value('auth.external.google', 'client_id')).toMatch(/^env\(/);
    expect(value('auth.external.apple', 'client_id')).toMatch(/^env\(/);
  });
});

describe('lot B : réglages à ne pas écraser par `supabase config push`', () => {
  it('second facteur TOTP du personnel activé (décision D7)', () => {
    expect(value('auth.mfa.totp', 'enroll_enabled')).toBe('true');
    expect(value('auth.mfa.totp', 'verify_enabled')).toBe('true');
  });

  it('Google activé (identifiants Web, iOS et Android créés le 21 novembre 2026)', () => {
    expect(value('auth.external.google', 'enabled')).toBe('true');
  });
});

describe('lot B : service d’e-mail (Brevo)', () => {
  it('relais SMTP activé, identifiants seulement par variables d’environnement', () => {
    expect(value('auth.email.smtp', 'enabled')).toBe('true');
    expect(value('auth.email.smtp', 'host')).toBe('smtp-relay.brevo.com');
    for (const k of ['user', 'pass', 'admin_email']) expect(value('auth.email.smtp', k)).toMatch(/^env\(/);
    expect(config).not.toMatch(/x(smtp|key)sib-[A-Za-z0-9]{8,}/);   // aucune vraie clé Brevo dans le fichier
  });
});
