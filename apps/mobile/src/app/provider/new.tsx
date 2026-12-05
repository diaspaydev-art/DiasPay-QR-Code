import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import type { ModuleCode, NeedDraft } from '@diaspay/domain';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n, verticalLabel } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { api } from '@/state/api';
import { useModuleList } from '@/state/modules';
import { useEnrolmentQuery } from '@/state/queries';
import { AmountField } from '@/features/need/AmountField';
import { pickFile } from '@/features/need/pickFile';
import { Banner, Button, Field, Icon, Screen, Segmented, StatusLabel, TopBar } from '@/ui';
import { Text } from '@/ui/text';

interface Attached { id: string; name: string }

/**
 * F7-02 (lot D, T7) — Nouvelle demande d’un prestataire vérifié (N2 ou N3) : type de besoin, élève ou bénéficiaire, objet,
 * montant (FCFA), téléphone du payeur, pièces ; envoi au payeur (F7-03). Le payeur la reçoit dans son espace de vérification
 * (lot C), avec l’identité vérifiée du prestataire. En dessous de N2 : refus du serveur (ENROLMENT_REQUIRED), et l’écran
 * oriente vers les niveaux. Critère S-06.
 */
export default function ProviderNewRequest() {
  const { t, locale, errorText } = useI18n();
  const modules = useModuleList().filter((m) => m.enabled);
  const level = useEnrolmentQuery().data?.level ?? 'N0';
  const allowed = level === 'N2' || level === 'N3';
  const [vertical, setVertical] = useState<ModuleCode | undefined>(modules[0]?.code);
  const mod = modules.find((m) => m.code === vertical);
  const [beneficiary, setBeneficiary] = useState('');
  const [purpose, setPurpose] = useState('');
  const [amount, setAmount] = useState<number | undefined>();
  const [phone, setPhone] = useState('');
  const [draft, setDraft] = useState<NeedDraft | null>(null);
  const [files, setFiles] = useState<Attached[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const docKind = mod?.requiredDocuments.find((d) => d.required)?.kind ?? mod?.requiredDocuments[0]?.kind;
  const byReference = mod?.beneficiaryMode === 'REFERENCE_ONLY';
  const ready = allowed && !!vertical && purpose.trim().length >= 3 && !!amount && phone.trim().length >= 8
    && (mod?.beneficiaryMode === 'NONE' || beneficiary.trim().length >= 2) && (!mod?.requiredDocuments.some((d) => d.required) || files.length > 0);

  /** Brouillon du serveur, créé au premier besoin (pièce ou envoi), puis mis à jour avec la saisie. */
  async function saved(): Promise<NeedDraft> {
    const base = draft ?? await api.createDraft({ vertical: vertical!, creatorRole: 'PROVIDER' });
    if (!draft) setDraft(base);
    return api.saveDraft({
      ...base, vertical: vertical!, amountMinor: amount, currency: 'XAF', purpose: purpose.trim(),
      ...(byReference ? { beneficiaryReference: beneficiary.trim().toUpperCase() } : mod?.beneficiaryMode === 'NONE' ? {} : { beneficiaryName: beneficiary.trim() }),
      counterpartyPhone: phone.trim(), planType: 'SINGLE', tranches: [{ label: purpose.trim() || t('requestLabel'), amountMinor: amount ?? 0 }], step: 'recap',
    });
  }

  async function attach() {
    if (busy || !vertical || !docKind) return;
    setError(null);
    const res = await pickFile('document');
    if (res.kind === 'denied') { setError(t('permissionDenied_library')); return; }
    if (res.kind !== 'file') return;
    setBusy(true);
    try {
      const d = await saved();
      const doc = await api.attachDocument(d.id, { kind: docKind as never, name: res.file.name, mimeType: res.file.mimeType, sizeBytes: res.file.sizeBytes, uri: res.file.uri });
      setFiles((f) => [...f, { id: doc.id, name: doc.name }]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!ready || busy) return;
    setBusy(true); setError(null);
    try {
      const d = await saved();
      const tx = await api.submitNeed(d.id);
      router.replace(`/provider/sent/${tx.id}`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen footer={<Button label={busy ? t('loading') : t('sendToPayer')} onPress={() => void send()} disabled={!ready || busy} />}>
      <TopBar title={t('newNeed')} />
      {!allowed ? (
        <View style={{ gap: spacing.sm }}>
          <Banner tone="error" text={t('providerLevelRequired')} />
          <Button tone="secondary" label={t('seeLevels')} onPress={() => router.push('/levels')} />
        </View>
      ) : null}
      {modules.length > 1 ? (
        <Segmented<ModuleCode> options={modules.map((m) => [m.code, verticalLabel(m.code, locale)] as const)} value={vertical ?? modules[0]!.code}
          onChange={(v) => { if (!draft) setVertical(v); }} accessibilityLabel={t('needType')} />
      ) : null}
      {mod?.beneficiaryMode === 'NONE' ? null : (
        <Field label={t(byReference ? 'beneficiaryReference' : 'pupilOrBeneficiary')} value={beneficiary} onChangeText={setBeneficiary}
          autoCapitalize={byReference ? 'characters' : 'words'} maxLength={byReference ? 16 : 120} />
      )}
      <Field label={t('subject')} value={purpose} onChangeText={setPurpose} maxLength={500} />
      <AmountField label={t('amountFcfa')} value={amount} currency="XAF" onChange={setAmount} />
      <Field label={t('payerPhone')} value={phone} onChangeText={setPhone} placeholder={t('phoneIntlPlaceholder')} keyboardType="phone-pad" textContentType="telephoneNumber" />
      {files.map((f) => (
        <View key={f.id} style={st.piece}>
          <Icon name="doc" size={22} color={palette.navy} />
          <Text style={st.pieceName} numberOfLines={1}>{f.name}</Text>
          <StatusLabel kind="active" label={t('pieceAdded')} />
        </View>
      ))}
      {docKind && files.length < 3 ? (
        <Button tone="secondary" label={busy ? t('loading') : t('attachDoc', { doc: t(`doc_${docKind}` as Key) ?? docKind })} onPress={() => void attach()} disabled={busy || !allowed} />
      ) : null}
      {error ? <Banner tone="error" text={error} /> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  piece: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card },
  pieceName: { flex: 1, fontSize: fontSize.body + 1, color: palette.ink },
});
