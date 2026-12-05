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
import { Banner, Button, Callout, Icon, KeyValueCard, Title } from '@/ui';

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
      <Title>{t('verifyRecapTitle')}</Title>
      <KeyValueCard rows={[
        [t('recapPiece'), t('recapPieceValue', { type: t(`idType_${d.documentType}`), sides: sides.map((s) => t(`side_${s}`).toLowerCase()).join(` ${t('and')} `) })],
        [t('selfieLabel'), t('onePhoto')],
        [t('recapName'), session?.profile?.fullName ?? ''],
      ]} />
      <Callout tone="pending" icon="lock" text={t('nameWarning')} />
      <Pressable accessibilityRole="checkbox" aria-checked={agreed} onPress={() => setAgreed((v) => !v)} style={st.consent}>
        <View style={[st.box, agreed ? st.boxOn : null]}>{agreed ? <Icon name="check" size={18} color={palette.card} /> : null}</View>
        <Text style={st.consentText}>{IDENTITY_CONSENT.text[locale === 'en' ? 'en' : 'fr']}</Text>
      </Pressable>
      {error ? <Banner tone="error" text={error} /> : null}
    </VerifyFrame>
  );
}

const st = StyleSheet.create({
  consent: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start', minHeight: 44, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: palette.muted, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  boxOn: { backgroundColor: palette.navy, borderColor: palette.navy },
  consentText: { flex: 1, fontSize: 14, lineHeight: 20, color: palette.ink },
});
