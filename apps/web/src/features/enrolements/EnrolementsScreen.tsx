'use client';
import { useMemo, useRef, useState } from 'react';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DataTable } from '@/components/DataTable';
import type { Column } from '@/components/DataTable';
import { Viewer } from '@/components/Documents';
import { ErrorState, LoadingRows } from '@/components/ErrorState';
import { KV, Panel, PanelEmpty, Section } from '@/components/Panel';
import { Status } from '@/components/Status';
import { Toast } from '@/components/Toast';
import { useLoad } from '@/hooks/useLoad';
import { useNow } from '@/hooks/useNow';
import { errorMessage, t, tMaybe, tn } from '@/i18n';
import { PageHeader } from '@/components/PageHeader';
import { StatTiles, older24h } from '@/components/StatTiles';
import { claimEnrolment, decideEnrolment, enrolmentDetail, listEnrolments, openEnrolmentDocument, requestEnrolmentDocument } from '@/lib/bo';
import type { EnrolmentDetail, EnrolmentDocument, EnrolmentRow } from '@/lib/bo';
import { relativeTime } from '@/lib/format';

/**
 * Enrôlements (W-03, lot B T7, critères V-07 et B-06) : demandes N2 et N3 en revue interne, et dossiers N1 que la
 * vérification automatique renvoie à une revue. Un validateur non partie prend le dossier en charge, ouvre les pièces
 * (chaque ouverture journalisée), puis accorde le niveau, demande une pièce ou refuse, avec un motif. Ses propres
 * dossiers ne figurent jamais dans la file (SELF_REVIEW côté serveur).
 */
export function EnrolementsScreen() {
  const now = useNow();
  const list = useLoad(listEnrolments, []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const rows = useMemo(() => list.data ?? [], [list.data]);
  const selected = rows.find((r) => r.id === selectedId) ?? null;

  function close(focusRow = true) {
    const id = selectedId;
    setSelectedId(null);
    if (focusRow && id) setFocusKey(id);
  }

  const columns: Array<Column<EnrolmentRow>> = [
    { key: 'applicant', header: t('enr.col.applicant'), render: (r) => <span className="cell-title">{r.legalName ?? r.applicantName ?? '—'}</span> },
    { key: 'level', header: t('enr.col.level'), render: (r) => r.level },
    { key: 'type', header: t('enr.col.type'), render: (r) => (r.businessType ? tMaybe(`enr.biz.${r.businessType}`) ?? r.businessType : r.level === 'N3' ? t('enr.biz.none') : '—') },
    { key: 'docs', header: t('enr.col.documents'), render: (r) => t('enr.pieces', { got: r.documents, need: r.documentsRequired }) },
    { key: 'status', header: t('enr.col.status'), render: (r) => <Status tone={r.status === 'SUBMITTED' ? 'pending' : 'active'}>{tMaybe(`enr.status.${r.status}`) ?? r.status}</Status> },
    { key: 'since', header: t('enr.col.since'), render: (r) => <span className="muted">{relativeTime(r.submittedAt, now)}</span> },
  ];

  const tiles = [
    { value: list.data ? rows.length : null, label: t('stat.enrolements'), icon: 'useradd' as const },
    { value: list.data ? rows.filter((r) => older24h(r.submittedAt)).length : null, label: t('stat.over24h'), icon: 'clock' as const, tone: 'pending' as const },
    { value: list.data ? rows.filter((r) => r.level === 'N3').length : null, label: t('stat.institutions'), icon: 'bank' as const },
    { value: t('stat.toBeSet'), label: t('stat.target'), icon: 'cal' as const, tone: 'neutral' as const },
  ];
  return (
    <>
    <PageHeader title={t('enr.title')} sub={`${t('page.enrolements.sub')} · ${tn('enr.count', rows.length)}`} />
    <StatTiles items={tiles} label={t('stat.label')} />
    <div className="workspace">
      <main className="main" aria-labelledby="page-title">
        {list.error && !list.data ? <ErrorState error={list.error} onRetry={() => void list.reload()} />
          : list.loading && !list.data ? <LoadingRows />
          : <DataTable caption={t('enr.table')} rows={rows} columns={columns} rowKey={(r) => r.id} selectedKey={selectedId}
              onOpen={(r) => { setSelectedId(r.id); setFocusKey(null); }} focusKey={focusKey} empty={t('enr.empty')} />}
      </main>
      {selected
        ? <EnrolmentPanel key={selected.id + selected.status} row={selected} onClose={close}
            onDone={(m) => { setToast(m); close(false); void list.reload(true); }} onChanged={() => void list.reload(true)} />
        : <PanelEmpty text={t('common.selectHint')} />}
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
    </>
  );
}

type Action = 'grant' | 'reject' | 'request';
type Async = Promise<void>;
type Task = () => Async;

function EnrolmentPanel({ row, onClose, onDone, onChanged }: {
  row: EnrolmentRow; onClose: () => void; onDone: (m: string) => void; onChanged: () => void;
}) {
  const detail = useLoad<EnrolmentDetail>(() => enrolmentDetail(row.id), [row.id, row.status]);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [docId, setDocId] = useState('');
  const [confirm, setConfirm] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [opened, setOpened] = useState<{ url: string; name: string; mimeType: string } | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const d = detail.data;
  const name = row.legalName ?? row.applicantName ?? '—';
  const mine = d?.reviewedByMe ?? row.reviewedByMe;
  const canDecide = row.status === 'IN_REVIEW' && mine;
  const docLabel = (x: EnrolmentDocument) => `${tMaybe(`enr.kind.${x.kind}`) ?? x.kind}${x.side ? ` (${tMaybe(`enr.side.${x.side}`) ?? x.side})` : ''}`;

  async function run(f: Task, done?: string) {
    setBusy(true); setActionError(null);
    try { await f(); setConfirm(null); if (done) onDone(done); else { onChanged(); void detail.reload(); } }
    catch (e) { setConfirm(null); setActionError(errorMessage(e)); onChanged(); }
    finally { setBusy(false); }
  }

  function ask(a: Action) {
    if (a !== 'grant' && reason.trim().length < 3) { setReasonError(t('enr.reasonRequired')); reasonRef.current?.focus(); return; }
    if (a === 'request' && !docId) { setReasonError(t('enr.chooseDoc')); return; }
    setReasonError(null);
    setConfirm(a);
  }

  async function open(x: EnrolmentDocument) {
    setActionError(null);
    try {
      const o = await openEnrolmentDocument(x.id);
      setOpened({ url: o.url, name: docLabel(x), mimeType: o.mimeType });
    } catch (e) { setActionError(errorMessage(e)); }
  }

  const doc = d?.documentList.find((x) => x.id === docId);
  return (
    <Panel title={`${name}, ${row.level}`} onClose={onClose} openKey={row.id} actions={(
      <div className="panel-actions">
        {row.status === 'SUBMITTED' ? <button type="button" className="btn btn-primary" onClick={() => void run(() => claimEnrolment(row.id))} disabled={busy}>{t('enr.claim')}</button> : null}
        {canDecide ? (
          <>
            <button type="button" className="btn btn-danger" onClick={() => ask('reject')} disabled={busy}>{t('enr.reject')}</button>
            <button type="button" className="btn" onClick={() => ask('request')} disabled={busy}>{t('enr.requestDoc')}</button>
            <button type="button" className="btn btn-primary" onClick={() => setConfirm('grant')} disabled={busy}>{t('enr.grant', { level: row.level })}</button>
          </>
        ) : null}
      </div>
    )}>
      <KV items={[
        [t('enr.representative'), `${row.applicantName ?? '—'} (${row.applicantLevel})`],
        row.legalName ? [t('enr.legalName'), row.legalName] : null,
        d?.data.rccm ? [t('enr.rccm'), <span className="mono" key="rccm">{d.data.rccm}</span>] : null,
        d?.data.niu ? [t('enr.niu'), <span className="mono" key="niu">{d.data.niu}</span>] : null,
        [t('enr.kyc'), row.route === 'MANUAL' ? t('enr.kyc.manual') : t('enr.kyc.simulated')],
      ]} />
      {row.status === 'SUBMITTED' ? <p className="note-warn" role="note">{t('enr.toClaim')}</p>
        : row.status === 'RESUBMIT_REQUESTED' ? <p className="note-warn" role="note">{t('enr.waitingHolder')}</p>
        : mine ? <p className="muted">{t('enr.youReview')}</p>
        : <p className="note-warn" role="note">{t('enr.claimedBy', { name: row.reviewerName ?? '—' })}</p>}
      {detail.error ? <ErrorState error={detail.error} onRetry={() => void detail.reload()} /> : null}
      {!d && !detail.error ? <LoadingRows /> : null}
      {d ? (
        <Section title={t('enr.documents')} id="sec-enr-docs">
          <p className="field-help">{t('enr.openHint')}</p>
          <ul className="lines">
            {d.documentList.map((x) => (
              <li key={x.id}>
                <span className="who">{docLabel(x)} · <span className="muted">{tMaybe(`enr.doc.${x.status}`) ?? x.status}</span></span>
                {mine && row.status !== 'SUBMITTED' ? <button type="button" className="btn-link" onClick={() => void open(x)}>{t('enr.open')}</button> : null}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {canDecide ? (
        <>
          <div className="field section">
            <label className="field-label" htmlFor="enr-doc">{t('enr.docToRequest')}</label>
            <select id="enr-doc" className="input" value={docId} onChange={(e) => setDocId(e.target.value)}>
              <option value="">—</option>
              {d?.documentList.filter((x) => x.status !== 'RESUBMIT').map((x) => <option key={x.id} value={x.id}>{docLabel(x)}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="enr-reason">{t('enr.reasonLabel')}</label>
            <textarea id="enr-reason" ref={reasonRef} className="textarea" value={reason} maxLength={500}
              onChange={(e) => { setReason(e.target.value); if (reasonError) setReasonError(null); }}
              aria-invalid={reasonError ? true : undefined} aria-describedby={reasonError ? 'enr-reason-error' : undefined} />
            {reasonError ? <p id="enr-reason-error" className="field-error" role="alert">{reasonError}</p> : null}
          </div>
        </>
      ) : null}
      {actionError ? <p className="banner err section" role="alert">{actionError}</p> : null}
      <Viewer doc={opened} onClose={() => { if (opened) URL.revokeObjectURL(opened.url); setOpened(null); }} />
      <ConfirmDialog open={confirm !== null} busy={busy} danger={confirm === 'reject'} onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm === 'grant') void run(() => decideEnrolment(row.id, true), t('enr.doneGranted', { name, level: row.level }));
          if (confirm === 'reject') void run(() => decideEnrolment(row.id, false, reason.trim()), t('enr.doneRejected', { name }));
          if (confirm === 'request') void run(() => requestEnrolmentDocument(row.id, docId, reason.trim()), t('enr.doneRequested', { name }));
        }}
        title={confirm === 'grant' ? t('enr.confirmGrantTitle', { level: row.level }) : confirm === 'reject' ? t('enr.confirmRejectTitle') : t('enr.confirmRequestTitle')}
        confirmLabel={confirm === 'grant' ? t('enr.grant', { level: row.level }) : confirm === 'reject' ? t('enr.reject') : t('enr.requestDoc')}>
        <p>{confirm === 'grant' ? t('enr.confirmGrant', { name, level: row.level })
          : confirm === 'reject' ? t('enr.confirmReject', { name, reason: reason.trim() })
          : t('enr.confirmRequest', { name, doc: doc ? docLabel(doc) : '', reason: reason.trim() })}</p>
      </ConfirmDialog>
    </Panel>
  );
}
