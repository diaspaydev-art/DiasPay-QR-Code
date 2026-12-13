import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { fontSize, palette, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { api } from '@/state/api';
import { invalidateAll, useRequestViewQuery } from '@/state/queries';
import { initials } from '@/lib/format';
import { storeDecisionState } from '@/features/store/reader';
import { QueryGate } from '@/ui/states';
import { Avatar, Banner, Button, Callout, Chip, Hero, KeyValueCard, Screen, TopBar } from '@/ui';
import { Text, tabularNums } from '@/ui/text';

/**
 * F9-03 (lot E, T4) — Le client décide, après une prise en charge valide. Commerçant (nom, identité vérifiée), montant et
 * détail viennent de l’espace de vérification du payeur (lot C, getRequestView), jamais du QR. « Payer » ouvre le parcours
 * de paiement du lot C (moyen, devis, autorisation, reçu) ; « Refuser » = rejectRequest avec le motif OTHER, sans
 * précision (décision 4) : le commerçant voit « Refusée par le client » ; le client garde l’écran avec la confirmation du
 * refus, jusqu’à « Retour à l’accueil ». Critères M-02, M-03, M-05.
 */
export default function StoreDecision() {
  const { trancheId } = useLocalSearchParams<{ trancheId: string }>();
  const { t, money, errorText } = useI18n();
  const q = useRequestViewQuery(trancheId);
  const v = q.data;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refusedHere, setRefusedHere] = useState(false);
  const marked = useRef(false);

  useEffect(() => {
    if (!v || marked.current) return;
    marked.current = true;
    void api.markReceived(v.trancheId).catch(() => undefined);   // première ouverture journalisée (REQUEST_VIEWED)
  }, [v]);

  async function refuse() {
    if (!v || busy) return;
    setBusy(true); setError(null);
    try {
      await api.rejectRequest(v.trancheId, 'OTHER');
      // Confirmation durable : l’écran reste affiché avec le refus, jusqu’à « Retour à l’accueil ».
      setRefusedHere(true);
      invalidateAll();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const amount = v ? money({ amountMinor: v.amountMinor, currency: v.currency }) : '';
  const name = v?.requester.name ?? '';
  const verified = v?.requester.level === 'N2' || v?.requester.level === 'N3';
  const state = storeDecisionState(v?.status, refusedHere);
  const open = state === 'OPEN';
  return (
    <Screen footer={v ? (
      open ? (
        <View style={{ gap: spacing.sm }}>
          <Button icon="lock" label={t('payAmount', { amount })} onPress={() => router.push(`/pay/${v.trancheId}`)} disabled={busy} />
          <Button tone="text" small label={busy ? t('loading') : t('storeRefuse')} onPress={() => void refuse()} disabled={busy} />
        </View>
      ) : state === 'PAID' ? <Button label={t('viewReceipt')} onPress={() => router.push(`/receipt/${v.trancheId}`)} />
        : state === 'PAYING' ? <Button label={t('paymentPendingTitle')} onPress={() => router.push(`/pay/status/${v.trancheId}`)} />
        : <Button tone="secondary" label={t('backHome')} onPress={() => router.replace('/home')} />
    ) : undefined}>
      <TopBar title={t('storePayTitle')} onBack={() => router.replace('/home')} />
      <QueryGate query={q} rows={3}>
        {v ? (
          <>
            <Hero>
              <View style={st.who}>
                <Avatar initials={initials(name)} size={44} bg={palette.card} fg={palette.navy} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={st.name}>{name}</Text>
                  <Text style={st.onNavy}>{t('storeMerchant')}</Text>
                </View>
                {verified ? <Chip kind="active" icon="shieldok" label={t('identityVerified')} /> : null}
              </View>
              <View>
                <Text style={[st.amount, tabularNums]} accessibilityRole="header">{amount}</Text>
                <Text style={st.onNavy}>{v.purpose}</Text>
              </View>
            </Hero>
            <KeyValueCard rows={[[t('storePaidTo'), name]]} />
            {open ? <Callout icon="shieldok" text={t('storeServerNote')} />
              : state === 'REFUSED' ? <Banner tone="active" text={t('storeRefused')} />
              : <Banner tone="pending" text={t('storeNotOpen')} />}
          </>
        ) : null}
      </QueryGate>
      {error ? <Banner tone="error" text={error} /> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { fontSize: fontSize.body, fontWeight: '700', color: palette.card },
  onNavy: { fontSize: fontSize.small, color: semantic.onPrimaryMuted, marginTop: 2 },
  amount: { fontSize: 34, lineHeight: 40, fontWeight: '700', color: palette.card },
});
