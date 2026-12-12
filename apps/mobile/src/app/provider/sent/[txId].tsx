import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { useMyRequestsQuery } from '@/state/queries';
import { Button, EndMark, Lead, Screen, Title, TopBar } from '@/ui';
import { Text } from '@/ui/text';

/**
 * F7-03 (lot D, T7) — Demande du prestataire envoyée : le payeur la verra dans son application (message sans lien), avec
 * l’identité vérifiée du prestataire et la pièce ; le prestataire sera prévenu de sa décision. Nom du payeur seulement s’il
 * a déjà un compte, jamais son numéro.
 */
export default function ProviderRequestSent() {
  const { txId } = useLocalSearchParams<{ txId: string }>();
  const { t } = useI18n();
  const r = useMyRequestsQuery().data?.find((x) => x.txId === txId);
  const name = r?.payer?.name;
  return (
    <Screen background={palette.card} style={st.wrap} header={<TopBar onBack={() => router.replace('/home')} />} footer={(
      <>
        <Button label={t('backHome')} onPress={() => router.replace('/home')} />
        <Button tone="secondary" label={t('followRequest')} onPress={() => router.replace(`/sent/${txId}`)} />
      </>
    )}>
      <EndMark kind="success" />
      <Title center size={28}>{name ? t('requestSentTo', { name }) : t('requestSentToPayer')}</Title>
      <Lead center>{t('requestSentText')}</Lead>
    </Screen>
  );
}

const st = StyleSheet.create({
  wrap: { flexGrow: 1, justifyContent: 'center', alignItems: 'stretch', gap: 18, paddingHorizontal: spacing.xxl },
});
