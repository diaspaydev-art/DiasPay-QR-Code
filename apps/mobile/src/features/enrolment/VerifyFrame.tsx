import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { Screen, TopBar } from '@/ui';

/** Cadre des étapes N1 (F2-02 à F2-04) : titre, « Étape n sur 3 », barre de progression en trois segments. */
export function VerifyFrame({ step, footer, children }: { step: 1 | 2 | 3; footer: ReactNode; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <Screen style={st.content} footer={footer}>
      <TopBar title={t('verifyTitle')} subtitle={t('stepOf', { n: step, total: 3 })} />
      <View style={st.bar} accessible={false}>
        {[1, 2, 3].map((i) => <View key={i} style={[st.seg, i <= step ? st.segOn : null]} />)}
      </View>
      {children}
    </Screen>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
  bar: { flexDirection: 'row', gap: spacing.xs, marginTop: -spacing.sm },
  seg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: palette.line },
  segOn: { backgroundColor: palette.green },
});
