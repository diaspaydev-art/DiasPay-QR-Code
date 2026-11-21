import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { composePhone, isValidPhone } from '@/lib/format';
import { setupSteps } from '@/lib/flow';
import { useI18n } from '@/i18n';
import { requestPhoneLink, signOut, useSession } from '@/state/auth';
import { Text } from '@/ui/text';
import { Banner, Button, Field, Screen, TopBar } from '@/ui';

/**
 * F1-09 — Ajouter votre numéro (lot B, T5) : imposé après une connexion par e-mail, Google ou Apple tant que le compte
 * n’a pas de numéro vérifié (réglage require_phone, critère C-05). Code par SMS (changement de téléphone de Supabase).
 */
export default function AddPhone() {
  const { t, errorText } = useI18n();
  const { session } = useSession();
  const steps = setupSteps(session);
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
        <TopBar title={t('addPhoneTitle')} subtitle={t('stepOf', { n: steps.phone || 1, total: steps.total })}
          onBack={async () => { await signOut(); router.replace('/login'); }} />
        <Text style={st.title} accessibilityRole="header">{t('addPhoneHeading')}</Text>
        <Text style={st.text}>{t('addPhoneText')}</Text>
        <View style={st.fields}>
          <Field label={t('dialCode')} value={dial} onChangeText={(v) => setDial(v.replace(/[^\d+]/g, '').slice(0, 5))}
            keyboardType="phone-pad" containerStyle={{ width: 96 }} autoComplete="tel-country-code" />
          <Field label={t('phone')} value={local} onChangeText={setLocal} placeholder={t('phonePlaceholder')}
            keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel-national" containerStyle={{ flex: 1 }}
            returnKeyType="send" onSubmitEditing={send} autoFocus />
        </View>
        <Text style={st.note}>{t('addPhoneNote')}</Text>
        {error ? <Banner tone="error" text={error} /> : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
  title: { fontSize: 28, fontWeight: '700', color: palette.ink, lineHeight: 34 },
  text: { fontSize: fontSize.body + 1, lineHeight: 24, color: palette.ink },
  fields: { flexDirection: 'row', gap: spacing.md },
  note: { fontSize: fontSize.small + 1, lineHeight: 20, color: palette.muted },
});
