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
import { Banner, Button, Field, Icon, Screen, Segmented, TopBar } from '@/ui';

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
        <TopBar title={t('businessTitle')} subtitle="N2" />
        <View style={st.rep}>
          <Icon name="check" size={20} color={palette.green} />
          <Text style={st.repText}>{t('representative', { name: session?.profile?.fullName ?? '' })}</Text>
        </View>
        <Field label={t('legalName')} value={legalName} onChangeText={setLegalName} placeholder={t('legalNamePlaceholder')} autoCapitalize="words" />
        <Segmented<BusinessType> accessibilityLabel={t('businessType')} value={type} onChange={setType}
          options={BUSINESS_TYPES.map((b) => [b, t(`biz_${b}`)] as const)} />
        <View style={st.row}>
          <Field label={t('rccm')} value={rccm} onChangeText={setRccm} autoCapitalize="characters" containerStyle={{ flex: 1 }} />
          <Field label={t('niu')} value={niu} onChangeText={setNiu} autoCapitalize="characters" containerStyle={{ flex: 1 }} />
        </View>
        <View style={st.files}>
          {KINDS.map((kind) => (
            <View key={kind} style={st.fileRow}>
              <Text style={st.fileLabel}>{t(`kind_${kind}`)}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`${t(`kind_${kind}`)} : ${files[kind] ? t('fileAdded') : t('addFile')}`}
                onPress={() => (API_MODE === 'mock' && !files[kind] && Platform.OS === 'web' ? setFiles((f) => ({ ...f, [kind]: SIMULATED_PHOTO })) : void add(kind))}
                style={st.fileBtn}>
                <Text style={[st.fileAction, files[kind] ? { color: palette.ink } : null]}>{files[kind] ? `✓ ${t('fileAdded')}` : t('addFile')}</Text>
              </Pressable>
            </View>
          ))}
        </View>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed((v) => !v)} style={st.consent}>
          <View style={[st.box, agreed ? st.boxOn : null]}>{agreed ? <Icon name="check" size={18} color="#FFFFFF" /> : null}</View>
          <Text style={st.consentText}>{IDENTITY_CONSENT.text[locale === 'en' ? 'en' : 'fr']}</Text>
        </Pressable>
        {error ? <Banner tone="error" text={error} /> : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  content: { gap: spacing.lg },
  rep: { flexDirection: 'row', gap: spacing.sm, backgroundColor: palette.greenTint, borderRadius: radius.md, padding: spacing.md },
  repText: { flex: 1, fontSize: fontSize.body + 1, lineHeight: 23, color: palette.ink },
  row: { flexDirection: 'row', gap: spacing.md },
  files: { borderTopWidth: 1, borderTopColor: palette.line, paddingTop: spacing.sm },
  fileRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  fileLabel: { fontSize: fontSize.body + 1, color: palette.muted },
  fileBtn: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
  fileAction: { fontSize: fontSize.body + 1, fontWeight: '700', color: palette.green },
  consent: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start', minHeight: 44 },
  box: { width: 26, height: 26, borderRadius: 6, borderWidth: 1.5, borderColor: palette.muted, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  boxOn: { backgroundColor: palette.green, borderColor: palette.green },
  consentText: { flex: 1, fontSize: fontSize.body + 1, lineHeight: 23, color: palette.ink },
});
