import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { router } from 'expo-router';
import type { NeedStep } from '@diaspay/domain';
import { useI18n } from '@/i18n';
import { dispatch, needContext, useWizard } from '@/state/needWizard';
import { Button, ProgressSteps, Screen, Title, TopBar } from '@/ui';
import { STEP_COUNT, canContinue, nextStep, prevStep, stepIndex } from './wizard';

/**
 * Cadre commun des six étapes (charte v2, F4) : en-tête « Nouvelle demande » avec « Étape n sur 6 » à droite, barre de
 * progression, titre de l’étape (`heading`), contenu défilant, bouton « Continuer ». `detail` complète l’étape lue.
 */
export function WizardFrame({ title, detail, heading, children, footer, extraFooter }: {
  title?: string; detail?: string; heading?: string; children: ReactNode; footer?: ReactNode; extraFooter?: ReactNode;
}) {
  const { t } = useI18n();
  const wiz = useWizard();
  if (!wiz) return null;
  const n = stepIndex(wiz.step);
  const step = t('stepOf', { n, total: STEP_COUNT });
  const stepLabel = detail ? t('stepOfDetail', { n, total: STEP_COUNT, detail }) : step;
  const ok = canContinue(wiz, needContext());

  function back() {
    const prev = prevStep(wiz!.step);
    if (!prev) { if (router.canGoBack()) router.back(); else router.replace('/home'); return; }
    dispatch({ type: 'back' });
    router.dismissTo(`/need/${prev}`);
  }
  function next() {
    const to: NeedStep = nextStep(wiz!.step);
    dispatch({ type: 'next', ctx: needContext() });
    router.push(`/need/${to}`);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <Screen footer={footer ?? (<>{extraFooter}<Button label={t('continue')} onPress={next} disabled={!ok} /></>)}>
        <TopBar title={title ?? t('newNeedTitle')} step={step} onBack={back} />
        <ProgressSteps step={n} total={STEP_COUNT} accessibilityLabel={stepLabel} />
        {heading ? <Title>{heading}</Title> : null}
        {children}
      </Screen>
    </KeyboardAvoidingView>
  );
}
