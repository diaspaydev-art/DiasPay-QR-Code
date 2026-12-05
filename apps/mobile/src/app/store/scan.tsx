import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useIsFocused } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { api } from '@/state/api';
import { invalidateAll } from '@/state/queries';
import { readScanned, readerError, shouldHandle } from '@/features/store/reader';
import { Button, Icon } from '@/ui';
import { Text } from '@/ui/text';

const FRAME = 260;
const CORNER = 40;

type Phase = { kind: 'scanning' } | { kind: 'checking' } | { kind: 'message'; key: Key };

/**
 * F9-02b (lot E, T4) — Lecteur du client, ouvert depuis l’accueil (« Scanner »). Seul un QR de présentation DPP1 est
 * envoyé au serveur (claimPresentation) ; tout autre QR donne un message neutre, sans appel. Aucune saisie manuelle.
 * Prise en charge valide : écran de décision F9-03 (nom et montant lus auprès du serveur). Refus explicites : expiré,
 * remplacé, déjà utilisé, non reconnu, plus payable, trop de tentatives. Scanner ne déclenche jamais de paiement.
 */
export default function StoreScan() {
  const { t } = useI18n();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [phase, setPhase] = useState<Phase>({ kind: 'scanning' });
  const [torch, setTorch] = useState(false);
  const last = useRef<{ text: string; at: number } | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    if (focused && Platform.OS !== 'web' && permission && !permission.granted && permission.canAskAgain && permission.status === 'undetermined') {
      void requestPermission();
    }
  }, [focused, permission, requestPermission]);

  const handle = useCallback(async (text: string) => {
    const at = Date.now();
    if (busy.current || !shouldHandle(last.current, text, at)) return;
    last.current = { text, at };
    const out = readScanned(text);
    if (out.kind === 'notDiasPay') { setPhase({ kind: 'message', key: 'storeNotDiasPay' }); return; }
    busy.current = true;
    setPhase({ kind: 'checking' });
    try {
      const claim = await api.claimPresentation(out.reference);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      invalidateAll();
      router.replace(`/store/${claim.trancheId}`);
    } catch (e) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      setPhase({ kind: 'message', key: `storeErr_${readerError((e as { code?: string })?.code)}` as Key });
    } finally {
      busy.current = false;
    }
  }, []);

  // Lot E (T6) : injection d’un QR lu, pour les tests de bout en bout dans un navigateur (sans caméra). Compilée seulement
  // si EXPO_PUBLIC_E2E_SCAN est posée (variable remplacée à la compilation ; sinon la branche est retirée du code livré) ;
  // aucun champ à l’écran. La garde de publication bloque un build de production qui la contient (e2eScanReleaseViolation).
  useEffect(() => {
    if (!process.env.EXPO_PUBLIC_E2E_SCAN) return undefined;
    const g = globalThis as { __diaspayE2EScan?: (text: string) => void };
    g.__diaspayE2EScan = (text: string) => { void handle(text); };
    return () => { delete g.__diaspayE2EScan; };
  }, [handle]);

  const native = Platform.OS !== 'web';
  const granted = !!permission?.granted;
  const cameraOn = native && granted && focused && phase.kind === 'scanning';

  return (
    <View style={[st.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {cameraOn ? (
        <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => void handle(data)} accessibilityLabel={t('storeAim')} />
      ) : null}
      <View style={st.head}>
        <Text style={st.title} accessibilityRole="header">{t('scanQrTitle')}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('scanClose')} hitSlop={12} onPress={() => router.back()}>
          <Icon name="close" size={26} color={palette.card} />
        </Pressable>
      </View>
      <View style={st.body}>
        {!native ? (
          <Text style={st.lead}>{t('storeCameraUnavailable')}</Text>
        ) : !granted && permission && !permission.canAskAgain ? (
          <View style={{ gap: spacing.md }}>
            <Text style={st.lead}>{t('storeCameraDenied')}</Text>
            <Button tone="secondary" label={t('openSettings')} onPress={() => void Linking.openSettings()} />
          </View>
        ) : (
          <>
            <Text style={st.lead}>{phase.kind === 'checking' ? t('storeChecking') : t('storeAim')}</Text>
            <View style={st.frame} pointerEvents="none">
              <View style={[st.corner, { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 14 }]} />
              <View style={[st.corner, { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 14 }]} />
              <View style={[st.corner, { bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5, borderBottomLeftRadius: 14 }]} />
              <View style={[st.corner, { bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5, borderBottomRightRadius: 14 }]} />
              <View style={st.line} />
            </View>
          </>
        )}
        {phase.kind === 'message' ? (
          <View style={{ gap: spacing.md }} accessibilityLiveRegion="polite">
            <Text style={st.message}>{t(phase.key)}</Text>
            <Button label={t('scanAgain')} onPress={() => { last.current = null; setPhase({ kind: 'scanning' }); }} />
          </View>
        ) : (
          <View style={st.noteRow}>
            <Icon name="shield" size={16} color={palette.sky} />
            <Text style={st.note}>{t('storeScanNote')}</Text>
          </View>
        )}
      </View>
      {cameraOn ? (
        <Pressable accessibilityRole="button" accessibilityLabel={torch ? t('torchOff') : t('torchOn')} accessibilityState={{ selected: torch }}
          onPress={() => setTorch((v) => !v)} style={[st.torch, torch ? { backgroundColor: palette.yellow } : null]}>
          <Icon name="bolt" size={26} color={torch ? palette.ink : palette.card} />
        </Pressable>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.ink },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.xl, paddingVertical: spacing.lg },
  title: { fontSize: 22, fontWeight: '700', color: palette.card },
  body: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: spacing.xl, paddingHorizontal: spacing.xl },
  lead: { fontSize: fontSize.body + 3, lineHeight: 26, color: palette.card, textAlign: 'center' },
  frame: { width: FRAME, height: FRAME },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: palette.card },
  line: { position: 'absolute', left: 16, right: 16, bottom: 26, height: 3, borderRadius: 2, backgroundColor: palette.yellow },
  noteRow: { flexDirection: 'row', gap: spacing.sm, maxWidth: 320 },
  note: { flex: 1, fontSize: fontSize.body, lineHeight: 21, color: palette.neutralTint },
  message: { fontSize: fontSize.body + 1, lineHeight: 23, color: palette.card, textAlign: 'center', maxWidth: 320 },
  torch: { alignSelf: 'center', marginBottom: spacing.xl, width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.ink },
});
