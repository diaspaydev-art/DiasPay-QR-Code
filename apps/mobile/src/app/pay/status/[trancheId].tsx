import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { fontSize, palette, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { useRequestViewQuery } from '@/state/queries';
import { payPhase } from '@/features/request/payment';
import { receiptAvailableForView } from '@/features/request/model';
import { QueryGate } from '@/ui/states';
import { Banner, Button, Icon, Logo, Screen, TopBar } from '@/ui';
import { Text } from '@/ui/text';

/**
 * F5-09 — Paiement en cours, mis à jour par le temps réel : la demande ne passe à « payée » que sur l’événement signé du
 * partenaire (P-07). Puis « Échéance payée » avec le logo (moment fort du système de design) et l’accès au reçu (P-11).
 * Échec du partenaire : aucun débit, la demande redevient « soumise », « Réessayer » avec un nouveau devis (P-08).
 */
export default function PaymentStatus() {
  const { trancheId } = useLocalSearchParams<{ trancheId: string }>();
  const { t, money, dateTime } = useI18n();
  const q = useRequestViewQuery(trancheId);
  const v = q.data;
  if (!v) return <Screen><TopBar title={t('paymentTitle')} /><QueryGate query={q} rows={3}>{null}</QueryGate></Screen>;
  const phase = payPhase(v);
  const amount = money({ amountMinor: v.amountMinor, currency: v.currency });

  if (phase === 'PAID') {
    const paidAt = v.plan.tranches.find((r) => r.id === v.trancheId)?.paidAt;
    return (
      <Screen footer={receiptAvailableForView(v)
        ? <Button label={t('viewReceipt')} onPress={() => router.replace(`/receipt/${v.trancheId}`)} />
        : <Button tone="secondary" label={t('reqSeeOperation')} onPress={() => router.replace(`/tx/${v.txId}`)} />}>
        <TopBar title={t('paymentTitle')} onBack={() => router.replace(`/request/${v.trancheId}`)} />
        <View style={st.hero} accessibilityLiveRegion="polite">
          <Logo size={88} accessibilityLabel={t('appName')} />
          <View style={st.check}><Icon name="check" size={36} color={palette.card} /></View>
          <Text style={st.heroTitle} accessibilityRole="header">{t(v.trancheCount > 1 ? 'instalmentPaid' : 'requestPaid')}</Text>
          <Text style={st.heroAmount}>{amount}</Text>
          {paidAt ? <Text style={st.muted}>{t('paidOn', { date: dateTime(paidAt) })}</Text> : null}
          <Text style={st.muted}>{t('paidTo', { name: v.provider.name })}</Text>
        </View>
      </Screen>
    );
  }

  if (phase === 'FAILED') {
    return (
      <Screen footer={<Button label={t('retryPayment')} onPress={() => router.replace(`/pay/${v.trancheId}`)} />}>
        <TopBar title={t('paymentTitle')} onBack={() => router.replace(`/request/${v.trancheId}`)} />
        <View style={st.failIcon}><Icon name="alert" size={40} color={semantic.errorIcon} /></View>
        <Text style={st.title} accessibilityRole="header">{t('paymentFailedTitle')}</Text>
        <Banner tone="error" text={t('paymentFailedText')} />
      </Screen>
    );
  }

  const accepted = [...v.timeline].reverse().find((e) => e.trancheId === v.trancheId && e.event === 'REQUEST_ACCEPTED');
  return (
    <Screen footer={<Button tone="text" label={t('backToRequest')} onPress={() => router.replace(`/request/${v.trancheId}`)} />}>
      <TopBar title={t('paymentTitle')} onBack={() => router.replace(`/request/${v.trancheId}`)} />
      <Text style={st.title} accessibilityRole="header" accessibilityLiveRegion="polite">
        {phase === 'IN_PROGRESS' ? t('paymentPendingTitle') : t('paymentNotStarted')}
      </Text>
      {phase === 'IN_PROGRESS' ? <Text style={st.text}>{t('paymentPendingText')}</Text> : null}
      <View style={st.steps}>
        <Step done label={t('stepAcceptedByYou')} sub={accepted ? dateTime(accepted.at) : ''} />
        <Step current={phase === 'IN_PROGRESS'} label={t('stepPartner')} sub={phase === 'IN_PROGRESS' ? t('stepPartnerSub') : ''} />
        <Step last label={t('stepPaid')} />
      </View>
    </Screen>
  );
}

function Step({ label, sub, done, current, last }: { label: string; sub?: string; done?: boolean; current?: boolean; last?: boolean }) {
  return (
    <View style={st.step}>
      <View style={st.rail}>
        <View style={[st.dot, done ? st.dotDone : current ? st.dotCurrent : null]} />
        {last ? null : <View style={[st.line, done ? st.lineDone : null]} />}
      </View>
      <View style={{ flex: 1, paddingBottom: spacing.lg }}>
        <Text style={[st.stepLabel, done || current ? null : st.stepFuture]}>{label}</Text>
        {sub ? <Text style={st.muted}>{sub}</Text> : null}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  hero: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.xl },
  check: { width: 64, height: 64, borderRadius: 32, backgroundColor: palette.navy, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontSize: fontSize.headline + 2, fontWeight: '800', color: palette.ink },
  heroAmount: { fontSize: 34, fontWeight: '800', color: palette.ink },
  failIcon: { paddingTop: spacing.lg },
  title: { fontSize: 26, fontWeight: '800', color: palette.ink, lineHeight: 32 },
  text: { fontSize: fontSize.body + 1, color: palette.ink, lineHeight: 23 },
  steps: { marginTop: spacing.md },
  step: { flexDirection: 'row', gap: spacing.md },
  rail: { alignItems: 'center', width: 22 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2.5, borderColor: palette.disabled, backgroundColor: palette.card, marginTop: 3 },
  dotDone: { backgroundColor: palette.navy, borderColor: palette.navy },
  dotCurrent: { borderColor: palette.navy, borderWidth: 4 },
  line: { flex: 1, width: 2, backgroundColor: palette.line, marginTop: 2 },
  lineDone: { backgroundColor: palette.navy },
  stepLabel: { fontSize: fontSize.body + 1, fontWeight: '700', color: palette.ink },
  stepFuture: { fontWeight: '400', color: palette.muted },
  muted: { fontSize: fontSize.small, color: palette.muted },
});
