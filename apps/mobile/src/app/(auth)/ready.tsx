import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { Text } from '@/ui/text';
import { Button, Logo, Screen } from '@/ui';

/**
 * F1-13 — Compte prêt (lot B) : le logo du dépôt dans un anneau jaune (« sceau de confiance », jaune en décor seulement).
 * Payer est possible tout de suite (N0) ; envoyer ses demandes demande la vérification d’identité.
 */
export default function Ready() {
  const { t } = useI18n();
  return (
    <Screen style={st.content} footer={(
      <>
        <Button label={t('discoverHome')} onPress={() => router.replace('/home')} />
        <Button tone="secondary" label={t('verifyIdentity')} onPress={() => router.replace('/levels')} />
      </>
    )}>
      <View style={st.seal}><Logo size={96} /></View>
      <Text style={st.title} accessibilityRole="header">{t('readyTitle')}</Text>
      <Text style={st.text}>{t('readyText')}</Text>
    </Screen>
  );
}

const st = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', gap: spacing.lg },
  seal: { width: 136, height: 136, borderRadius: 68, borderWidth: 4, borderColor: palette.yellow, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 32, fontWeight: '700', color: palette.ink, lineHeight: 38 },
  text: { fontSize: fontSize.body + 1, lineHeight: 24, color: palette.ink },
});
