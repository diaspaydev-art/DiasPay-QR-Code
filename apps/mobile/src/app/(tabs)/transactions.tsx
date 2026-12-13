import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text, tabularNums } from '@/ui/text';
import { router, useLocalSearchParams } from 'expo-router';
import { filterTransactions } from '@diaspay/api-client';
import type { Transaction, TxFilter } from '@diaspay/api-client';
import type { NeedDraft } from '@diaspay/domain';
import { fontSize, palette, radius, spacing, touchTarget } from '@diaspay/ui-tokens';
import type { ReactNode } from 'react';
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
import { SectionTitle } from '@/features/profile/rows';
import { isTxTabFilter, txRow } from '@/features/tx/row';
import type { Key } from '@/i18n/messages';
import { Chip, Group, Icon, ListItem, Screen, TopBar } from '@/ui';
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

  // F3-02 (charte v2) : en « Toutes », les opérations sont rangées par place (à payer, envoyées, autres).
  const rows = txs.map((tx) => ({ tx, place: txRow(tx, uid, new Date()).place.kind }));
  const toPay = rows.filter((r) => r.place === 'TO_PAY').map((r) => r.tx);
  const sent = rows.filter((r) => r.place === 'SENT' || r.place === 'SENT_TO').map((r) => r.tx);
  const other = rows.filter((r) => !['TO_PAY', 'SENT', 'SENT_TO'].includes(r.place)).map((r) => r.tx);
  const draftRows = filter === 'ALL' ? drafts.map((d, i) => <DraftRow key={d.id} d={d} last={i === drafts.length - 1 && sent.length === 0} onResume={resume} onDelete={setToDelete} />) : [];
  const section = (title: string | null, list: Transaction[], before: ReactNode[] = []) => (list.length + before.length === 0 ? null : (
    <View style={{ gap: spacing.sm }}>
      {title ? <SectionTitle>{title}</SectionTitle> : null}
      <Group>
        {before}
        {list.map((tx, i) => <TxRow key={tx.id} tx={tx} uid={uid} last={i === list.length - 1} />)}
      </Group>
    </View>
  ));

  return (
    <Screen refreshing={q.isRefetching || dq.isRefetching} onRefresh={() => { void q.refetch(); void dq.refetch(); }}>
      <TopBar title={t('tabTx')} hideBack />
      {/* Filtres en pastilles (F3-02) : contour, pastille active bleu nuit. */}
      <View style={st.chips} accessibilityRole="radiogroup" accessibilityLabel={t('filter')}>
        {filters.map(([k, label]) => {
          const on = k === filter;
          return (
            <Pressable key={k} accessibilityRole="radio" aria-checked={on} onPress={() => setFilter(k)} hitSlop={3}
              style={[st.chip, on ? st.chipOn : null]}>
              <Text style={[st.chipText, on ? { color: palette.card } : null]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {/* Lot D (T3) : « Envoyées » = tableau de bord du demandeur (P4) : trois groupes, libellés du Dr, « En retard ». */}
      {filter === 'SENT' ? <RequesterDashboard focus={params.focus} /> : (
      <QueryGate query={q} rows={4}>
        {filter === 'TO_PAY' ? section(null, txs) : (
          <>
            {section(t('sectionToPay'), toPay)}
            {section(t('sectionSent'), sent, draftRows)}
            {section(t('sectionOther'), other)}
          </>
        )}
        {txs.length === 0 && (filter !== 'ALL' || drafts.length === 0) ? <Text style={st.sub}>{t(filter === 'TO_PAY' ? 'noTxToPay' : 'noTx')}</Text> : null}
      </QueryGate>
      )}

      <Dialog visible={toDelete !== null} danger title={t('deleteDraft')}
        message={t('deleteDraftConfirm')}
        confirmLabel={t('delete')} cancelLabel={t('cancel')} onCancel={() => setToDelete(null)}
        onConfirm={() => { if (toDelete) void api.deleteDraft(toDelete.id).then(() => removeLocalDraft(toDelete.id)).catch((e) => showToast(errorText(e))); setToDelete(null); }} />
    </Screen>
  );
}

/** Brouillon (« Toutes ») : reprise au clic ; suppression à part (décision D4 : jamais pour une correction de dossier audité). */
function DraftRow({ d, last, onResume, onDelete }: { d: NeedDraft; last: boolean; onResume: (d: NeedDraft) => void; onDelete: (d: NeedDraft) => void }) {
  const { t, locale, money, date } = useI18n();
  const title = d.vertical ? `${verticalLabel(d.vertical, locale)} · ${d.purpose?.trim() || t('untitledDraft')}` : t('untitledDraft');
  const amount = d.amountMinor ? money({ amountMinor: d.amountMinor, currency: d.currency ?? 'XAF' }) : '';
  const step = t('stepOf', { n: stepIndex(d.step ?? 'type'), total: STEP_COUNT });
  return (
    <View style={[st.draftRow, last ? null : st.sep]}>
      <View style={{ flex: 1 }}>
        <ListItem icon={d.vertical ? verticalIcon(d.vertical) : 'doc'} title={title} last onPress={() => onResume(d)}
          sub={[amount, step, t('draftUpdated', { date: date(d.updatedAt) })].filter(Boolean).join(' · ')}
          chip={<Chip kind="draft" label={d.correctionOf ? `${t('txDraft')} · ${t('correctionLabel')}` : t('txDraft')} />}
          accessibilityLabel={`${title}, ${t('txDraft')}, ${step}. ${t('resume')}`} />
      </View>
      {d.correctionOf ? null : (
        <Pressable accessibilityRole="button" accessibilityLabel={`${t('deleteDraft')} : ${title}`} onPress={() => onDelete(d)} style={st.trash}>
          <Icon name="close" size={18} color={palette.muted} />
        </Pressable>
      )}
    </View>
  );
}

/**
 * Ligne d’une opération (F3-02) : icône du type, « Scolarité, échéance 1 sur 3 » (ou « Loyer, objet »), place de l’utilisateur
 * (« À payer par vous », « Envoyée à … »), pastille de suivi du Dr et « En retard » à part, montant de l’échéance à droite.
 */
function TxRow({ tx, uid, last }: { tx: Transaction; uid: string | undefined; last?: boolean }) {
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
    <ListItem icon={verticalIcon(tx.vertical)} title={title} sub={place || undefined} last={last} onPress={() => router.push(openRoute(tx, uid))}
      accessibilityLabel={[title, place, label, r.tracking?.overdue ? t('overdue') : '', amount].filter(Boolean).join(', ')}
      chip={label || r.tracking?.overdue ? (
        <View style={st.pills}>
          {label ? <Chip kind={r.evidence ? 'pending' : trackingKind({ ...r.tracking!, overdue: false })} label={label} /> : null}
          {r.tracking?.overdue ? <Chip kind="error" icon="warn" label={t('overdue')} /> : null}
        </View>
      ) : undefined}
      right={<Text style={[st.amount, tabularNums]}>{amount}</Text>} />
  );
}

const st = StyleSheet.create({
  pills: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  amount: { fontSize: fontSize.body, fontWeight: '700', color: palette.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // 38 px visibles + 3 px de hitSlop de chaque côté = 44 px de zone tactile.
  chip: { minHeight: 38, paddingHorizontal: spacing.lg, borderRadius: radius.pill, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card, justifyContent: 'center' },
  chipOn: { backgroundColor: palette.navy, borderColor: palette.navy },
  chipText: { fontSize: 14, fontWeight: '600', color: palette.navy },
  draftRow: { flexDirection: 'row', alignItems: 'stretch' },
  sep: { borderBottomWidth: 1, borderBottomColor: palette.divider },
  trash: { width: touchTarget, alignItems: 'center', justifyContent: 'center' },
  sub: { fontSize: fontSize.small, color: palette.muted, paddingVertical: spacing.md },
});
