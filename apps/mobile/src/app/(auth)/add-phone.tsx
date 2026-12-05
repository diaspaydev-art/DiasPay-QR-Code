import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { spacing } from '@diaspay/ui-tokens';
import { composePhone, isValidPhone } from '@/lib/format';
import { setupSteps } from '@/lib/flow';
import { useI18n } from '@/i18n';
import { requestPhoneLink, signOut, useSession } from '@/state/auth';
import { Banner, Button, Callout, Lead, PhoneField, ProgressSteps, Screen, Title, TopBar } from '@/ui';

/**
 * F1-09 — Ajouter votre numéro (lot B, T5) : imposé après une connexion par e-mail, Google ou Apple tant que le compte
 * n’a pas de numéro vérifié (réglage require_phone, critère C-05). Code par SMS (changement de téléphone de Supabase).
 */
export default function AddPhone() {
  const { t, errorText } = useI18n();
  const { session } = useSession();
  const steps = setupSteps(session);
  const step = steps.phone || 1;
  const stepLabel = t('stepOf', { n: step, total: steps.total });
  const [dial, setDial] = useState('+33');
  const [local, setLocal] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const valid = isValidPhone(dial, local);

  async function send() {
    if (!valid || busy) return;
    const phone = composePhone(dial, local);
    setBusy(true); setError(null);
    try {
      const { resendAt } = await requestPhoneLink(phone);
      router.push({ pathname: '/phone-code', params: { phone, resendAt } });
    } catch (e) {
      const err = e as { code?: string; details?: { resendAt?: string } };
      if (err.code === 'OTP_RESEND_TOO_SOON') router.push({ pathname: '/phone-code', params: { phone, resendAt: err.details?.resendAt ?? '' } });
      else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen style={st.content} footer={<Button label={t('getCode')} onPress={send} disabled={!valid || busy} />}>
        <TopBar title={t('addPhoneTitle')} step={stepLabel}
          onBack={async () => { await signOut(); router.replace('/login'); }} />
        <ProgressSteps step={step} total={steps.total} accessibilityLabel={stepLabel} />
        <Title>{t('addPhoneHeading')}</Title>
        <Lead>{t('addPhoneText')}</Lead>
        <PhoneField label={t('phoneNumberLabel')} dialLabel={t('dialCode')} dial={dial} onDialChange={(v) => setDial(v.replace(/[^\d+]/g, '').slice(0, 5))}
          value={local} onChangeText={setLocal} placeholder={t('phonePlaceholder')} onSubmitEditing={send} autoFocus />
        <Callout icon="phone" text={t('addPhoneNote')} />
        {error ? <Banner tone="error" text={error} /> : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
});
