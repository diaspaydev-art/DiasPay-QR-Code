import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { api } from '@/state/api';
import { useRequestViewQuery } from '@/state/queries';
import { Banner, Button, Field, Lead, Screen, Title, TopBar } from '@/ui';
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

  // Suggestions (F5-04) : ajoutées au texte de la question, que le payeur complète.
  const suggest = (k: 'infoSuggest1' | 'infoSuggest2') => setText((cur) => (cur.trim() ? `${cur.trim()} ${t(k)}` : t(k)));
  return (
    <Screen footer={<Button icon="chat" label={t('infoSend')} onPress={() => void send()} disabled={!ready || busy} />}>
      <TopBar title={t('infoTitle')} />
      <Title>{t('infoHeading')}</Title>
      <Lead>{t('infoIntro', { name: v?.requester.name ?? t('actor_REQUESTER') })}</Lead>
      <View style={st.suggest} accessibilityLabel={t('infoSuggestions')}>
        {(['infoSuggest1', 'infoSuggest2'] as const).map((k) => (
          <Pressable key={k} accessibilityRole="button" onPress={() => suggest(k)} hitSlop={6} style={({ pressed }) => [st.pill, pressed ? { opacity: 0.8 } : null]}>
            <Text style={st.pillText}>{t(k)}</Text>
          </Pressable>
        ))}
      </View>
      <Field label={t('infoLabel')} value={text} onChangeText={setText} placeholder={t('infoPlaceholder')} multiline maxLength={2000} autoFocus />
      {error ? <Banner tone="error" text={error} /> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  suggest: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pill: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, minHeight: 34, justifyContent: 'center', borderRadius: radius.lg, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card },
  pillText: { fontSize: fontSize.small, fontWeight: '600', color: palette.navy },
});
