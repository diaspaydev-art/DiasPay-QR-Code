import { useEffect, useRef } from 'react';
import type { ComponentRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { formatReference } from '@diaspay/domain';
import type { RequestView } from '@diaspay/api-client';
import { fontSize, palette, radius, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n, verticalLabel } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { api } from '@/state/api';
import { useRequestViewQuery } from '@/state/queries';
import { trackingKey, trackingKind } from '@/features/tx/tracking';
import { decisionsOf, initialsOf, receiptAvailableForView, shortReference, trackingOfView } from '@/features/request/model';
import { Timeline } from '@/features/request/Timeline';
import { WitnessSection } from '@/features/witness/WitnessSection';
import { WitnessNotice } from '@/features/witness/WitnessNotice';
import { useReducedMotion } from '@/ui/motion';

import { QueryGate } from '@/ui/states';
import { Avatar, Banner, Button, Divider, H2, Icon, Row, Screen, StatusLabel, TopBar } from '@/ui';
import { Text } from '@/ui/text';

/**
 * F5-02 et prototype P3 — Espace de vérification du payeur (DiasPay Link, dans l’application seulement) : qui demande (identité
 * vérifiée et niveau), combien, pour quoi, à qui, sur quelles pièces, l’échéancier et l’historique ; puis les quatre décisions.
 * Première ouverture : mark_received (« Reçue par le payeur »). Critères P-01, P-02, D-05, P-09, P-10.
 * Lot F : section « Témoin » (P6, F10-04) ; « Accepter et payer » attend la déclaration d’un témoin bloquant (W-06).
 * Finition (T3, point 77) : bandeau en haut dès qu’un témoin a déclaré ou décliné ; un appui fait défiler jusqu’à sa carte.
 */
export default function RequestSpace() {
  const { trancheId } = useLocalSearchParams<{ trancheId: string }>();
  const { t } = useI18n();
  const q = useRequestViewQuery(trancheId);
  const v = q.data;
  const marked = useRef(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const reducedMotion = useReducedMotion();
  const witnessY = useRef(0);
  useEffect(() => {
    if (!v || marked.current || v.firstViewedAt || (v.status !== 'SUBMITTED' && v.status !== 'INFO_REQUESTED')) return;
    marked.current = true;
    void api.markReceived(v.trancheId).catch(() => undefined);
  }, [v]);

  if (!v) {
    return (
      <Screen>
        <TopBar title={t('reqTitle')} />
        <QueryGate query={q} rows={5}>{null}</QueryGate>
      </Screen>
    );
  }
  const d = decisionsOf(v);
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()} footer={<Decisions v={v} />} scrollRef={scroll}>
      <TopBar title={t('reqTitle')} />
      <WitnessNotice v={v} onOpen={() => scroll.current?.scrollTo({ y: Math.max(0, witnessY.current - 8), animated: !reducedMotion })} />
      <Divider />
      <Header v={v} />
      <Amount v={v} />
      <Divider />
      <Details v={v} />
      <Documents v={v} />
      <View onLayout={(e) => { witnessY.current = e.nativeEvent.layout.y; }}>
        <WitnessSection v={v} />
      </View>
      {v.trancheCount > 1 ? (
        <Pressable accessibilityRole="link" onPress={() => router.push(`/request/plan/${v.trancheId}`)} style={st.planLink}>
          <Text style={st.planText}>{t(d.acceptPlan ? 'planAccept' : 'planView', { n: v.trancheCount })}</Text>
          <Icon name="chevron" size={20} color={palette.green} />
        </Pressable>
      ) : null}
      {v.onHold || v.disputeOpen ? <Banner tone="error" text={t('reqOnHold')} /> : null}
      {v.txStatus === 'SUSPENDED' && !v.onHold ? <Banner tone="error" text={t('err_OPERATION_SUSPENDED')} /> : null}
      <H2>{t('historyTitle')}</H2>
      <Timeline entries={v.timeline} many={v.trancheCount > 1} />
    </Screen>
  );
}

function Header({ v }: { v: RequestView }) {
  const { t } = useI18n();
  const tracking = trackingOfView(v, new Date());
  const trackingText = tracking.overdue ? `${t(trackingKey(tracking) as Key)} · ${t('overdue')}` : t(trackingKey(tracking) as Key);
  const verified = !!v.requester.level && v.requester.level !== 'N0';
  return (
    <View style={st.header}>
      <Avatar initials={initialsOf(v.requester.name)} size={52} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={st.name}>{v.requester.name ?? t('reqUnnamed')}</Text>
        <Text style={st.role}>{t(`reqRole_${v.requester.role}` as Key)}</Text>
        <View style={st.verified}>
          <Icon name="shield" size={16} color={verified ? palette.green : palette.muted} />
          <Text style={[st.verifiedText, { color: verified ? palette.green : palette.muted }]}>
            {verified ? t('reqVerified', { level: v.requester.level! }) : t('reqNotVerified')}
          </Text>
        </View>
      </View>
      <StatusLabel kind={trackingKind(tracking)} label={trackingText} />
    </View>
  );
}

function Amount({ v }: { v: RequestView }) {
  const { t, locale, money } = useI18n();
  const what = v.trancheCount > 1 ? `${t('instalmentOf', { n: v.seq, total: v.trancheCount })}, ${v.purpose}` : v.purpose;
  return (
    <View>
      <Text style={st.amount} accessibilityRole="header">{money({ amountMinor: v.amountMinor, currency: v.currency })}</Text>
      <Text style={st.what}>{what}</Text>
      <Text style={st.vertical}>{verticalLabel(v.vertical, locale)}</Text>
    </View>
  );
}

function Details({ v }: { v: RequestView }) {
  const { t } = useI18n();
  const provider = v.provider.level ? `${v.provider.name} (${v.provider.level})`
    : v.provider.verified ? `${v.provider.name} · ${t('providerVerified')}` : v.provider.name;
  return (
    <View>
      {v.beneficiaryReference ? <Row label={t('beneficiaryReference')} value={v.beneficiaryReference} />
        : v.beneficiaryName ? <Row label={t('beneficiary')} value={v.beneficiaryName} /> : null}
      <Row label={t('reqPaidTo')} value={provider} />
      {v.token ? <Row label={t('reference')} value={shortReference(formatReference(v.token.reference))} /> : null}
    </View>
  );
}

function Documents({ v }: { v: RequestView }) {
  const { t, shortDate } = useI18n();
  if (!v.documents.length) return <Text style={st.muted}>{t('reqNoDocuments')}</Text>;
  return (
    <View style={{ gap: spacing.sm }}>
      {v.documents.map((d) => (
        <Pressable key={d.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/document/[id]', params: { id: d.id, tr: v.trancheId } })}
          style={({ pressed }) => [st.doc, pressed ? { opacity: 0.85 } : null]}>
          <Icon name="doc" size={24} color={palette.green} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={st.docTitle}>{t(`doc_${d.kind}` as Key) ?? d.name}</Text>
            <Text style={st.docSub}>{d.viewedAt ? t('docViewed', { date: shortDate(d.viewedAt) }) : t('docNotViewed')}</Text>
            {d.reuseCount > 0 ? (
              <View style={st.reuse}>
                <Icon name="alert" size={16} color={palette.yellowDark} />
                <Text style={st.reuseText}>{t('docReused', { n: d.reuseCount })}</Text>
              </View>
            ) : null}
          </View>
          <Icon name="chevron" size={20} color={palette.muted} />
        </Pressable>
      ))}
    </View>
  );
}

/** Les quatre décisions (P3) ; seules celles que l’état de la demande permet sont proposées. */
function Decisions({ v }: { v: RequestView }) {
  const { t } = useI18n();
  const d = decisionsOf(v);
  const receipt = receiptAvailableForView(v);
  if (!d.pay && !d.info && !d.reject && !d.contest) {
    return (
      <>
        {v.status === 'ACCEPTED' ? <Button label={t('paymentPendingTitle')} onPress={() => router.push(`/pay/status/${v.trancheId}`)} /> : null}
        {receipt ? <Button label={t('viewReceipt')} onPress={() => router.push(`/receipt/${v.trancheId}`)} /> : null}
        <Button tone="secondary" label={t('reqSeeOperation')} onPress={() => router.push(`/tx/${v.txId}`)} />
      </>
    );
  }
  return (
    <>
      {/* Lot F (K2, W-06) : un témoin bloquant n’a pas encore répondu : le paiement attend sa déclaration. */}
      {d.pay && v.witnessPending > 0 ? <Banner tone="pending" text={t('witnessPayWaits')} /> : null}
      {d.pay ? <Button label={t('acceptAndPay')} onPress={() => router.push(`/pay/${v.trancheId}`)} disabled={v.witnessPending > 0} /> : null}
      <View style={st.row3}>
        {d.info ? <Button small tone="neutral" label={t('decInfo')} onPress={() => router.push(`/request/info/${v.trancheId}`)} /> : null}
        {d.contest ? <Button small tone="neutral" label={t('decContest')} onPress={() => router.push(`/dispute/${v.trancheId}`)} /> : null}
        {d.reject ? <Button small tone="danger" label={t('decReject')} onPress={() => router.push(`/request/reject/${v.trancheId}`)} /> : null}
      </View>
    </>
  );
}

const st = StyleSheet.create({
  header: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  name: { fontSize: fontSize.title, fontWeight: '700', color: palette.ink },
  role: { fontSize: fontSize.small, color: palette.muted },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  verifiedText: { fontSize: fontSize.small, fontWeight: '700' },
  amount: { fontSize: 36, fontWeight: '800', color: palette.ink, letterSpacing: -0.5 },
  what: { fontSize: fontSize.body, color: palette.muted, marginTop: 2 },
  vertical: { fontSize: fontSize.caption, color: palette.muted, marginTop: 2 },
  doc: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.line, backgroundColor: semantic.surface, minHeight: 64 },
  docTitle: { fontSize: fontSize.body + 1, fontWeight: '600', color: palette.ink },
  docSub: { fontSize: fontSize.small, color: palette.muted },
  reuse: { flexDirection: 'row', gap: 6, alignItems: 'flex-start', marginTop: 4 },
  reuseText: { flex: 1, fontSize: fontSize.small, color: palette.yellowDark, lineHeight: 18 },
  planLink: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  planText: { flex: 1, fontSize: fontSize.body + 1, fontWeight: '700', color: palette.green },
  muted: { fontSize: fontSize.small, color: palette.muted },
  row3: { flexDirection: 'row', gap: spacing.sm },
});
