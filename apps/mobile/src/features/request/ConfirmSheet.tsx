import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { palette, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { Button, IconTile, KeyValueCard, Title } from '@/ui';
import { sheetAnimation, useReducedMotion } from '@/ui/motion';
import { useBioKind } from '@/features/profile/useBioKind';

/**
 * F5-08 — Volet de confirmation : montant et bénéficiaire rappelés, puis la vérification de l’appareil (biométrie, sinon
 * code ; aucun verrouillage : refusé avec l’explication). Critère P-04.
 */
export function ConfirmSheet({ visible, amount, paidTo, forWhom, busy, onConfirm, onCancel }: {
  visible: boolean; amount: string; paidTo: string; forWhom: string; busy: boolean; onConfirm: () => void; onCancel: () => void;
}): ReactNode {
  const reducedMotion = useReducedMotion();   // finition : aucune feuille qui glisse si le mouvement est réduit
  const { t } = useI18n();
  // Charte v2 (F5-08) : le bouton nomme le moyen de l’appareil (« Confirmer avec Face ID ») ; sans biométrie, le code.
  const { kind, available } = useBioKind();
  const confirmLabel = available ? t('confirmWithMethod', { method: t(`bio_${kind}`) }) : t('confirmWithDevice');
  return (
    <Modal visible={visible} transparent animationType={sheetAnimation(reducedMotion)} onRequestClose={onCancel}>
      <Pressable accessibilityRole="button" style={st.backdrop} onPress={busy ? undefined : onCancel} accessibilityLabel={t('cancel')} />
      <View style={st.sheet} accessibilityViewIsModal>
        <View style={st.handle} />
        <View style={st.icon}><IconTile name="face" size={72} iconSize={36} /></View>
        <Title center size={24}>{t('confirmPayTitle')}</Title>
        <KeyValueCard rows={[[t('confirmAmount'), amount], [t('confirmPaidTo'), paidTo], ...(forWhom ? [[t('confirmFor'), forWhom] as [string, string]] : [])]} />
        <Button icon="face" label={busy ? t('loading') : confirmLabel} onPress={onConfirm} disabled={busy} />
        <Button tone="text" small label={t('cancel')} onPress={onCancel} disabled={busy} />
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: semantic.overlay },
  // Charte v2 (F5-08) : feuille blanche arrondie à 28, poignée grise.
  sheet: { backgroundColor: palette.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: 34, gap: spacing.lg },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: palette.fieldLine },
  icon: { alignItems: 'center' },
});
