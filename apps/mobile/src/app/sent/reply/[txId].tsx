import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { InfoDocument } from '@diaspay/api-client';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { api } from '@/state/api';
import { useMyRequestsQuery } from '@/state/queries';
import { pickFile } from '@/features/need/pickFile';
import { firstName } from '@/features/requests/model';
import { Banner, Button, Field, Icon, Screen, StatusLabel, TopBar } from '@/ui';
import { showToast } from '@/ui/Toast';
import { Text } from '@/ui/text';

/** Pièces au plus par réponse (règle du serveur, add_info_document). */
const MAX_PIECES = 3;

/**
 * F6-02 (lot D, T4) — Répondre à une question du payeur : texte obligatoire (bouton inactif sinon), pièces nouvelles
 * facultatives (3 au plus, empreinte calculée avant l’envoi ; les pièces déjà déposées ne changent pas). La demande redevient
 * « Soumise » (S-03).
 */
export default function Reply() {
  const { txId } = useLocalSearchParams<{ txId: string }>();
  const { t, errorText } = useI18n();
  const r = useMyRequestsQuery().data?.find((x) => x.txId === txId);
  const [text, setText] = useState('');
  const [pieces, setPieces] = useState<InfoDocument[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const question = r?.question;
  const ready = text.trim().length >= 3 && !!question;

  async function addPiece() {
    if (!question || busy || pieces.length >= MAX_PIECES) return;
    setError(null);
    const res = await pickFile('document');
    if (res.kind === 'denied') { setError(t('permissionDenied_library')); return; }
    if (res.kind !== 'file') return;
    setBusy(true);
    try {
      const doc = await api.addInfoDocument(question.trancheId, res.file);
      setPieces((p) => [...p, doc]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!ready || busy || !question) return;
    setBusy(true); setError(null);
    try {
      await api.answerInfo(question.trancheId, text.trim());
      showToast(t('answerSent'));
      router.back();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen footer={<Button label={t('answerSendFull')} onPress={() => void send()} disabled={!ready || busy} />}>
      <TopBar title={t('replyTitle')} />
      {question ? (
        <View style={st.question}>
          <Icon name="message" size={18} color={palette.yellowDark} />
          <Text style={st.questionText}>{t('payerAsks', { name: firstName(r?.payer?.name) || t('actorCap_PAYER'), question: question.body })}</Text>
        </View>
      ) : <Banner text={t('noQuestion')} />}
      <Field label={t('answerLabel')} value={text} onChangeText={setText} multiline maxLength={2000} style={st.area} autoFocus />
      {pieces.map((p) => (
        <View key={p.id} style={st.piece}>
          <Icon name="doc" size={22} color={palette.green} />
          <Text style={st.pieceName} numberOfLines={1}>{p.name}</Text>
          <StatusLabel kind="active" label={t('pieceAdded')} />
        </View>
      ))}
      {pieces.some((p) => p.reuseCount > 0) ? <Banner text={t('pieceReusedWarning')} /> : null}
      {question && pieces.length < MAX_PIECES ? (
        <Button tone="secondary" label={busy ? t('loading') : t('addPieceOptional')} onPress={() => void addPiece()} disabled={busy} />
      ) : null}
      <Text style={st.note}>{t('replyNote')}</Text>
      {error ? <Banner tone="error" text={error} /> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  question: { flexDirection: 'row', gap: spacing.sm, backgroundColor: '#FFF6DD', borderRadius: radius.lg, padding: spacing.lg },
  questionText: { flex: 1, fontSize: fontSize.body + 1, lineHeight: 23, color: palette.yellowDark },
  area: { height: 130, textAlignVertical: 'top', paddingTop: 12 },
  piece: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.line, backgroundColor: '#FFFFFF' },
  pieceName: { flex: 1, fontSize: fontSize.body + 1, color: palette.ink },
  note: { fontSize: fontSize.small, color: palette.muted, lineHeight: 19 },
});
