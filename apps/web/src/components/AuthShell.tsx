import { t } from '@/i18n';
import { Icon } from './Icon';
import { Logo } from './Logo';

/**
 * Écrans d’accès du personnel (maquette W-01, charte v2) : panneau de marque bleu nuit (logo, « Bureau de contrôle »,
 * rôle du bureau, « Une solution de COFIDIAS », liseré tricolore) et carte du formulaire. Le panneau est masqué en
 * dessous de 900 px. Le second facteur reste un écran à part (règle du code).
 */
export function AuthShell({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div className="auth">
      <section className="auth-brand-panel" aria-label={t('login.brandTitle')}>
        <Logo inverse height={78} alt={t('app.titleShort')} />
        <div className="auth-brand-text">
          <p className="auth-brand-title">{t('login.brandTitle')}</p>
          <p className="auth-brand-lead">{t('login.brandText')}</p>
        </div>
        <p className="auth-brand-foot">{t('login.solutionBy')} <strong>{t('login.solutionBrand')}</strong></p>
        <div className="tricolor tricolor-6" aria-hidden="true"><i /><i /><i /></div>
      </section>
      <main className="auth-main">
        <div className="auth-box">
          <h1>{title ?? t('login.title')}</h1>
          {children}
          <p className="auth-note"><Icon name="shieldok" size={18} /><span>{t('login.note')}</span></p>
        </div>
      </main>
    </div>
  );
}
