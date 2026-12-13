import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as LocalAuthentication from 'expo-local-authentication';
import { palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { setBiometric, useSession } from '@/state/auth';
import { setupSteps } from '@/lib/flow';
import { bioIcon, bioKind } from '@/lib/biometry';
import type { BioKind } from '@/lib/biometry';
import { Banner, Button, Callout, IconTile, Lead, ProgressSteps, Screen, Title, TopBar } from '@/ui';

type Availability = 'checking' | 'ready' | 'unavailable';

async function probe(): Promise<{ availability: Availability; kind: BioKind }> {
  try {
    const [hw, enrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    return { availability: hw && enrolled ? 'ready' : 'unavailable', kind: bioKind(Platform.OS, types) };
  } catch {
    // Web ou module indisponible.
    return { availability: 'unavailable', kind: bioKind(Platform.OS, []) };
  }
}

export default function Biometrics() {
  const { session } = useSession();
  const { t, errorText } = useI18n();
  const [availability, setAvailability] = useState<Availability>('checking');
  const [kind, setKind] = useState<BioKind>(() => bioKind(Platform.OS, []));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void probe().then((r) => { if (alive) { setAvailability(r.availability); setKind(r.kind); } });
    return () => { alive = false; };
  }, []);

  const steps = setupSteps(session);
  const stepLabel = t('stepOf', { n: steps.biometrics, total: steps.total });

  async function finish(enabled: boolean) {
    setBusy(true); setError(null);
    try {
      await setBiometric(enabled);
      router.replace('/ready');
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  async function enable() {
    setBusy(true); setError(null);
    try {
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: t('bioPrompt'), cancelLabel: t('cancel') });
      if (!r.success) { setError(t('bioFailed')); setBusy(false); return; }
    } catch {
      setError(t('bioFailed')); setBusy(false); return;
    }
    await finish(true);
  }

  const footer = availability === 'unavailable'
    ? <Button label={t('continue')} onPress={() => void finish(false)} disabled={busy} />
    : (
      <>
        <Button icon={bioIcon(kind)} label={t('enableBio')} onPress={enable} disabled={busy || availability === 'checking'} />
        <Button tone="text" label={t('useCodeInstead')} onPress={() => void finish(false)} disabled={busy} />
      </>
    );

  return (
    <Screen footer={footer}>
      <TopBar title={t('security')} step={stepLabel} onBack={() => router.replace('/profile-setup')} />
      <ProgressSteps step={steps.biometrics} total={steps.total} accessibilityLabel={stepLabel} />
      <View style={st.hero}>
        <IconTile name={bioIcon(kind)} size={104} rounded={32} iconSize={56} bg={palette.card} />
      </View>
      <Title size={24}>{t('bioHeading')}</Title>
      <Lead>{t('secureText', { method: t(`bio_${kind}`) })}</Lead>
      {availability === 'unavailable' ? <Banner text={t('bioUnavailable')} /> : <Callout tone="pending" icon="lock" text={t('bioLockNote')} />}
      {error ? <Banner tone="error" text={error} /> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  hero: { height: 200, borderRadius: 28, backgroundColor: palette.sky, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs },
});
