import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MOCK_OTP_CODE, OTP_LENGTH } from '@diaspay/api-client';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { afterSignIn, resendEmailCode, verifyEmailCode } from '@/state/auth';
import { formatCountdown } from '@/lib/format';
import { SHOW_DEMO } from '@/lib/env';
import { API_MODE } from '@/state/backend';
import { Text } from '@/ui/text';
import { CodeInput, EMPTY_CODE } from '@/ui/CodeInput';
import { Banner, Button, Callout, IconTile, Lead, Screen, TextLink, Title, TopBar } from '@/ui';

/** F1-07 — Code de vérification de l’e-mail (6 chiffres, valable une heure, renvoi après 60 s). Jamais de lien. */
export default function EmailCode() {
  const { t, errorText } = useI18n();
  const params = useLocalSearchParams<{ email: string; resendAt?: string }>();
  const email = params.email ?? '';
  const [digits, setDigits] = useState<string[]>(EMPTY_CODE);
  const [attempt, setAttempt] = useState(0);
  const [resendAt, setResendAt] = useState(() => params.resendAt ?? new Date().toISOString());
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const code = digits.join('');
  const complete = code.length === OTP_LENGTH;
  const waitMs = Date.parse(resendAt) - now;

  async function submit() {
    if (!complete || busy) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const session = await verifyEmailCode(email, code);
      router.replace(afterSignIn(session));
    } catch (e) {
      setError((e as { code?: string }).code === 'OTP_WRONG' ? t('emailCodeWrong') : errorText(e));
      setDigits(EMPTY_CODE); setAttempt((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError(null); setNotice(null);
    try {
      const r = await resendEmailCode(email);
      setResendAt(r.resendAt); setDigits(EMPTY_CODE); setAttempt((n) => n + 1);
      setNotice(t('codeSent'));
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen style={st.content} footer={<Button label={t('validate')} onPress={submit} disabled={!complete || busy} />}>
        <TopBar title={t('verificationTitle')} onBack={() => router.back()} />
        <IconTile name="mail" size={64} iconSize={30} />
        <Title>{t('emailCodeTitle')}</Title>
        <Lead strong={email}>{t('emailCodeText', { email })}</Lead>
        <CodeInput key={attempt} digits={digits} onChange={(d) => { setDigits(d); setError(null); }} onSubmit={submit} error={!!error}
          source="email" label={t('emailCodeLabel')} digitLabel={(n, total) => t('otpDigit', { n, total })} />
        {error ? <Banner tone="error" text={error} /> : null}
        {notice ? <Banner tone="active" text={notice} /> : null}
        {waitMs > 0
          ? <Text style={st.wait} accessibilityLiveRegion="polite">{t('resendIn', { time: formatCountdown(waitMs) })}</Text>
          : <Button tone="text" label={t('resend')} onPress={resend} />}
        <Callout icon="shield" text={t('emailCodeNotice')} />
        <TextLink label={t('alreadyAccount')} onPress={() => router.replace({ pathname: '/email', params: { mode: 'signin', email } })} />
        {SHOW_DEMO && API_MODE === 'mock' ? <Text style={st.demo}>{t('simCode', { code: MOCK_OTP_CODE })}</Text> : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
  wait: { fontSize: 14, color: palette.muted },
  demo: { fontSize: fontSize.caption, color: palette.muted, textAlign: 'center' },
});
