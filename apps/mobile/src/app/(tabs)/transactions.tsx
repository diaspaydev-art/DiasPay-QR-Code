import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/ui/text';
import { router, useLocalSearchParams } from 'expo-router';
import { filterTransactions } from '@diaspay/api-client';
import type { Transaction, TxFilter } from '@diaspay/api-client';
import type { NeedDraft } from '@diaspay/domain';
import { fontSize, palette, radius, spacing, touchTarget } from '@diaspay/ui-tokens';
import { useI18n, verticalLabel } from '@/i18n';
import { api } from '@/state/api';
import { useTransactionsQuery } from '@/state/queries';
import { useSession } from '@/state/auth';
import { QueryGate } from '@/ui/states';
import { useDraftsQuery } from '@/state/queries';
import { openDraft, removeLocalDraft } from '@/state/needWizard';
import { showToast } from '@/ui/Toast';
import { stepIndex, STEP_COUNT } from '@/features/need/wizard';
import { trackingKey, trackingKind } from '@/features/tx/tracking';
import { isTxTabFilter, txRow } from '@/features/tx/row';
import type { Key } from '@/i18n/messages';
import { Card, Icon, Screen, StatusLabel, Title } from '@/ui';
import { Dialog } from '@/ui/Dialog';
import { openRoute } from '@/features/request/model';
import { RequesterDashboard } from '@/features/requests/Dashboard';
import { verticalIcon } from '@/features/requests/RequestRow';

export default function Transactions() {
  const { t, locale, money, date, errorText } = useI18n();
  const params = useLocalSearchParams<{ filter?: string; focus?: string }>();
  const [filter, setFilter] = useState<TxFilter>('ALL');
  const [toDelete, setToDelete] = useState<NeedDraft | null>(null);
  // Retour après l’envoi d’un dossier (décision D-6, finition) : « Envoyées », dossier mis en évidence dans son groupe.
  useEffect(() => {
    if (isTxTabFilter(params.filter)) setFilter(params.filter);
  }, [params.filter]);
  const q = useTransactionsQuery();
  const dq = useDraftsQuery();
  // Lot A (T5) : « À payer » et « Envoyées » d’après la place de l’utilisateur dans chaque opération (parties du dossier).
  const uid = useSession().session?.userId;
  const txs = filterTransactions(q.data ?? [], filter, uid);
  const drafts = dq.data ?? [];
  // F3-02 : trois filtres (Toutes, À payer, Envoyées).
  const filters = [['ALL', t('all')], ['TO_PAY', t('filterToPay')], ['SENT', t('filterSent')]] as const;

  function resume(d: NeedDraft) {
    const step = openDraft(d);
    router.push(`/need/${step}`);
  }

  return (
    <Screen refreshing={q.isRefetching || dq.isRefetching} onRefresh={() => { void q.refetch(); void dq.refetch(); }}>
      <Title>{t('tabTx')}</Title>
      {/* Filtres en pastilles (maquette C1) : contour, pastille active verte. */}
      <View style={st.chips} accessibilityRole="radiogroup" accessibilityLabel={t('filter')}>
        {filters.map(([k, label]) => {
          const on = k === filter;
          return (
            <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setFilter(k)} hitSlop={4}
              style={[st.chip, on ? st.chipOn : null]}>
              <Text style={[st.chipText, on ? { color: palette.card } : null]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {/* Lot D (T3) : « Envoyées » = tableau de bord du demandeur (P4) : trois groupes, libellés du Dr, « En retard ». */}
      {filter === 'SENT' ? <RequesterDashboard focus={params.focus} /> : (
      <QueryGate query={q} rows={4}>
      <View>
        {filter === 'ALL' ? drafts.map((d) => {
          const title = d.vertical ? `${verticalLabel(d.vertical, locale)} · ${d.purpose?.trim() || t('untitledDraft')}` : t('untitledDraft');
          const amount = d.amountMinor ? money({ amountMinor: d.amountMinor, currency: d.currency ?? 'XAF' }) : '';
          const step = t('stepOf', { n: stepIndex(d.step ?? 'type'), total: STEP_COUNT });
          return (
            <View key={d.id} style={st.draftRow}>
              <Card style={[st.row, { flex: 1 }]} onPress={() => resume(d)}
                accessibilityLabel={`${title}, ${t('txDraft')}, ${step}. ${t('resume')}`}>
                <View style={{ flexShrink: 1, gap: 2 }}>
                  <Text style={st.rowTitle}>{title}</Text>
                  <Text style={st.sub}>{[amount, step, t('draftUpdated', { date: date(d.updatedAt) })].filter(Boolean).join(' · ')}</Text>
                  <StatusLabel kind="draft" label={d.correctionOf ? `${t('txDraft')} · ${t('correctionLabel')}` : t('txDraft')} />
                </View>
              </Card>
              {/* Décision D4 : seul un brouillon jamais soumis se supprime ; une correction appartient à un dossier audité. */}
              {d.correctionOf ? null : (
                <Pressable accessibilityRole="button" accessibilityLabel={`${t('deleteDraft')} : ${title}`} onPress={() => setToDelete(d)} style={st.trash}>
                  <Icon name="close" size={18} color={palette.muted} />
                </Pressable>
              )}
            </View>
          );
        }) : null}
        {txs.map((tx) => <TxRow key={tx.id} tx={tx} uid={uid} />)}
        {txs.length === 0 && (filter !== 'ALL' || drafts.length === 0) ? <Text style={[st.sub, { paddingVertical: spacing.md }]}>{t(filter === 'TO_PAY' ? 'noTxToPay' : 'noTx')}</Text> : null}
      </View>
      </QueryGate>
      )}

      <Dialog visible={toDelete !== null} danger title={t('deleteDraft')}
        message={t('deleteDraftConfirm')}
        confirmLabel={t('delete')} cancelLabel={t('cancel')} onCancel={() => setToDelete(null)}
        onConfirm={() => { if (toDelete) void api.deleteDraft(toDelete.id).then(() => removeLocalDraft(toDelete.id)).catch((e) => showToast(errorText(e))); setToDelete(null); }} />
    </Screen>
  );
}

/**
 * Ligne d’une opération (F3-02) : icône du type, « Scolarité, échéance 1 sur 3 » (ou « Loyer, objet »), place de l’utilisateur
 * (« À payer par vous », « Envoyée à … »), pastille de suivi du Dr et « En retard » à part, montant de l’échéance à droite.
 */
function TxRow({ tx, uid }: { tx: Transaction; uid: string | undefined }) {
  const { t, locale, money } = useI18n();
  const r = txRow(tx, uid, new Date());
  const type = verticalLabel(tx.vertical, locale);
  const detail = r.count > 1 ? t('instalmentOf', { n: r.seq, total: r.count }).toLowerCase() : tx.purpose.trim();
  const title = detail ? `${type}, ${detail}` : type;
  const place = r.place.kind === 'TO_PAY' ? t('placeToPay') : r.place.kind === 'SENT_TO' ? t('placeSentTo', { name: r.place.name })
    : r.place.kind === 'SENT' ? t('placeSent') : r.place.kind === 'PROVIDER' ? t('placeProvider') : '';
  const label = r.evidence ? t('evidenceToValidate') : r.tracking ? t(trackingKey(r.tracking) as Key) : '';
  const amount = money({ amountMinor: r.amountMinor, currency: tx.amount.currency });
  return (
    <Card style={st.row} onPress={() => router.push(openRoute(tx, uid))}
      accessibilityLabel={[title, place, label, r.tracking?.overdue ? t('overdue') : '', amount].filter(Boolean).join(', ')}>
      <View style={st.icon}><Icon name={verticalIcon(tx.vertical)} size={22} color={palette.navy} /></View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={st.rowTitle} numberOfLines={2}>{title}</Text>
        {place ? <Text style={st.sub} numberOfLines={1}>{place}</Text> : null}
        <View style={st.pills}>
          {label ? <StatusLabel kind={r.evidence ? 'pending' : trackingKind({ ...r.tracking!, overdue: false })} label={label} /> : null}
          {r.tracking?.overdue ? <StatusLabel kind="error" label={t('overdue')} /> : null}
        </View>
      </View>
      <Text style={st.amount}>{amount}</Text>
    </Card>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: palette.neutralTint, alignItems: 'center', justifyContent: 'center' },
  pills: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap', marginTop: 2 },
  amount: { fontSize: fontSize.body + 1, fontWeight: '700', color: palette.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  // 36 px visibles + 4 px de hitSlop de chaque côté = 44 px de zone tactile.
  chip: { minHeight: 36, paddingHorizontal: 11, borderRadius: radius.pill, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card, justifyContent: 'center' },
  chipOn: { backgroundColor: palette.navy, borderColor: palette.navy },
  chipText: { fontSize: fontSize.small, fontWeight: '600', color: palette.ink },
  draftRow: { flexDirection: 'row', alignItems: 'stretch' },
  trash: { width: touchTarget, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: palette.line },
  rowTitle: { fontSize: fontSize.body + 1, fontWeight: '700', color: palette.ink },
  sub: { fontSize: fontSize.small, color: palette.muted },
});
