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
import { Banner, Button, Icon } from '@/ui';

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
      <Text style={st.title} accessibilityRole="header">{t('idDocTitle')}</Text>
      <View style={st.chips} accessibilityRole="radiogroup" accessibilityLabel={t('idDocType')}>
        {ID_DOCUMENT_TYPES.map((type: IdDocumentType) => {
          const on = d.documentType === type;
          return (
            <Pressable key={type} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setDocumentType(type)}
              style={[st.chip, on ? st.chipOn : null]}>
              <Text style={[st.chipText, on ? { color: '#FFFFFF' } : null]}>{t(`idType_${type}`)}</Text>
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
                ? <View style={st.check}><Icon name="check" color="#FFFFFF" /></View>
                : <Icon name="scan" color={palette.green} size={28} />}
              <Text style={st.tileTitle}>{t(`side_${side}`)}</Text>
              <Text style={[st.tileSub, done ? { color: palette.green } : null]}>{done ? t('photoTaken') : t('takePhoto')}</Text>
            </Pressable>
          );
        })}
      </View>
      {missing ? <Button tone="text" label={t('fromLibrary')} onPress={() => void take(missing, 'library')} /> : null}
      <Text style={st.hint}>{t('idDocHint')}</Text>
      {error ? <Banner tone="error" text={error} /> : null}
    </VerifyFrame>
  );
}

const st = StyleSheet.create({
  title: { fontSize: 28, fontWeight: '700', color: palette.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { minHeight: 44, paddingHorizontal: spacing.lg, borderRadius: 999, borderWidth: 1, borderColor: palette.line, justifyContent: 'center' },
  chipOn: { backgroundColor: palette.green, borderColor: palette.green },
  chipText: { fontSize: fontSize.body + 1, fontWeight: '600', color: palette.ink },
  tiles: { flexDirection: 'row', gap: spacing.md },
  tile: { flex: 1, minHeight: 150, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, padding: spacing.md },
  tileDone: { borderWidth: 1.5, borderColor: palette.green, backgroundColor: palette.greenTint },
  tileTodo: { borderWidth: 1.5, borderColor: palette.line, borderStyle: 'dashed' },
  check: { width: 44, height: 44, borderRadius: 22, backgroundColor: palette.green, alignItems: 'center', justifyContent: 'center' },
  tileTitle: { fontSize: fontSize.body + 2, fontWeight: '700', color: palette.ink },
  tileSub: { fontSize: fontSize.body, color: palette.muted },
  hint: { fontSize: fontSize.small + 1, lineHeight: 20, color: palette.muted },
});
