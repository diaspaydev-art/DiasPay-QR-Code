import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { REJECTION_REASONS } from '@diaspay/domain';
import type { RejectionReason } from '@diaspay/domain';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { api } from '@/state/api';
import { useRequestViewQuery } from '@/state/queries';
import { Banner, Button, Field, Radio, Screen, TopBar } from '@/ui';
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
      <Text style={st.intro}>{t('rejectIntro', { name: v?.requester.name ?? t('actorCap_REQUESTER') })}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('rejectReasonLabel')}>
        {REJECTION_REASONS.map((r) => (
          <Pressable key={r} accessibilityRole="radio" accessibilityState={{ checked: reason === r }} onPress={() => setReason(r)} style={st.choice}>
            <Radio on={reason === r} />
            <Text style={st.choiceText}>{t(`rejectReason_${r}` as Key)}</Text>
          </Pressable>
        ))}
      </View>
      <Field label={t('rejectNoteLabel')} value={note} onChangeText={setNote} placeholder={t('rejectNotePlaceholder')} multiline maxLength={2000}
        style={st.area} error={noteOk ? null : t('rejectNoteShort')} />
      {error ? <Banner tone="error" text={error} /> : null}
      <Dialog visible={confirming} danger title={t('rejectConfirmTitle')} message={t('rejectConfirmText')} confirmLabel={t('rejectAction')}
        cancelLabel={t('cancel')} onCancel={() => setConfirming(false)} onConfirm={() => void reject()} />
    </Screen>
  );
}

const st = StyleSheet.create({
  intro: { fontSize: fontSize.body + 1, lineHeight: 23, color: palette.ink },
  choice: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 },
  choiceText: { flex: 1, fontSize: fontSize.body + 1, color: palette.ink },
  area: { height: 120, textAlignVertical: 'top', paddingTop: 12 },
});
