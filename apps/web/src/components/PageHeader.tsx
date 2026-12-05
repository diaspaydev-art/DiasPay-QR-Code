'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { t } from '@/i18n';
import type { Key } from '@/i18n';
import { Icon } from './Icon';
import { NAV_SECTIONS } from './Nav';
import { useQueueCounts } from './QueueCounts';
import { useStaff } from './StaffContext';

/**
 * Barre du haut (maquettes W-00 à W-06) : titre et sous-titre de la page, recherche (ouvre le journal sur l’opération
 * cherchée), badge « Bac à sable » tant que le mode simulé est actif (réglage app_config.mock_mode, lu par la mise en
 * page), notifications : les files qui ont des éléments à traiter.
 */
export function PageHeader({ title, sub, id = 'page-title' }: { title: string; sub?: string; id?: string }) {
  const router = useRouter();
  const staff = useStaff();
  const counts = useQueueCounts();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const queues = NAV_SECTIONS.flatMap((s) => s.items).filter((i) => i.queue && (!i.adminOnly || staff.role === 'ADMIN'))
    .map((i) => ({ href: i.href, key: i.key as Key, n: counts[i.queue!] ?? 0 })).filter((x) => x.n > 0);
  const total = queues.reduce((a, x) => a + x.n, 0);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <header className="topbar">
      <div className="topbar-title">
        <h1 id={id}>{title}</h1>
        {sub ? <p className="topbar-sub">{sub}</p> : null}
      </div>
      <form role="search" className="topbar-search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/journal?q=${encodeURIComponent(q.trim())}`); }}>
        <label htmlFor="top-q" className="sr-only">{t('top.search')}</label>
        <Icon name="search" size={18} />
        <input id="top-q" className="topbar-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('top.searchPlaceholder')} />
      </form>
      {staff.sandbox ? <span className="sandbox"><Icon name="warn" size={14} />{t('top.sandbox')}</span> : null}
      <div className="notif" ref={menu} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
        <button type="button" className="notif-btn" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((v) => !v)}
          aria-label={total ? t('top.notifications', { n: total }) : t('top.notificationsNone')}>
          <Icon name="bell" />
          {total ? <span className="notif-dot" aria-hidden="true" /> : null}
        </button>
        {open ? (
          <div className="notif-menu">
            <p className="notif-title">{t('top.notifTitle')}</p>
            {queues.length === 0 ? <p className="muted">{t('top.notifEmpty')}</p> : (
              <ul>
                {queues.map((x) => (
                  <li key={x.href}><Link href={x.href} onClick={() => setOpen(false)}><span>{t(x.key)}</span><span className="side-badge on">{x.n}</span></Link></li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>
    </header>
  );
}
