import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { PASSWORD_MIN_LENGTH } from '@diaspay/api-client';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { resendEmailCode, signInWithPassword, signUpWithEmail } from '@/state/auth';
import { startRoute } from '@/lib/flow';
import { Text } from '@/ui/text';
import { Banner, Button, Field, Screen, Segmented, TopBar } from '@/ui';
import { PasswordField } from '@/features/auth/PasswordField';

type Mode = 'signin' | 'signup';

/** F1-06 — E-mail : se connecter, ou créer un compte (code de confirmation à 6 chiffres, jamais de lien). */
export default function EmailScreen() {
  const { t, errorText } = useI18n();
  const params = useLocalSearchParams<{ mode?: Mode; email?: string }>();
  const [mode, setMode] = useState<Mode>(params.mode === 'signin' ? 'signin' : 'signup');
  const [email, setEmail] = useState(params.email ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = /\S+@\S+\.\S+/.test(email.trim()) && (mode === 'signin' ? password.length > 0 : password.length >= PASSWORD_MIN_LENGTH);

  const toCode = (resendAt: string) => router.push({ pathname: '/email-code', params: { email: email.trim(), resendAt } });

  async function submit() {
    if (!ready || busy) return;
    setBusy(true); setError(null);
    try {
      if (mode === 'signup') {
        toCode((await signUpWithEmail(email, password)).resendAt);
      } else {
        const session = await signInWithPassword(email, password);
        router.replace(startRoute({ session, onboardingSeen: true }));
      }
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'EMAIL_NOT_CONFIRMED') {
        // Bon mot de passe, adresse jamais confirmée : un nouveau code, puis la saisie du code.
        try { toCode((await resendEmailCode(email)).resendAt); } catch (e2) {
          const d = (e2 as { details?: { resendAt?: string } }).details;
          if ((e2 as { code?: string }).code === 'OTP_RESEND_TOO_SOON') toCode(d?.resendAt ?? new Date().toISOString());
          else setError(errorText(e2));
        }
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
        <Button label={mode === 'signup' ? t('createAccount') : t('signInBtn')} onPress={submit} disabled={!ready || busy} />
      )}>
        <TopBar title={t('emailTitle')} onBack={() => router.replace('/login')} />
        <Segmented<Mode> accessibilityLabel={t('emailMode')} value={mode} onChange={(m) => { setMode(m); setError(null); }}
          options={[['signin', t('signInTab')], ['signup', t('signUpTab')]]} />
        <Field label={t('emailLabel')} value={email} onChangeText={setEmail} placeholder={t('emailPlaceholder')}
          keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="emailAddress" autoComplete="email" />
        <PasswordField label={t('passwordLabel')} value={password} onChangeText={setPassword} meter={mode === 'signup'}
          newPassword={mode === 'signup'} onSubmitEditing={submit} />
        {error ? <Banner tone="error" text={error} /> : null}
        <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/forgot', params: { email: email.trim() } })} style={st.link}>
          <Text style={st.linkText}>{t('forgotLink')}</Text>
        </Pressable>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { fontSize: fontSize.body, color: palette.green, fontWeight: '700' },
});
