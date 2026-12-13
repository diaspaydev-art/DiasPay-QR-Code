import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/ui/text';
import { router, useLocalSearchParams } from 'expo-router';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n, verticalLabel } from '@/i18n';
import { api } from '@/state/api';
import { useTransactions } from '@/state/queries';
import { Banner, Button, Field, IconTile, KeyValueCard, RadioCards, Screen, Small, TopBar } from '@/ui';
import { verticalIcon } from '@/features/requests/RequestRow';

const REASON_CODES = ['NOT_DELIVERED', 'INCOMPLETE', 'WRONG_AMOUNT', 'OTHER'] as const;

export default function Dispute() {
  const { trancheId } = useLocalSearchParams<{ trancheId: string }>();
  const { t, locale, money, dateTime, errorText } = useI18n();
  const txs = useTransactions();
  const reasons = [t('reasonNone'), t('reasonPartial'), t('reasonAmount'), t('reasonOther')];
  const [reason, setReason] = useState(0);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const tx = txs.find((x) => x.tranches.some((r) => r.id === trancheId));
  const tr = tx?.tranches.find((r) => r.id === trancheId);
  if (!tx || !tr) return <Screen><TopBar title={t('notFound')} /></Screen>;

  async function submit() {
    if (!tr) return;
    try {
      // Motif : code stable (traduit à l’affichage) ; description : texte saisi.
      await api.openDispute(tr.id, REASON_CODES[reason] ?? 'OTHER', text);
      router.back();
    } catch (e) {
      setError(errorText(e));
    }
  }

  const rows: Array<[string, string]> = [[t('providerLabel'), tx.providerName]];
  // Délai de contestation : déblocage conditionnel seulement.
  if (tx.settlementMode === 'CONDITIONAL' && tr.contestEndsAt) rows.push([t('contestPossibleUntil'), dateTime(tr.contestEndsAt)]);
  return (
    <Screen footer={<><Button icon="flag" label={t('openDisputeAction')} onPress={submit} /><Button tone="text" small label={t('cancel')} onPress={() => router.back()} /></>}>
      <TopBar title={t('openDispute')} />
      <View style={st.summary}>
        <IconTile name={verticalIcon(tx.vertical)} bg={palette.card} />
        <Text style={st.summaryText}>{`${verticalLabel(tx.vertical, locale)}, ${t('trancheN', { n: tr.seq }).toLowerCase()}, ${money({ amountMinor: tr.amountMinor, currency: tx.amount.currency })}`}</Text>
      </View>
      <KeyValueCard rows={rows} />
      <RadioCards accessibilityLabel={t('reason')} value={reason === null ? null : String(reason)} onChange={(k) => setReason(Number(k))}
        options={reasons.map((r, i) => ({ key: String(i), title: r }))} />
      <Field label={t('describe')} value={text} onChangeText={setText} placeholder={t('min10')} multiline />
      {/* Ajout de pièces à un litige : hors périmètre du lot (maquette H9). */}
      <View style={st.join} accessible accessibilityRole="button" aria-disabled accessibilityLabel={`${t('joinPiece')}, ${t('soon')}`}>
        <Text style={st.joinText}>+ {t('joinPiece')} · {t('soon')}</Text>
      </View>
      {/* Lot X version 2 : avant paiement, la tranche est suspendue ; après paiement, le paiement reste exécuté (K7). */}
      <Small>{tr.status === 'PAID' || tr.status === 'REFUNDED' ? t('disputePaidNote') : t('disputeBanner')}</Small>
      {error ? <Banner text={error} tone="error" /> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: palette.sky, borderRadius: radius.card, paddingVertical: spacing.md, paddingHorizontal: 14 },
  summaryText: { flex: 1, fontSize: 14, fontWeight: '600', color: palette.ink },
  join: { minHeight: 48, borderWidth: 1.5, borderStyle: 'dashed', borderColor: palette.fieldLine, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  joinText: { fontSize: fontSize.small, fontWeight: '600', color: palette.muted },
});
