import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { levelRank } from '@diaspay/domain';
import type { EnrolmentLevel } from '@diaspay/domain';
import { useI18n } from '@/i18n';
import { useEnrolmentQuery } from '@/state/queries';
import { resetEnrolmentDraft } from '@/features/enrolment/store';
import { Button, Screen, Small, TopBar } from '@/ui';
import { LevelCard } from '@/features/enrolment/LevelCard';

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
    <Screen style={st.content}>
      <TopBar title={t('levelsTitle')} />
      {LEVELS.map((l) => {
        const done = levelRank(l) <= levelRank(level);
        const isNext = l === next;
        const inProgress = isNext && open && open.requestedLevel === l;
        const state = done ? 'active' as const : isNext ? (inProgress ? 'pending' as const : 'review' as const) : l === 'N2' ? 'draft' as const : undefined;
        const label = done ? t('levelDone') : isNext ? (inProgress ? t('levelInProgress') : t('levelTodo')) : l === 'N2' ? t('levelAfter', { level: 'N1' }) : undefined;
        return (
          <LevelCard key={l} level={l} next={isNext} state={state} stateLabel={label}>
            {isNext && open ? <Button small label={t('seeVerification')} onPress={go} />
              : isNext && actionable ? <Button small label={t('levelStart')} accessibilityLabel={t('goLevel', { level: next })} onPress={go} /> : null}
          </LevelCard>
        );
      })}
      <Small>{t('limitsNote')}</Small>
    </Screen>
  );
}

const st = StyleSheet.create({
  content: { gap: 10 },
});
