import { StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { Button, IconTile, Lead, Screen, Title, TopBar } from '@/ui';
import { LevelCard } from '@/features/enrolment/LevelCard';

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
        <Button tone="text" small label={t('backHome')} onPress={() => router.replace('/home')} />
      </>
    )}>
      <TopBar title={t('newNeed')} />
      <IconTile name="lock" size={64} iconSize={30} />
      <Title>{t('needLockedHeading')}</Title>
      <Lead>{t('needLockedText')}</Lead>
      <LevelCard level="N1" next state="review" stateLabel={t('levelTodo')} />
    </Screen>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
});
