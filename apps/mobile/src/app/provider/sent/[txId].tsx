import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useEndScreen } from '@/features/nav/endScreen';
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
  const home = useEndScreen();   // correctifs-rc3 : onglet d’origine, sans formulaire dans l’historique
  return (
    <Screen background={palette.card} style={st.wrap} header={<TopBar onBack={home} />} footer={(
      <>
        <Button label={t('backHome')} onPress={home} />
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
