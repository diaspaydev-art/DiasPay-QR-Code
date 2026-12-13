import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useEndScreen } from '@/features/nav/endScreen';
import { palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { useRequestViewQuery } from '@/state/queries';
import { payPhase } from '@/features/request/payment';
import { receiptAvailableForView } from '@/features/request/model';
import { QueryGate } from '@/ui/states';
import { Banner, Button, Chip, EndMark, Group, Lead, Screen, Steps, Title, TopBar } from '@/ui';
import { HEADING_FAMILY, Text, tabularNums } from '@/ui/text';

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
  // correctifs-rc3 : échéance payée = écran de fin ; « Retour » et retour système mènent à l’onglet d’origine.
  const leave = useEndScreen({}, !!v && payPhase(v) === 'PAID');
  if (!v) return <Screen><TopBar title={t('paymentTitle')} /><QueryGate query={q} rows={3}>{null}</QueryGate></Screen>;
  const phase = payPhase(v);
  const amount = money({ amountMinor: v.amountMinor, currency: v.currency });

  if (phase === 'PAID') {
    const paidAt = v.plan.tranches.find((r) => r.id === v.trancheId)?.paidAt;
    return (
      <Screen footer={receiptAvailableForView(v)
        ? <Button label={t('viewReceipt')} onPress={() => router.replace({ pathname: '/receipt/[trancheId]', params: { trancheId: v.trancheId, end: '1' } })} />
        : <Button tone="secondary" label={t('reqSeeOperation')} onPress={() => router.replace(`/tx/${v.txId}`)} />}>
        <TopBar title={t('paymentTitle')} onBack={leave} />
        <View style={st.hero} accessibilityLiveRegion="polite">
          <EndMark kind="success" />
          <Title center size={24}>{t(v.trancheCount > 1 ? 'instalmentPaid' : 'requestPaid')}</Title>
          <Text style={[st.heroAmount, tabularNums]}>{amount}</Text>
          {paidAt ? <Chip center kind="active" icon="check" label={t('paidOn', { date: dateTime(paidAt) })} /> : null}
          <Lead center>{t('paidTo', { name: v.provider.name })}</Lead>
        </View>
      </Screen>
    );
  }

  if (phase === 'FAILED') {
    return (
      <Screen footer={<Button label={t('retryPayment')} onPress={() => router.replace(`/pay/${v.trancheId}`)} />}>
        <TopBar title={t('paymentTitle')} onBack={() => router.replace(`/request/${v.trancheId}`)} />
        <View style={st.hero}>
          <EndMark kind="error" icon="close" />
          <Title center size={24}>{t('paymentFailedTitle')}</Title>
        </View>
        <Banner tone="error" text={t('paymentFailedText')} />
      </Screen>
    );
  }

  const accepted = [...v.timeline].reverse().find((e) => e.trancheId === v.trancheId && e.event === 'REQUEST_ACCEPTED');
  const inProgress = phase === 'IN_PROGRESS';
  return (
    <Screen footer={(
      <>
        <Button tone="secondary" label={t('discoverHome')} onPress={() => router.replace('/home')} />
        <Button tone="text" small label={t('backToRequest')} onPress={() => router.replace(`/request/${v.trancheId}`)} />
      </>
    )}>
      <TopBar title={t('paymentTitle')} onBack={() => router.replace(`/request/${v.trancheId}`)} />
      <View style={st.hero}>
        <View style={st.wait}><ActivityIndicator size="large" color={palette.navy} accessibilityElementsHidden importantForAccessibility="no" /></View>
        <Text style={st.title} accessibilityRole="header" accessibilityLiveRegion="polite">
          {inProgress ? t('paymentPendingTitle') : t('paymentNotStarted')}
        </Text>
        {inProgress ? <Lead center>{t('paymentPendingText')}</Lead> : null}
      </View>
      <Group style={st.card}>
        <Steps items={[
          { title: t('stepAcceptedByYou'), sub: accepted ? dateTime(accepted.at) : undefined, state: 'done' },
          { title: t('stepPartner'), sub: inProgress ? t('stepPartnerSub') : undefined, state: inProgress ? 'now' : 'todo' },
          { title: t('stepPaid'), state: 'todo' },
        ]} />
      </Group>
    </Screen>
  );
}

const st = StyleSheet.create({
  hero: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.md },
  heroAmount: { fontSize: 32, lineHeight: 38, fontWeight: '700', color: palette.navy },
  wait: { width: 96, height: 96, borderRadius: 48, backgroundColor: palette.sky, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: HEADING_FAMILY, fontSize: 24, lineHeight: 30, fontWeight: '700', color: palette.navy, textAlign: 'center' },
  card: { padding: spacing.lg },
});
