import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { levelRank } from '@diaspay/domain';
import type { EnrolmentLevel } from '@diaspay/domain';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { useEnrolmentQuery } from '@/state/queries';
import { resetEnrolmentDraft } from '@/features/enrolment/store';
import { Text } from '@/ui/text';
import { Button, Screen, TopBar } from '@/ui';

const LEVELS: readonly EnrolmentLevel[] = ['N0', 'N1', 'N2', 'N3'];
const OPEN = ['SUBMITTED', 'IN_REVIEW', 'RESUBMIT_REQUESTED'];

/**
 * F2-01 — Niveaux de vérification (lot B, T6 et T8) : ce que chaque niveau permet, ce qu’il demande. Aucun plafond chiffré
 * (« communiqué avant l’ouverture », point ouvert 1). N3 (institution) est hors de ce lot : présenté sans action.
 */
export default function Levels() {
  const { t } = useI18n();
  const q = useEnrolmentQuery();
  const level = q.data?.level ?? 'N0';
  const open = q.data?.case && OPEN.includes(q.data.case.status) ? q.data.case : undefined;
  const next = LEVELS[levelRank(level) + 1];
  const actionable = next === 'N1' || next === 'N2';

  function go() {
    if (open) { router.push('/verify/status'); return; }
    resetEnrolmentDraft();
    router.push(next === 'N2' ? '/verify/business' : '/verify/document');
  }

  return (
    <Screen style={st.content} footer={(
      <>
        <Text style={st.note}>{t('limitsNote')}</Text>
        {open ? <Button label={t('seeVerification')} onPress={go} />
          : actionable ? <Button label={t('goLevel', { level: next })} onPress={go} /> : null}
      </>
    )}>
      <TopBar title={t('levelsTitle')} />
      <Text style={st.current}>{t('levelCurrent')} <Text style={st.bold}>{t(`level_${level}`)}</Text></Text>
      {LEVELS.map((l) => {
        const done = levelRank(l) <= levelRank(level);
        const isNext = l === next;
        const tag = done ? t('levelDone') : isNext ? (open && open.requestedLevel === l ? t('levelInProgress') : t('levelTodo'))
          : l === 'N2' ? t('levelAfter', { level: 'N1' }) : null;
        return (
          <View key={l} style={[st.card, isNext ? st.cardNext : null]} accessible accessibilityLabel={`${t(`level_${l}`)}. ${t(`levelText_${l}`)}${tag ? `. ${tag}` : ''}`}>
            <View style={st.row}>
              <Text style={st.levelName}>{t(`level_${l}`)}</Text>
              {tag ? <Text style={[st.tag, done ? st.tagDone : isNext ? st.tagTodo : st.tagLater]}>{tag}</Text> : null}
            </View>
            <Text style={st.text}>{t(`levelText_${l}`)}</Text>
            {l === 'N1' || l === 'N2' ? <Text style={st.need}>{t(`levelNeed_${l}`)}</Text> : null}
          </View>
        );
      })}
    </Screen>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.md },
  current: { fontSize: fontSize.body + 1, color: palette.muted },
  bold: { fontWeight: '700', color: palette.ink },
  card: { borderWidth: 1, borderColor: palette.line, borderRadius: radius.lg, padding: spacing.md, gap: spacing.xs, backgroundColor: '#FFFFFF' },
  cardNext: { borderColor: palette.green, borderWidth: 1.5 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  levelName: { fontSize: fontSize.body + 2, fontWeight: '700', color: palette.ink, flexShrink: 1 },
  tag: { fontSize: fontSize.small + 1, fontWeight: '600', paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  tagDone: { backgroundColor: palette.greenTint, color: palette.greenDark },
  tagTodo: { backgroundColor: palette.yellowTint, color: palette.yellowDark },
  tagLater: { color: palette.muted },
  text: { fontSize: fontSize.body + 1, lineHeight: 23, color: palette.ink },
  need: { fontSize: fontSize.body, color: palette.muted },
  note: { fontSize: fontSize.small + 1, lineHeight: 20, color: palette.muted },
});
