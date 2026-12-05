import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/ui/text';
import { router } from 'expo-router';
import type { ApiError } from '@diaspay/api-client';
import { describeRelease, findModule } from '@diaspay/domain';
import { getModules } from '@/state/modules';
import type { NeedIssue } from '@diaspay/domain';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n, verticalLabel } from '@/i18n';
import { api } from '@/state/api';
import { discardWizard, saveNow, useWizard } from '@/state/needWizard';
import { useNeedText } from '@/features/need/text';
import { WizardFrame } from '@/features/need/WizardFrame';
import { Banner, Button, Callout, KeyValueCard } from '@/ui';
import { showToast } from '@/ui/Toast';

/** G6 — Récapitulatif : contrôle complet par le domaine à l’envoi ; brouillon enregistrable. */
export default function NeedRecap() {
  const { t, locale, money, date, errorText } = useI18n();
  const { issueText, docLabel } = useNeedText();
  const wiz = useWizard();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!wiz || !wiz.draft.vertical) return null;
  const d = wiz.draft;
  const vertical = d.vertical as NonNullable<typeof d.vertical>;
  const currency = d.currency ?? 'XAF';
  const total = { amountMinor: d.amountMinor ?? 0, currency };
  const tranches = d.tranches ?? [];
  const docs = d.documents.filter((x) => x.status === 'UPLOADED').length;
  const rule = describeRelease(vertical, getModules());
  // Lot X version 2 : règlement direct (sans délai de contestation) et revue du bureau selon le module.
  const module = findModule(vertical, getModules());
  const direct = module?.settlementMode !== 'CONDITIONAL';
  const reviewed = module?.platformReview !== 'NEVER';
  const firstDue = tranches[0]?.dueDate;
  const planLine = d.planType === 'SINGLE'
    ? t('planSummary_SINGLE', { amount: money(total) })
    : d.planType ? t(`planSummary_${d.planType}`, { n: tranches.length }) : '';

  async function submit() {
    setBusy(true); setError(null);
    try {
      await saveNow();
      const tx = await api.submitNeed(d.id);
      discardWizard();
      router.replace(`/need-done/${tx.id}`);
    } catch (e) {
      const err = e as ApiError;
      if (err.code === 'DOCUMENT_REQUIRED') setError(t('need_DOCUMENT_REQUIRED', { doc: docLabel(String(err.details?.kind ?? '')) }));
      else if (err.code === 'VALIDATION') {
        const issues = (err.details?.issues as NeedIssue[] | undefined) ?? [];
        setError(issues.length ? issues.map((i) => issueText(i)).join('\n') : errorText(e));
      } else setError(errorText(e));
      setBusy(false);
    }
  }

  async function saveDraftAndLeave() {
    await saveNow().catch(() => undefined); // hors connexion : conservé dans le tampon local, synchronisé plus tard
    showToast(t('draftSaved'));
    router.dismissTo('/transactions');
  }

  const rows: Array<[string, string]> = [
    [t('needType'), verticalLabel(vertical, locale)],
    [t('purpose'), d.purpose ?? ''],
    ...(module?.beneficiaryMode === 'REFERENCE_ONLY' ? [[t('beneficiaryReference'), d.beneficiaryReference ?? ''] as [string, string]]
      : module?.beneficiaryMode === 'NONE' ? [] : [[t('beneficiary'), d.beneficiaryName ?? ''] as [string, string]]),
    [t('providerLabel'), d.provider?.name ?? ''],
    [t('amount'), money(total)],
    ...(d.counterpartyPhone ? [[t('payerPhone'), d.counterpartyPhone] as [string, string]] : []),
    [t('planTitle'), firstDue ? `${planLine} · ${t('planFirstDue', { date: date(firstDue) })}` : planLine],
    [t('documentsTitle'), docs === 1 ? t('docsCountOne') : t('docsCount', { n: docs })],
    [t('releaseRule'), direct ? t('release_IMMEDIATE') : t(`release_${rule.releaseMode}`, { hours: rule.contestHours })],
  ];
  return (
    <WizardFrame heading={t('needRecapTitle')} footer={(
      <>
        <Button icon="arrow" label={t('submitNeed')} onPress={submit} disabled={busy} />
        <Button tone="secondary" label={t('saveDraft')} onPress={saveDraftAndLeave} disabled={busy} />
      </>
    )}>
      {d.rejectionReason ? <Banner tone="error" text={t('rejectedBanner', { reason: d.rejectionReason })} /> : null}
      <KeyValueCard rows={rows} />
      <Callout tone="pending" icon="lock" text={t('recapLockNote')} />
      {reviewed ? <Banner tone="active" text={t('reviewNote')} /> : null}
      {error ? <Banner tone="error" text={error} /> : null}
    </WizardFrame>
  );
}
