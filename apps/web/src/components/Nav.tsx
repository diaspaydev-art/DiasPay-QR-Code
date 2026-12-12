'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { IconName } from '@diaspay/ui-tokens';
import { t } from '@/i18n';
import type { Key } from '@/i18n';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { useQueueCounts } from './QueueCounts';
import type { QueueCounts } from './QueueCounts';
import { SignOutButton } from './SignOutButton';
import { useStaff } from './StaffContext';

interface Item { href: string; key: Key; icon: IconName; queue?: keyof QueueCounts; adminOnly?: boolean }
/** Menu (maquettes W-00 à W-06) : sections Pilotage (tableau de bord, T8), Traitement et Traçabilité. */
export const NAV_SECTIONS: Array<{ key: Key; items: Item[] }> = [
  { key: 'nav.section.pilotage', items: [{ href: '/tableau-de-bord', key: 'nav.tableau', icon: 'home' }] },
  { key: 'nav.section.traitement', items: [
    { href: '/dossiers', key: 'nav.dossiers', icon: 'shieldok', queue: 'dossiers' },
    { href: '/preuves', key: 'nav.preuves', icon: 'docok', queue: 'preuves' },
    { href: '/enrolements', key: 'nav.enrolements', icon: 'useradd', queue: 'enrolements' },
    { href: '/litiges', key: 'nav.litiges', icon: 'flag', queue: 'litiges', adminOnly: true },
    { href: '/signalements', key: 'nav.signalements', icon: 'warn', queue: 'signalements' },
  ] },
  { key: 'nav.section.tracabilite', items: [{ href: '/journal', key: 'nav.journal', icon: 'list' }] },
];

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');

/** Menu latéral bleu nuit (252 px) : logo, sections, compteurs des files, carte de l’agent, liseré tricolore. */
export function Nav() {
  const path = usePathname();
  const staff = useStaff();
  const counts = useQueueCounts();
  return (
    <aside className="side">
      <div className="side-brand">
        <Logo inverse height={52} alt={t('app.titleShort')} />
        <p className="side-app">{t('app.title')}</p>
      </div>
      <nav aria-label={t('nav.label')} className="side-nav">
        {NAV_SECTIONS.map((sec) => (
          <div key={sec.key} className="side-section">
            <p className="side-section-title" aria-hidden="true">{t(sec.key)}</p>
            <ul className="side-list">
              {sec.items.filter((i) => !i.adminOnly || staff.role === 'ADMIN').map((i) => {
                const on = path === i.href || path.startsWith(`${i.href}/`);
                const n = i.queue ? counts[i.queue] : null;
                return (
                  <li key={i.href}>
                    <Link href={i.href} className="side-link" aria-current={on ? 'page' : undefined}
                      aria-label={n ? `${t(i.key)}, ${t('nav.count', { n })}` : undefined}>
                      <Icon name={i.icon} />
                      <span className="side-label">{t(i.key)}</span>
                      {n ? <span className="side-badge" aria-hidden="true">{n}</span> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <section className="agent" aria-label={t('nav.agent')}>
        <span className="agent-avatar" aria-hidden="true">{initials(staff.name)}</span>
        <span className="agent-text">
          <span className="agent-name" title={staff.name}>{staff.name}</span>
          <span className="agent-role">{t(staff.role === 'ADMIN' ? 'role.ADMIN' : 'role.VALIDATOR')}</span>
        </span>
        <SignOutButton className="agent-out" iconOnly />
      </section>
      <div className="tricolor" aria-hidden="true"><i /><i /><i /></div>
    </aside>
  );
}
