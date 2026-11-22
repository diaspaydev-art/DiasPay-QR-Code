import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { isToPay, nextPayment } from '@diaspay/api-client';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n, verticalLabel } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { useEnrolmentQuery, useMyRequestsQuery, useRequestViewQuery, useTransactionsQuery } from '@/state/queries';
import { EmptyState, QueryGate } from '@/ui/states';
import { useSession } from '@/state/auth';
import { countryKey } from '@/lib/format';
import { startNewNeed } from '@/state/needWizard';
import { trackingKey, trackingKind, trackingOf } from '@/features/tx/tracking';
import { RequestRow } from '@/features/requests/RequestRow';
import { ProviderHome } from '@/features/requests/ProviderHome';
import { sortForDashboard } from '@/features/requests/model';
import { Button, H2, Icon, Screen, StatusLabel } from '@/ui';
import { Text } from '@/ui/text';

/**
 * F3-01 (lot D, T3) — Accueil : « À payer par vous » (la prochaine demande dont l’utilisateur est le payeur, ouverte dans
 * l’espace de vérification) et « Vos demandes envoyées » (dont il est l’initiateur, avec les libellés du Dr), puis
 * « Nouvelle demande ». La place vient de chaque opération, jamais du profil (S-07). Lot E (T4) : « Scanner » ouvre le
 * lecteur d’un QR de présentation en magasin (F9-02b).
 */
export default function Home() {
  const { session } = useSession();
  // Lot D (T7) : un profil « Prestataire » a son accueil (F7-01). Les actions de chaque opération dépendent toujours de sa
  // place dans l’opération (S-07) ; le profil ne choisit que l’écran d’accueil.
  if (session?.profile?.primaryRole === 'PROVIDER') return <ProviderHome />;
  return <ConsumerHome />;
}

function ConsumerHome() {
  const { t, locale, money } = useI18n();
  const q = useTransactionsQuery();
  const rq = useMyRequestsQuery();
  const txs = q.data ?? [];
  const { session } = useSession();
  const next = nextPayment(txs.filter((tx) => isToPay(tx, session?.userId)));
  const nextView = useRequestViewQuery(next?.tranche.id).data;
  const sent = sortForDashboard(rq.data ?? []).slice(0, 3);
  const fullName = session?.profile?.fullName ?? '';
  const name = fullName.split(' ')[0] ?? '';
  const canCreate = session?.profile?.primaryRole !== 'PROVIDER';
  // Lot B (T6, T8) : un utilisateur N0 voit d’abord ce que le niveau N1 permet (B1, critère V-01), au lieu d’une erreur.
  const enrol = useEnrolmentQuery().data;
  const level = enrol?.level ?? 'N0';
  const openCase = enrol?.case && ['SUBMITTED', 'IN_REVIEW', 'RESUBMIT_REQUESTED'].includes(enrol.case.status) ? enrol.case : undefined;
  const newNeed = () => {
    if (level === 'N0') { router.push('/need-locked'); return; }
    startNewNeed(); router.push('/need/type');
  };
  const banner = level !== 'N0' ? null
    : openCase ? { text: openCase.status === 'RESUBMIT_REQUESTED' ? t('homeBannerResubmit') : t('homeBannerPending'), to: '/verify/status' as const }
    : { text: t('homeBannerN0'), to: '/levels' as const };
  const sub = session?.profile
    ? [t(countryKey(session.profile.country)), level !== 'N0' ? t('identityVerifiedLevel', { level }) : t(`role_${session.profile.primaryRole}` as Key)].join(', ')
    : '';
  const tracking = next ? trackingOf(next.tx, next.tranche, new Date()) : null;
  const loaded = q.data !== undefined && rq.data !== undefined;

  return (
    <Screen refreshing={q.isRefetching || rq.isRefetching} onRefresh={() => { void q.refetch(); void rq.refetch(); }}
      footer={canCreate && loaded && (next || sent.length > 0) ? <NewRequestButton onPress={newNeed} /> : undefined}>
      <View style={st.head}>
        <View style={{ flex: 1 }}>
          <Text style={st.hello} accessibilityRole="header">{t('helloComma', { name })}</Text>
          {sub ? <Text style={st.sub}>{sub}</Text> : null}
        </View>
        {/* Lot E (T4) : lecteur d’un QR de présentation en magasin (F9-02b). */}
        <Pressable accessibilityRole="button" accessibilityLabel={t('scanQrTitle')} onPress={() => router.push('/store/scan')}
          style={({ pressed }) => [st.scanBtn, pressed ? { opacity: 0.85 } : null]}>
          <Icon name="qr" size={20} color={palette.green} />
          <Text style={st.scanText}>{t('scanQr')}</Text>
        </Pressable>
      </View>

      {banner ? (
        <Pressable accessibilityRole="button" onPress={() => router.push(banner.to)} style={st.banner}>
          <Icon name="shield" size={22} color={palette.greenDark} />
          <Text style={st.bannerText}>{banner.text}</Text>
          <Icon name="chevron" size={20} color={palette.greenDark} />
        </Pressable>
      ) : null}

      <QueryGate query={q} rows={3}>
        {next ? (
          <>
            <H2>{t('placeToPay')}</H2>
            <Pressable accessibilityRole="button" onPress={() => router.push(`/request/${next.tranche.id}`)} style={st.toPay}
              accessibilityLabel={`${verticalLabel(next.tx.vertical, locale)}, ${next.tx.providerName}, ${money({ amountMinor: next.tranche.amountMinor, currency: next.tx.amount.currency })}`}>
              <View style={st.toPayHead}>
                <Text style={st.toPayTitle} numberOfLines={2}>{verticalLabel(next.tx.vertical, locale)}, {next.tx.providerName}</Text>
                {tracking ? <StatusLabel kind={trackingKind(tracking)} label={t(trackingKey(tracking) as Key)} /> : null}
              </View>
              <Text style={st.toPayAmount}>{money({ amountMinor: next.tranche.amountMinor, currency: next.tx.amount.currency })}</Text>
              <Text style={st.sub}>
                {[nextView?.requester.name && nextView.requester.role !== 'YOU' ? t('requestedByName', { name: nextView.requester.name }) : '',
                  next.tx.tranches.length > 1 ? t('instalmentOf', { n: next.tranche.seq, total: next.tx.tranches.length }).toLowerCase() : '']
                  .filter(Boolean).join(', ')}
              </Text>
            </Pressable>
          </>
        ) : null}

        {sent.length > 0 ? (
          <>
            <H2>{t('sentRequests')}</H2>
            <View>{sent.map((r) => <RequestRow key={r.txId} r={r} />)}</View>
          </>
        ) : null}

        {/* Lot A (T8b) : rien à payer ni envoyé (données chargées) : état vide, avec « Nouvelle demande » si possible. */}
        {loaded && !next && sent.length === 0 ? (
          <EmptyState title={t('homeEmptyTitle')} text={t(canCreate ? 'homeEmptyText' : 'homeEmptyTextProvider')}>
            {canCreate ? <Button tone="accent" label={t('newNeed')} onPress={newNeed} /> : null}
          </EmptyState>
        ) : null}
      </QueryGate>
    </Screen>
  );
}

/** « + Nouvelle demande » (F3-01) : bouton à contour. */
function NewRequestButton({ onPress }: { onPress: () => void }) {
  const { t } = useI18n();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('newNeed')} onPress={onPress} style={({ pressed }) => [st.newBtn, pressed ? { opacity: 0.85 } : null]}>
      <Icon name="plus" size={22} color={palette.green} />
      <Text style={st.newText}>{t('newNeed')}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: palette.greenTint, borderRadius: 12, padding: spacing.md, minHeight: 44 },
  bannerText: { flex: 1, fontSize: fontSize.body, lineHeight: 21, color: palette.greenDark, fontWeight: '600' },
  hello: { fontSize: 30, fontWeight: '800', color: palette.ink, letterSpacing: -0.3 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  scanBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, height: 44, paddingHorizontal: spacing.lg, borderRadius: 22, borderWidth: 1.5, borderColor: palette.green },
  scanText: { fontSize: fontSize.body + 1, fontWeight: '700', color: palette.green },
  sub: { fontSize: fontSize.body, color: palette.muted },
  toPay: { borderWidth: 1.5, borderColor: palette.green, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, backgroundColor: '#FFFFFF' },
  toPayHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  toPayTitle: { flex: 1, fontSize: fontSize.body + 1, fontWeight: '700', color: palette.ink },
  toPayAmount: { fontSize: 32, fontWeight: '800', color: palette.ink, letterSpacing: -0.5 },
  newBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, height: 52, borderRadius: radius.md, borderWidth: 1.5, borderColor: palette.green },
  newText: { fontSize: fontSize.body + 2, fontWeight: '700', color: palette.green },
});
