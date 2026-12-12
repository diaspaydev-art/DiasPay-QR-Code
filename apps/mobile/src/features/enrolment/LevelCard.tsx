import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { EnrolmentLevel } from '@diaspay/domain';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { Chip } from '@/ui';
import type { ChipKind } from '@/ui';
import { Text } from '@/ui/text';

/**
 * Carte d’un niveau de vérification (charte v2, F2-01) : pastille du code (bleu nuit pour le niveau suivant), titre, état
 * en pastille, ce que le niveau permet, les pièces à fournir et, pour le niveau suivant, l’action.
 */
export function LevelCard({ level, state, stateLabel, next, children }: {
  level: EnrolmentLevel; state?: ChipKind; stateLabel?: string; next?: boolean; children?: ReactNode;
}) {
  const { t } = useI18n();
  const raw = level === 'N1' || level === 'N2' ? t(`levelNeed_${level}`) : '';
  // « À fournir : une pièce d’identité… » : minuscule après les deux-points, sauf pour un sigle (« RCCM, NIU… », T9h).
  const need = raw && !/^\p{Lu}{2}/u.test(raw) ? raw.charAt(0).toLocaleLowerCase() + raw.slice(1) : raw;
  return (
    <View style={[st.card, next ? st.next : null]} accessible={!children}
      accessibilityLabel={[`${level}, ${t(`levelName_${level}`)}`, stateLabel, t(`levelText_${level}`), need ? t('levelToProvide', { what: need }) : ''].filter(Boolean).join('. ')}>
      <View style={st.head}>
        <View style={[st.code, next ? st.codeNext : null]}><Text style={[st.codeText, next ? { color: palette.card } : null]}>{level}</Text></View>
        <Text style={st.title}>{t(`levelName_${level}`)}</Text>
        {stateLabel && state ? <Chip kind={state} icon={state === 'active' ? 'check' : undefined} label={stateLabel} /> : null}
      </View>
      <Text style={st.text}>{t(`levelText_${level}`)}</Text>
      {need ? <Text style={st.need}>{t('levelToProvide', { what: need })}</Text> : null}
      {children ? <View style={{ marginTop: 6 }}>{children}</View> : null}
    </View>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.line, borderRadius: radius.card, paddingVertical: 14, paddingHorizontal: spacing.lg, gap: 6 },
  next: { borderWidth: 2, borderColor: palette.navy, paddingVertical: 13, paddingHorizontal: 15 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  code: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: palette.sky, alignItems: 'center', justifyContent: 'center' },
  codeNext: { backgroundColor: palette.navy },
  codeText: { fontSize: 14, fontWeight: '700', color: palette.navy },
  title: { flex: 1, fontSize: fontSize.body, fontWeight: '700', color: palette.ink },
  text: { fontSize: 14, lineHeight: 20, color: palette.ink },
  need: { fontSize: fontSize.small, color: palette.muted },
});
