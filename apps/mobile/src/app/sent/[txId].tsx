import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { fontSize, palette, radius, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { useMyRequestsQuery } from '@/state/queries';
import { trackingKey, trackingKind } from '@/features/tx/tracking';
import { cancelOptions, featured, firstName, stepsOf, trackingOfRequest } from '@/features/requests/model';
import { CancelSheet } from '@/features/requests/CancelSheet';
import type { TrackStep } from '@/features/requests/model';
import { Timeline } from '@/features/request/Timeline';
import { QueryGate } from '@/ui/states';
import { Banner, Button, Divider, H2, Icon, Row, Screen, StatusLabel, TopBar } from '@/ui';
import { Text } from '@/ui/text';

/**
 * F6-01 et P4 (lot D, T4) — Suivi d’une demande envoyée : montant, libellé du Dr (et « En retard »), payeur (nom affiché,
 * jamais son numéro), établissement payé, pièces, question du payeur mise en avant, étapes, historique. Les actions
 * dépendent de la place de l’utilisateur dans l’opération : cette fiche n’existe que pour l’initiateur (S-01, S-03, S-07).
 */
export default function SentRequest() {
  const { txId } = useLocalSearchParams<{ txId: string }>();
  const { t, money, shortDate } = useI18n();
  const q = useMyRequestsQuery();
  const r = q.data?.find((x) => x.txId === txId);
  const [cancelling, setCancelling] = useState(false);
  if (!r) {
    return (
      <Screen>
        <TopBar title={t('loadingData')} />
        <QueryGate query={q} rows={4}>{q.data !== undefined ? <Banner tone="error" text={t('err_TX_NOT_FOUND')} /> : null}</QueryGate>
      </Screen>
    );
  }
  const now = new Date();
  const tr = featured(r, now);
  const tracking = trackingOfRequest(r, now);
  const title = r.tranches.length > 1 && tr ? `${r.purpose}, ${t('instalmentOf', { n: tr.seq, total: r.tranches.length }).toLowerCase()}` : r.purpose;
  const payer = r.payer?.name ?? t('payerInvited');
  const provider = r.provider.level ? `${r.provider.name} (${r.provider.level})` : r.provider.verified ? `${r.provider.name} · ${t('providerVerified')}` : r.provider.name;
  const pieces = [...new Set(r.documents.map((d) => t(`doc_${d.kind}` as Key) ?? d.name))].join(', ');
  const steps = stepsOf(r, now);
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()} footer={
      <>
        {r.question ? <Button label={t('replyTo', { name: firstName(r.payer?.name) || t('actor_PAYER') })} onPress={() => router.push(`/sent/reply/${r.txId}`)} /> : null}
        {cancelOptions(r).request ? <Button tone="text" label={t('cancelRequest')} onPress={() => setCancelling(true)} /> : null}
      </>
    }>
      <TopBar title={title} />
      <View style={st.head}>
        <Text style={st.amount} accessibilityRole="header">{money({ amountMinor: tr?.amountMinor ?? r.totalAmountMinor, currency: r.currency })}</Text>
        <View style={{ gap: 6, alignItems: 'flex-end' }}>
          {tracking ? <StatusLabel kind={trackingKind({ ...tracking, overdue: false })} label={t(trackingKey(tracking) as Key)} /> : null}
          {tracking?.overdue ? <StatusLabel kind="error" label={t('overdue')} /> : null}
        </View>
      </View>
      <Divider />
      <View>
        <Row label={t('payerWord')} value={payer} />
        <Row label={t('reqPaidTo')} value={provider} />
        {r.beneficiaryReference ? <Row label={t('beneficiaryReference')} value={r.beneficiaryReference} />
          : r.beneficiaryName ? <Row label={t('beneficiary')} value={r.beneficiaryName} /> : null}
        {pieces ? <Row label={t('piecesLabel')} value={pieces} /> : null}
      </View>
      {r.rejectionReason ? <Banner tone="error" text={t('bureauRejected', { reason: r.rejectionReason })} /> : null}
      {r.refusal ? (
        <Banner tone="error" text={[t('payerRefused', { reason: r.refusal.reasonCode ? t(`rejectReason_${r.refusal.reasonCode}` as Key) : '' }), r.refusal.note ?? ''].filter(Boolean).join(' ')} />
      ) : null}
      {r.question ? (
        <View style={st.question}>
          <Icon name="message" size={18} color={palette.navy} />
          <Text style={st.questionText}>{t('payerAsks', { name: firstName(r.payer?.name) || t('actorCap_PAYER'), question: r.question.body })}</Text>
        </View>
      ) : null}
      <View style={st.steps} accessibilityRole="list">
        {steps.map((s, i) => <Step key={s.key} s={s} last={i === steps.length - 1} date={s.at ? shortDate(s.at) : ''} />)}
      </View>
      {r.tranches.length > 1 ? <Button tone="secondary" label={t('seePlan', { n: r.tranches.length })} onPress={() => router.push(`/sent/plan/${r.txId}`)} /> : null}
      <H2>{t('historyTitle')}</H2>
      <Timeline entries={r.timeline} many={r.tranches.length > 1} />
      <CancelSheet visible={cancelling} txId={r.txId} payerName={firstName(r.payer?.name) || t('actorCap_PAYER')} mode="request" onClose={() => setCancelling(false)} />
    </Screen>
  );
}

function Step({ s, last, date }: { s: TrackStep; last: boolean; date: string }) {
  const { t } = useI18n();
  const color = s.state === 'done' ? palette.navy : s.state === 'current' ? palette.navy : s.state === 'stopped' ? semantic.error : palette.disabled;
  return (
    <View style={st.step}>
      <View style={st.rail}>
        <View style={[st.dot, { borderColor: color }, s.state === 'done' || s.state === 'stopped' ? { backgroundColor: color } : null, s.state === 'current' ? { backgroundColor: palette.yellow, borderColor: palette.yellow } : null]} />
        {last ? null : <View style={[st.line, s.state === 'done' ? { backgroundColor: palette.navy } : null]} />}
      </View>
      <View style={{ flex: 1, paddingBottom: spacing.lg }}>
        <Text style={[st.stepLabel, s.state === 'todo' ? st.todo : null]}>{t(`track_${s.key}` as Key)}</Text>
        {date ? <Text style={st.date}>{date}</Text> : null}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  amount: { flexShrink: 1, fontSize: 34, fontWeight: '800', color: palette.ink, letterSpacing: -0.5 },
  question: { flexDirection: 'row', gap: spacing.sm, backgroundColor: palette.pendingTint, borderRadius: radius.lg, padding: spacing.lg },
  questionText: { flex: 1, fontSize: fontSize.body + 1, lineHeight: 23, color: palette.navy },
  steps: { marginTop: spacing.sm },
  step: { flexDirection: 'row', gap: spacing.md },
  rail: { alignItems: 'center', width: 22 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2.5, backgroundColor: palette.card, marginTop: 3 },
  line: { flex: 1, width: 2, backgroundColor: palette.line, marginTop: 2 },
  stepLabel: { fontSize: fontSize.body + 1, fontWeight: '700', color: palette.ink },
  todo: { fontWeight: '400', color: palette.muted },
  date: { fontSize: fontSize.small, color: palette.muted },
});
