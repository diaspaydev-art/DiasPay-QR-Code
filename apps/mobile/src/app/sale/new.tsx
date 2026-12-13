import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SALE_DETAIL_MAX, SALE_DETAIL_MIN } from '@diaspay/domain';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { api } from '@/state/api';
import { invalidateAll, useEnrolmentQuery } from '@/state/queries';
import { useSession } from '@/state/auth';
import { AmountField } from '@/features/need/AmountField';
import { saleQr } from '@/features/sale/model';
import { Avatar, Banner, Button, Callout, Chip, Field, Group, Screen, TopBar } from '@/ui';
import { initials } from '@/lib/format';
import { Text } from '@/ui/text';

/**
 * F9-01 (lot E, T3) — Nouvelle vente : montant (FCFA) et détail, puis « Afficher le QR ». La vente est soumise aussitôt
 * avec son premier QR de présentation (create_sale). Tout compte N2 ou N3 vend (K8) ; en dessous, refus du serveur
 * (ENROLMENT_REQUIRED) et l’écran oriente vers les niveaux. « Refaire la vente » rouvre cet écran avec le même montant
 * et le même détail (paramètres amount et detail). Critère M-01.
 */
export default function NewSale() {
  const { t, errorText } = useI18n();
  const { session } = useSession();
  const params = useLocalSearchParams<{ amount?: string; detail?: string }>();
  const level = useEnrolmentQuery().data?.level ?? 'N0';
  const allowed = level === 'N2' || level === 'N3';
  const [amount, setAmount] = useState<number | undefined>(() => {
    const n = Number(params.amount);
    return Number.isInteger(n) && n > 0 ? n : undefined;
  });
  const [detail, setDetail] = useState(params.detail ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const len = detail.trim().length;
  const ready = allowed && !!amount && len >= SALE_DETAIL_MIN && len <= SALE_DETAIL_MAX;

  async function show() {
    if (!ready || busy) return;
    setBusy(true); setError(null);
    try {
      const sale = await api.createSale({ amountMinor: amount!, detail });
      saleQr.set(sale.trancheId, sale.qr);
      invalidateAll();
      router.replace(`/sale/${sale.trancheId}`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen footer={
      <Button icon="qr" label={busy ? t('loading') : t('showSaleQr')} onPress={() => void show()} disabled={!ready || busy} />
    }>
      <TopBar title={t('newSale')} />
      <Group>
        <View style={st.merchant}>
          <Avatar initials={initials(session?.profile?.fullName ?? '')} size={44} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={st.name}>{session?.profile?.fullName ?? ''}</Text>
            {allowed ? <Chip kind="active" icon="shieldok" label={t('merchantVerified', { level })} /> : null}
          </View>
        </View>
      </Group>
      {!allowed ? (
        <View style={{ gap: spacing.sm }}>
          <Banner tone="error" text={t('merchantLevelRequired')} />
          <Button tone="secondary" label={t('seeLevels')} onPress={() => router.push('/levels')} />
        </View>
      ) : null}
      <AmountField large label={t('amountFcfa')} value={amount} currency="XAF" onChange={setAmount} />
      <Field label={t('saleDetail')} value={detail} onChangeText={setDetail} maxLength={SALE_DETAIL_MAX} />
      <Callout text={t('saleHint')} />
      {error ? <Banner tone="error" text={error} /> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  merchant: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 14, paddingHorizontal: spacing.lg },
  name: { fontSize: fontSize.body, fontWeight: '700', color: palette.ink },
});
