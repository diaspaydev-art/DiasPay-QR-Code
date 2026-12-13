import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/ui/text';
import { router, useLocalSearchParams } from 'expo-router';
import { useEndScreen } from '@/features/nav/endScreen';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { Button, EndMark, Lead, Screen, Title, TopBar } from '@/ui';
import { useTransactions } from '@/state/queries';

const AUTO_RETURN_MS = 2000;

/** Confirmation brève après l’envoi, puis retour à « Envoyées », le dossier mis en évidence dans son groupe (finition, D-6). */
export default function NeedDone() {
  const { t } = useI18n();
  const { txId } = useLocalSearchParams<{ txId: string }>();
  // Lot X version 2 : sans revue du bureau (platform_review NEVER), le dossier est actif dès l’envoi.
  const active = useTransactions().find((x) => x.id === txId)?.status === 'ACTIVE';
  // correctifs-rc3 : « Retour », retour système et balayage mènent à « Envoyées », sans formulaire dans l’historique.
  const goToList = useEndScreen({ tab: 'transactions', params: { filter: 'SENT', focus: txId } });
  const latest = useRef(goToList);
  latest.current = goToList;   // le retour automatique lit le statut connu au moment du départ
  useEffect(() => {
    const id = setTimeout(() => latest.current(), AUTO_RETURN_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Screen scroll={false} background={palette.card} header={<TopBar onBack={goToList} />} footer={<Button label={t('goToList')} onPress={goToList} />}>
      <View style={st.center}>
        <EndMark kind="success" />
        <Title center size={28}>{t('submittedTitle')}</Title>
        <Lead center>{active ? t('submittedActiveText') : t('submittedText')}</Lead>
      </View>
    </Screen>
  );
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, paddingHorizontal: spacing.sm },
});
