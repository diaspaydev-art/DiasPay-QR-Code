import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { fontSize, palette } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { api } from '@/state/api';
import { invalidateAll } from '@/state/queries';
import { designateFormError } from '@/features/witness/model';
import { Banner, Button, Field, Screen, TopBar } from '@/ui';
import { Checkbox } from '@/ui/Checkbox';
import { showToast } from '@/ui/Toast';
import { Text } from '@/ui/text';

/**
 * F10-01 (lot F, T3) — Ajouter un témoin : téléphone du témoin, ce qu’il doit confirmer, « Attendre sa déclaration avant de
 * pouvoir payer » (K2). Le témoin devra être identifié et accepter ce rôle ; un lien avec le demandeur peut être signalé.
 * Critères W-01, W-06.
 */
export default function DesignateWitness() {
  const { trancheId } = useLocalSearchParams<{ trancheId: string }>();
  const { t, errorText } = useI18n();
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [blocking, setBlocking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const formError = designateFormError(phone, subject);

  async function invite() {
    setTouched(true);
    if (formError || busy || !trancheId) return;
    setBusy(true); setError(null);
    try {
      await api.designateWitness(String(trancheId), { phone: phone.trim(), subject: subject.trim(), blocking });
      invalidateAll();
      showToast(t('witnessInvited'));
      router.back();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen footer={<Button label={busy ? t('loading') : t('witnessInvite')} onPress={() => void invite()} disabled={busy} />}>
      <TopBar title={t('witnessAdd')} />
      <Text style={st.intro}>{t('witnessIntro')}</Text>
      <Field label={t('witnessPhone')} value={phone} onChangeText={setPhone} placeholder={t('phoneIntlPlaceholder')} keyboardType="phone-pad"
        textContentType="telephoneNumber" error={touched && formError === 'phone' ? t('err_PHONE_INVALID') : null} />
      <Field label={t('witnessSubject')} value={subject} onChangeText={setSubject} placeholder={t('witnessSubjectPlaceholder')} maxLength={2000}
        multiline style={st.area} error={touched && formError === 'subject' ? t('witnessSubjectRequired') : null} />
      <Checkbox checked={blocking} onChange={setBlocking} label={t('witnessBlocking')} />
      <Text style={st.note}>{t('witnessIdentifiedNote')}</Text>
      {error ? <Banner tone="error" text={error} /> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  intro: { fontSize: fontSize.body + 1, lineHeight: 23, color: palette.ink },
  note: { fontSize: fontSize.small, lineHeight: 19, color: palette.muted },
  area: { height: 96, textAlignVertical: 'top', paddingTop: 12 },
});
