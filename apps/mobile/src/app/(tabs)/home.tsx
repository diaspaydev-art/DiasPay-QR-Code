import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { isToPay, nextPayment } from '@diaspay/api-client';
import { fontSize, palette, radius, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n, verticalLabel } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { useEnrolmentQuery, useMyRequestsQuery, useNotificationsQuery, useRequestViewQuery, useTransactionsQuery } from '@/state/queries';
import { unreadCount } from '@/features/alerts/alerts';
import { EmptyState, QueryGate } from '@/ui/states';
import { useSession } from '@/state/auth';
import { countryKey, initials } from '@/lib/format';
import { startNewNeed } from '@/state/needWizard';
import { RequestRow } from '@/features/requests/RequestRow';
import { ProviderHome } from '@/features/requests/ProviderHome';
import { sortForDashboard } from '@/features/requests/model';
import { Avatar, Button, Callout, Group, H2, Hero, Icon, Logo, Screen, TextLink } from '@/ui';
import type { IconName } from '@/ui';
import { HEADING_FAMILY, Text, tabularNums } from '@/ui/text';

/**
 * F3-01 (lot D, T3 ; charte v2, planche I3) — Accueil : en-tête (logo, alertes, profil), carte mise en avant (nombre de
 * demandes à décider, la prochaine, « Examiner la demande »), accès rapides, demandes envoyées. Contenu : « À payer par vous » (la prochaine demande dont l’utilisateur est le payeur, ouverte dans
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
  const unread = unreadCount(useNotificationsQuery().data ?? []);
  const txs = q.data ?? [];
  const { session } = useSession();
  const toPay = txs.filter((tx) => isToPay(tx, session?.userId));
  const next = nextPayment(toPay);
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
  const loaded = q.data !== undefined && rq.data !== undefined;
  const count = toPay.length;
  const nextAmount = next ? money({ amountMinor: next.tranche.amountMinor, currency: next.tx.amount.currency }) : '';
  const nextTitle = next ? `${verticalLabel(next.tx.vertical, locale)}, ${next.tx.providerName}` : '';
  const nextSub = next ? [nextView?.requester.name && nextView.requester.role !== 'YOU' ? t('requestedByName', { name: nextView.requester.name }) : '',
    next.tx.tranches.length > 1 ? t('instalmentOf', { n: next.tranche.seq, total: next.tx.tranches.length }).toLowerCase() : '']
    .filter(Boolean).join(' · ') : '';
  const toSent = () => router.push({ pathname: '/transactions', params: { filter: 'SENT' } });
  const actions: Array<{ icon: IconName; label: string; onPress: () => void }> = [
    // Lot E (T4) : lecteur d’un QR de présentation en magasin (F9-02b).
    { icon: 'scan', label: t('scanQrTitle'), onPress: () => router.push('/store/scan') },
    ...(canCreate ? [{ icon: 'docadd' as const, label: t('newNeed'), onPress: newNeed }] : []),
    { icon: 'list', label: t('myRequests'), onPress: toSent },
  ];

  return (
    <Screen refreshing={q.isRefetching || rq.isRefetching} onRefresh={() => { void q.refetch(); void rq.refetch(); }}>
      <View style={st.top}>
        <Logo variant="full" size={30} accessibilityLabel={`${t('appName')}${t('appNameQr')}`} />
        <View style={st.topRight}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('openAlerts', { n: unread })} onPress={() => router.push('/alerts')}
            style={({ pressed }) => [st.bell, pressed ? { opacity: 0.8 } : null]}>
            <Icon name="bell" size={24} color={palette.navy} />
            {unread > 0 ? <View style={st.badge}><Text style={st.badgeText}>{unread > 9 ? '9+' : unread}</Text></View> : null}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('openProfile')} onPress={() => router.push('/profile')}>
            <Avatar initials={initials(fullName)} size={44} />
          </Pressable>
        </View>
      </View>

      <Hero>
        <Text style={st.hello}>{t('helloComma', { name })}</Text>
        <Text style={st.heroTitle} accessibilityRole="header">
          {count > 0 ? t(count === 1 ? 'homeToDecide_one' : 'homeToDecide_other', { n: count }) : t('homeNothingToDecide')}
        </Text>
        {!next && sub ? <Text style={st.hello}>{sub}</Text> : null}
        {next ? (
          <>
            <View style={st.nextCard} accessible accessibilityLabel={[nextTitle, nextSub, nextAmount].filter(Boolean).join(', ')}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.nextTitle} numberOfLines={2}>{nextTitle}</Text>
                {nextSub ? <Text style={st.nextSub}>{nextSub}</Text> : null}
              </View>
              <Text style={[st.nextAmount, tabularNums]}>{nextAmount}</Text>
            </View>
            <Button tone="accent" label={t('reviewRequest')} onPress={() => router.push(`/request/${next.tranche.id}`)} />
          </>
        ) : null}
      </Hero>

      {banner ? (
        <Pressable accessibilityRole="button" onPress={() => router.push(banner.to)}>
          <Callout icon="shield" text={banner.text} />
        </Pressable>
      ) : null}

      <View style={st.actions}>
        {actions.map((a) => (
          <Pressable key={a.label} accessibilityRole="button" onPress={a.onPress} style={({ pressed }) => [st.action, pressed ? { opacity: 0.85 } : null]}>
            <Icon name={a.icon} size={32} color={palette.blue} />
            <Text style={st.actionText}>{a.label}</Text>
          </Pressable>
        ))}
      </View>

      <QueryGate query={q} rows={3}>
        {sent.length > 0 ? (
          <>
            <View style={st.sectionHead}>
              <H2>{t('sentRequests')}</H2>
              <TextLink label={t('seeAll')} onPress={toSent} />
            </View>
            <Group>{sent.map((r, i) => <RequestRow key={r.txId} r={r} last={i === sent.length - 1} />)}</Group>
          </>
        ) : null}

        {/* Lot A (T8b) : rien à payer ni envoyé (données chargées) : état vide. */}
        {loaded && !next && sent.length === 0 ? (
          <EmptyState title={t('homeEmptyTitle')} text={t(canCreate ? 'homeEmptyText' : 'homeEmptyTextProvider')}>
            {canCreate ? <Button tone="secondary" icon="docadd" label={t('newNeed')} onPress={newNeed} /> : null}
          </EmptyState>
        ) : null}
      </QueryGate>
    </Screen>
  );
}

const st = StyleSheet.create({
  top: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: palette.card,
    marginHorizontal: -spacing.xl, marginTop: -spacing.xl, paddingHorizontal: spacing.xl, paddingVertical: spacing.md,
  },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  bell: { width: 44, height: 44, borderRadius: 22, backgroundColor: palette.sky, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute', top: 2, right: 2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: palette.red, alignItems: 'center', justifyContent: 'center',
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: palette.card },
  hello: { fontSize: fontSize.body, color: semantic.onPrimaryMuted },
  heroTitle: { fontFamily: HEADING_FAMILY, fontSize: 24, lineHeight: 30, fontWeight: '700', color: palette.card },
  nextCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: palette.card, borderRadius: radius.card, padding: spacing.lg },
  nextTitle: { fontSize: 16, fontWeight: '600', color: palette.ink },
  nextSub: { marginTop: 2, fontSize: fontSize.small, color: palette.muted },
  nextAmount: { fontSize: 17, fontWeight: '700', color: palette.ink },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: {
    flex: 1, minHeight: 88, borderRadius: radius.card, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card,
    alignItems: 'center', justifyContent: 'center', gap: 6, padding: spacing.sm,
  },
  actionText: { fontSize: 14, fontWeight: '600', color: palette.ink, textAlign: 'center' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
