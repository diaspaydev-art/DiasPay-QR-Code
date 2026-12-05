import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ID_DOCUMENT_TYPES, sidesFor } from '@diaspay/domain';
import type { DocumentSide, IdDocumentType } from '@diaspay/domain';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { pickFile } from '@/features/need/pickFile';
import type { PickSource } from '@/features/need/pickFile';
import { SIMULATED_PHOTO, pieceComplete, setDocumentType, setSide, useEnrolmentDraft } from '@/features/enrolment/store';
import { VerifyFrame } from '@/features/enrolment/VerifyFrame';
import { API_MODE } from '@/state/backend';
import { Text } from '@/ui/text';
import { Banner, Button, Callout, Icon, Title } from '@/ui';

/** F2-02 — Pièce d’identité : type (carte, passeport, titre de séjour), puis recto et verso, ou la page avec photo. */
export default function DocumentStep() {
  const { t } = useI18n();
  const d = useEnrolmentDraft();
  const [error, setError] = useState<string | null>(null);
  const sides = sidesFor(d.documentType);
  const missing = sides.find((s) => !d.sides[s]);

  async function take(side: DocumentSide, source: PickSource) {
    setError(null);
    const r = await pickFile(source);
    if (r.kind === 'file') setSide(side, r.file);
    else if (r.kind === 'denied') setError(t('photoDenied'));
  }

  return (
    <VerifyFrame step={1} footer={(
      <>
        <Button label={t('continue')} onPress={() => router.push('/verify/selfie')} disabled={!pieceComplete(d)} />
        {API_MODE === 'mock' && missing
          ? <Button tone="text" label={t('simulatePhoto', { what: t(`side_${missing}`).toLowerCase() })} onPress={() => setSide(missing, SIMULATED_PHOTO)} />
          : null}
      </>
    )}>
      <Title>{t('idDocTitle')}</Title>
      <View style={st.chips} accessibilityRole="radiogroup" accessibilityLabel={t('idDocType')}>
        {ID_DOCUMENT_TYPES.map((type: IdDocumentType) => {
          const on = d.documentType === type;
          return (
            <Pressable key={type} accessibilityRole="radio" aria-checked={on} onPress={() => setDocumentType(type)}
              style={[st.chip, on ? st.chipOn : null]}>
              <Text style={[st.chipText, on ? { color: palette.card } : null]}>{t(`idType_${type}`)}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={st.tiles}>
        {sides.map((side) => {
          const done = !!d.sides[side];
          return (
            <Pressable key={side} accessibilityRole="button" accessibilityLabel={`${t(`side_${side}`)} : ${done ? t('photoTaken') : t('takePhoto')}`}
              onPress={() => void take(side, 'camera')} style={[st.tile, done ? st.tileDone : st.tileTodo]}>
              {done
                ? <Icon name="check" color={palette.green} size={28} strokeWidth={2.4} />
                : <Icon name="camera" color={palette.navy} size={28} strokeWidth={1.6} />}
              <Text style={st.tileTitle}>{t(`side_${side}`)}</Text>
              <Text style={[st.tileSub, done ? { color: palette.greenDark } : null]}>{done ? t('photoTaken') : t('takePhoto')}</Text>
            </Pressable>
          );
        })}
      </View>
      {missing ? <Button tone="text" label={t('fromLibrary')} onPress={() => void take(missing, 'library')} /> : null}
      <Callout text={t('idDocHint')} />
      {error ? <Banner tone="error" text={error} /> : null}
    </VerifyFrame>
  );
}

const st = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { flexGrow: 1, minHeight: 44, paddingHorizontal: spacing.md, borderRadius: radius.pill, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: palette.navy, borderColor: palette.navy },
  chipText: { fontSize: fontSize.small, fontWeight: '600', color: palette.navy },
  tiles: { flexDirection: 'row', gap: spacing.md },
  // Charte v2 (F2-02) : photo prise : contour vert et fond vert pâle ; à prendre : pointillés bleu nuit.
  tile: { flex: 1, height: 132, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center', gap: 6, padding: spacing.md },
  tileDone: { borderWidth: 2, borderColor: palette.green, backgroundColor: palette.successTint },
  tileTodo: { borderWidth: 1.5, borderColor: palette.navy, borderStyle: 'dashed', backgroundColor: palette.card },
  tileTitle: { fontSize: fontSize.body, fontWeight: '700', color: palette.ink },
  tileSub: { fontSize: fontSize.small, color: palette.muted },
});
