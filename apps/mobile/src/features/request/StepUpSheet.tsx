import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { fontSize, palette, radius, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { requestOtp, verifyOtp } from '@/state/auth';
import { CodeInput } from '@/ui/CodeInput';
import { Banner, Button, Icon } from '@/ui';
import { Text } from '@/ui/text';
import { sheetAnimation, useReducedMotion } from '@/ui/motion';

/**
 * Lot C (T7) — Authentification renforcée selon le risque (exigence 5.2) : le serveur a répondu STEP_UP_REQUIRED (montant
 * au-delà du seuil, aucun code SMS récent). Le code est envoyé au numéro vérifié du compte ; sa vérification ouvre une
 * nouvelle session (même compte, revendication amr « otp » récente), puis le paiement reprend avec la même clé.
 */
export function StepUpSheet({ visible, phone, onVerified, onCancel }: {
  visible: boolean; phone: string; onVerified: () => void; onCancel: () => void;
}): ReactNode {
  const reducedMotion = useReducedMotion();   // finition : aucune feuille qui glisse si le mouvement est réduit
  const { t, errorText } = useI18n();
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''));
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) { setSent(false); setDigits(Array(6).fill('')); setError(null); return; }
    let alive = true;
    requestOtp(phone).then(() => { if (alive) setSent(true); }, (e) => { if (alive) setError(errorText(e)); });
    return () => { alive = false; };
  }, [visible, phone, errorText]);

  const code = digits.join('');
  async function verify() {
    if (code.length !== 6 || busy) return;
    setBusy(true); setError(null);
    try { await verifyOtp(phone, code); onVerified(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  return (
    <Modal visible={visible} transparent animationType={sheetAnimation(reducedMotion)} onRequestClose={onCancel}>
      <Pressable accessibilityRole="button" style={st.backdrop} onPress={busy ? undefined : onCancel} accessibilityLabel={t('cancel')} />
      <View style={st.sheet} accessibilityViewIsModal>
        <View style={st.icon}><Icon name="shield" size={40} color={palette.navy} /></View>
        <Text style={st.title} accessibilityRole="header">{t('stepUpTitle')}</Text>
        <Text style={st.text}>{sent ? t('stepUpText', { phone }) : t('loading')}</Text>
        <CodeInput digits={digits} onChange={setDigits} onSubmit={() => void verify()} error={!!error} label={t('stepUpCodeLabel')}
          digitLabel={(n, total) => t('otpDigit', { n, total })} />
        {error ? <Banner tone="error" text={error} /> : null}
        <Button label={busy ? t('loading') : t('stepUpConfirm')} onPress={() => void verify()} disabled={code.length !== 6 || busy || !sent} />
        <Button tone="text" label={t('cancel')} onPress={onCancel} disabled={busy} />
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: semantic.overlay },
  sheet: { backgroundColor: palette.card, borderTopLeftRadius: radius.xl + 8, borderTopRightRadius: radius.xl + 8, padding: spacing.xl, paddingBottom: spacing.xxl + 8, gap: spacing.md },
  icon: { alignItems: 'center' },
  title: { fontSize: fontSize.headline, fontWeight: '800', color: palette.ink },
  text: { fontSize: fontSize.body, color: palette.ink, lineHeight: 21 },
});
