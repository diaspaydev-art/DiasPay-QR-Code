import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import type { EnrolmentDocumentView } from '@diaspay/api-client';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { api } from '@/state/api';
import { useSession } from '@/state/auth';
import { useEnrolmentQuery } from '@/state/queries';
import { pickFile } from '@/features/need/pickFile';
import { SIMULATED_PHOTO, resetEnrolmentDraft } from '@/features/enrolment/store';
import { startNewNeed } from '@/state/needWizard';
import { API_MODE } from '@/state/backend';
import { QueryGate } from '@/ui/states';
import { Text } from '@/ui/text';
import { Banner, Button, Icon, Logo, Row, Screen, TopBar } from '@/ui';

/**
 * Suivi de la vérification (lot B, T6) : demande envoyée et en examen (F2-05), une pièce à reprendre avec son motif
 * (F2-06 : les pièces acceptées sont conservées), identité vérifiée (F2-07), ou refus avec motif.
 */
export default function VerifyStatus() {
  const { t, shortDate, errorText } = useI18n();
  const q = useEnrolmentQuery();
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = q.data?.case;
  const label = (d: EnrolmentDocumentView) => (d.kind === 'SELFIE' ? t('selfieLabel') : d.side ? t(`side_${d.side}`)
    : d.kind === 'BUSINESS_REGISTRATION' || d.kind === 'NIU_CERTIFICATE' || d.kind === 'ACTIVITY_PROOF' ? t(`kind_${d.kind}`) : d.kind);

  async function retake(d: EnrolmentDocumentView, simulated = false) {
    setError(null);
    let file = simulated ? SIMULATED_PHOTO : undefined;
    if (!file) {
      const r = await pickFile('camera', { front: d.kind === 'SELFIE' });
      if (r.kind === 'denied') { setError(t('photoDenied')); return; }
      if (r.kind !== 'file') return;
      file = r.file;
    }
    setBusy(true);
    try {
      const up = await api.uploadIdentityFile({ uri: file.uri, mimeType: file.mimeType ?? 'image/jpeg', sizeBytes: file.sizeBytes });
      await api.resubmitEnrolmentDocument(d.id, up);
      await q.refetch();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const home = <Button tone="secondary" label={t('backHome')} onPress={() => router.replace('/home')} />;

  return (
    <QueryGate query={q}>
      {!c ? (
        <Screen footer={home}><TopBar title={t('statusTitle')} /></Screen>
      ) : c.status === 'APPROVED' ? (
        <Screen style={st.center} footer={(
          <>
            <Button label={t('firstRequest')} onPress={() => { startNewNeed(); router.replace('/need/type'); }} />
            <Button tone="text" label={t('becomeN2')} onPress={() => router.replace('/levels')} />
          </>
        )}>
          <View style={st.seal}><Logo size={96} /></View>
          <Text style={st.title} accessibilityRole="header">{c.requestedLevel === 'N2' ? t('verifiedN2Title') : t('verifiedTitle')}</Text>
          <Text style={st.text}>{c.requestedLevel === 'N2' ? t('verifiedN2Text') : t('verifiedText', { name: session?.profile?.fullName ?? '' })}</Text>
        </Screen>
      ) : c.status === 'RESUBMIT_REQUESTED' ? (() => {
        const todo = c.documents?.find((d) => d.status === 'RESUBMIT');
        return (
          <Screen style={st.content} footer={todo ? (
            <>
              <Button label={t('retakeWhat', { what: label(todo).toLowerCase() })} onPress={() => void retake(todo)} disabled={busy} />
              {API_MODE === 'mock' ? <Button tone="text" label={t('simulatePhoto', { what: label(todo).toLowerCase() })} onPress={() => void retake(todo, true)} disabled={busy} /> : null}
            </>
          ) : home}>
            <TopBar title={t('statusTitle')} />
            <Icon name="alert" size={64} color={palette.yellowDark} />
            <Text style={st.title} accessibilityRole="header">{t('resubmitTitle')}</Text>
            <Text style={st.text}>{t('resubmitText')}</Text>
            {todo?.reason ? (
              <View style={st.reason}><Text style={st.reasonText}><Text style={{ fontWeight: '700' }}>{t('reasonLabel')} : </Text>{todo.reason}</Text></View>
            ) : null}
            <View>{c.documents?.map((d) => <Row key={d.id} label={label(d)} value={t(`doc_${d.status}`)} />)}</View>
            {error ? <Banner tone="error" text={error} /> : null}
          </Screen>
        );
      })() : c.status === 'REJECTED' ? (
        <Screen style={st.content} footer={(
          <>
            <Button label={t('startAgain')} onPress={() => { resetEnrolmentDraft(); router.replace('/verify/document'); }} />
            {home}
          </>
        )}>
          <TopBar title={t('statusTitle')} />
          <Icon name="alert" size={64} color={palette.red} />
          <Text style={st.title} accessibilityRole="header">{t('rejectedTitle')}</Text>
          <View style={st.reason}><Text style={st.reasonText}><Text style={{ fontWeight: '700' }}>{t('reasonLabel')} : </Text>{c.rejectionReason ?? ''}</Text></View>
        </Screen>
      ) : (
        <Screen style={st.content} footer={home}>
          <TopBar title={t('statusTitle')} />
          <Icon name="retry" size={64} color={palette.green} />
          <Text style={st.title} accessibilityRole="header">{t('sentTitle')}</Text>
          <Text style={st.text}>{t('sentText')}</Text>
          <View style={st.steps}>
            <Step done label={t('stepSent')} sub={shortDate(c.submittedAt)} />
            <Step current label={t('stepReview')} sub={c.route === 'MANUAL' ? t('reviewByTeam') : t('stepReviewSub')} />
            <Step label={t('stepResult')} last />
          </View>
        </Screen>
      )}
    </QueryGate>
  );
}

function Step({ label, sub, done, current, last }: { label: string; sub?: string; done?: boolean; current?: boolean; last?: boolean }) {
  return (
    <View style={st.step}>
      <View style={st.rail}>
        <View style={[st.dot, done ? st.dotDone : current ? st.dotCurrent : null]} />
        {!last ? <View style={[st.line, done ? { backgroundColor: palette.green } : null]} /> : null}
      </View>
      <View style={{ flex: 1, paddingBottom: spacing.md }}>
        <Text style={[st.stepLabel, !done && !current ? { color: palette.muted, fontWeight: '400' } : null]}>{label}</Text>
        {sub ? <Text style={st.stepSub}>{sub}</Text> : null}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
  center: { flexGrow: 1, justifyContent: 'center', gap: spacing.lg },
  seal: { width: 136, height: 136, borderRadius: 68, borderWidth: 4, borderColor: palette.yellow, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 32, fontWeight: '700', color: palette.ink, lineHeight: 38 },
  text: { fontSize: fontSize.body + 1, lineHeight: 24, color: palette.ink },
  reason: { backgroundColor: palette.yellowTint, borderRadius: radius.md, padding: spacing.md },
  reasonText: { fontSize: fontSize.body, lineHeight: 22, color: palette.yellowDark },
  steps: { marginTop: spacing.sm },
  step: { flexDirection: 'row', gap: spacing.md },
  rail: { alignItems: 'center', width: 20 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: palette.line, backgroundColor: '#FFFFFF' },
  dotDone: { backgroundColor: palette.green, borderColor: palette.green },
  dotCurrent: { borderColor: palette.green, borderWidth: 4 },
  line: { flex: 1, width: 2, backgroundColor: palette.line, minHeight: 28 },
  stepLabel: { fontSize: fontSize.body + 1, fontWeight: '700', color: palette.ink },
  stepSub: { fontSize: fontSize.body, color: palette.muted },
});
