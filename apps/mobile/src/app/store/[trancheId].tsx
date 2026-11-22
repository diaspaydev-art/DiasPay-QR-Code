import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { api } from '@/state/api';
import { invalidateAll, useRequestViewQuery } from '@/state/queries';
import { initials } from '@/lib/format';
import { QueryGate } from '@/ui/states';
import { showToast } from '@/ui/Toast';
import { Banner, Button, Icon, Row, Screen, TopBar } from '@/ui';
import { Text } from '@/ui/text';

/**
 * F9-03 (lot E, T4) — Le client décide, après une prise en charge valide. Commerçant (nom, identité vérifiée), montant et
 * détail viennent de l’espace de vérification du payeur (lot C, getRequestView), jamais du QR. « Payer » ouvre le parcours
 * de paiement du lot C (moyen, devis, autorisation, reçu) ; « Refuser » = rejectRequest avec le motif OTHER, sans
 * précision (décision 4) : le commerçant voit « Refusée par le client ». Critères M-02, M-03, M-05.
 */
export default function StoreDecision() {
  const { trancheId } = useLocalSearchParams<{ trancheId: string }>();
  const { t, money, errorText } = useI18n();
  const q = useRequestViewQuery(trancheId);
  const v = q.data;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
      invalidateAll();
      showToast(t('storeRefused'));
      router.replace('/home');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const amount = v ? money({ amountMinor: v.amountMinor, currency: v.currency }) : '';
  const name = v?.requester.name ?? '';
  const verified = v?.requester.level === 'N2' || v?.requester.level === 'N3';
  const open = v?.status === 'SUBMITTED';
  return (
    <Screen footer={v ? (
      open ? (
        <View style={{ gap: spacing.sm }}>
          <Button label={t('payAmount', { amount })} onPress={() => router.push(`/pay/${v.trancheId}`)} disabled={busy} />
          <Button tone="text" label={busy ? t('loading') : t('storeRefuse')} onPress={() => void refuse()} disabled={busy} />
        </View>
      ) : v.status === 'PAID' ? <Button label={t('viewReceipt')} onPress={() => router.push(`/receipt/${v.trancheId}`)} />
        : v.status === 'ACCEPTED' ? <Button label={t('paymentPendingTitle')} onPress={() => router.push(`/pay/status/${v.trancheId}`)} />
        : <Button tone="secondary" label={t('backHome')} onPress={() => router.replace('/home')} />
    ) : undefined}>
      <TopBar title={t('storePayTitle')} onBack={() => router.replace('/home')} />
      <QueryGate query={q} rows={3}>
        {v ? (
          <>
            <View style={st.who}>
              <View style={st.avatar}><Text style={st.avatarText}>{initials(name)}</Text></View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={st.name}>{name}</Text>
                <Text style={st.sub}>{t('storeMerchant')}</Text>
                {verified ? (
                  <View style={st.verified}>
                    <Icon name="shield" size={16} color={palette.green} />
                    <Text style={st.verifiedText}>{t('identityVerified')}</Text>
                  </View>
                ) : null}
              </View>
            </View>
            <View>
              <Text style={st.amount}>{amount}</Text>
              <Text style={st.sub}>{v.purpose}</Text>
            </View>
            <Row label={t('storePaidTo')} value={name} />
            {open ? (
              <View style={st.note}>
                <Icon name="shield" size={18} color={palette.green} />
                <Text style={st.noteText}>{t('storeServerNote')}</Text>
              </View>
            ) : <Banner tone="pending" text={t('storeNotOpen')} />}
          </>
        ) : null}
      </QueryGate>
      {error ? <Banner tone="error" text={error} /> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#ECEDEA', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: fontSize.body + 2, fontWeight: '700', color: palette.ink },
  name: { fontSize: fontSize.body + 4, fontWeight: '700', color: palette.ink },
  sub: { fontSize: fontSize.body, color: palette.muted },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  verifiedText: { fontSize: fontSize.body, fontWeight: '700', color: palette.green },
  amount: { fontSize: 40, fontWeight: '800', color: palette.ink, letterSpacing: -0.5 },
  note: { flexDirection: 'row', gap: spacing.sm, padding: spacing.lg, borderRadius: 14, backgroundColor: palette.greenTint },
  noteText: { flex: 1, fontSize: fontSize.body, lineHeight: 22, color: palette.ink },
});
