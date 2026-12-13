import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { MOCK_OTP_CODE, OTP_LENGTH } from '@diaspay/api-client';
import type { Session } from '@diaspay/api-client';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { afterSignIn } from '@/state/auth';
import { formatCountdown, formatPhoneDisplay } from '@/lib/format';
import { SHOW_DEMO } from '@/lib/env';
import { API_MODE } from '@/state/backend';
import { Text } from '@/ui/text';
import { CodeInput, EMPTY_CODE } from '@/ui/CodeInput';
import { Banner, Button, IconTile, Lead, ProgressSteps, Screen, TextLink, Title, TopBar } from '@/ui';

/**
 * Saisie d’un code reçu par SMS (F1-10, charte v2) : connexion par numéro, ou numéro ajouté au compte. Erreur : message
 * et nouvel essai (sans compteur, D5). Renvoi après le délai du serveur ; « Modifier le numéro » revient à la saisie.
 */
export function SmsCodeScreen({ phone, initialResendAt, verify, resendCode, back, step, textKey = 'smsCodeText' }: {
  phone: string; initialResendAt?: string;
  /** Texte d’introduction (paramètre {phone}) : connexion par numéro, avec la durée de validité du code. */
  textKey?: 'smsCodeText' | 'otpText';
  verify: (phone: string, code: string) => Promise<Session | null>;
  resendCode: (phone: string) => Promise<{ resendAt: string }>;
  back: Href;
  /** Étape du parcours d’inscription (« Étape 1 sur 3 ») : en-tête et barre de progression. */
  step?: { n: number; total: number };
}) {
  const { t, errorText } = useI18n();
  const [digits, setDigits] = useState<string[]>(EMPTY_CODE);
  const [attempt, setAttempt] = useState(0);
  const [resendAt, setResendAt] = useState(() => initialResendAt || new Date().toISOString());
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
  const shown = formatPhoneDisplay(phone);

  async function submit() {
    if (!complete || busy) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      router.replace(afterSignIn(await verify(phone, code)));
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
      const r = await resendCode(phone);
      setResendAt(r.resendAt); setDigits(EMPTY_CODE); setAttempt((n) => n + 1);
      setNotice(t('codeSent'));
    } catch (e) {
      setError(errorText(e));
    }
  }

  const stepLabel = step ? t('stepOf', { n: step.n, total: step.total }) : undefined;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen style={st.content} footer={<Button label={t('validate')} onPress={submit} disabled={!complete || busy} />}>
        <TopBar title={t('smsCodeTitle')} step={stepLabel} onBack={() => router.replace(back)} />
        {step ? <ProgressSteps step={step.n} total={step.total} accessibilityLabel={stepLabel!} /> : null}
        <IconTile name="phone" size={64} iconSize={30} />
        <Title>{t('smsCodeHeading')}</Title>
        <Lead strong={shown}>{t(textKey, { phone: shown })}</Lead>
        <CodeInput key={attempt} digits={digits} onChange={(d) => { setDigits(d); setError(null); }} onSubmit={submit} error={!!error}
          label={t('otpCode')} digitLabel={(n, total) => t('otpDigit', { n, total })} />
        {error ? <Banner tone="error" text={error} /> : null}
        {notice ? <Banner tone="active" text={notice} /> : null}
        <View style={st.row}>
          {waitMs > 0
            ? <Text style={st.wait} accessibilityLiveRegion="polite">{t('resendIn', { time: formatCountdown(waitMs) })}</Text>
            : <Button tone="text" label={t('resend')} onPress={resend} />}
          <TextLink label={t('changeNumber')} onPress={() => router.replace(back)} />
        </View>
        {SHOW_DEMO && API_MODE === 'mock' ? <Text style={st.demo}>{t('simCode', { code: MOCK_OTP_CODE })}</Text> : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.sm },
  wait: { fontSize: 14, color: palette.muted },
  demo: { fontSize: fontSize.caption, color: palette.muted, textAlign: 'center' },
});
