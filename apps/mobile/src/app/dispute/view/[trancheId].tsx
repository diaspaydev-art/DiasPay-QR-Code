import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { DisputeView } from '@diaspay/api-client';
import type { DisputeOutcome } from '@diaspay/domain';
import { fontSize, palette, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n, verticalLabel } from '@/i18n';
import type { Key } from '@/i18n';
import { api } from '@/state/api';
import { useDisputeQuery, useTransactions, useDemo } from '@/state/queries';
import { demoOutcomes, disputeStatus, disputeSteps, isResolved, reasonKey, resolutionAmount, suspendsTranche } from '@/features/dispute/state';
import { receiptAvailable } from '@/features/receipt/receipt';
import { Banner, Button, Callout, Chip, Field, Group, Hero, IconTile, KeyValueCard, Screen, Steps, TopBar } from '@/ui';
import { SectionTitle } from '@/features/profile/rows';
import { Dialog } from '@/ui/Dialog';
import { HEADING_FAMILY, Text } from '@/ui/text';

/** H10 — Suivi d’un litige : en cours d’examen ou résolu (sans suite, remboursement, fonds remis ou rendus). */
export default function DisputeTracking() {
  const { trancheId } = useLocalSearchParams<{ trancheId: string }>();
  const { t, locale, money, dateTime, date, errorText } = useI18n();
  const demo = useDemo();
  const txs = useTransactions();
  const dq = useDisputeQuery(trancheId);
  // undefined : chargement ; null : aucun litige ou tranche inaccessible.
  const dispute: DisputeView | null | undefined = dq.isError ? null : dq.data;
  const [deciding, setDeciding] = useState<DisputeOutcome | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);


  const tx = txs.find((x) => x.tranches.some((r) => r.id === trancheId));
  const tr = tx?.tranches.find((r) => r.id === trancheId);
  if (!tx || !tr || dispute === null) return <Screen><TopBar title={t('notFound')} /></Screen>;
  if (dispute === undefined) return <Screen><TopBar title={t('disputeTitle')} /></Screen>;

  const subtitle = `${verticalLabel(tx.vertical, locale)} · ${t('trancheN', { n: tr.seq })}`;
  const status = disputeStatus(dispute);
  const resolved = isResolved(dispute);
  const amount = money({ amountMinor: tr.amountMinor, currency: tx.amount.currency });
  const decided = resolutionAmount(dispute, tr.amountMinor);
  const choices = demoOutcomes(tr);
  const label = (o: DisputeOutcome) => (o === 'FUNDS_RELEASED' ? t('simRelease') : o === 'NO_ACTION' ? t('simNoAction') : t('simRefund'));
  // Lot A (T7) : sur le serveur, le nom du payeur n’est pas lu (profil d’une autre partie) : le rôle seul, jamais « Payeur (payeur) ».
  const opener = dispute.openedBy === 'PAYER'
    ? (tx.payerName ? t('openedByPayer', { name: tx.payerName }) : t('payerWord'))
    : (tx.providerName ? t('openedByProvider', { name: tx.providerName }) : t('providerWord'));
  const rk = reasonKey(dispute.reason);
  const dayTime = (iso: string) => dateTime(iso);
  const fullDate = (iso: string) => `${date(iso)}, ${new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))}`;

  const footer = resolved
    ? (receiptAvailable(tx, tr) ? <Button tone="secondary" label={t('viewReceipt')} onPress={() => router.push(`/receipt/${tr.id}`)} /> : undefined)
    : <Button tone="secondary" disabled label={`${t('addPiece')} · ${t('soon')}`} />;

  const steps = disputeSteps(dispute);
  const stepSub = (st: (typeof steps)[number]) => (st.done && st.at ? (st.dayOnly ? date(st.at).replace(/\s\d{4}$/, '') : dayTime(st.at))
    : st.pending === 'inProgress' ? t('stepInProgress') : t('stepUpcoming'));
  const rows: Array<[string, string]> = [[t('openedOn'), fullDate(dispute.openedAt)]];
  if (resolved) {
    if (dispute.resolvedAt) rows.push([t('resolvedOn'), fullDate(dispute.resolvedAt)]);
    if (decided) rows.push([t(decided.key), money({ amountMinor: decided.amountMinor, currency: tx.amount.currency })]);
  } else {
    rows.push([t('openedBy'), opener], [t('providerLabel'), tx.providerName]);
  }

  return (
    <Screen footer={footer}>
      <TopBar title={t('disputeTitle')} right={<Chip kind={status.kind} icon={resolved ? 'check' : undefined} label={t(status.key as Key)} />} />
      {resolved ? (
        dispute.resolutionNote ? (
          <Group style={st.card}>
            <View style={st.decisionHead}>
              <IconTile name="shieldok" size={44} color={palette.green} bg={palette.successTint} />
              <Text style={st.decisionTitle} accessibilityRole="header">{t('adminDecision')}</Text>
            </View>
            <Text style={st.note}>{dispute.resolutionNote}</Text>
          </Group>
        ) : null
      ) : (
        <Hero>
          <Text style={st.onNavy}>{t('reason')}</Text>
          <Text style={st.reason} accessibilityRole="header">{rk ? t(rk as Key) : dispute.reason}</Text>
          <Text style={st.onNavyLight}>{`${subtitle} · ${amount}`}</Text>
        </Hero>
      )}
      <KeyValueCard rows={rows} />
      <SectionTitle>{t('timelineTitle')}</SectionTitle>
      <Group style={st.card}>
        <Steps items={steps.map((x, i) => ({ title: t(`step_${x.key}`), sub: stepSub(x),
          state: x.done ? (resolved && i === steps.length - 1 ? 'ok' as const : 'done' as const) : x.pending === 'inProgress' ? 'now' as const : 'todo' as const }))} />
      </Group>
      {/* Avant paiement : tranche suspendue ; après paiement : le paiement reste exécuté (K7). */}
      {!resolved ? <Callout text={suspendsTranche(dispute) ? t('disputeSuspended') : t('disputePaidNote')} /> : null}
      {demo && !resolved ? (
        <View style={{ gap: spacing.sm }}>
          {choices.release ? <Button tone="secondary" label={t('simRelease')} onPress={() => { setNote(''); setDeciding(choices.release ?? null); }} /> : null}
          {choices.refund ? <Button tone="danger" label={t('simRefund')} onPress={() => { setNote(''); setDeciding(choices.refund ?? null); }} /> : null}
          <Button tone="secondary" label={t('simNoAction')} onPress={() => { setNote(''); setDeciding(choices.noAction); }} />
        </View>
      ) : null}
      {error ? <Banner tone="error" text={error} /> : null}
      <Dialog visible={deciding !== null} title={deciding ? label(deciding) : ''} confirmLabel={t('decide')} cancelLabel={t('cancel')}
        danger={deciding === choices.refund} confirmDisabled={note.trim().length < 3} onCancel={() => setDeciding(null)}
        onConfirm={() => {
          const outcome = deciding; setDeciding(null);
          if (outcome) void api.simulateDisputeResolution(tr.id, { outcome, note }).catch((e) => setError(errorText(e)));
        }}>
        <Field label={t('decisionNote')} value={note} onChangeText={setNote} placeholder={t('decisionNotePlaceholder')} autoFocus />
      </Dialog>
    </Screen>
  );
}

const st = StyleSheet.create({
  card: { padding: spacing.lg, gap: spacing.md },
  decisionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  decisionTitle: { fontFamily: HEADING_FAMILY, fontSize: 17, fontWeight: '700', color: palette.navy },
  note: { fontSize: fontSize.body, lineHeight: 22, color: palette.ink },
  onNavy: { fontSize: 14, color: semantic.onPrimaryMuted },
  reason: { fontFamily: HEADING_FAMILY, fontSize: 22, lineHeight: 28, fontWeight: '700', color: palette.card },
  onNavyLight: { fontSize: 14, color: palette.reviewTint },
});
