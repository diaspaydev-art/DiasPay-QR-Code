import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { REJECTION_REASONS } from '@diaspay/domain';
import type { RejectionReason } from '@diaspay/domain';
import { palette } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { api } from '@/state/api';
import { useRequestViewQuery } from '@/state/queries';
import { Banner, Button, Callout, Field, RadioCards, Screen, TopBar } from '@/ui';
import { Dialog } from '@/ui/Dialog';
import { showToast } from '@/ui/Toast';
import { Text } from '@/ui/text';

/**
 * F5-05 — Refuser la demande : motif obligatoire parmi une liste (codes stables), précision facultative, confirmation.
 * Refus définitif, référence révoquée ; le demandeur voit le motif (P-09).
 */
export default function RejectRequest() {
  const { trancheId } = useLocalSearchParams<{ trancheId: string }>();
  const { t, errorText } = useI18n();
  const v = useRequestViewQuery(trancheId).data;
  const [reason, setReason] = useState<RejectionReason | null>(null);
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const noteOk = note.trim().length === 0 || note.trim().length >= 3;
  const ready = !!reason && noteOk;

  async function reject() {
    setConfirming(false);
    if (!ready || busy || !trancheId) return;
    setBusy(true); setError(null);
    try {
      await api.rejectRequest(String(trancheId), reason!, note.trim() || undefined);
      showToast(t('rejectDone'));
      router.back();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen footer={<Button tone="destructive" label={t('rejectAction')} onPress={() => setConfirming(true)} disabled={!ready || busy} />}>
      <TopBar title={t('rejectTitle')} />
      <Callout tone="error" icon="warn" text={t('rejectIntro', { name: v?.requester.name ?? t('actorCap_REQUESTER') })} />
      <Text style={st.label}>{t('rejectReasonLabel')}</Text>
      <RadioCards accessibilityLabel={t('rejectReasonLabel')} value={reason} onChange={setReason}
        options={REJECTION_REASONS.map((r) => ({ key: r, title: t(`rejectReason_${r}` as Key) }))} />
      <Field label={t('rejectNoteLabel')} value={note} onChangeText={setNote} placeholder={t('rejectNotePlaceholder')} multiline maxLength={2000}
        error={noteOk ? null : t('rejectNoteShort')} />
      {error ? <Banner tone="error" text={error} /> : null}
      <Dialog visible={confirming} danger title={t('rejectConfirmTitle')} message={t('rejectConfirmText')} confirmLabel={t('rejectAction')}
        cancelLabel={t('cancel')} onCancel={() => setConfirming(false)} onConfirm={() => void reject()} />
    </Screen>
  );
}

const st = StyleSheet.create({
  label: { fontSize: 14, fontWeight: '600', color: palette.ink },
});
