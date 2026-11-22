import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { api } from '@/state/api';
import { useRequestViewQuery } from '@/state/queries';
import { decisionsOf } from '@/features/request/model';
import { QueryGate } from '@/ui/states';
import { Banner, Button, Icon, Screen, TopBar } from '@/ui';
import { showToast } from '@/ui/Toast';
import { Text } from '@/ui/text';

/**
 * F5-06 — Échéancier proposé : accepter le principe (une fois). Rappel : aucun paiement n’est autorisé à l’avance, chaque
 * échéance attendra un nouvel accord (P-10).
 */
export default function PlanPrinciple() {
  const { trancheId } = useLocalSearchParams<{ trancheId: string }>();
  const { t, money, shortDate, date, errorText } = useI18n();
  const q = useRequestViewQuery(trancheId);
  const v = q.data;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!v) return <Screen><TopBar title={t('planProposedTitle')} /><QueryGate query={q} rows={3}>{null}</QueryGate></Screen>;
  const canAccept = decisionsOf(v).acceptPlan;

  async function accept() {
    if (!v || busy) return;
    setBusy(true); setError(null);
    try {
      await api.acceptPlan(v.txId);
      showToast(t('planAccepted'));
      router.back();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen footer={canAccept ? (
      <>
        <Button label={t('planAcceptAction')} onPress={() => void accept()} disabled={busy} />
        <Button tone="text" label={t('later')} onPress={() => router.back()} />
      </>
    ) : undefined}>
      <TopBar title={t('planProposedTitle')} />
      <Text style={st.question} accessibilityRole="header">{canAccept ? t('planQuestion') : t('planHeading')}</Text>
      <View accessibilityRole="list">
        {v.plan.tranches.map((r, i) => {
          const current = r.id === v.trancheId;
          const when = current ? t('planNow') : r.dueDate ? shortDate(r.dueDate) : r.scheduledFor ? shortDate(r.scheduledFor) : '';
          return (
            <View key={r.id} style={st.item}>
              <View style={st.rail}>
                <View style={[st.dot, current ? st.dotOn : null]} />
                {i < v.plan.tranches.length - 1 ? <View style={st.line} /> : null}
              </View>
              <View style={{ flex: 1, paddingBottom: spacing.lg }}>
                <Text style={[st.itemTitle, current ? null : st.itemFuture]}>
                  {t('planItem', { n: r.seq, amount: money({ amountMinor: r.amountMinor, currency: v.currency }) })}
                </Text>
                {when ? <Text style={st.when}>{when}</Text> : null}
              </View>
            </View>
          );
        })}
      </View>
      <View style={st.note}>
        <Icon name="alert" size={18} color={palette.greenDark} />
        <Text style={st.noteText}>{t('planNoAdvance')}</Text>
      </View>
      {v.plan.acceptedAt ? <Banner tone="active" text={t('planAcceptedOn', { date: date(v.plan.acceptedAt) })} /> : null}
      {error ? <Banner tone="error" text={error} /> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  question: { fontSize: 26, fontWeight: '800', color: palette.ink, lineHeight: 32 },
  item: { flexDirection: 'row', gap: spacing.md },
  rail: { alignItems: 'center', width: 22 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2.5, borderColor: palette.disabled, backgroundColor: '#FFFFFF', marginTop: 3 },
  dotOn: { borderColor: palette.green, borderWidth: 4 },
  line: { flex: 1, width: 2, backgroundColor: palette.line, marginTop: 2 },
  itemTitle: { fontSize: fontSize.body + 2, fontWeight: '700', color: palette.ink },
  itemFuture: { fontWeight: '500', color: palette.muted },
  when: { fontSize: fontSize.small, color: palette.muted, marginTop: 2 },
  note: { flexDirection: 'row', gap: spacing.sm, backgroundColor: palette.greenTint, borderRadius: radius.lg, padding: spacing.lg },
  noteText: { flex: 1, fontSize: fontSize.body, lineHeight: 22, color: palette.greenDark },
});
