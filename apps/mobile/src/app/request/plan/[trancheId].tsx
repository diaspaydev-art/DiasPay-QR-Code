import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { api } from '@/state/api';
import { useRequestViewQuery } from '@/state/queries';
import { decisionsOf } from '@/features/request/model';
import { QueryGate } from '@/ui/states';
import { Banner, Button, Callout, Group, Screen, Steps, Title, TopBar } from '@/ui';
import { showToast } from '@/ui/Toast';
import { Text } from '@/ui/text';

/**
 * F5-06 — Échéancier proposé : accepter le principe (une fois). Rappel : aucun paiement n’est autorisé à l’avance, chaque
 * échéance attendra un nouvel accord (P-10).
 */
export default function PlanPrinciple() {
  const { trancheId } = useLocalSearchParams<{ trancheId: string }>();
  const { t, money, shortDate, date, errorText } = useI18n();
  const q = useRequestViewQuery(trancheId);
  const v = q.data;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!v) return <Screen><TopBar title={t('planProposedTitle')} /><QueryGate query={q} rows={3}>{null}</QueryGate></Screen>;
  const canAccept = decisionsOf(v).acceptPlan;

  async function accept() {
    if (!v || busy) return;
    setBusy(true); setError(null);
    try {
      await api.acceptPlan(v.txId);
      showToast(t('planAccepted'));
      router.back();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen footer={canAccept ? (
      <>
        <Button label={t('planAcceptAction')} onPress={() => void accept()} disabled={busy} />
        <Button tone="text" small label={t('later')} onPress={() => router.back()} />
      </>
    ) : undefined}>
      <TopBar title={t('planProposedTitle')} />
      <Title size={24}>{canAccept ? t('planQuestion') : t('planHeading')}</Title>
      <Group style={st.card}>
        <Steps items={v.plan.tranches.map((r) => {
          const current = r.id === v.trancheId;
          const when = current ? t('planNow') : r.dueDate ? shortDate(r.dueDate) : r.scheduledFor ? shortDate(r.scheduledFor) : '';
          const paid = r.status === 'PAID' || r.status === 'REFUNDED';
          return { title: t('planItem', { n: r.seq, amount: money({ amountMinor: r.amountMinor, currency: v.currency }) }), sub: when || undefined,
            state: paid ? 'done' as const : current ? 'now' as const : 'todo' as const };
        })} />
      </Group>
      <Callout text={t('planNoAdvance')} />
      {v.plan.acceptedAt ? <Banner tone="active" text={t('planAcceptedOn', { date: date(v.plan.acceptedAt) })} /> : null}
      {error ? <Banner tone="error" text={error} /> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  card: { padding: spacing.lg },
});
