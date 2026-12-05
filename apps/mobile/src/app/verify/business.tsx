import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { BUSINESS_TYPES, ENROLMENT_REQUIREMENTS, IDENTITY_CONSENT } from '@diaspay/domain';
import type { BusinessType, EnrolmentDocumentInput } from '@diaspay/domain';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { api } from '@/state/api';
import { useSession } from '@/state/auth';
import { pickFile } from '@/features/need/pickFile';
import type { PickedFile } from '@/features/need/pickFile';
import { SIMULATED_PHOTO } from '@/features/enrolment/store';
import { API_MODE } from '@/state/backend';
import { Text } from '@/ui/text';
import { Banner, Button, Callout, Chip, Field, Group, Icon, ListItem, Screen, Segmented, TopBar } from '@/ui';
import { SectionTitle } from '@/features/profile/rows';

const KINDS = ENROLMENT_REQUIREMENTS.N2 as ReadonlyArray<'BUSINESS_REGISTRATION' | 'NIU_CERTIFICATE' | 'ACTIVITY_PROOF'>;

/**
 * F2-08 — Commerçant ou prestataire (niveau N2, lot B T7) : représentant déjà N1, informations de l’activité (raison
 * sociale, type, RCCM, NIU), pièces (extrait RCCM, attestation NIU, justificatif d’activité), consentement. Le dossier
 * est examiné par l’équipe DiasPay (revue interne, décision B-4).
 */
export default function BusinessStep() {
  const { t, locale, errorText } = useI18n();
  const { session } = useSession();
  const [legalName, setLegalName] = useState('');
  const [type, setType] = useState<BusinessType>('COMMERCE');
  const [rccm, setRccm] = useState('');
  const [niu, setNiu] = useState('');
  const [files, setFiles] = useState<Partial<Record<string, PickedFile>>>({});
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = legalName.trim().length >= 2 && rccm.trim().length >= 3 && niu.trim().length >= 3 && KINDS.every((k) => files[k]) && agreed;

  async function add(kind: string) {
    setError(null);
    const r = await pickFile('document');
    if (r.kind === 'file') setFiles((f) => ({ ...f, [kind]: r.file }));
  }

  async function send() {
    if (!ready || busy) return;
    setBusy(true); setError(null);
    try {
      const documents: EnrolmentDocumentInput[] = [];
      for (const kind of KINDS) {
        const f = files[kind]!;
        documents.push({ kind, ...(await api.uploadIdentityFile({ uri: f.uri, mimeType: f.mimeType ?? 'application/pdf', sizeBytes: f.sizeBytes })) });
      }
      await api.submitEnrolment({
        level: 'N2', documents, data: { legalName: legalName.trim(), businessType: type, rccm: rccm.trim(), niu: niu.trim() },
        consents: [{ purpose: IDENTITY_CONSENT.purpose, version: IDENTITY_CONSENT.version, locale: locale === 'en' ? 'en' : 'fr' }],
      });
      router.replace('/verify/status');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen style={st.content} footer={<Button label={busy ? t('sendingPhotos') : t('sendN2')} onPress={() => void send()} disabled={!ready || busy} />}>
        <TopBar title={t('businessTitle')} right={<Chip kind="navy" label="N2" />} />
        <Callout tone="success" icon="shieldok" text={t('representative', { name: session?.profile?.fullName ?? '' })} />
        <Field label={t('legalName')} value={legalName} onChangeText={setLegalName} placeholder={t('legalNamePlaceholder')} autoCapitalize="words" />
        <Segmented<BusinessType> accessibilityLabel={t('businessType')} value={type} onChange={setType}
          options={BUSINESS_TYPES.map((b) => [b, t(`biz_${b}`)] as const)} />
        <View style={st.row}>
          <Field label={t('rccm')} value={rccm} onChangeText={setRccm} autoCapitalize="characters" containerStyle={{ flex: 1 }} />
          <Field label={t('niu')} value={niu} onChangeText={setNiu} autoCapitalize="characters" containerStyle={{ flex: 1 }} />
        </View>
        <SectionTitle>{t('proofsLabel')}</SectionTitle>
        <Group>
          {KINDS.map((kind, i) => {
            const added = !!files[kind];
            return (
              <ListItem key={kind} icon={added ? 'docok' : 'docadd'} iconColor={added ? palette.green : palette.navy} iconBg={added ? palette.successTint : palette.sky}
                title={t(`kind_${kind}`)} sub={t('pdfOrPhoto')} last={i === KINDS.length - 1}
                right={added ? (
                  // Pièce ajoutée : un appui la remplace (comme avant la charte v2).
                  <Pressable accessibilityRole="button" accessibilityLabel={`${t(`kind_${kind}`)} : ${t('fileAdded')}`} hitSlop={10} onPress={() => void add(kind)}>
                    <Chip kind="active" icon="check" label={t('fileAdded')} />
                  </Pressable>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel={`${t(`kind_${kind}`)} : ${t('addFile')}`} hitSlop={4}
                    onPress={() => (API_MODE === 'mock' && Platform.OS === 'web' ? setFiles((f) => ({ ...f, [kind]: SIMULATED_PHOTO })) : void add(kind))}
                    style={st.addBtn}>
                    <Text style={st.addText}>{t('addFile')}</Text>
                  </Pressable>
                )} />
            );
          })}
        </Group>
        <Pressable accessibilityRole="checkbox" aria-checked={agreed} onPress={() => setAgreed((v) => !v)} style={st.consent}>
          <View style={[st.box, agreed ? st.boxOn : null]}>{agreed ? <Icon name="check" size={18} color={palette.card} /> : null}</View>
          <Text style={st.consentText}>{IDENTITY_CONSENT.text[locale === 'en' ? 'en' : 'fr']}</Text>
        </Pressable>
        {error ? <Banner tone="error" text={error} /> : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.md },
  addBtn: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1.5, borderColor: palette.navy, justifyContent: 'center' },
  addText: { fontSize: fontSize.small, fontWeight: '600', color: palette.navy },
  consent: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start', minHeight: 44, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: palette.muted, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  boxOn: { backgroundColor: palette.navy, borderColor: palette.navy },
  consentText: { flex: 1, fontSize: 14, lineHeight: 20, color: palette.ink },
});
