import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { fontSize, palette, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { useEnrolmentQuery, useMyRequestsQuery } from '@/state/queries';
import { useSession } from '@/state/auth';
import { EmptyState, QueryGate } from '@/ui/states';
import { Button, Chip, Group, H2, Hero, Screen, TextLink } from '@/ui';
import { HomeHeader } from './HomeHeader';
import { HEADING_FAMILY, Text, tabularNums } from '@/ui/text';
import { providerCounts, sortForDashboard } from './model';
import { RequestRow } from './RequestRow';

/**
 * F7-01 (lot D, T7) — Accueil d’un prestataire : nom et niveau vérifié, décomptes réels (en attente de décision, payées ce
 * mois), dernières demandes avec les libellés du Dr, « Nouvelle demande de paiement » (N2 ou N3 ; sinon les niveaux).
 * Lot E (T3) : « Nouvelle vente » (vente en magasin, QR de présentation) en premier, la demande de paiement ensuite.
 */
export function ProviderHome(): ReactNode {
  const { t } = useI18n();
  const { session } = useSession();
  const q = useMyRequestsQuery();
  const level = useEnrolmentQuery().data?.level ?? 'N0';
  const counts = providerCounts(q.data ?? [], new Date());
  const latest = sortForDashboard(q.data ?? []).slice(0, 5);
  const allowed = level === 'N2' || level === 'N3';
  const verifiedLabel = level === 'N3' ? t('institutionVerified', { level }) : level === 'N2' ? t('providerVerifiedLevel', { level }) : t('providerNotVerified');
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <HomeHeader />
      <Hero>
        <View style={{ gap: 6 }}>
          <Text style={st.name} accessibilityRole="header">{session?.profile?.fullName ?? ''}</Text>
          <Chip kind={allowed ? 'active' : 'draft'} icon={allowed ? 'shieldok' : undefined} label={verifiedLabel} />
        </View>
        <View style={st.tiles}>
          <View style={st.tile}><Text style={[st.tileValue, tabularNums]}>{counts.awaitingDecision}</Text><Text style={st.tileLabel}>{t('awaitingDecision')}</Text></View>
          <View style={st.tile}><Text style={[st.tileValue, tabularNums]}>{counts.paidThisMonth}</Text><Text style={st.tileLabel}>{t('paidThisMonth')}</Text></View>
        </View>
        <Button tone="accent" icon="docadd" label={t('newPaymentRequest')} onPress={() => router.push(allowed ? '/provider/new' : '/levels')} />
        <Button tone="white" icon="qr" label={t('newSale')} onPress={() => router.push(allowed ? '/sale/new' : '/levels')} />
      </Hero>
      <View style={st.sectionHead}>
        <H2>{t('latestRequests')}</H2>
        <TextLink label={t('seeAll')} onPress={() => router.push({ pathname: '/transactions', params: { filter: 'SENT' } })} />
      </View>
      <QueryGate query={q} rows={3}>
        {q.data !== undefined && latest.length === 0 ? <EmptyState title={t('providerEmptyTitle')} text={t('providerEmptyText')} /> : null}
        {latest.length > 0 ? <Group>{latest.map((r, i) => <RequestRow key={r.txId} r={r} last={i === latest.length - 1} />)}</Group> : null}
      </QueryGate>
    </Screen>
  );
}

const st = StyleSheet.create({
  name: { fontFamily: HEADING_FAMILY, fontSize: 20, fontWeight: '700', color: palette.card },
  tiles: { flexDirection: 'row', gap: 10 },
  // Compteurs sur la carte bleu nuit (F7-01) : fond blanc translucide.
  tile: { flex: 1, borderRadius: 14, backgroundColor: semantic.scrimButton, padding: spacing.md, gap: 2 },
  tileLabel: { fontSize: fontSize.small, color: semantic.onPrimaryMuted },
  tileValue: { fontSize: 26, fontWeight: '700', color: palette.card },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
