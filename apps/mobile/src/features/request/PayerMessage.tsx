import { useState } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Tranche } from '@diaspay/api-client';
import { fontSize, palette, radius, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { api } from '@/state/api';
import { useMessagesQuery } from '@/state/queries';
import { Banner, Button, Field } from '@/ui';
import { Text } from '@/ui/text';

/**
 * Lot C (T4) : côté initiateur, le dernier mot du payeur sur une demande (P-09) : sa question (avec la réponse à donner) ou le
 * motif de son refus. Rien pour le payeur lui-même ni pour une demande sans message.
 */
export function PayerMessage({ tr }: { tr: Tranche }): ReactNode {
  const { t, errorText } = useI18n();
  const show = tr.status === 'INFO_REQUESTED' || tr.status === 'REJECTED';
  const q = useMessagesQuery(show ? tr.id : undefined);
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const last = [...(q.data ?? [])].reverse().find((m) => !m.mine && (m.kind === 'INFO_REQUEST' || m.kind === 'NOTE'));
  if (!show || !last) return null;

  async function send() {
    if (answer.trim().length < 3 || busy) return;
    setBusy(true); setError(null);
    try { await api.answerInfo(tr.id, answer.trim()); setAnswer(''); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  const rejected = last.kind === 'NOTE';
  return (
    <View style={[st.box, rejected ? st.boxError : null]}>
      <Text style={st.label}>{t(rejected ? 'payerRejectedLabel' : 'payerQuestionLabel')}</Text>
      {rejected && last.reasonCode ? <Text style={st.reason}>{t(`rejectReason_${last.reasonCode}` as Key)}</Text> : null}
      {!rejected || last.body !== last.reasonCode ? <Text style={st.body}>{last.body}</Text> : null}
      {!rejected ? (
        <>
          <Field label={t('answerLabel')} value={answer} onChangeText={setAnswer} multiline maxLength={2000} style={st.area} />
          <Button small label={t('answerSend')} onPress={() => void send()} disabled={answer.trim().length < 3 || busy} />
        </>
      ) : null}
      {error ? <Banner tone="error" text={error} /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  box: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: palette.pendingTint, marginBottom: spacing.sm },
  boxError: { backgroundColor: semantic.errorTint },
  label: { fontSize: fontSize.small, fontWeight: '700', color: palette.ink },
  reason: { fontSize: fontSize.body, fontWeight: '600', color: palette.ink },
  body: { fontSize: fontSize.body, color: palette.ink, lineHeight: 21 },
  area: { height: 96, textAlignVertical: 'top', paddingTop: 10 },
});
