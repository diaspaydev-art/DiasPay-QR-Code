import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { planSummary, trackingLabel } from '@diaspay/domain';
import type { RequesterRequest, RequesterTranche } from '@diaspay/api-client';
import { fontSize, palette, semantic } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { useMyRequestsQuery } from '@/state/queries';
import { trackingKey, trackingKind } from '@/features/tx/tracking';
import { cancelOptions, firstName } from '@/features/requests/model';
import { CancelSheet } from '@/features/requests/CancelSheet';
import { verticalIcon } from '@/features/requests/RequestRow';
import { QueryGate } from '@/ui/states';
import { Button, Chip, Group, Hero, ListItem, Screen, Small, TopBar } from '@/ui';
import { Text, tabularNums } from '@/ui/text';

/**
 * F6-03 (lot D, T6) — Échéancier consolidé : total, payé, restant (et remboursé s’il y a lieu), barre de progression, état
 * de chaque échéance (payée, programmée, en retard, contestée…). « Annuler les échéances restantes » est proposé ici
 * seulement (décision 2 du lot D). Critère S-05.
 */
export default function PlanView() {
  const { txId } = useLocalSearchParams<{ txId: string }>();
  const { t, money } = useI18n();
  const q = useMyRequestsQuery();
  const r = q.data?.find((x) => x.txId === txId);
  const [cancelling, setCancelling] = useState(false);
  if (!r) return <Screen><TopBar title={t('planProposedTitle')} /><QueryGate query={q} rows={4}>{null}</QueryGate></Screen>;
  const s = planSummary(r.totalAmountMinor, r.tranches);
  const m = (v: number) => money({ amountMinor: v, currency: r.currency });
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}
      footer={cancelOptions(r).remaining ? <Button tone="danger" label={t('cancelRemaining')} onPress={() => setCancelling(true)} /> : undefined}>
      <TopBar title={r.purpose} />
      <Hero>
        <Text style={st.heroLabel}>{t('planPaid')}</Text>
        <Text style={[st.heroValue, tabularNums]} accessibilityRole="header">
          {m(s.paidMinor)} <Text style={st.heroTotal}>/ {m(s.totalMinor)}</Text>
        </Text>
        <View style={st.bar} accessibilityRole="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.progress * 100)}>
          <View style={[st.barFill, { width: `${Math.round(s.progress * 100)}%` }]} />
        </View>
        {/* Total, payé et restant écrits tous les trois (le total n’est pas seulement « / montant »). */}
        <Text style={st.heroSub}>{t('planTotal')} : {m(s.totalMinor)} · {t('planRemaining')} : {m(s.remainingMinor)}</Text>
      </Hero>
      {s.refundedMinor > 0 ? <Small>{t('planRefunded', { amount: m(s.refundedMinor) })}</Small> : null}
      <Group>{r.tranches.map((tr, i) => <Instalment key={tr.id} r={r} tr={tr} last={i === r.tranches.length - 1} />)}</Group>
      <Small>{t('planOverdueNote')}</Small>
      <CancelSheet visible={cancelling} txId={r.txId} payerName={firstName(r.payer?.name) || t('actorCap_PAYER')} mode="remaining" onClose={() => setCancelling(false)} />
    </Screen>
  );
}

function Instalment({ r, tr, last }: { r: RequesterRequest; tr: RequesterTranche; last?: boolean }) {
  const { t, money, shortDate } = useI18n();
  const tracking = trackingLabel({
    status: tr.status, txStatus: r.status, amountMinor: tr.amountMinor, refundedMinor: tr.refundedMinor, dueDate: tr.dueDate,
    firstViewedAt: tr.firstViewedAt, payerDocumentsViewedAt: r.payerDocumentsViewedAt, disputeOpen: tr.disputeOpen,
  }, new Date());
  const sub = tr.paidAt ? t('paidOnShort', { date: shortDate(tr.paidAt) })
    : tracking.label === 'SCHEDULED' && tr.scheduledFor ? t('scheduledFor', { date: shortDate(tr.scheduledFor) })
    : tr.dueDate ? shortDate(tr.dueDate) : '';
  const paid = !!tr.paidAt;
  return (
    <ListItem icon={paid ? 'check' : 'cal'} iconColor={paid ? palette.green : palette.navy} iconBg={paid ? palette.successTint : palette.sky}
      title={t('instalmentShort', { n: tr.seq })} sub={sub || undefined} last={last}
      chip={(
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <Chip kind={trackingKind({ ...tracking, overdue: false })} icon={paid ? 'check' : undefined} label={t(trackingKey(tracking) as Key)} />
          {tracking.overdue ? <Chip kind="error" icon="warn" label={t('overdue')} /> : null}
        </View>
      )}
      right={<Text style={[st.amount, tabularNums]}>{money({ amountMinor: tr.amountMinor, currency: r.currency })}</Text>} />
  );
}

const st = StyleSheet.create({
  heroLabel: { fontSize: 14, color: semantic.onPrimaryMuted },
  heroValue: { fontSize: 30, lineHeight: 36, fontWeight: '700', color: palette.card },
  heroTotal: { fontSize: 18, fontWeight: '600', color: semantic.onPrimaryMuted },
  heroSub: { fontSize: fontSize.small, color: palette.reviewTint },
  // Barre de paiement (F6-03) : jaune sur fond translucide, dans la carte bleu nuit.
  bar: { height: 8, borderRadius: 4, backgroundColor: semantic.scrimButton, overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: palette.yellow },
  amount: { fontSize: fontSize.body, fontWeight: '700', color: palette.ink },
});
