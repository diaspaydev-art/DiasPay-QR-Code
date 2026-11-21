import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { requestPasswordReset } from '@/state/auth';
import { Text } from '@/ui/text';
import { Banner, Button, Field, Screen, TopBar } from '@/ui';

/** F1-08 — Mot de passe oublié : un code par e-mail ; même suite que l’adresse ait un compte ou non (critère C-03). */
export default function Forgot() {
  const { t, errorText } = useI18n();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = /\S+@\S+\.\S+/.test(email.trim());

  async function submit() {
    if (!ready || busy) return;
    setBusy(true); setError(null);
    try {
      const { resendAt } = await requestPasswordReset(email);
      router.push({ pathname: '/reset', params: { email: email.trim(), resendAt } });
    } catch (e) {
      const err = e as { code?: string; details?: { resendAt?: string } };
      // Un code a déjà été demandé il y a moins de 60 s : on reprend la saisie, sans rien révéler de plus.
      if (err.code === 'OTP_RESEND_TOO_SOON') router.push({ pathname: '/reset', params: { email: email.trim(), resendAt: err.details?.resendAt ?? '' } });
      else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen style={st.content} footer={<Button label={t('receiveCode')} onPress={submit} disabled={!ready || busy} />}>
        <TopBar title={t('forgotTitle')} onBack={() => router.back()} />
        <Text style={st.text}>{t('forgotText')}</Text>
        <Field label={t('emailLabel')} value={email} onChangeText={setEmail} placeholder={t('emailPlaceholder')}
          keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="emailAddress" autoComplete="email"
          returnKeyType="send" onSubmitEditing={submit} />
        <Text style={st.note}>{t('forgotNote')}</Text>
        {error ? <Banner tone="error" text={error} /> : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
  text: { fontSize: fontSize.body + 1, lineHeight: 24, color: palette.ink },
  note: { fontSize: fontSize.small + 1, lineHeight: 20, color: palette.muted },
});
