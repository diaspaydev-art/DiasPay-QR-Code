import { StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { Text } from '@/ui/text';
import { Button, IllustrationLock, Screen, TopBar } from '@/ui';

/**
 * B1 — Nouveau besoin pour un utilisateur N0 (lot B, critère V-01) : explique le niveau requis et comment l’obtenir, au
 * lieu d’une erreur. Pas de maquette exportée : composé d’après la consigne et F2-01.
 */
export default function NeedLocked() {
  const { t } = useI18n();
  return (
    <Screen style={st.content} footer={(
      <>
        <Button label={t('verifyIdentity')} onPress={() => router.replace('/levels')} />
        <Button tone="text" label={t('backHome')} onPress={() => router.replace('/home')} />
      </>
    )}>
      <TopBar title={t('newNeed')} />
      <IllustrationLock />
      <Text style={st.title} accessibilityRole="header">{t('needLockedHeading')}</Text>
      <Text style={st.text}>{t('needLockedText')}</Text>
      <Text style={st.text}><Text style={{ fontWeight: '700' }}>{t('level_N1')}</Text> : {t('levelText_N1')}</Text>
      <Text style={st.need}>{t('levelNeed_N1')}</Text>
    </Screen>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
  title: { fontSize: 28, fontWeight: '700', color: palette.ink, lineHeight: 34 },
  text: { fontSize: fontSize.body + 1, lineHeight: 24, color: palette.ink },
  need: { fontSize: fontSize.body, color: palette.muted },
});
