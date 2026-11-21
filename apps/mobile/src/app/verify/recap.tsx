import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { IDENTITY_CONSENT, sidesFor } from '@diaspay/domain';
import type { EnrolmentDocumentInput } from '@diaspay/domain';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { api } from '@/state/api';
import { useSession } from '@/state/auth';
import { pieceComplete, resetEnrolmentDraft, useEnrolmentDraft } from '@/features/enrolment/store';
import type { PickedFile } from '@/features/need/pickFile';
import { VerifyFrame } from '@/features/enrolment/VerifyFrame';
import { Text } from '@/ui/text';
import { Banner, Button, Icon, Row } from '@/ui';

/**
 * F2-04 — Récapitulatif : pièce, selfie, nom affiché aux payeurs (figé après la vérification), consentement versionné
 * (exigence 5.3, critère V-03). L’envoi transmet les photos (empreinte SHA-256), puis le dossier.
 */
export default function RecapStep() {
  const { t, locale, errorText } = useI18n();
  const d = useEnrolmentDraft();
  const { session } = useSession();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sides = sidesFor(d.documentType);
  const ready = pieceComplete(d) && !!d.selfie && agreed;

  const up = (f: PickedFile) => api.uploadIdentityFile({ uri: f.uri, mimeType: f.mimeType ?? 'image/jpeg', sizeBytes: f.sizeBytes });

  async function send() {
    if (!ready || busy) return;
    setBusy(true); setError(null);
    try {
      const documents: EnrolmentDocumentInput[] = [];
      for (const side of sides) documents.push({ kind: 'ID_DOCUMENT', documentType: d.documentType, side, ...(await up(d.sides[side]!)) });
      documents.push({ kind: 'SELFIE', ...(await up(d.selfie!)) });
      await api.submitEnrolment({
        level: 'N1', documents,
        consents: [{ purpose: IDENTITY_CONSENT.purpose, version: IDENTITY_CONSENT.version, locale: locale === 'en' ? 'en' : 'fr' }],
      });
      resetEnrolmentDraft();
      router.replace('/verify/status');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <VerifyFrame step={3} footer={<Button label={busy ? t('sendingPhotos') : t('sendRequest')} onPress={() => void send()} disabled={!ready || busy} />}>
      <Text style={st.title} accessibilityRole="header">{t('verifyRecapTitle')}</Text>
      <View>
        <Row label={t('recapPiece')} value={t('recapPieceValue', { type: t(`idType_${d.documentType}`), sides: sides.map((s) => t(`side_${s}`).toLowerCase()).join(` ${t('and')} `) })} />
        <Row label={t('selfieLabel')} value={t('onePhoto')} />
        <Row label={t('recapName')} value={session?.profile?.fullName ?? ''} />
      </View>
      <View style={st.warn}>
        <Icon name="alert" size={18} color={palette.yellowDark} />
        <Text style={st.warnText}>{t('nameWarning')}</Text>
      </View>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed((v) => !v)} style={st.consent}>
        <View style={[st.box, agreed ? st.boxOn : null]}>{agreed ? <Icon name="check" size={18} color="#FFFFFF" /> : null}</View>
        <Text style={st.consentText}>{IDENTITY_CONSENT.text[locale === 'en' ? 'en' : 'fr']}</Text>
      </Pressable>
      {error ? <Banner tone="error" text={error} /> : null}
    </VerifyFrame>
  );
}

const st = StyleSheet.create({
  title: { fontSize: 28, fontWeight: '700', color: palette.ink },
  warn: { flexDirection: 'row', gap: spacing.sm, backgroundColor: palette.yellowTint, borderRadius: radius.md, padding: spacing.md },
  warnText: { flex: 1, fontSize: fontSize.body, lineHeight: 22, color: palette.yellowDark },
  consent: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start', minHeight: 44 },
  box: { width: 26, height: 26, borderRadius: 6, borderWidth: 1.5, borderColor: palette.muted, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  boxOn: { backgroundColor: palette.green, borderColor: palette.green },
  consentText: { flex: 1, fontSize: fontSize.body + 1, lineHeight: 23, color: palette.ink },
});
