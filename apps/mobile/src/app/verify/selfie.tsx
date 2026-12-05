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
import { Banner, Button, Group, ListItem, Small, Title, Tricolor } from '@/ui';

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
          : <Button icon="camera" label={t('takeSelfie')} onPress={() => void take()} />}
        {d.selfie ? <Button tone="text" label={t('retakeSelfie')} onPress={() => void take()} /> : null}
        {API_MODE === 'mock' && !d.selfie ? <Button tone="text" label={t('simulatePhoto', { what: t('selfieLabel').toLowerCase() })} onPress={() => setSelfie(SIMULATED_PHOTO)} /> : null}
      </>
    )}>
      <Title size={24}>{t('selfieTitle')}</Title>
      <View style={st.stage}>
        <View style={st.oval}>
          {d.selfie ? <Image source={{ uri: d.selfie.uri }} style={st.photo} accessibilityIgnoresInvertColors accessibilityLabel={t('selfieLabel')} /> : null}
        </View>
        <View style={st.stripe}><Tricolor height={5} /></View>
      </View>
      <Group>
        <ListItem icon="check" iconColor={palette.green} iconBg={palette.successTint} title={t('selfieTip1')} />
        <ListItem icon="check" iconColor={palette.green} iconBg={palette.successTint} title={t('selfieTip2')} last />
      </Group>
      <Small>{t('selfieNote')}</Small>
      {error ? <Banner tone="error" text={error} /> : null}
    </VerifyFrame>
  );
}

const st = StyleSheet.create({
  // Charte v2 (F2-03) : cadre bleu nuit arrondi à 28, ovale en pointillés jaunes, liseré tricolore.
  stage: { height: 250, borderRadius: 28, backgroundColor: palette.navy, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  oval: { width: 160, height: 200, borderRadius: 80, borderWidth: 3, borderStyle: 'dashed', borderColor: palette.yellow, overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  stripe: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
