'use client';
import { useId, useState } from 'react';
import Link from 'next/link';
import type { IconName } from '@diaspay/ui-tokens';

import { ErrorState, LoadingRows } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { PageHeader } from '@/components/PageHeader';
import { Status } from '@/components/Status';
import type { Tone } from '@/components/Status';
import { useLoad } from '@/hooks/useLoad';
import { useNow } from '@/hooks/useNow';
import { t, tMaybe, tn } from '@/i18n';
import type { Key } from '@/i18n';
import { loadDashboard } from '@/lib/bo';
import type { Dashboard, DashboardActivity, DashboardQueue, DashboardServices } from '@/lib/bo';
import { formatAmount, formatShortDateTime, relativeTime } from '@/lib/format';
import { DayCurve, HBars, OkKoBar, StackedShares } from './charts';
import { PRESETS, dayLabel, formatHours, percent, presetRange, rate } from './model';
import type { Preset } from './model';

/**
 * W-00 — Tableau de bord du bureau (refonte v2, T8 ; migration 0059). Lecture seule : bo_dashboard, bo_dashboard_queues,
 * bo_dashboard_activity, bo_dashboard_services, avec les droits des écrans (litiges : administrateurs). Une valeur
 * absente ou sans droit s’affiche « — » avec « Donnée non disponible » ou le motif. Aucun solde : le montant réglé est
 * le total des paiements confirmés, une ligne par devise. Délais cibles : « à fixer ». Les compteurs sont ceux de la
 * base, découpés par jour dans le fuseau du réglage dashboard_timezone.
 */
export function TableauScreen() {
  const [preset, setPreset] = useState<Preset>('14');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [draft, setDraft] = useState({ from: '', to: '' });
  const [module, setModule] = useState<string>('');
  const [today, setToday] = useState<string | null>(null);
  const range = presetRange(preset, today, custom);
  const data = useLoad(async () => {
    const r = await loadDashboard(range.from, range.to, module || null);
    if (preset === '14' && !today) setToday(r.dashboard.period.to);
    return r;
  }, [range.from, range.to, module]);
  const ids = { mod: useId(), from: useId(), to: useId() };
  const d = data.data;

  function choose(p: Preset) {
    setPreset(p);
    if (p === 'custom' && !draft.from && d) setDraft({ from: d.dashboard.period.from, to: d.dashboard.period.to });
  }

  return (
    <>
      <PageHeader title={t('page.tableau.title')} sub={t('page.tableau.sub')} />
      <div className="dash">
        <div className="dash-filters">
          <div role="radiogroup" aria-label={t('tab.period')} className="seg">
            {PRESETS.map((p) => (
              <button key={p} type="button" role="radio" aria-checked={preset === p} className="seg-btn" onClick={() => choose(p)}>
                {t(`tab.preset.${p}` as Key)}
              </button>
            ))}
          </div>
          {preset === 'custom' ? (
            <form className="dash-custom" onSubmit={(e) => { e.preventDefault(); setCustom(draft); }}>
              <label htmlFor={ids.from}>{t('tab.from')}</label>
              <input id={ids.from} type="date" className="input" value={draft.from} max={draft.to || undefined}
                onChange={(e) => setDraft({ ...draft, from: e.target.value })} required />
              <label htmlFor={ids.to}>{t('tab.to')}</label>
              <input id={ids.to} type="date" className="input" value={draft.to} min={draft.from || undefined}
                onChange={(e) => setDraft({ ...draft, to: e.target.value })} required />
              <button type="submit" className="btn">{t('tab.apply')}</button>
            </form>
          ) : null}
          <label htmlFor={ids.mod} className="muted">{t('tab.module')}</label>
          <select id={ids.mod} className="select" value={module} onChange={(e) => setModule(e.target.value)}>
            <option value="">{t('tab.allModules')}</option>
            {(d?.dashboard.byModule ?? []).map((m) => <option key={m.code} value={m.code}>{tMaybe(`vertical.${m.code}`) ?? m.label}</option>)}
          </select>
          {d ? <p className="dash-range">{t('tab.range', { from: dayLabel(d.dashboard.period.from), to: dayLabel(d.dashboard.period.to), tz: d.dashboard.period.timezone })}</p> : null}
        </div>

        {data.error && !d ? <ErrorState error={data.error} onRetry={() => void data.reload()} />
          : !d ? <LoadingRows />
          : <TableauBody dash={d.dashboard} queues={d.queues} activity={d.activity} services={d.services} busy={data.loading} />}
      </div>
    </>
  );
}

export function TableauBody({ dash, queues, activity, services, busy }: {
  dash: Dashboard; queues: DashboardQueue[]; activity: DashboardActivity[]; services: DashboardServices; busy: boolean;
}) {
  const from = dayLabel(dash.period.from); const to = dayLabel(dash.period.to);
  const done = dash.attempts.confirmed + dash.attempts.failed;
  const pd = dash.payerDecisions;
  const decisions = pd.accepted + pd.rejected + pd.info + pd.disputed;
  const infoPct = percent(dash.infoRequests, decisions);
  const delay = formatHours(dash.decisionDelay.medianHours);
  const rateValue = rate(dash.attempts.confirmed, done);
  return (
    <div className="dash-body" aria-busy={busy}>
      <section className="kpis" aria-label={t('tab.kpis')}>
        <Kpi label={t('tab.kpi.submitted')} value={String(dash.submitted)} note={t('tab.kpi.submittedNote')} />
        <Kpi label={t('tab.kpi.paid')} value={String(dash.paymentsConfirmed)} note={t('tab.kpi.paidNote')} />
        <Kpi label={t('tab.kpi.rate')} value={rateValue} unit="%" note={done ? t('tab.kpi.rateNote', { ok: dash.attempts.confirmed, n: done }) : t('tab.kpi.rateNone')} />
        <div className="kpi">
          <p className="kpi-label">{t('tab.kpi.settled')}</p>
          {dash.settled.length ? (
            <ul className="kpi-lines">{dash.settled.map((s) => <li key={s.currency} className="num">{formatAmount(s.amountMinor, s.currency)}</li>)}</ul>
          ) : <p className="kpi-value">{t('common.none')}</p>}
          <p className="kpi-note">{dash.settled.length ? t('tab.kpi.settledNote') : t('tab.kpi.settledNone')}</p>
        </div>
        <Kpi label={t('tab.kpi.delay')} value={delay} note={tn('tab.kpi.delayNote', dash.decisionDelay.sample)} />
        <Kpi label={t('tab.kpi.info')} value={String(dash.infoRequests)} note={infoPct == null ? t('tab.kpi.infoNoteNone') : t('tab.kpi.infoNote', { p: infoPct })} />
        <Kpi label={t('tab.kpi.disputes')} value={dash.disputes ? String(dash.disputes.open) : null}
          note={dash.disputes ? t('tab.kpi.disputesNote', { n: dash.disputes.openAfterPayment }) : t('tab.kpi.disputesDenied')} />
        <Kpi label={t('tab.kpi.n1')} value={String(dash.newN1)} note={t('tab.kpi.n1Note')} />
      </section>

      <div className="dash-row r2">
        <Card title={t('tab.curve.title')} sub={t('tab.curve.sub', { from, to })}>
          <DayCurve series={dash.series} rangeFrom={from} rangeTo={to} />
        </Card>
        <Card title={t('tab.queues.title')} sub={t('tab.queues.sub')}>
          <Queues queues={queues} />
        </Card>
      </div>

      <div className="dash-row r3">
        <Card title={t('tab.modules.title')} sub={tn('tab.modules.sub', dash.submitted)}>
          <StackedShares label={t('tab.modules.bar')}
            items={dash.byModule.map((m) => ({ key: m.code, label: tMaybe(`vertical.${m.code}`) ?? m.label, value: m.submitted }))} />
        </Card>
        <Card title={t('tab.decisions.title')} sub={t('tab.decisions.sub')}>
          <HBars items={[
            { key: 'accepted', label: t('tab.decisions.accepted'), value: pd.accepted },
            { key: 'info', label: t('tab.decisions.info'), value: pd.info },
            { key: 'rejected', label: t('tab.decisions.rejected'), value: pd.rejected },
            { key: 'disputed', label: t('tab.decisions.disputed'), value: pd.disputed },
          ]} />
        </Card>
        <Card title={t('tab.methods.title')} sub={t('tab.methods.sub')}>
          <Methods dash={dash} />
        </Card>
      </div>

      <div className="dash-row r2e">
        <Card title={t('tab.activity.title')} sub={t('tab.activity.sub')} right={<Link href="/journal" className="link-strong">{t('tab.activity.all')}</Link>}>
          <Activity rows={activity} />
        </Card>
        <Card title={t('tab.services.title')} sub={t('tab.services.sub')}>
          <Services s={services} />
        </Card>
      </div>
    </div>
  );
}

function Kpi({ label, value, unit, note }: { label: string; value: string | null; unit?: string; note: string }) {
  return (
    <div className="kpi">
      <p className="kpi-label">{label}</p>
      <p className="kpi-value num">{value ?? t('common.none')}{value != null && unit ? <span className="kpi-unit">{' '}{unit}</span> : null}</p>
      <p className="kpi-note">{value == null && !note ? t('tab.na') : note}</p>
    </div>
  );
}

function Card({ title, sub, right, children }: { title: string; sub: string; right?: React.ReactNode; children: React.ReactNode }) {
  const id = useId();
  return (
    <section className="dcard" aria-labelledby={id}>
      <div className="dcard-head">
        <div><h2 id={id}>{title}</h2><p className="dcard-sub">{sub}</p></div>
        {right}
      </div>
      {children}
    </section>
  );
}

const QUEUES: Array<{ queue: DashboardQueue['queue']; href: string; key: Key; icon: IconName }> = [
  { queue: 'dossiers', href: '/dossiers', key: 'nav.dossiers', icon: 'shieldok' },
  { queue: 'preuves', href: '/preuves', key: 'nav.preuves', icon: 'docok' },
  { queue: 'enrolements', href: '/enrolements', key: 'nav.enrolements', icon: 'useradd' },
  { queue: 'litiges', href: '/litiges', key: 'nav.litiges', icon: 'flag' },
  { queue: 'signalements', href: '/signalements', key: 'nav.signalements', icon: 'warn' },
];

function Queues({ queues }: { queues: DashboardQueue[] }) {
  const now = useNow();
  return (
    <>
      <ul className="queues">
        {QUEUES.map((q) => {
          const row = queues.find((x) => x.queue === q.queue);
          const denied = !row || row.count == null;
          const line = denied ? `${t('common.none')} · ${t('tab.queues.denied')}`
            : row.count ? t('tab.queues.line', { n: row.count, age: relativeTime(row.oldest, now) }) : t('tab.queues.empty');
          const inner = (
            <>
              <span className="queue-icon" aria-hidden="true"><Icon name={q.icon} size={22} /></span>
              <span className="queue-text"><span className="queue-title">{t(q.key)}</span><span className="queue-sub">{line}</span></span>
              {denied ? null : <Icon name="chevron" size={18} className="muted" />}
            </>
          );
          return <li key={q.queue}>{denied ? <div className="queue">{inner}</div> : <Link href={q.href} className="queue">{inner}</Link>}</li>;
        })}
      </ul>
      <p className="dcard-foot">{t('tab.queues.target')}</p>
    </>
  );
}

function Methods({ dash }: { dash: Dashboard }) {
  if (!dash.byMethod.length) return <p className="muted">{t('tab.methods.empty')}</p>;
  return (
    <>
      <ul className="methods">
        {dash.byMethod.map((m) => {
          const done = m.confirmed + m.failed; const name = tMaybe(`method.${m.method}`) ?? m.method; const r = rate(m.confirmed, done);
          return (
            <li key={m.method}>
              <div className="method-head">
                <span className="strong">{name}</span>
                <span className="num">{r ? <strong>{r}{' '}%</strong> : t('common.none')}<span className="muted"> · {t('tab.methods.line', { ok: m.confirmed, n: done })}{m.pending ? ` · ${t('tab.methods.pending', { n: m.pending })}` : ''}</span></span>
              </div>
              <OkKoBar ok={m.confirmed} ko={m.failed} label={t('tab.methods.bar', { method: name, ok: m.confirmed, ko: m.failed })} />
            </li>
          );
        })}
      </ul>
      <ul className="legend small" aria-hidden="true">
        <li><Icon name="check" size={14} className="good" />{t('tab.methods.ok')}</li>
        <li><Icon name="close" size={14} className="bad" />{t('tab.methods.ko', { n: dash.attempts.failed })}</li>
      </ul>
    </>
  );
}

function Activity({ rows }: { rows: DashboardActivity[] }) {
  if (!rows.length) return <p className="muted">{t('tab.activity.empty')}</p>;
  return (
    <ul className="activity">
      {rows.map((r, i) => (
        <li key={`${r.at}-${i}`}>
          <span className="activity-at num">{formatShortDateTime(r.at)}</span>
          <span className="activity-text">
            <span className="strong">{tMaybe(`event.${r.event}`) ?? t('event.unknown', { code: r.event })}</span>
            {r.reference ? <span className="muted mono">{r.reference}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Services({ s }: { s: DashboardServices }) {
  const c = s.auditChain;
  const rows: Array<{ key: string; name: string; detail: string; tone: Tone | null; chip: string }> = [
    {
      key: 'audit', name: t('tab.svc.audit'),
      detail: c.checked === 0 ? t('tab.svc.auditNone') : c.invalid ? t('tab.svc.auditKo', { bad: c.invalid, n: c.checked }) : tn('tab.svc.auditOk', c.checked, { cap: c.cap }),
      tone: c.invalid ? 'error' : c.checked ? 'active' : null, chip: c.invalid ? t('tab.chip.broken') : c.checked ? t('tab.chip.ok') : t('common.none'),
    },
    { key: 'partners', name: t('tab.svc.partners'), detail: s.mockMode ? t('tab.svc.partnersSim') : t('tab.svc.partnersReal'), tone: s.mockMode ? 'draft' : 'active', chip: s.mockMode ? t('tab.chip.sim') : t('tab.chip.real') },
    { key: 'mfa', name: t('tab.svc.mfa'), detail: s.requireStaffMfa ? t('tab.svc.mfaOn') : t('tab.svc.mfaOff'), tone: s.requireStaffMfa ? 'active' : 'error', chip: s.requireStaffMfa ? t('tab.chip.on') : t('tab.chip.toEnable') },
    { key: 'payment', name: t('tab.svc.payment'), detail: t('tab.na'), tone: null, chip: t('common.none') },
    { key: 'kyc', name: t('tab.svc.kyc'), detail: t('tab.na'), tone: null, chip: t('common.none') },
    { key: 'sms', name: t('tab.svc.sms'), detail: t('tab.na'), tone: null, chip: t('common.none') },
  ];
  return (
    <ul className="services">
      {rows.map((r) => (
        <li key={r.key}>
          <span className="services-text"><span className="strong">{r.name}</span><span className="muted">{r.detail}</span></span>
          {r.tone ? <Status tone={r.tone}>{r.chip}</Status> : <span className="muted">{r.chip}</span>}
        </li>
      ))}
    </ul>
  );
}
