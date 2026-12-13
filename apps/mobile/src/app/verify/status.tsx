import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useEndScreen } from '@/features/nav/endScreen';
import type { EnrolmentDocumentView } from '@diaspay/api-client';
import { fontSize, palette, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { api } from '@/state/api';
import { useSession } from '@/state/auth';
import { useEnrolmentQuery } from '@/state/queries';
import { pickFile } from '@/features/need/pickFile';
import { SIMULATED_PHOTO, resetEnrolmentDraft } from '@/features/enrolment/store';
import { startNewNeed } from '@/state/needWizard';
import { API_MODE } from '@/state/backend';
import { QueryGate } from '@/ui/states';
import { HEADING_FAMILY, Text } from '@/ui/text';
import { Avatar, Banner, Button, Callout, Chip, EndMark, Group, Hero, IconTile, Lead, ListItem, Screen, Steps, Title, TopBar } from '@/ui';
import { initials } from '@/lib/format';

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

  // correctifs-rc3 : identité vérifiée = écran de fin (onglet d’origine, sans formulaire de vérification derrière).
  const leave = useEndScreen({}, c?.status === 'APPROVED');
  const home = <Button tone="secondary" label={t('backHome')} onPress={() => router.replace('/home')} />;
  const fullName = session?.profile?.fullName ?? '';

  return (
    <QueryGate query={q}>
      {!c ? (
        <Screen footer={home}><TopBar title={t('statusTitle')} /></Screen>
      ) : c.status === 'APPROVED' ? (
        <Screen background={palette.card} style={st.center} header={<TopBar onBack={leave} />} footer={(
          <>
            <Button label={t('firstRequest')} onPress={() => { startNewNeed(); router.replace('/need/type'); }} />
            <Button tone="secondary" label={t('becomeN2')} onPress={() => router.replace('/levels')} />
          </>
        )}>
          <EndMark kind="success" />
          <Title center size={28}>{c.requestedLevel === 'N2' ? t('verifiedN2Title') : t('verifiedTitle')}</Title>
          <Lead center>{c.requestedLevel === 'N2' ? t('verifiedN2Text') : t('verifiedText', { name: fullName })}</Lead>
          {c.requestedLevel !== 'N2' && fullName ? (
            <Group>
              <View style={st.nameRow}>
                <Avatar initials={initials(fullName)} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={st.name}>{fullName}</Text>
                  <Text style={st.muted}>{t('displayedName')}</Text>
                </View>
                <Chip kind="navy" label={c.requestedLevel} />
              </View>
            </Group>
          ) : null}
        </Screen>
      ) : c.status === 'RESUBMIT_REQUESTED' ? (() => {
        const todo = c.documents?.find((d) => d.status === 'RESUBMIT');
        const docs = c.documents ?? [];
        return (
          <Screen style={st.content} footer={todo ? (
            <>
              <Button icon="camera" label={t('retakeWhat', { what: label(todo).toLowerCase() })} onPress={() => void retake(todo)} disabled={busy} />
              {API_MODE === 'mock' ? <Button tone="text" small label={t('simulatePhoto', { what: label(todo).toLowerCase() })} onPress={() => void retake(todo, true)} disabled={busy} /> : null}
            </>
          ) : home}>
            <TopBar title={t('statusTitle')} />
            <Title>{t('resubmitTitle')}</Title>
            <Lead>{t('resubmitText')}</Lead>
            {todo?.reason ? <Callout tone="pending" icon="warn" text={`${t('reasonLabel')} : ${todo.reason}`} /> : null}
            <Group>
              {docs.map((d, i) => {
                const redo = d.status === 'RESUBMIT';
                const ok = d.status === 'ACCEPTED';
                return (
                  <ListItem key={d.id} icon={redo ? 'camera' : ok ? 'check' : 'doc'} title={label(d)} last={i === docs.length - 1}
                    iconColor={ok ? palette.green : palette.navy} iconBg={ok ? palette.successTint : redo ? palette.pendingTint : palette.sky}
                    right={<Chip kind={ok ? 'active' : redo ? 'pending' : d.status === 'REJECTED' ? 'error' : 'review'} icon={ok ? 'check' : undefined} label={t(`doc_${d.status}`)} />} />
                );
              })}
            </Group>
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
          <EndMark kind="error" icon="close" />
          <Title center>{t('rejectedTitle')}</Title>
          <Callout tone="error" icon="warn" text={`${t('reasonLabel')} : ${c.rejectionReason ?? ''}`} />
        </Screen>
      ) : (
        <Screen style={st.content} footer={home}>
          <TopBar title={t('statusTitle')} />
          <Hero>
            <View style={st.heroRow}>
              <IconTile name="clock" size={44} bg={palette.card} rounded={14} iconSize={22} />
              <View>
                <Text style={st.heroTitle} accessibilityRole="header">{t('sentTitle')}</Text>
                <Text style={st.onNavy}>{t('reviewOngoing')}</Text>
              </View>
            </View>
            <Text style={st.heroText}>{t('sentText')}</Text>
          </Hero>
          <Group style={st.card}>
            <Steps items={[
              { title: t('stepSent'), sub: shortDate(c.submittedAt), state: 'done' },
              { title: t('stepReview'), sub: c.route === 'MANUAL' ? t('reviewByTeam') : t('stepReviewSub'), state: 'now' },
              { title: t('stepResult'), state: 'todo' },
            ]} />
          </Group>
        </Screen>
      )}
    </QueryGate>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'stretch', gap: 18, paddingHorizontal: spacing.xxl },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  name: { fontSize: fontSize.body, fontWeight: '700', color: palette.ink },
  muted: { fontSize: fontSize.small, color: palette.muted, marginTop: 2 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  heroTitle: { fontFamily: HEADING_FAMILY, fontSize: 20, fontWeight: '700', color: palette.card },
  onNavy: { fontSize: 14, color: semantic.onPrimaryMuted, marginTop: 2 },
  heroText: { fontSize: 14, lineHeight: 20, color: palette.reviewTint },
  card: { padding: spacing.lg },
});
