import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import type { AppNotification } from '@diaspay/api-client';
import { callouts, fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n, verticalLabel } from '@/i18n';
import type { Key } from '@/i18n';
import { api, getCurrentUser } from '@/state/api';
import { useTransactions } from '@/state/queries';
import { useNotificationsQuery } from '@/state/queries';
import { EmptyState, QueryGate } from '@/ui/states';
import { alertKeys, alertVisual, groupByDay, isEnrolmentAlert, witnessInvitationOf } from '@/features/alerts/alerts';
import type { DisputeResolvedOutcome } from '@/features/alerts/alerts';
import { Callout, Group, IconTile, ListItem, Screen, TextLink, TopBar } from '@/ui';
import { SectionTitle } from '@/features/profile/rows';
import { Text } from '@/ui/text';
import { openRoute } from '@/features/request/model';

/** F3-03, F3-04 — Alertes (charte v2) : encadré « jamais de lien », groupes par jour, non lues marquées d’un point ; état vide. */
export default function Alerts() {
  const { t, locale, date, shortDate, dateTime } = useI18n();
  const nq = useNotificationsQuery();
  const list = nq.data ?? null;
  const txs = useTransactions();
  const time = (iso: string) => new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  const fmt = {
    vertical: (tx: { vertical: Parameters<typeof verticalLabel>[0] }) => verticalLabel(tx.vertical, locale),
    date: shortDate,
    dateTime,
    outcome: (o: DisputeResolvedOutcome) => t(`outcome_${o}`),
  };
  const groupLabel = (key: string, day: string) => (key === 'today' ? t('today') : key === 'yesterday' ? t('yesterday') : date(day));

  async function open(n: AppNotification) {
    await api.markNotificationRead(n.id).catch(() => undefined);
    const invitation = witnessInvitationOf(n);
    if (isEnrolmentAlert(n)) router.push('/verify/status');
    // Lot F : le témoin n’est pas partie de l’opération : son alerte ouvre l’invitation, jamais l’opération.
    else if (invitation) router.push(`/witness/${invitation}`);
    else {
      // Lot C (T3) : le payeur arrive dans l’espace de vérification de la demande (DiasPay Link dans l’application).
      const tx = txs.find((x) => x.id === n.event.txId);
      router.push(tx ? openRoute(tx, getCurrentUser()?.id, 'trancheId' in n.event ? n.event.trancheId : undefined) : `/tx/${n.event.txId}` as const);
    }
  }

  const hasUnread = (list ?? []).some((n) => !n.readAt);
  const header = (
    <TopBar title={t('alertsTitle')} hideBack
      right={hasUnread ? <TextLink label={t('markAllRead')} onPress={() => void api.markAllNotificationsRead()} /> : undefined} />
  );

  if (list && list.length === 0) {
    return (
      <Screen scroll={false}>
        {header}
        <EmptyState fill illustration={<IconTile name="bell" size={120} rounded={60} iconSize={52} />} title={t('noAlertsTitle')} text={t('noAlertsText')}>
          <TextLink label={t('manageNotifications')} onPress={() => router.push('/profile/security')} />
        </EmptyState>
      </Screen>
    );
  }

  return (
    <Screen refreshing={nq.isRefetching} onRefresh={() => void nq.refetch()}>
      {header}
      <Callout icon="shield" text={t('alertsNoLinkNotice')} />
      {list === null ? <QueryGate query={nq} rows={4} height={56}>{null}</QueryGate> : null}
      {groupByDay(list ?? [], new Date()).map((g) => (
        <View key={g.day} style={{ gap: spacing.sm }}>
          <SectionTitle>{groupLabel(g.key, g.day)}</SectionTitle>
          <Group>
            {g.items.map((n, i) => {
              const k = alertKeys(n, txs, fmt);
              const title = t(k.title as Key, k.params);
              // Une date abrégée (« 15 nov. ») en fin de phrase ne double pas le point.
              const body = t(k.body as Key, k.params).replace(/\.\./g, '.');
              const unread = !n.readAt;
              const v = alertVisual(n.event.type);
              const tone = v.tone === 'info' ? { color: palette.navy, bg: palette.sky } : { color: callouts[v.tone].icon, bg: callouts[v.tone].bg };
              return (
                <ListItem key={n.id} icon={v.icon} iconColor={tone.color} iconBg={tone.bg} title={title} sub={body} last={i === g.items.length - 1}
                  onPress={() => void open(n)} accessibilityLabel={`${unread ? `${t('unread')}, ` : ''}${title}, ${body}, ${time(n.at)}`}
                  right={(
                    <>
                      <Text style={st.time}>{time(n.at)}</Text>
                      {unread ? <View style={st.dot} /> : null}
                    </>
                  )} />
              );
            })}
          </Group>
        </View>
      ))}
    </Screen>
  );
}

const st = StyleSheet.create({
  time: { fontSize: fontSize.caption, color: palette.muted },
  // Non lue : point rouge vif (décoratif ; « Non lue » est dans le libellé lu).
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.red },
});
