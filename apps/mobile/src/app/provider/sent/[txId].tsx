import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { useMyRequestsQuery } from '@/state/queries';
import { Button, Logo, Screen } from '@/ui';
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
    <Screen footer={<Button label={t('backHome')} onPress={() => router.replace('/home')} />}>
      <View style={st.wrap}>
        <View style={st.logo}><Logo size={96} accessibilityLabel={t('appName')} /></View>
        <Text style={st.title} accessibilityRole="header">{name ? t('requestSentTo', { name }) : t('requestSentToPayer')}</Text>
        <Text style={st.text}>{t('requestSentText')}</Text>
        <Button tone="secondary" label={t('followRequest')} onPress={() => router.replace(`/sent/${txId}`)} />
      </View>
    </Screen>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', gap: spacing.lg, paddingTop: 120 },
  logo: { width: 132, height: 132, borderRadius: 66, borderWidth: 3, borderColor: palette.yellow, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 30, fontWeight: '800', color: palette.ink, lineHeight: 36 },
  text: { fontSize: fontSize.body + 2, lineHeight: 25, color: palette.ink },
});
