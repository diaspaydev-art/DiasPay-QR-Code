import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { ProgressSteps, Screen, TopBar } from '@/ui';

/** Cadre des étapes N1 (F2-02 à F2-04, charte v2) : titre, « Étape n sur 3 » à droite, barre de progression partagée. */
export function VerifyFrame({ step, footer, children }: { step: 1 | 2 | 3; footer: ReactNode; children: ReactNode }) {
  const { t } = useI18n();
  const label = t('stepOf', { n: step, total: 3 });
  return (
    <Screen style={st.content} footer={footer}>
      <TopBar title={t('verifyTitle')} step={label} />
      <ProgressSteps step={step} total={3} accessibilityLabel={label} />
      {children}
    </Screen>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
});
