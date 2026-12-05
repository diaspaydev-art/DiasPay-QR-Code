import { useState } from 'react';
import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { fontSize, palette, radius, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { api } from '@/state/api';
import { Banner, Button } from '@/ui';
import { showToast } from '@/ui/Toast';
import { Text } from '@/ui/text';
import { sheetAnimation, useReducedMotion } from '@/ui/motion';

/**
 * F6-04 (lot D, T5) — Annuler la demande (avant tout paiement), ou les échéances restantes d’un plan (décision 2, depuis
 * l’échéancier) : confirmation, puis transition_tx(…, CANCELLED) ; les références sont révoquées, les pièces restent dans
 * l’historique (S-04).
 */
export function CancelSheet({ visible, txId, payerName, mode, onClose, onDone }: {
  visible: boolean; txId: string; payerName: string; mode: 'request' | 'remaining'; onClose: () => void; onDone?: () => void;
}): ReactNode {
  const reducedMotion = useReducedMotion();   // finition : aucune feuille qui glisse si le mouvement est réduit
  const { t, errorText } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function cancel() {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      await api.cancelOperation(txId);
      showToast(t(mode === 'request' ? 'cancelDone' : 'cancelRemainingDone'));
      onClose(); onDone?.();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal visible={visible} transparent animationType={sheetAnimation(reducedMotion)} onRequestClose={onClose}>
      <Pressable accessibilityRole="button" style={st.backdrop} onPress={busy ? undefined : onClose} accessibilityLabel={t('keepRequest')} />
      <View style={st.sheet} accessibilityViewIsModal>
        <Text style={st.title} accessibilityRole="header">{t(mode === 'request' ? 'cancelTitle' : 'cancelRemainingTitle')}</Text>
        <Text style={st.text}>{t(mode === 'request' ? 'cancelText' : 'cancelRemainingText', { name: payerName })}</Text>
        {error ? <Banner tone="error" text={error} /> : null}
        <Button tone="destructive" label={busy ? t('loading') : t(mode === 'request' ? 'cancelRequest' : 'cancelRemaining')} onPress={() => void cancel()} disabled={busy} />
        <Button tone="text" label={t('keepRequest')} onPress={onClose} disabled={busy} />
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: semantic.overlay },
  sheet: { backgroundColor: palette.card, borderTopLeftRadius: radius.xl + 8, borderTopRightRadius: radius.xl + 8, padding: spacing.xl, paddingBottom: spacing.xxl + 8, gap: spacing.md },
  title: { fontSize: fontSize.headline + 2, fontWeight: '800', color: palette.ink },
  text: { fontSize: fontSize.body + 1, lineHeight: 23, color: palette.ink },
});
