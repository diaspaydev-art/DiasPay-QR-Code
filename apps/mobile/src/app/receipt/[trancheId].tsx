import { useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useEndScreen, useExitTo } from '@/features/nav/endScreen';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { Receipt } from '@diaspay/api-client';
import { palette, spacing } from '@diaspay/ui-tokens';
import { useI18n, verticalLabel } from '@/i18n';
import { useReceiptQuery, useRequestViewQuery, useTransactions } from '@/state/queries';
import { getCurrentUser } from '@/state/api';
import { useSession } from '@/state/auth';
import { placeIn } from '@diaspay/api-client';
import { receiptHtml, receiptRows, receiptShareText } from '@/features/receipt/receipt';
import { receiptLogoSrc } from '@/features/receipt/logo';
import type { ReceiptExtra, ReceiptFormat, ReceiptLabels } from '@/features/receipt/receipt';
import { Banner, Button, Callout, Chip, EndMark, KeyValueCard, Screen, TopBar } from '@/ui';
import { Text, tabularNums } from '@/ui/text';

/** H7 — Reçu d’une tranche payée (règlement direct) ou débloquée (conditionnel) : vérification réelle du journal chaîné, export PDF et partage. */
export default function ReceiptScreen() {
  const { trancheId, end } = useLocalSearchParams<{ trancheId: string; end?: string }>();
  const { t, locale, money, date, errorText } = useI18n();
  // correctifs-rc3 : ouvert juste après le paiement (end=1), le reçu est un écran de fin : retour système et balayage
  // mènent à l’onglet d’origine. « Retour » ramène à la demande (pas un formulaire : contestation possible), comme avant.
  const leave = useEndScreen({}, end === '1');
  const exitTo = useExitTo();
  const txs = useTransactions();
  const rq = useReceiptQuery(trancheId);
  const receipt: Receipt | null = rq.data ?? null;
  const [actionError, setError] = useState<string | null>(null);
  const error = actionError ?? (rq.error ? errorText(rq.error) : null);

  const tx = txs.find((x) => x.tranches.some((r) => r.id === trancheId));
  // Lot C (T6) : « Demandé par » (P-11) : nom vérifié lu par le payeur ; l’initiateur, c’est lui-même.
  const place = tx ? placeIn(tx, getCurrentUser()?.id) : null;
  const view = useRequestViewQuery(place?.payer ? trancheId : undefined);
  const { session } = useSession();
  const extra: ReceiptExtra = { requesterName: place?.initiator ? session?.profile?.fullName : view.data?.requester.name };
  const tr = tx?.tranches.find((r) => r.id === trancheId);
  const subtitle = tx && tr ? t('receiptSubtitle', { n: tr.seq, type: verticalLabel(tx.vertical, locale) }) : '';
  const labels: ReceiptLabels = {
    // Règlement direct : reçu dès le paiement ; conditionnel : à la libération des fonds.
    title: tx?.settlementMode === 'CONDITIONAL' ? t('trancheReleased') : t('tranchePaid'),
    date: t('receiptDate'), payer: t('payerWord'), provider: t('providerLabel'), purpose: t('purpose'),
    requestedBy: t('requestedBy'), reference: t('reference'), fingerprint: t('fingerprint'), verified: t('auditVerified'), notVerified: t('auditNotVerified'),
    heading: t('receiptTitle'), subtitle, footer: t('receiptFooter'),
  };
  const fmt: ReceiptFormat = {
    money: (amountMinor, currency) => money({ amountMinor, currency }),
    dateTime: (iso) => `${date(iso)}, ${new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))}`,
  };

  async function exportPdf() {
    if (!receipt) return;
    setError(null);
    const html = receiptHtml(receipt, labels, fmt, locale, { ...extra, logoSrc: await receiptLogoSrc() });
    try {
      if (Platform.OS === 'web') {
        // Web : expo-print imprime la page courante ; on ouvre le reçu seul et on lance l’impression (« Enregistrer en PDF »).
        const w = window.open('', '_blank');
        if (!w) { setError(t('pdfUnavailable')); return; }
        w.document.write(html);
        w.document.close();
        w.focus();
        w.print();
        return;
      }
      const { uri } = await Print.printToFileAsync({ html });
      if (!(await Sharing.isAvailableAsync())) { setError(t('pdfUnavailable')); return; }
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: labels.heading });
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function share() {
    if (!receipt) return;
    try { await Share.share({ message: receiptShareText(receipt, labels, fmt, extra) }); } catch (e) { setError(errorText(e)); }
  }

  return (
    <Screen footer={receipt ? (
      <>
        <Button tone="secondary" icon="doc" label={t('exportPdf')} onPress={() => void exportPdf()} />
        <Button label={t('discoverHome')} onPress={() => exitTo({ tab: 'home' })} />
        <Button tone="text" small label={t('shareText')} onPress={() => void share()} />
      </>
    ) : undefined}>
      <TopBar title={t('receiptTitle')} subtitle={subtitle} {...(end === '1' ? { onBack: leave.previous } : {})} />
      {receipt ? (
        <>
          <View style={st.hero}>
            <EndMark kind="success" />
            <Text style={[st.amount, tabularNums]} accessibilityRole="header">{money({ amountMinor: receipt.amountMinor, currency: receipt.currency })}</Text>
            <Chip center kind="active" icon="check" label={t('trancheReleased')} />
          </View>
          <KeyValueCard rows={receiptRows(receipt, labels, fmt, extra)} />
          {receipt.chainValid ? <Callout tone="success" icon="shieldok" text={t('auditVerifiedLong')} /> : <Banner tone="error" text={t('auditNotVerified')} />}
        </>
      ) : null}
      {error ? <Banner tone="error" text={error} /> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  hero: { alignItems: 'center', gap: 10, paddingTop: spacing.xs },
  amount: { fontSize: 32, lineHeight: 38, fontWeight: '700', color: palette.navy },
});
