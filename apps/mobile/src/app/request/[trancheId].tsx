import { useCallback, useEffect, useRef } from 'react';
import type { ComponentRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { ScrollView } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { formatReference } from '@diaspay/domain';
import type { RequestView } from '@diaspay/api-client';
import { fontSize, palette, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n, verticalLabel } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { api } from '@/state/api';
import { useRequestViewQuery } from '@/state/queries';
import { trackingKey, trackingKind } from '@/features/tx/tracking';
import { decisionsOf, initialsOf, receiptAvailableForView, shortReference, trackingOfView } from '@/features/request/model';
import { Timeline } from '@/features/request/Timeline';
import { WitnessSection } from '@/features/witness/WitnessSection';
import { WitnessNotice } from '@/features/witness/WitnessNotice';
import { takeWitnessFocus } from '@/features/witness/focus';
import { useReducedMotion } from '@/ui/motion';

import { QueryGate } from '@/ui/states';
import { Avatar, Banner, Button, Callout, Chip, Group, H2, Hero, Icon, KeyValueCard, ListItem, Screen, TextLink, TopBar } from '@/ui';
import { Text, tabularNums } from '@/ui/text';

/**
 * F5-02 et prototype P3 — Espace de vérification du payeur (DiasPay Link, dans l’application seulement) : qui demande (identité
 * vérifiée et niveau), combien, pour quoi, à qui, sur quelles pièces, l’échéancier et l’historique ; puis les quatre décisions.
 * Première ouverture : mark_received (« Reçue par le payeur »). Critères P-01, P-02, D-05, P-09, P-10.
 * Lot F : section « Témoin » (P6, F10-04) ; « Accepter et payer » attend la déclaration d’un témoin bloquant (W-06).
 * Finition (T3, point 77) : bandeau en haut dès qu’un témoin a déclaré ou décliné ; un appui fait défiler jusqu’à sa carte.
 * Charte v2 : carte mise en avant (demandeur, montant), détails, pièces en groupe, décisions dans un pied blanc.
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
  // Retour de l’invitation d’un témoin : défiler jusqu’à sa carte (son état serait sinon sous le pied fixe).
  useFocusEffect(useCallback(() => {
    if (!trancheId || !takeWitnessFocus(String(trancheId))) return undefined;
    const timer = setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, witnessY.current - 8), animated: !reducedMotion }), 400);
    return () => clearTimeout(timer);
  }, [trancheId, reducedMotion]));

  if (!v) {
    return (
      <Screen>
        <TopBar title={t('reqTitle')} />
        <QueryGate query={q} rows={5}>{null}</QueryGate>
      </Screen>
    );
  }
  const d = decisionsOf(v);
  const tracking = trackingOfView(v, new Date());
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()} footer={<Decisions v={v} />} footerStyle="bar" scrollRef={scroll}>
      <TopBar title={t('reqTitle')} right={<Chip kind={trackingKind({ ...tracking, overdue: false })} label={t(trackingKey(tracking) as Key)} />} />
      <WitnessNotice v={v} onOpen={() => scroll.current?.scrollTo({ y: Math.max(0, witnessY.current - 8), animated: !reducedMotion })} />
      <Header v={v} />
      <Details v={v} />
      <Documents v={v} />
      <View onLayout={(e) => { witnessY.current = e.nativeEvent.layout.y; }}>
        <WitnessSection v={v} />
      </View>
      {v.trancheCount > 1 ? (
        <TextLink label={t(d.acceptPlan ? 'planAccept' : 'planView', { n: v.trancheCount })} onPress={() => router.push(`/request/plan/${v.trancheId}`)} />
      ) : null}
      {v.onHold || v.disputeOpen ? <Banner tone="error" text={t('reqOnHold')} /> : null}
      {v.txStatus === 'SUSPENDED' && !v.onHold ? <Banner tone="error" text={t('err_OPERATION_SUSPENDED')} /> : null}
      <H2>{t('historyTitle')}</H2>
      <Timeline entries={v.timeline} many={v.trancheCount > 1} />
    </Screen>
  );
}

/** Carte mise en avant (F5-02) : qui demande (identité vérifiée et niveau), combien, pour quoi. En retard : pastille. */
function Header({ v }: { v: RequestView }) {
  const { t, locale, money } = useI18n();
  const tracking = trackingOfView(v, new Date());
  const verified = !!v.requester.level && v.requester.level !== 'N0';
  const what = v.trancheCount > 1 ? `${t('instalmentOf', { n: v.seq, total: v.trancheCount })} · ${v.purpose}` : v.purpose;
  return (
    <Hero>
      <View style={st.who}>
        <Avatar initials={initialsOf(v.requester.name)} size={44} bg={palette.card} fg={palette.navy} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.name}>{v.requester.name ?? t('reqUnnamed')}</Text>
          <Text style={st.onNavy}>{t(`reqRole_${v.requester.role}` as Key)}</Text>
        </View>
        {verified ? <Chip kind="active" icon="shieldok" label={t('identityVerifiedChip', { level: v.requester.level! })} />
          : <Chip kind="draft" label={t('reqNotVerified')} />}
      </View>
      <View>
        <Text style={[st.amount, tabularNums]} accessibilityRole="header">{money({ amountMinor: v.amountMinor, currency: v.currency })}</Text>
        <Text style={st.onNavy}>{what}</Text>
        <Text style={st.onNavy}>{verticalLabel(v.vertical, locale)}</Text>
      </View>
      {tracking.overdue ? <Chip kind="error" icon="warn" label={t('overdue')} /> : null}
    </Hero>
  );
}

function Details({ v }: { v: RequestView }) {
  const { t } = useI18n();
  const provider = v.provider.level ? `${v.provider.name} (${v.provider.level})`
    : v.provider.verified ? `${v.provider.name} · ${t('providerVerified')}` : v.provider.name;
  const rows: Array<[string, string]> = [];
  if (v.beneficiaryReference) rows.push([t('beneficiaryReference'), v.beneficiaryReference]);
  else if (v.beneficiaryName) rows.push([t('beneficiary'), v.beneficiaryName]);
  rows.push([t('reqPaidTo'), provider]);
  if (v.token) rows.push([t('reference'), shortReference(formatReference(v.token.reference))]);
  return <KeyValueCard rows={rows} />;
}

function Documents({ v }: { v: RequestView }) {
  const { t, shortDate } = useI18n();
  if (!v.documents.length) return <Text style={st.muted}>{t('reqNoDocuments')}</Text>;
  return (
    <Group>
      {v.documents.map((d, i) => {
        // État de chaque pièce écrit en texte (« Consultée par vous le… » ou « Non consultée… ») et lu avec son nom.
        const title = t(`doc_${d.kind}` as Key) ?? d.name;
        const sub = d.viewedAt ? t('docViewed', { date: shortDate(d.viewedAt) }) : t('docNotViewed');
        const reused = d.reuseCount > 0 ? t('docReused', { n: d.reuseCount }) : null;
        return (
        <ListItem key={d.id} icon="doc" title={title} last={i === v.documents.length - 1} chevron
          sub={sub} accessibilityLabel={[title, sub, reused].filter(Boolean).join(', ')}
          onPress={() => router.push({ pathname: '/document/[id]', params: { id: d.id, tr: v.trancheId } })}
          chip={d.reuseCount > 0 ? (
            <View style={st.reuse}>
              <Icon name="warn" size={16} color={palette.navy} />
              <Text style={st.reuseText}>{reused}</Text>
            </View>
          ) : undefined} />
        );
      })}
    </Group>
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
      {d.pay && v.witnessPending > 0 ? <Callout tone="pending" text={t('witnessPayWaits')} /> : null}
      {d.pay ? <Button label={t('acceptAndPay')} onPress={() => router.push(`/pay/${v.trancheId}`)} disabled={v.witnessPending > 0} /> : null}
      <View style={st.row3}>
        {d.info ? <Button small tone="secondary" label={t('decInfo')} onPress={() => router.push(`/request/info/${v.trancheId}`)} /> : null}
        {d.contest ? <Button small tone="secondary" label={t('decContest')} onPress={() => router.push(`/dispute/${v.trancheId}`)} /> : null}
        {d.reject ? <Button small tone="danger" label={t('decReject')} onPress={() => router.push(`/request/reject/${v.trancheId}`)} /> : null}
      </View>
    </>
  );
}

const st = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { fontSize: fontSize.body, fontWeight: '700', color: palette.card },
  onNavy: { fontSize: fontSize.small, color: semantic.onPrimaryMuted, marginTop: 2 },
  amount: { fontSize: 34, lineHeight: 40, fontWeight: '700', color: palette.card },
  reuse: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  reuseText: { flex: 1, fontSize: fontSize.small, color: palette.navy, lineHeight: 18 },
  muted: { fontSize: fontSize.small, color: palette.muted },
  row3: { flexDirection: 'row', gap: spacing.sm },
});
