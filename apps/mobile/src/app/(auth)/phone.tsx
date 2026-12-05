import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { spacing } from '@diaspay/ui-tokens';
import { composePhone, isValidPhone } from '@/lib/format';
import { useI18n } from '@/i18n';
import { requestOtp } from '@/state/auth';
import { Banner, Button, IconTile, Lead, PhoneField, Screen, Small, Title, TopBar } from '@/ui';

/** Lot B : connexion par numéro (choisie sur l’écran du mode de connexion, F1-05). Ancien écran de connexion. */
export default function PhoneLogin() {
  const { t, errorText } = useI18n();
  const [dial, setDial] = useState('+33');
  const [local, setLocal] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const valid = isValidPhone(dial, local);

  async function send() {
    if (!valid) return;
    const phone = composePhone(dial, local);
    setBusy(true); setError(null);
    try {
      const { resendAt } = await requestOtp(phone);
      router.push({ pathname: '/otp', params: { phone, resendAt } });
    } catch (e) {
      const err = e as { code?: string; details?: { resendAt?: string } };
      // Un code a déjà été envoyé à ce numéro il y a moins de 60 s : on reprend la saisie.
      if (err.code === 'OTP_RESEND_TOO_SOON' && err.details?.resendAt) {
        router.push({ pathname: '/otp', params: { phone, resendAt: err.details.resendAt } });
      } else {
        setError(errorText(e));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen style={st.content} footer={(
        <>
          <Button label={t('getCode')} onPress={send} disabled={!valid || busy} />
          <Small center>{t('terms')}</Small>
        </>
      )}>
        <TopBar title={t('phoneTitle')} onBack={() => router.replace('/login')} />
        <IconTile name="phone" size={64} iconSize={30} />
        <Title>{t('welcome')}</Title>
        <Lead>{t('loginText')}</Lead>
        <PhoneField label={t('phoneNumberLabel')} dialLabel={t('dialCode')} dial={dial} onDialChange={(v) => setDial(v.replace(/[^\d+]/g, '').slice(0, 5))}
          value={local} onChangeText={setLocal} placeholder={t('phonePlaceholder')} onSubmitEditing={send} autoFocus />
        {error ? <Banner tone="error" text={error} /> : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
});
