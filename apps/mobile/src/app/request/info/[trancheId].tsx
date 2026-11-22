import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { fontSize, palette } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { api } from '@/state/api';
import { useRequestViewQuery } from '@/state/queries';
import { Banner, Button, Field, Screen, TopBar } from '@/ui';
import { showToast } from '@/ui/Toast';
import { Text } from '@/ui/text';

/** F5-04 — Demander des informations : texte obligatoire, bouton inactif tant qu’il manque (P-09). */
export default function AskInformation() {
  const { trancheId } = useLocalSearchParams<{ trancheId: string }>();
  const { t, errorText } = useI18n();
  const v = useRequestViewQuery(trancheId).data;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = text.trim().length >= 3;

  async function send() {
    if (!ready || busy || !trancheId) return;
    setBusy(true); setError(null);
    try {
      await api.requestInfo(String(trancheId), text.trim());
      showToast(t('infoSent'));
      router.back();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen footer={<Button label={t('infoSend')} onPress={() => void send()} disabled={!ready || busy} />}>
      <TopBar title={t('infoTitle')} />
      <Text style={st.intro}>{t('infoIntro', { name: v?.requester.name ?? t('actor_REQUESTER') })}</Text>
      <Field label={t('infoLabel')} value={text} onChangeText={setText} placeholder={t('infoPlaceholder')} multiline maxLength={2000}
        style={st.area} autoFocus />
      {error ? <Banner tone="error" text={error} /> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  intro: { fontSize: fontSize.body + 1, lineHeight: 23, color: palette.ink },
  area: { height: 140, textAlignVertical: 'top', paddingTop: 12 },
});
