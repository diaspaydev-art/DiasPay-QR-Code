import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { encodePresentation, presentationSecondsLeft } from '@diaspay/domain';
import type { PresentationQr } from '@diaspay/api-client';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { api } from '@/state/api';
import { invalidateAll, useMyRequestsQuery } from '@/state/queries';
import { useSession } from '@/state/auth';
import { formatClock } from '@/lib/format';
import { needsRenewal, saleQr, saleStage } from '@/features/sale/model';
import { Banner, Button, Icon, Screen, TopBar } from '@/ui';
import { QrCode } from '@/ui/QrCode';
import { Text } from '@/ui/text';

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
  const home = () => router.replace('/home');
  const again = () => router.replace('/sale/new');
  const redo = () => router.replace({ pathname: '/sale/new', params: { amount: String(tr?.amountMinor ?? ''), detail: r?.purpose ?? '' } });

  if (stage === 'PAID') {
    return (
      <Screen footer={<Button label={t('newSale')} onPress={again} />}>
        <View style={st.done}>
          <View style={[st.badge, { backgroundColor: palette.navy }]}><Icon name="check" size={40} color={palette.card} /></View>
          <Text style={st.title} accessibilityRole="header">{t('salePaid')}</Text>
          <Text style={st.amount}>{amount}</Text>
          {tr?.paidAt ? <Text style={st.sub}>{t('salePaidAt', { time: formatClock(tr.paidAt, locale) })}</Text> : null}
        </View>
      </Screen>
    );
  }
  if (stage === 'REJECTED' || stage === 'CANCELLED' || stage === 'CLOSED') {
    const rejected = stage === 'REJECTED';
    return (
      <Screen footer={
        <View style={{ gap: spacing.sm }}>
          {rejected ? <Button label={t('redoSale')} onPress={redo} /> : <Button label={t('newSale')} onPress={again} />}
          <Button tone="secondary" label={t('backHome')} onPress={home} />
        </View>
      }>
        <View style={st.done}>
          <View style={[st.badge, { backgroundColor: palette.muted }]}><Icon name="close" size={36} color={palette.card} /></View>
          <Text style={st.title} accessibilityRole="header">{rejected ? t('saleRejected') : t('saleCancelled')}</Text>
          <Text style={st.amount}>{amount}</Text>
          <Text style={st.sub}>{rejected ? t('saleRejectedText') : t('saleClosedText')}</Text>
        </View>
      </Screen>
    );
  }

  const left = qr ? presentationSecondsLeft(qr.expiresAt, now) : 0;
  return (
    <Screen footer={stage === 'SHOW_QR'
      ? <Button tone="secondary" label={busy ? t('loading') : t('cancelSale')} onPress={() => void cancel()} disabled={busy} />
      : <Button tone="secondary" label={t('backHome')} onPress={home} />}>
      <TopBar title={stage === 'SCANNED' ? t('saleScanned') : t('showQrToCustomer')} onBack={home} />
      <View>
        <Text style={st.amount}>{amount}</Text>
        <Text style={st.sub}>{merchant}</Text>
      </View>
      {stage === 'SCANNED' ? (
        <Banner tone="active" text={t('saleScannedText')} />
      ) : stage === 'SHOW_QR' ? (
        <>
          <View style={st.qrBox}>
            {qr && left > 0
              ? <QrCode value={encodePresentation(qr.reference)} size={240} accessibilityLabel={t('qrA11y', { amount })} />
              : <View style={{ width: 240, height: 240 }} />}
          </View>
          <View style={st.renew}>
            <Icon name="retry" size={18} color={palette.muted} />
            <Text style={st.sub}>{qr && left > 0 ? t('qrRenewIn', { s: left }) : t('qrRenewing')}</Text>
          </View>
          <View style={st.note}>
            <Icon name="shield" size={18} color={palette.navy} />
            <Text style={st.noteText}>{t('qrNoLink')}</Text>
          </View>
        </>
      ) : null}
      {error ? <Banner tone="error" text={error} /> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  amount: { fontSize: 40, fontWeight: '800', color: palette.ink, letterSpacing: -0.5 },
  sub: { fontSize: fontSize.body, color: palette.muted },
  qrBox: { alignSelf: 'center', padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card },
  renew: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  note: { flexDirection: 'row', gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: palette.sky },
  noteText: { flex: 1, fontSize: fontSize.body, lineHeight: 22, color: palette.ink },
  done: { flex: 1, justifyContent: 'center', gap: spacing.md, paddingTop: 120 },
  badge: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 30, fontWeight: '800', color: palette.ink },
});
