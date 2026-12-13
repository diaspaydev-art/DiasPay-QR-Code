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
import { Banner, Button, Callout, Chip, Group, H2, Hero, KeyValueCard, Screen, Steps, TopBar } from '@/ui';
import { Text, tabularNums } from '@/ui/text';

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
  const rows: Array<[string, string]> = [[t('payerWord'), payer], [t('reqPaidTo'), provider]];
  if (r.beneficiaryReference) rows.push([t('beneficiaryReference'), r.beneficiaryReference]);
  else if (r.beneficiaryName) rows.push([t('beneficiary'), r.beneficiaryName]);
  if (pieces) rows.push([t('piecesLabel'), pieces]);
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()} footerStyle="bar" footer={
      <>
        {r.question ? <Button icon="chat" label={t('replyTo', { name: firstName(r.payer?.name) || t('actor_PAYER') })} onPress={() => router.push(`/sent/reply/${r.txId}`)} /> : null}
        {cancelOptions(r).request ? <Button tone="text" small label={t('cancelRequest')} onPress={() => setCancelling(true)} /> : null}
      </>
    }>
      <TopBar title={title} />
      <Hero>
        <Text style={[st.amount, tabularNums]} accessibilityRole="header">{money({ amountMinor: tr?.amountMinor ?? r.totalAmountMinor, currency: r.currency })}</Text>
        <View style={st.chips}>
          {tracking ? <Chip kind={trackingKind({ ...tracking, overdue: false })} label={t(trackingKey(tracking) as Key)} /> : null}
          {tracking?.overdue ? <Chip kind="error" icon="warn" label={t('overdue')} /> : null}
        </View>
      </Hero>
      <KeyValueCard rows={rows} />
      {r.rejectionReason ? <Banner tone="error" text={t('bureauRejected', { reason: r.rejectionReason })} /> : null}
      {r.refusal ? (
        <Banner tone="error" text={[t('payerRefused', { reason: r.refusal.reasonCode ? t(`rejectReason_${r.refusal.reasonCode}` as Key) : '' }), r.refusal.note ?? ''].filter(Boolean).join(' ')} />
      ) : null}
      {r.question ? <Callout tone="pending" icon="chat" text={t('payerAsks', { name: firstName(r.payer?.name) || t('actorCap_PAYER'), question: r.question.body })} /> : null}
      <Group style={st.card}>
        <Steps items={steps.map((s) => ({ title: t(`track_${s.key}` as Key), sub: s.at ? shortDate(s.at) : undefined,
          state: s.state === 'current' ? 'now' as const : s.state }))} />
      </Group>
      {r.tranches.length > 1 ? <Button tone="secondary" label={t('seePlan', { n: r.tranches.length })} onPress={() => router.push(`/sent/plan/${r.txId}`)} /> : null}
      <H2>{t('historyTitle')}</H2>
      <Timeline entries={r.timeline} many={r.tranches.length > 1} />
      <CancelSheet visible={cancelling} txId={r.txId} payerName={firstName(r.payer?.name) || t('actorCap_PAYER')} mode="request" onClose={() => setCancelling(false)} />
    </Screen>
  );
}

const st = StyleSheet.create({
  amount: { fontSize: 30, lineHeight: 36, fontWeight: '700', color: palette.card },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  card: { padding: spacing.lg },
});
