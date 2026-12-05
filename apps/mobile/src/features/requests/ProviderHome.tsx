import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { useEnrolmentQuery, useMyRequestsQuery } from '@/state/queries';
import { useSession } from '@/state/auth';
import { EmptyState, QueryGate } from '@/ui/states';
import { Button, Group, H2, Icon, Screen } from '@/ui';
import { Text } from '@/ui/text';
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
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()} footer={
      <View style={{ gap: spacing.sm }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('newSale')} onPress={() => router.push(allowed ? '/sale/new' : '/levels')}
          style={({ pressed }) => [st.newBtn, pressed ? { opacity: 0.85 } : null]}>
          <Icon name="qr" size={22} color={palette.card} />
          <Text style={st.newText}>{t('newSale')}</Text>
        </Pressable>
        <Button tone="secondary" label={t('newPaymentRequest')} onPress={() => router.push(allowed ? '/provider/new' : '/levels')} />
      </View>
    }>
      <View>
        <Text style={st.name} accessibilityRole="header">{session?.profile?.fullName ?? ''}</Text>
        <Text style={st.sub}>{level === 'N3' ? t('institutionVerified', { level }) : level === 'N2' ? t('providerVerifiedLevel', { level }) : t('providerNotVerified')}</Text>
      </View>
      <View style={st.tiles}>
        <View style={[st.tile, st.tileOn]}><Text style={st.tileLabel}>{t('awaitingDecision')}</Text><Text style={st.tileValue}>{counts.awaitingDecision}</Text></View>
        <View style={st.tile}><Text style={st.tileLabel}>{t('paidThisMonth')}</Text><Text style={st.tileValue}>{counts.paidThisMonth}</Text></View>
      </View>
      <H2>{t('latestRequests')}</H2>
      <QueryGate query={q} rows={3}>
        {q.data !== undefined && latest.length === 0 ? <EmptyState title={t('providerEmptyTitle')} text={t('providerEmptyText')} /> : null}
        {latest.length > 0 ? <Group>{latest.map((r, i) => <RequestRow key={r.txId} r={r} last={i === latest.length - 1} />)}</Group> : null}
      </QueryGate>
    </Screen>
  );
}

const st = StyleSheet.create({
  name: { fontSize: 30, fontWeight: '800', color: palette.ink, letterSpacing: -0.3 },
  sub: { fontSize: fontSize.body, color: palette.muted },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: { flex: 1, borderRadius: radius.lg, backgroundColor: palette.neutralTint, padding: spacing.lg, gap: 4 },
  tileOn: { backgroundColor: palette.sky },
  tileLabel: { fontSize: fontSize.small + 1, color: palette.muted },
  tileValue: { fontSize: 26, fontWeight: '800', color: palette.ink },
  newBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, height: 52, borderRadius: radius.md, backgroundColor: palette.navy },
  newText: { fontSize: fontSize.body + 2, fontWeight: '700', color: palette.card },
});
