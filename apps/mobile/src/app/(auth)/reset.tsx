import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { OTP_LENGTH, PASSWORD_MIN_LENGTH } from '@diaspay/api-client';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { requestPasswordReset, resetPassword } from '@/state/auth';
import { startRoute } from '@/lib/flow';
import { formatCountdown } from '@/lib/format';
import { Text } from '@/ui/text';
import { CodeInput, EMPTY_CODE } from '@/ui/CodeInput';
import { Banner, Button, Screen, TopBar } from '@/ui';
import { PasswordField } from '@/features/auth/PasswordField';

/**
 * Suite de F1-08 : code de réinitialisation et nouveau mot de passe (pas de maquette dédiée : composé de F1-07 et F1-06).
 * Le texte ne dit pas si l’adresse a un compte (critère C-03).
 */
export default function Reset() {
  const { t, errorText } = useI18n();
  const params = useLocalSearchParams<{ email: string; resendAt?: string }>();
  const email = params.email ?? '';
  const [digits, setDigits] = useState<string[]>(EMPTY_CODE);
  const [attempt, setAttempt] = useState(0);
  const [password, setPassword] = useState('');
  const [resendAt, setResendAt] = useState(() => params.resendAt || new Date().toISOString());
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const code = digits.join('');
  const ready = code.length === OTP_LENGTH && password.length >= PASSWORD_MIN_LENGTH;
  const waitMs = Date.parse(resendAt) - now;

  async function submit() {
    if (!ready || busy) return;
    setBusy(true); setError(null);
    try {
      const session = await resetPassword(email, code, password);
      router.replace(startRoute({ session, onboardingSeen: true }));
    } catch (e) {
      setError((e as { code?: string }).code === 'OTP_WRONG' ? t('emailCodeWrong') : errorText(e));
      setDigits(EMPTY_CODE); setAttempt((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError(null);
    try { setResendAt((await requestPasswordReset(email)).resendAt); } catch (e) { setError(errorText(e)); }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen style={st.content} footer={<Button label={t('resetBtn')} onPress={submit} disabled={!ready || busy} />}>
        <TopBar title={t('resetTitle')} onBack={() => router.back()} />
        <Text style={st.text}>{t('resetText', { email })}</Text>
        <CodeInput key={attempt} digits={digits} onChange={(d) => { setDigits(d); setError(null); }} error={!!error}
          source="email" label={t('emailCodeLabel')} digitLabel={(n, total) => t('otpDigit', { n, total })} />
        {waitMs > 0
          ? <Text style={st.wait}>{t('resendIn', { time: formatCountdown(waitMs) })}</Text>
          : <Button tone="text" label={t('resend')} onPress={resend} />}
        <PasswordField label={t('newPassword')} value={password} onChangeText={setPassword} meter newPassword onSubmitEditing={submit} />
        {error ? <Banner tone="error" text={error} /> : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
  text: { fontSize: fontSize.body + 1, lineHeight: 24, color: palette.ink },
  wait: { fontSize: fontSize.small + 1, color: palette.muted },
});
