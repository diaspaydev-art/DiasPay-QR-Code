import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { fontSize, palette, radius, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { Button, Divider, Icon, Row } from '@/ui';
import { Text } from '@/ui/text';
import { sheetAnimation, useReducedMotion } from '@/ui/motion';

/**
 * F5-08 — Volet de confirmation : montant et bénéficiaire rappelés, puis la vérification de l’appareil (biométrie, sinon
 * code ; aucun verrouillage : refusé avec l’explication). Critère P-04.
 */
export function ConfirmSheet({ visible, amount, paidTo, forWhom, busy, onConfirm, onCancel }: {
  visible: boolean; amount: string; paidTo: string; forWhom: string; busy: boolean; onConfirm: () => void; onCancel: () => void;
}): ReactNode {
  const reducedMotion = useReducedMotion();   // finition : aucune feuille qui glisse si le mouvement est réduit
  const { t } = useI18n();
  return (
    <Modal visible={visible} transparent animationType={sheetAnimation(reducedMotion)} onRequestClose={onCancel}>
      <Pressable accessibilityRole="button" style={st.backdrop} onPress={busy ? undefined : onCancel} accessibilityLabel={t('cancel')} />
      <View style={st.sheet} accessibilityViewIsModal>
        <View style={st.icon}><Icon name="user" size={44} color={palette.navy} /></View>
        <Text style={st.title} accessibilityRole="header">{t('confirmPayTitle')}</Text>
        <Divider />
        <View>
          <Row label={t('confirmAmount')} value={amount} />
          <Row label={t('confirmPaidTo')} value={paidTo} />
          {forWhom ? <Row label={t('confirmFor')} value={forWhom} /> : null}
        </View>
        <Button label={busy ? t('loading') : t('confirmWithDevice')} onPress={onConfirm} disabled={busy} />
        <Button tone="text" label={t('cancel')} onPress={onCancel} disabled={busy} />
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: semantic.overlay },
  sheet: { backgroundColor: palette.card, borderTopLeftRadius: radius.xl + 8, borderTopRightRadius: radius.xl + 8, padding: spacing.xl, paddingBottom: spacing.xxl + 8, gap: spacing.md },
  icon: { alignItems: 'center' },
  title: { fontSize: fontSize.headline + 2, fontWeight: '800', color: palette.ink },
});
