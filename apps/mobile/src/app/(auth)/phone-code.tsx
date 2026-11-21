import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MOCK_OTP_CODE, OTP_LENGTH } from '@diaspay/api-client';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { afterSignIn, requestPhoneLink, verifyPhoneLink } from '@/state/auth';
import { formatCountdown, formatPhoneDisplay } from '@/lib/format';
import { SHOW_DEMO } from '@/lib/env';
import { API_MODE } from '@/state/backend';
import { Text } from '@/ui/text';
import { CodeInput, EMPTY_CODE } from '@/ui/CodeInput';
import { Banner, Button, Screen, TopBar } from '@/ui';

/** F1-10 — Code reçu par SMS pour le numéro ajouté (lot B, T5). Erreur : message, nouvel essai (sans compteur, D5). */
export default function PhoneCode() {
  const { t, errorText } = useI18n();
  const params = useLocalSearchParams<{ phone: string; resendAt?: string }>();
  const phone = params.phone ?? '';
  const [digits, setDigits] = useState<string[]>(EMPTY_CODE);
  const [attempt, setAttempt] = useState(0);
  const [resendAt, setResendAt] = useState(() => params.resendAt || new Date().toISOString());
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
      const session = await verifyPhoneLink(phone, code);
      router.replace(afterSignIn(session));
    } catch (e) {
      setError(errorText(e));
      setDigits(EMPTY_CODE); setAttempt((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError(null); setNotice(null);
    try {
      const r = await requestPhoneLink(phone);
      setResendAt(r.resendAt); setDigits(EMPTY_CODE); setAttempt((n) => n + 1);
      setNotice(t('codeSent'));
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen style={st.content} footer={<Button label={t('validate')} onPress={submit} disabled={!complete || busy} />}>
        <TopBar title={t('smsCodeTitle')} onBack={() => router.replace('/add-phone')} />
        <Text style={st.text}>{t('smsCodeText', { phone: formatPhoneDisplay(phone) })}</Text>
        <CodeInput key={attempt} digits={digits} onChange={(d) => { setDigits(d); setError(null); }} onSubmit={submit} error={!!error}
          label={t('otpCode')} digitLabel={(n, total) => t('otpDigit', { n, total })} />
        {error ? <Banner tone="error" text={error} /> : null}
        {notice ? <Banner tone="active" text={notice} /> : null}
        <View style={st.row}>
          {waitMs > 0
            ? <Text style={st.wait} accessibilityLiveRegion="polite">{t('resendIn', { time: formatCountdown(waitMs) })}</Text>
            : <Button tone="text" label={t('resend')} onPress={resend} />}
          <Pressable accessibilityRole="link" onPress={() => router.replace('/add-phone')} style={st.link}>
            <Text style={st.linkText}>{t('changeNumber')}</Text>
          </Pressable>
        </View>
        {SHOW_DEMO && API_MODE === 'mock' ? <Text style={st.demo}>{t('simCode', { code: MOCK_OTP_CODE })}</Text> : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
  text: { fontSize: fontSize.body + 1, lineHeight: 24, color: palette.ink },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.sm },
  wait: { fontSize: fontSize.small + 1, color: palette.muted },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: fontSize.small + 1, color: palette.green, fontWeight: '700' },
  demo: { fontSize: fontSize.caption, color: palette.muted, textAlign: 'center' },
});
