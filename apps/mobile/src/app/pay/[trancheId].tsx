import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { payerCurrency } from '@diaspay/domain';
import type { Currency, PaymentMethod } from '@diaspay/domain';
import { newUuid } from '@diaspay/api-client';
import type { PaymentQuote } from '@diaspay/api-client';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { api } from '@/state/api';
import { useSession } from '@/state/auth';
import { useRequestViewQuery } from '@/state/queries';
import { verifyOwner } from '@/lib/biometric';
import { deviceAuthMessageKey } from '@/lib/deviceAuth';
import { ConfirmSheet } from '@/features/request/ConfirmSheet';
import { StepUpSheet } from '@/features/request/StepUpSheet';
import { inverseRate, mmss, payRefusal, payableAmount, secondsLeft } from '@/features/request/payment';
import type { PayRefusal } from '@/features/request/payment';
import { QueryGate } from '@/ui/states';
import { Banner, Button, Divider, Radio, Row, Screen, TopBar } from '@/ui';
import { Text } from '@/ui/text';

/**
 * F5-07 — Montant, frais et moyen de paiement (P-03) : montant dans la devise de la demande, montant indicatif dans la devise
 * du payeur (déduite de son pays), taux et source, chaque frais, total débité ; « à fixer » pour tout ce que le barème ne fixe
 * pas. Moyens déclarés par le serveur. Devis à durée limitée (compte à rebours, puis « Recalculer le devis »).
 * F5-08 — Confirmation (montant, bénéficiaire) et vérification de l’appareil, puis accept_and_pay (P-04, P-06).
 */
export default function Pay() {
  const { trancheId } = useLocalSearchParams<{ trancheId: string }>();
  const { t, money } = useI18n();
  const { session } = useSession();
  const q = useRequestViewQuery(trancheId);
  const v = q.data;
  const [methods, setMethods] = useState<PaymentMethod[] | null>(null);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [debit, setDebit] = useState<Currency | null>(null);
  const [quote, setQuote] = useState<PaymentQuote | null>(null);
  const [refusal, setRefusal] = useState<PayRefusal | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stepUp, setStepUp] = useState(false);
  // Une clé d’idempotence par écran : double appui, réseau coupé ou nouvel essai ne créent jamais un second paiement (P-06).
  const [idempotencyKey] = useState(newUuid);

  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id); }, []);

  // Devise débitée : celle du payeur (pays du profil), sinon celle de la demande (décision 3) ; moyens déclarés pour elle.
  useEffect(() => {
    if (v && !debit) setDebit(payerCurrency(session?.profile?.country, v.currency));
  }, [v, debit, session?.profile?.country]);
  useEffect(() => {
    if (!debit) return undefined;
    let alive = true;
    api.paymentMethods(debit).then(
      (list) => { if (alive) { setMethods(list); setMethod((m) => (m && list.includes(m) ? m : list[0] ?? null)); } },
      (e) => { if (alive) setRefusal(payRefusal(e)); },
    );
    return () => { alive = false; };
  }, [debit]);

  const requote = useCallback(async () => {
    if (!v || !debit || !method) return;
    setRefusal(null);
    try {
      setQuote(await api.getQuote(v.trancheId, debit, method));
    } catch (e) {
      // Aucune cotation dans la devise du payeur : devis dans la devise de la demande, sans montant indicatif.
      if ((e as { code?: string }).code === 'QUOTE_UNAVAILABLE' && debit !== v.currency) { setDebit(v.currency); return; }
      setQuote(null); setRefusal(payRefusal(e));
    }
  }, [v, debit, method]);
  useEffect(() => { void requote(); }, [requote]);

  if (!v) return <Screen><TopBar title={t('payRequest')} /><QueryGate query={q} rows={4}>{null}</QueryGate></Screen>;
  const left = quote ? secondsLeft(quote.expiresAt, now) : 0;
  const expired = !!quote && left === 0;
  const amountLabel = money({ amountMinor: v.amountMinor, currency: v.currency });
  const toPay = quote ? payableAmount(quote) : null;
  const fee = (x: number | null) => (x === null || !quote ? t('toBeSet') : money({ amountMinor: x, currency: quote.debitCurrency }));
  const cross = !!quote && quote.debitCurrency !== quote.requestCurrency;
  const inv = quote ? inverseRate(quote) : null;
  const forWhom = [v.beneficiaryReference ?? v.beneficiaryName, v.trancheCount > 1 ? t('instalmentOf', { n: v.seq, total: v.trancheCount }).toLowerCase() : '']
    .filter(Boolean).join(', ');

  /** Accepter et payer avec ce devis et la clé de l’écran ; STEP_UP_REQUIRED : code SMS, puis reprise (lot C, T7). */
  async function submit() {
    if (!v || !quote) return;
    try {
      await api.acceptAndPay(v.trancheId, quote.id, idempotencyKey);
      router.replace(`/pay/status/${v.trancheId}`);
    } catch (e) {
      if ((e as { code?: string }).code === 'STEP_UP_REQUIRED' && session?.phone) { setStepUp(true); return; }
      setRefusal(payRefusal(e));
    }
  }

  async function confirmAndPay() {
    if (!v || !quote || busy) return;
    setBusy(true); setRefusal(null);
    try {
      // Lot A (T8b) : jamais de paiement sans vérification (biométrie, sinon code ; aucun verrouillage : refusé).
      const auth = await verifyOwner(t('bioReason'));
      setConfirming(false);
      if (auth !== 'OK') { setRefusal({ key: deviceAuthMessageKey(auth) }); return; }
      await submit();
    } finally {
      setBusy(false);
    }
  }

  const footer = expired
    ? <Button tone="secondary" label={t('requote')} onPress={() => void requote()} />
    : <Button label={toPay !== null && quote ? t('payAmount', { amount: money({ amountMinor: toPay, currency: quote.debitCurrency }) }) : t('pay')}
        onPress={() => setConfirming(true)} disabled={!quote || busy} />;
  return (
    <Screen footer={footer}>
      <TopBar title={v.trancheCount > 1 ? t('payInstalmentN', { n: v.seq }) : t('payRequest')} />
      <Text style={st.amount} accessibilityRole="header">{amountLabel}</Text>
      {quote && cross ? <Text style={st.indicative}>{t('indicativeAmount', { amount: money({ amountMinor: quote.debitAmountMinor, currency: quote.debitCurrency }) })}</Text> : null}
      <Divider />
      {quote ? (
        <View>
          {inv !== null ? <Row label={t('rate')} value={t('rateValue', { debit: quote.debitCurrency, rate: inv.toLocaleString(undefined, { maximumFractionDigits: 3 }), request: quote.requestCurrency })} /> : null}
          <Row label={t('rateSource')} value={t(quote.simulated ? 'rateSourceSimulated' : quote.source === 'IDENTITY' ? 'rateSourceNone' : 'rateSourcePartner')} />
          <Row label={t('feeService')} value={fee(quote.fees.serviceMinor)} />
          {cross ? <Row label={t('feeFx')} value={fee(quote.fees.fxMinor)} /> : null}
          <Row label={t('feeMethod')} value={fee(quote.fees.methodMinor)} />
          <Row label={t('totalDebited')} value={fee(quote.totalDebitMinor)} />
        </View>
      ) : !refusal ? <Text style={st.muted}>{t('loading')}</Text> : null}
      {quote?.devOnlyTotalMinor !== undefined ? (
        <Banner text={t('devOnlyTotal', { amount: money({ amountMinor: quote.devOnlyTotalMinor, currency: quote.debitCurrency }) })} />
      ) : null}
      <Text style={st.section}>{t('payMethod')}</Text>
      {methods && methods.length === 0 ? <Banner tone="error" text={t('err_PAYMENT_METHOD_UNAVAILABLE')} /> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={t('payMethod')}>
        {(methods ?? []).map((m) => (
          <Pressable key={m} accessibilityRole="radio" accessibilityState={{ checked: method === m }} accessibilityLabel={t(`method_${m}` as Key)}
            onPress={() => { if (method !== m) { setQuote(null); setMethod(m); } }} style={st.choice}>
            <Radio on={method === m} />
            <View style={{ flex: 1 }}>
              <Text style={st.methodText}>{t(`method_${m}` as Key)}</Text>
              <Text style={st.methodSub}>{t(`methodSub_${m}` as Key)}</Text>
            </View>
          </Pressable>
        ))}
      </View>
      {quote ? <Text style={st.validity}>{expired ? t('quoteExpired') : t('quoteValidFor', { time: mmss(left) })}</Text> : null}
      {refusal ? <Refusal r={refusal} trancheId={v.trancheId} onRequote={() => void requote()} /> : null}
      <StepUpSheet visible={stepUp} phone={session?.phone ?? ''} onCancel={() => setStepUp(false)}
        onVerified={() => { setStepUp(false); setBusy(true); void submit().finally(() => setBusy(false)); }} />
      <ConfirmSheet visible={confirming} busy={busy} amount={amountLabel} paidTo={v.provider.name} forWhom={forWhom}
        onCancel={() => setConfirming(false)} onConfirm={() => void confirmAndPay()} />
    </Screen>
  );
}

/** Refus avant paiement : le message dit pourquoi (P-05), avec l’action utile. */
function Refusal({ r, trancheId, onRequote }: { r: PayRefusal; trancheId: string; onRequote: () => void }) {
  const { t } = useI18n();
  return (
    <View style={{ gap: spacing.sm }}>
      <Banner tone="error" text={t(r.key as Key, r.params)} />
      {r.action === 'requote' ? <Button small tone="secondary" label={t('requote')} onPress={onRequote} /> : null}
      {r.action === 'levels' ? <Button small tone="secondary" label={t('seeLevels')} onPress={() => router.push('/levels')} /> : null}
      {r.action === 'addPhone' ? <Button small tone="secondary" label={t('addPhoneAction')} onPress={() => router.push('/add-phone')} /> : null}
      {r.action === 'back' ? <Button small tone="neutral" label={t('backToRequest')} onPress={() => router.replace(`/request/${trancheId}`)} /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  amount: { fontSize: 36, fontWeight: '800', color: palette.ink, letterSpacing: -0.5 },
  indicative: { fontSize: fontSize.body, color: palette.muted },
  section: { fontSize: fontSize.body, color: palette.muted, marginTop: spacing.sm },
  choice: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, borderRadius: radius.md },
  methodText: { fontSize: fontSize.body + 1, color: palette.ink },
  methodSub: { fontSize: fontSize.caption, color: palette.muted },
  validity: { fontSize: fontSize.small, color: palette.muted, lineHeight: 19 },
  muted: { fontSize: fontSize.small, color: palette.muted },
});
