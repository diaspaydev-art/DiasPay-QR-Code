'use client';
import { t } from '@/i18n';
import { markSigningOut } from '@/lib/signout';
import { browserClient } from '@/lib/supabase/browser';
import { Icon } from './Icon';

/** Déconnexion : session locale fermée, abonnements temps réel coupés, retour à la connexion. */
export function SignOutButton({ className = 'btn-link', iconOnly = false }: { className?: string; iconOnly?: boolean }) {
  async function signOut() {
    markSigningOut();
    const sb = browserClient();
    await sb.removeAllChannels();
    await sb.auth.signOut({ scope: 'local' });
    window.location.assign('/connexion?motif=deconnecte');
  }
  // Charte v2 : dans la carte de l’agent, bouton icône (libellé lu par les lecteurs d’écran).
  if (iconOnly) return <button type="button" className={className} onClick={signOut} aria-label={t('nav.signOut')}><Icon name="logout" size={18} /></button>;
  return <button type="button" className={className} onClick={signOut}>{t('nav.signOut')}</button>;
}
