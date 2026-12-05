import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { planSummary, trackingLabel } from '@diaspay/domain';
import type { RequesterRequest, RequesterTranche } from '@diaspay/api-client';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { useMyRequestsQuery } from '@/state/queries';
import { trackingKey, trackingKind } from '@/features/tx/tracking';
import { cancelOptions, firstName } from '@/features/requests/model';
import { CancelSheet } from '@/features/requests/CancelSheet';
import { verticalIcon } from '@/features/requests/RequestRow';
import { QueryGate } from '@/ui/states';
import { Button, Icon, Screen, StatusLabel, TopBar } from '@/ui';
import { Text } from '@/ui/text';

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
      <View style={st.tiles}>
        <Tile label={t('planTotal')} value={m(s.totalMinor)} />
        <Tile label={t('planPaid')} value={m(s.paidMinor)} tone="paid" />
        <Tile label={t('planRemaining')} value={m(s.remainingMinor)} />
      </View>
      {s.refundedMinor > 0 ? <Text style={st.muted}>{t('planRefunded', { amount: m(s.refundedMinor) })}</Text> : null}
      <View style={st.bar} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(s.progress * 100) }}>
        <View style={[st.barFill, { width: `${Math.round(s.progress * 100)}%` }]} />
      </View>
      <View>{r.tranches.map((tr) => <Instalment key={tr.id} r={r} tr={tr} />)}</View>
      <Text style={st.muted}>{t('planOverdueNote')}</Text>
      <CancelSheet visible={cancelling} txId={r.txId} payerName={firstName(r.payer?.name) || t('actorCap_PAYER')} mode="remaining" onClose={() => setCancelling(false)} />
    </Screen>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: 'paid' }) {
  return (
    <View style={[st.tile, tone === 'paid' ? st.tilePaid : null]}>
      <Text style={st.tileLabel}>{label}</Text>
      <Text style={st.tileValue} adjustsFontSizeToFit numberOfLines={1}>{value}</Text>
    </View>
  );
}

function Instalment({ r, tr }: { r: RequesterRequest; tr: RequesterTranche }) {
  const { t, money, shortDate } = useI18n();
  const tracking = trackingLabel({
    status: tr.status, txStatus: r.status, amountMinor: tr.amountMinor, refundedMinor: tr.refundedMinor, dueDate: tr.dueDate,
    firstViewedAt: tr.firstViewedAt, payerDocumentsViewedAt: r.payerDocumentsViewedAt, disputeOpen: tr.disputeOpen,
  }, new Date());
  const sub = tr.paidAt ? t('paidOnShort', { date: shortDate(tr.paidAt) })
    : tracking.label === 'SCHEDULED' && tr.scheduledFor ? t('scheduledFor', { date: shortDate(tr.scheduledFor) })
    : tr.dueDate ? shortDate(tr.dueDate) : '';
  return (
    <View style={st.row}>
      <View style={st.icon}><Icon name={verticalIcon(r.vertical)} size={22} color={palette.navy} /></View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={st.rowTitle}>{t('instalmentShort', { n: tr.seq })}</Text>
        {sub ? <Text style={st.muted}>{sub}</Text> : null}
        <View style={{ flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' }}>
          <StatusLabel kind={trackingKind({ ...tracking, overdue: false })} label={t(trackingKey(tracking) as Key)} />
          {tracking.overdue ? <StatusLabel kind="error" label={t('overdue')} /> : null}
        </View>
      </View>
      <Text style={st.amount}>{money({ amountMinor: tr.amountMinor, currency: r.currency })}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: { flex: 1, borderRadius: radius.lg, backgroundColor: palette.neutralTint, padding: spacing.md, gap: 4 },
  tilePaid: { backgroundColor: palette.sky },
  tileLabel: { fontSize: fontSize.small, color: palette.muted },
  tileValue: { fontSize: fontSize.title, fontWeight: '800', color: palette.ink },
  bar: { height: 10, borderRadius: 5, backgroundColor: palette.line, overflow: 'hidden' },
  barFill: { height: 10, borderRadius: 5, backgroundColor: palette.navy },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: palette.line },
  icon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: palette.neutralTint, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: fontSize.body + 1, fontWeight: '700', color: palette.ink },
  amount: { fontSize: fontSize.body + 1, fontWeight: '700', color: palette.ink },
  muted: { fontSize: fontSize.small, color: palette.muted, lineHeight: 19 },
});
