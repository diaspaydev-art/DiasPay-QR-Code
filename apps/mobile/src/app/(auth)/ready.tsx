import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useEndScreen } from '@/features/nav/endScreen';
import { palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { useSession } from '@/state/auth';
import { Button, EndMark, Group, Lead, ListItem, Screen, Title, TopBar } from '@/ui';

/**
 * F1-13 — Compte prêt (charte v2) : marque de fin, titre et texte centrés, puis le niveau atteint. Payer est possible tout
 * de suite (N0) ; envoyer ses demandes demande la vérification d’identité. La carte « Téléphone vérifié » ne s’affiche que
 * si le compte a un numéro (réglage require_phone).
 */
export default function Ready() {
  const { t } = useI18n();
  const { session } = useSession();
  const home = useEndScreen({ tab: 'home' });   // correctifs-rc3 : la pile repart de l’accueil (aucun écran d’inscription derrière)
  return (
    <Screen background={palette.card} style={st.content} header={<TopBar onBack={home} />} footer={(
      <>
        <Button label={t('discoverHome')} onPress={home} />
        <Button tone="secondary" label={t('verifyIdentity')} onPress={() => router.replace('/levels')} />
      </>
    )}>
      <EndMark kind="success" />
      <View style={st.text}>
        <Title center size={28}>{t('readyTitle')}</Title>
        <Lead center>{t('readyText')}</Lead>
      </View>
      {session?.phone ? (
        <Group style={st.card}>
          <ListItem icon="shieldok" iconColor={palette.green} iconBg={palette.successTint} title={t('readyPhoneTitle')} sub={t('readyPhoneText')} last />
        </Group>
      ) : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'stretch', gap: 20, paddingHorizontal: spacing.xxl },
  text: { gap: spacing.md },
  card: { alignSelf: 'stretch' },
});
