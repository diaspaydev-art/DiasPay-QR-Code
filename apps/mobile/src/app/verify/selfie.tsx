import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { pickFile } from '@/features/need/pickFile';
import { SIMULATED_PHOTO, setSelfie, useEnrolmentDraft } from '@/features/enrolment/store';
import { VerifyFrame } from '@/features/enrolment/VerifyFrame';
import { API_MODE } from '@/state/backend';
import { Text } from '@/ui/text';
import { Banner, Button, Icon } from '@/ui';

/** F2-03 — Selfie (caméra frontale), comparé à la pièce par le partenaire de vérification. */
export default function SelfieStep() {
  const { t } = useI18n();
  const d = useEnrolmentDraft();
  const [error, setError] = useState<string | null>(null);

  async function take() {
    setError(null);
    const r = await pickFile('camera', { front: true });
    if (r.kind === 'file') setSelfie(r.file);
    else if (r.kind === 'denied') setError(t('photoDenied'));
  }

  return (
    <VerifyFrame step={2} footer={(
      <>
        {d.selfie
          ? <Button label={t('continue')} onPress={() => router.push('/verify/recap')} />
          : <Button label={t('takeSelfie')} onPress={() => void take()} />}
        {d.selfie ? <Button tone="text" label={t('retakeSelfie')} onPress={() => void take()} /> : null}
        {API_MODE === 'mock' && !d.selfie ? <Button tone="text" label={t('simulatePhoto', { what: t('selfieLabel').toLowerCase() })} onPress={() => setSelfie(SIMULATED_PHOTO)} /> : null}
      </>
    )}>
      <Text style={st.title} accessibilityRole="header">{t('selfieTitle')}</Text>
      <View style={st.oval}>
        {d.selfie ? <Image source={{ uri: d.selfie.uri }} style={st.photo} accessibilityIgnoresInvertColors accessibilityLabel={t('selfieLabel')} />
          : <Icon name="user" size={64} color={palette.green} />}
      </View>
      {[t('selfieTip1'), t('selfieTip2')].map((tip) => (
        <View key={tip} style={st.tip}><Icon name="check" size={20} color={palette.green} /><Text style={st.tipText}>{tip}</Text></View>
      ))}
      <Text style={st.note}>{t('selfieNote')}</Text>
      {error ? <Banner tone="error" text={error} /> : null}
    </VerifyFrame>
  );
}

const st = StyleSheet.create({
  title: { fontSize: 28, fontWeight: '700', color: palette.ink, lineHeight: 34 },
  oval: { alignSelf: 'center', width: 200, height: 250, borderRadius: 100, borderWidth: 2, borderStyle: 'dashed', borderColor: palette.green,
    backgroundColor: palette.greenTint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  tip: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  tipText: { flex: 1, fontSize: fontSize.body + 1, lineHeight: 23, color: palette.ink },
  note: { fontSize: fontSize.small + 1, lineHeight: 20, color: palette.muted },
});
