import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useEndScreen } from '@/features/nav/endScreen';
import { encodePresentation, presentationSecondsLeft } from '@diaspay/domain';
import type { PresentationQr } from '@diaspay/api-client';
import { fontSize, palette, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { api } from '@/state/api';
import { invalidateAll, useMyRequestsQuery } from '@/state/queries';
import { useSession } from '@/state/auth';
import { formatClock } from '@/lib/format';
import { needsRenewal, saleQr, saleStage } from '@/features/sale/model';
import { Banner, Button, Callout, EndMark, Lead, RoundButton, Screen, Title, TopBar, Tricolor } from '@/ui';
import { QrCode } from '@/ui/QrCode';
import { HEADING_FAMILY, Text, tabularNums } from '@/ui/text';

/**
 * F9-02 et F9-04 (lot E, T3) — Vente en cours, vue par le commerçant.
 *   - QR de présentation DPP1:<référence> : sans montant, nom ni lien ; usage unique ; compte à rebours, renouvelé
 *     automatiquement à l’expiration (l’ancien est révoqué par le serveur) ; « Annuler la vente ».
 *   - Le client l’a scanné : plus de QR, il décide dans son application.
 *   - Payée (temps réel) : « Vente payée », heure, reçu envoyé au client ; « Nouvelle vente ».
 *   - Refusée par le client : « Refaire la vente » (même montant, même détail).
 * Critères M-01, M-04, M-06.
 */
export default function SaleScreen() {
  const { trancheId } = useLocalSearchParams<{ trancheId: string }>();
  const { t, money, locale, errorText } = useI18n();
  const { session } = useSession();
  const q = useMyRequestsQuery();
  const refetch = q.refetch;   // stable (TanStack Query) : l’objet q change à chaque rendu (compte à rebours)
  const r = q.data?.find((x) => x.tranches[0]?.id === trancheId);
  const tr = r?.tranches[0];
  const stage = saleStage(r);
  const [qr, setQr] = useState<PresentationQr | undefined>(() => saleQr.get(trancheId));
  const [now, setNow] = useState(() => new Date());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const renewing = useRef(false);

  useEffect(() => {
    if (stage !== 'SHOW_QR') return;
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, [stage]);

  // La prise en charge par le client n’écrit que dans les parties de l’opération, que le temps réel ne suit pas : tant que
  // la vente attend (QR affiché ou client en train de décider), relecture toutes les 5 s en plus du temps réel.
  useEffect(() => {
    if (stage !== 'SHOW_QR' && stage !== 'SCANNED') return;
    const id = setInterval(() => { void refetch(); }, 5000);
    return () => clearInterval(id);
  }, [stage, refetch]);

  // Renouvellement automatique : QR absent (redémarrage) ou expiré.
  useEffect(() => {
    if (stage !== 'SHOW_QR' || renewing.current || !needsRenewal(qr, now)) return;
    renewing.current = true;
    api.issuePresentationQr(trancheId)
      .then((next) => { saleQr.set(trancheId, next); setQr(next); setError(null); })
      .catch((e) => { setError(errorText(e)); invalidateAll(); })
      .finally(() => { renewing.current = false; });
  }, [stage, qr, now, trancheId, errorText]);

  // Une vente qui n’affiche plus de QR n’en garde aucun en mémoire.
  useEffect(() => { if (stage !== 'SHOW_QR' && stage !== 'LOADING') saleQr.clear(trancheId); }, [stage, trancheId]);

  async function cancel() {
    if (!r || busy) return;
    setBusy(true); setError(null);
    try {
      await api.cancelOperation(r.txId);
      saleQr.clear(trancheId);
      invalidateAll();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const amount = tr ? money({ amountMinor: tr.amountMinor, currency: r!.currency }) : '';
  const merchant = session?.profile?.fullName ?? '';
  // correctifs-rc3 : vente payée, refusée ou annulée = écran de fin (onglet d’origine, retour système compris).
  const home = useEndScreen({}, stage === 'PAID' || stage === 'REJECTED' || stage === 'CANCELLED' || stage === 'CLOSED');
  const again = () => router.replace('/sale/new');
  const redo = () => router.replace({ pathname: '/sale/new', params: { amount: String(tr?.amountMinor ?? ''), detail: r?.purpose ?? '' } });

  if (stage === 'PAID') {
    return (
      <Screen background={palette.card} style={st.done} header={<TopBar onBack={home} />} footer={<Button icon="qr" label={t('newSale')} onPress={again} />}>
        <EndMark kind="success" />
        <Title center size={28}>{t('salePaid')}</Title>
        <Text style={[st.amountDone, tabularNums]}>{amount}</Text>
        {tr?.paidAt ? <Lead center>{t('salePaidAt', { time: formatClock(tr.paidAt, locale) })}</Lead> : null}
      </Screen>
    );
  }
  if (stage === 'REJECTED' || stage === 'CANCELLED' || stage === 'CLOSED') {
    const rejected = stage === 'REJECTED';
    return (
      <Screen background={palette.card} style={st.done} header={<TopBar onBack={home} />} footer={(
        <>
          {rejected ? <Button label={t('redoSale')} onPress={redo} /> : <Button label={t('newSale')} onPress={again} />}
          <Button tone="secondary" label={t('backHome')} onPress={home} />
        </>
      )}>
        <EndMark kind={rejected ? 'error' : 'navy'} icon="close" />
        <Title center size={28}>{rejected ? t('saleRejected') : t('saleCancelled')}</Title>
        <Text style={[st.amountDone, tabularNums]}>{amount}</Text>
        <Lead center>{rejected ? t('saleRejectedText') : t('saleClosedText')}</Lead>
      </Screen>
    );
  }

  const left = qr ? presentationSecondsLeft(qr.expiresAt, now) : 0;
  // F9-02 (charte v2) : écran bleu nuit, QR dans une carte blanche, liseré tricolore en bas.
  return (
    <Screen background={palette.navy} style={st.qrScreen} header={(
      <View style={st.head}>
        <RoundButton icon="back" tone="onNavy" accessibilityLabel={t('back')} onPress={home} />
        <Text style={st.headTitle} accessibilityRole="header">{stage === 'SCANNED' ? t('saleScanned') : t('showQrToCustomer')}</Text>
      </View>
    )} footer={stage === 'SHOW_QR'
      ? <Button tone="white" label={busy ? t('loading') : t('cancelSale')} onPress={() => void cancel()} disabled={busy} />
      : <Button tone="white" label={t('backHome')} onPress={home} />}>
      <View style={st.card}>
        {stage === 'SHOW_QR' ? (
          qr && left > 0
            ? <QrCode value={encodePresentation(qr.reference)} size={220} accessibilityLabel={t('qrA11y', { amount })} />
            : <View style={{ width: 220, height: 220, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={palette.navy} /></View>
        ) : null}
        <View style={{ alignItems: 'center' }}>
          <Text style={[st.amount, tabularNums]}>{amount}</Text>
          <Text style={st.merchant}>{merchant}</Text>
        </View>
      </View>
      {stage === 'SCANNED' ? <Callout tone="success" icon="check" text={t('saleScannedText')} /> : null}
      {stage === 'SHOW_QR' ? (
        <>
          <View style={st.renew} accessibilityLiveRegion="polite">
            <ActivityIndicator size="small" color={palette.yellow} accessibilityElementsHidden importantForAccessibility="no" />
            <Text style={st.renewText}>{qr && left > 0 ? t('qrRenewIn', { s: left }) : t('qrRenewing')}</Text>
          </View>
          <Text style={st.note}>{t('qrNoLink')}</Text>
        </>
      ) : null}
      {error ? <Banner tone="error" text={error} /> : null}
      <Tricolor height={5} style={st.stripe} />
    </Screen>
  );
}

const st = StyleSheet.create({
  qrScreen: { alignItems: 'center', gap: 18 },
  head: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headTitle: { flex: 1, fontFamily: HEADING_FAMILY, fontSize: 17, fontWeight: '600', color: palette.card },
  card: { backgroundColor: palette.card, borderRadius: 28, padding: 22, alignItems: 'center', gap: 14 },
  amount: { fontSize: 30, fontWeight: '700', color: palette.navy },
  merchant: { fontSize: 14, color: palette.muted, marginTop: 2 },
  renew: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: 14, borderRadius: 18, backgroundColor: semantic.scrimButton },
  renewText: { fontSize: fontSize.small, fontWeight: '600', color: palette.card },
  note: { fontSize: 14, lineHeight: 20, color: semantic.onPrimaryMuted, textAlign: 'center', paddingHorizontal: spacing.sm },
  stripe: { alignSelf: 'stretch', marginTop: spacing.sm },
  done: { flexGrow: 1, justifyContent: 'center', alignItems: 'stretch', gap: 18, paddingHorizontal: spacing.xxl },
  amountDone: { fontSize: 34, fontWeight: '700', color: palette.navy, textAlign: 'center' },
});
