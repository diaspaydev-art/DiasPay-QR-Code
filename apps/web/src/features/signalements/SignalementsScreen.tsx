'use client';
import { useCallback, useMemo, useRef, useState } from 'react';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DataTable } from '@/components/DataTable';
import type { Column } from '@/components/DataTable';
import { ErrorState, LoadingRows } from '@/components/ErrorState';
import { KV, Panel, PanelEmpty, Section } from '@/components/Panel';
import { Status } from '@/components/Status';
import { Toast } from '@/components/Toast';
import { useLoad } from '@/hooks/useLoad';
import { useNow } from '@/hooks/useNow';
import { useRealtime } from '@/hooks/useRealtime';
import { errorMessage, t, tMaybe, tn } from '@/i18n';
import { PageHeader } from '@/components/PageHeader';
import { StatTiles, older24h } from '@/components/StatTiles';
import { decideSignal, listSignals } from '@/lib/bo';
import type { SignalAction, SignalRow } from '@/lib/bo';
import { formatShortDateTime, relativeTime } from '@/lib/format';
import { dossierTitle } from '@/lib/labels';
import { kindLabel, signalDetail, signalSubject } from './labels';

/**
 * Signalements (finition, T5 ; maquette « Bureau signalements » ; critère B-04) : activité suspecte d’un compte et pièce
 * réutilisée par un autre demandeur. Tout validateur suspend l’opération, classe sans suite, ou lève la suspension, avec un
 * motif ; chaque décision est journalisée par la base (signal_decisions, et journal d’audit de l’opération). Les actions
 * proposées sont celles que la base permet (signal_queue) : jamais sur son propre compte ni sur un dossier dont on est partie.
 */
export function SignalementsScreen() {
  const now = useNow();
  const list = useLoad(listSignals, []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const reloadQuiet = useCallback(() => { void list.reload(true); }, [list]);
  useRealtime(['transactions'], reloadQuiet, 'signalements');
  const rows = useMemo(() => list.data ?? [], [list.data]);
  const selected = rows.find((r) => r.id === selectedId) ?? null;

  function close(focusRow = true) {
    const id = selectedId;
    setSelectedId(null);
    if (focusRow && id) setFocusKey(id);
  }

  const columns: Array<Column<SignalRow>> = [
    { key: 'event', header: t('sig.col.event'), render: (r) => (
      <span className="cell-title">{kindLabel(r)}{r.state === 'SUSPENDED' ? <> <Status tone="error">{t('sig.state.SUSPENDED')}</Status></> : null}</span>
    ) },
    { key: 'subject', header: t('sig.col.subject'), render: (r) => <span className="mono">{signalSubject(r)}</span> },
    { key: 'detail', header: t('sig.col.detail'), render: (r) => signalDetail(r) },
    { key: 'since', header: t('sig.col.since'), render: (r) => <span className="muted">{relativeTime(r.since, now)}</span> },
  ];

  const tiles = [
    { value: list.data ? rows.filter((r) => r.state === 'OPEN').length : null, label: t('stat.signalOpen'), icon: 'warn' as const, tone: 'error' as const },
    { value: list.data ? rows.filter((r) => r.state === 'SUSPENDED').length : null, label: t('stat.suspended'), icon: 'lock' as const, tone: 'pending' as const },
    { value: list.data ? rows.filter((r) => r.source === 'DOCUMENT').length : null, label: t('stat.reused'), icon: 'doc' as const },
    { value: t('stat.toBeSet'), label: t('stat.target'), icon: 'cal' as const, tone: 'neutral' as const },
  ];
  return (
    <>
    <PageHeader title={t('sig.title')} sub={`${t('page.signalements.sub')} · ${tn('sig.count', rows.length)}`} />
    <StatTiles items={tiles} label={t('stat.label')} />
    <div className="workspace">
      <main className="main" aria-labelledby="page-title">
        <p className="list-sub">{t('sig.subtitle')}</p>
        {list.error && !list.data ? <ErrorState error={list.error} onRetry={() => void list.reload()} />
          : list.loading && !list.data ? <LoadingRows />
          : <DataTable caption={t('sig.table')} rows={rows} columns={columns} rowKey={(r) => r.id} selectedKey={selectedId}
              onOpen={(r) => { setSelectedId(r.id); setFocusKey(null); }} focusKey={focusKey} empty={t('sig.empty')} />}
      </main>
      {selected
        ? <SignalPanel key={selected.id + selected.state} row={selected} onClose={close}
            onDone={(m) => { setToast(m); close(false); void list.reload(true); }} onFailed={() => void list.reload(true)} />
        : <PanelEmpty text={t('common.selectHint')} />}
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
    </>
  );
}

function SignalPanel({ row, onClose, onDone, onFailed }: {
  row: SignalRow; onClose: () => void; onDone: (m: string) => void; onFailed: () => void;
}) {
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<SignalAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const subject = signalSubject(row);
  const ref = row.reference ?? subject;
  const can = (a: SignalAction) => row.actions.includes(a);
  const kind = row.documentKind ? tMaybe(`doc.${row.documentKind}`) ?? row.documentKind : '';

  function ask(a: SignalAction) {
    if (reason.trim().length < 3) { setReasonError(t('sig.reasonRequired')); reasonRef.current?.focus(); return; }
    setReasonError(null);
    setConfirm(a);
  }

  async function run(a: SignalAction) {
    setBusy(true); setActionError(null);
    try {
      await decideSignal(row.id, a, reason.trim());
      setConfirm(null);
      onDone(a === 'SUSPEND' ? t('sig.doneSuspended', { ref }) : a === 'LIFT' ? t('sig.doneLifted', { ref }) : t('sig.doneDismissed'));
    } catch (e) { setConfirm(null); setActionError(errorMessage(e)); onFailed(); }
    finally { setBusy(false); }
  }

  return (
    <Panel title={t('sig.panelTitle', { subject, kind: kindLabel(row).toLowerCase() })} onClose={onClose} openKey={row.id} actions={row.actions.length > 0 ? (
      <div className="panel-actions">
        {can('SUSPEND') ? <button type="button" className="btn btn-danger" onClick={() => ask('SUSPEND')} disabled={busy}>{t('sig.suspend')}</button> : null}
        {can('LIFT') ? <button type="button" className="btn btn-primary" onClick={() => ask('LIFT')} disabled={busy}>{t('sig.lift')}</button> : null}
        {can('DISMISS') ? <button type="button" className="btn" onClick={() => ask('DISMISS')} disabled={busy}>{t('sig.dismiss')}</button> : null}
      </div>
    ) : undefined}>
      <p>{row.source === 'ACCOUNT' ? t('sig.accountText', { n: row.count })
        : row.otherCount > 1 ? t('sig.documentTextMore', { kind, other: row.otherReference ?? '—', n: row.otherCount - 1 })
        : t('sig.documentText', { kind, other: row.otherReference ?? '—' })}</p>
      {row.source === 'DOCUMENT' ? (
        <KV items={[
          [t('sig.dossier'), row.vertical && row.purpose ? dossierTitle({ vertical: row.vertical, purpose: row.purpose }) : '—'],
          [t('dossiers.reference'), <span className="mono" key="r">{row.reference}</span>],
          [t('sig.txStatus'), tMaybe(`txStatus.${row.txStatus}`) ?? row.txStatus ?? '—'],
        ]} />
      ) : null}
      {row.isParty ? <p className="note-warn" role="note">{row.source === 'ACCOUNT' ? t('sig.isPartyAccount') : t('sig.isPartyDossier')}</p>
        : row.state === 'SUSPENDED' ? <p className="note-warn" role="note">{t('sig.suspendedNote')}</p>
        : row.source === 'DOCUMENT' && !can('SUSPEND') ? <p className="muted">{t('sig.notActive')}</p>
        : null}
      {row.actions.length > 0 ? (
        <div className="field section">
          <label className="field-label" htmlFor="sig-reason">{t('sig.reasonLabel')}</label>
          <textarea id="sig-reason" ref={reasonRef} className="textarea" value={reason} maxLength={500}
            onChange={(e) => { setReason(e.target.value); if (reasonError) setReasonError(null); }}
            aria-invalid={reasonError ? true : undefined} aria-describedby={reasonError ? 'sig-reason-error' : undefined} />
          {reasonError ? <p id="sig-reason-error" className="field-error" role="alert">{reasonError}</p> : null}
          {can('SUSPEND') ? <p className="field-help">{t('sig.suspendNote')}</p> : null}
        </div>
      ) : null}
      {row.decisions.length > 0 ? (
        <Section title={t('sig.decisions')} id="sec-sig-decisions">
          <ul className="lines">
            {row.decisions.map((d) => (
              <li key={`${d.action}-${d.at}`}>
                <span className="who">{t('sig.decisionLine', { action: t(`sig.decision.${d.action}`), name: d.byMe ? t('sig.you') : d.byName ?? '—', date: formatShortDateTime(d.at), reason: d.reason })}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {actionError ? <p className="banner err section" role="alert">{actionError}</p> : null}
      <ConfirmDialog open={confirm !== null} busy={busy} danger={confirm === 'SUSPEND'} onCancel={() => setConfirm(null)}
        onConfirm={() => { if (confirm) void run(confirm); }}
        title={confirm === 'SUSPEND' ? t('sig.confirmSuspendTitle', { ref }) : confirm === 'LIFT' ? t('sig.confirmLiftTitle', { ref }) : t('sig.confirmDismissTitle')}
        confirmLabel={confirm === 'SUSPEND' ? t('sig.suspend') : confirm === 'LIFT' ? t('sig.lift') : t('sig.dismiss')}>
        <p>{confirm === 'SUSPEND' ? t('sig.confirmSuspend', { reason: reason.trim() })
          : confirm === 'LIFT' ? t('sig.confirmLift', { reason: reason.trim() })
          : t('sig.confirmDismiss', { reason: reason.trim() })}</p>
      </ConfirmDialog>
    </Panel>
  );
}
