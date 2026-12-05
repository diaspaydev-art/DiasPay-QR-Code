import { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/ui/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { newUuid } from '@diaspay/api-client';
import { checkFile, checkFileCount, findModule, maxFilesFor, missingModuleDocuments } from '@diaspay/domain';
import type { DraftDocument, ModuleDocumentKind } from '@diaspay/domain';
import { useModuleList } from '@/state/modules';
import { fontSize, palette, radius, semantic, spacing, touchTarget } from '@diaspay/ui-tokens';
import { useI18n, verticalLabel } from '@/i18n';
import { api } from '@/state/api';
import { dispatch, saveNow, useWizard } from '@/state/needWizard';
import { filesForKind, occupiedSlots } from '@/features/need/documents';
import { pickFile } from '@/features/need/pickFile';
import type { PickSource, PickedFile } from '@/features/need/pickFile';
import { useNeedText } from '@/features/need/text';
import { WizardFrame } from '@/features/need/WizardFrame';
import { Banner, Button, Callout, Chip, Group, Icon, IconTile, Small, Title } from '@/ui';
import { SectionTitle } from '@/features/profile/rows';
import { verticalIcon } from '@/features/requests/RequestRow';
import { sheetAnimation, useReducedMotion } from '@/ui/motion';

const SOURCES: PickSource[] = ['camera', 'library', 'document'];

/**
 * G5 — Justificatifs : pièces requises de la verticale ; jusqu’à 3 fichiers par pièce (décision D2) ;
 * envoi simulé avec progression, reprise après échec, retrait d’un fichier précis.
 */
export default function NeedDocuments() {
  const reducedMotion = useReducedMotion();   // finition : aucune feuille qui glisse si le mouvement est réduit
  const { t, locale, money, errorText } = useI18n();
  const { docLabel, fileSize } = useNeedText();
  const wiz = useWizard();
  const [sheetFor, setSheetFor] = useState<ModuleDocumentKind | null>(null);
  const modules = useModuleList();
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  if (!wiz || !wiz.draft.vertical) return null;
  const draft = wiz.draft;
  const vertical = draft.vertical as NonNullable<typeof draft.vertical>;
  // Lot X (X6) : pièces requises et nombre de fichiers lus dans le module du type de besoin.
  const module = findModule(vertical, modules);
  const missing = module ? missingModuleDocuments(module, draft.documents) : [];

  async function upload(kind: ModuleDocumentKind, file: PickedFile, id = newUuid()) {
    setError(null);
    try {
      checkFile(file); // contrôle local immédiat (le serveur simulé vérifie aussi)
      const retry = draft.documents.some((d) => d.id === id);
      if (!retry) checkFileCount(occupiedSlots(draft.documents, kind), maxFilesFor(module, kind));
    } catch (e) {
      setError(errorText(e));
      return;
    }
    const placeholder: DraftDocument = { id, kind, name: file.name, mimeType: file.mimeType ?? '', sizeBytes: file.sizeBytes, uri: file.uri, status: 'UPLOADING' };
    dispatch({ type: 'upsertDocument', doc: placeholder });
    try {
      await saveNow(); // le brouillon doit exister côté API avant l’envoi
      const doc = await api.attachDocument(draft.id, { id, kind, name: file.name, mimeType: file.mimeType, sizeBytes: file.sizeBytes, uri: file.uri },
        (p) => setProgress((s) => ({ ...s, [id]: p })));
      // Le serveur attribue son propre identifiant à la pièce : la ligne provisoire est remplacée.
      if (doc.id !== id) dispatch({ type: 'removeDocument', id });
      dispatch({ type: 'upsertDocument', doc });
    } catch (e) {
      dispatch({ type: 'upsertDocument', doc: { ...placeholder, status: 'FAILED' } });
      setError(errorText(e));
    } finally {
      setProgress((s) => { const { [id]: _done, ...rest } = s; return rest; });
    }
  }

  async function choose(kind: ModuleDocumentKind, source: PickSource) {
    setSheetFor(null);
    try {
      const r = await pickFile(source);
      if (r.kind === 'denied') { setError(t(source === 'camera' ? 'permissionDenied_camera' : 'permissionDenied_library')); return; }
      if (r.kind === 'file') await upload(kind, r.file);
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function remove(doc: DraftDocument) {
    dispatch({ type: 'removeDocument', id: doc.id });
    if (doc.status === 'UPLOADED') await api.removeDocument(draft.id, doc.id).catch(() => undefined);
  }

  const footer = missing.length > 0 ? <Banner text={missing.length === 1 ? t('missingDocsOne') : t('missingDocs', { n: missing.length })} /> : null;

  const lastKind = module?.requiredDocuments?.[module.requiredDocuments.length - 1]?.kind;
  return (
    <WizardFrame heading={t('needDocsTitle')} detail={t('documentsTitle')} extraFooter={footer}>
      <View style={st.summary} accessible accessibilityLabel={[t('typeOfNeed'), verticalLabel(vertical, locale), draft.purpose ?? ''].filter(Boolean).join(', ')}>
        <IconTile name={verticalIcon(vertical)} bg={palette.card} />
        <View style={{ flex: 1 }}>
          <Text style={st.summaryTitle}>{verticalLabel(vertical, locale)}{draft.purpose ? ` · ${draft.purpose}` : ''}</Text>
          <Text style={st.summaryLabel}>
            {[draft.amountMinor ? money({ amountMinor: draft.amountMinor, currency: draft.currency ?? 'XAF' }) : '', draft.provider?.name ?? ''].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
      <SectionTitle>{t('requiredDocs')}</SectionTitle>
      <Group>
        {(module?.requiredDocuments ?? []).map(({ kind, required, maxFiles }) => {
          const files = filesForKind(draft.documents, kind);
          const used = occupiedSlots(draft.documents, kind);
          const label = docLabel(kind);
          const provided = files.some((f) => f.status === 'UPLOADED');
          return (
            <View key={kind} style={[st.kind, kind !== lastKind ? st.kindSep : null]}>
              <View style={st.kindHead}>
                <IconTile name={provided ? 'docok' : 'docadd'} color={provided ? palette.green : palette.navy} bg={provided ? palette.successTint : palette.sky} />
                <View style={{ flex: 1 }}>
                  <Text style={st.docTitle}>{label}</Text>
                  <Text style={st.docSub}>
                    {required ? t('docRequired') : t('docOptional')}
                    {used > 0 ? ` · ${t('filesCount', { n: used, max: maxFiles })}` : ''}
                  </Text>
                </View>
                {provided && used >= maxFiles ? <Chip kind="active" icon="check" label={t('fileAdded')} /> : null}
                {used < maxFiles ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={t('addFrom', { doc: label })} style={st.smallBtn} hitSlop={4} onPress={() => setSheetFor(kind)}>
                    <Text style={st.smallBtnText}>{t('add')}</Text>
                  </Pressable>
                ) : null}
              </View>
              {files.map((doc) => <FileRow key={doc.id} doc={doc} pct={progress[doc.id]} fileSize={fileSize}
                onRemove={() => void remove(doc)}
                onRetry={doc.uri ? () => void upload(kind, { uri: doc.uri as string, name: doc.name, mimeType: doc.mimeType, sizeBytes: doc.sizeBytes }, doc.id) : undefined} />)}
            </View>
          );
        })}
      </Group>
      <Callout icon="shieldok" text={t('docsHashNote')} />
      <Small>{t('fileFormats')}</Small>
      {error ? <Banner tone="error" text={error} /> : null}

      <Modal visible={sheetFor !== null} transparent animationType={sheetAnimation(reducedMotion)} onRequestClose={() => setSheetFor(null)}>
        <View style={st.backdrop}>
          <SafeAreaView edges={['bottom']} style={st.sheet}>
            <Title size={24}>{sheetFor ? t('addFrom', { doc: docLabel(sheetFor) }) : ''}</Title>
            {SOURCES.map((src) => (
              <Button key={src} tone="secondary" label={t(`src_${src}`)} onPress={() => sheetFor && void choose(sheetFor, src)} />
            ))}
            <Button tone="text" small label={t('cancel')} onPress={() => setSheetFor(null)} />
          </SafeAreaView>
        </View>
      </Modal>
    </WizardFrame>
  );
}

/** Un fichier : miniature (image) ou icône, nom, taille ou état, « Retirer » ou « Réessayer ». */
function FileRow({ doc, pct, fileSize, onRemove, onRetry }: {
  doc: DraftDocument; pct?: number; fileSize: (n: number) => string; onRemove: () => void; onRetry?: () => void;
}) {
  const { t } = useI18n();
  let sub = fileSize(doc.sizeBytes);
  let color: string = palette.muted;
  if (doc.status === 'UPLOADING') sub = t('docUploading', { pct: Math.round((pct ?? 0) * 100) });
  if (doc.status === 'FAILED') { sub = t('docFailed'); color = semantic.error; }
  if (doc.status === 'MISSING') { sub = t('docMissing'); color = semantic.error; }
  const image = doc.mimeType.startsWith('image/') && doc.uri && doc.status !== 'MISSING';
  return (
    <View style={st.file}>
      {image
        ? <Image source={{ uri: doc.uri }} style={st.thumb} accessibilityIgnoresInvertColors />
        : <View style={st.thumbIcon}><Icon name="doc" size={18} color={palette.muted} /></View>}
      <View style={{ flex: 1 }}>
        <Text style={st.fileName} numberOfLines={1}>{doc.name}</Text>
        <Text style={[st.docSub, { color }]} accessibilityLiveRegion="polite">{sub}</Text>
        {doc.status === 'UPLOADING' ? <View style={st.bar}><View style={[st.barFill, { width: `${Math.round((pct ?? 0) * 100)}%` }]} /></View> : null}
      </View>
      {doc.status === 'FAILED' && onRetry ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${t('retry')} : ${doc.name}`} onPress={onRetry} style={st.textBtn}>
          <Text style={st.retryText}>{t('retry')}</Text>
        </Pressable>
      ) : null}
      {doc.status !== 'UPLOADING' ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('removeFile', { name: doc.name })} onPress={onRemove} style={st.textBtn}>
          <Text style={st.removeText}>{t('remove')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: palette.sky, borderRadius: radius.card, paddingVertical: spacing.md, paddingHorizontal: 14 },
  summaryLabel: { fontSize: fontSize.caption, color: palette.muted, marginTop: 2 },
  summaryTitle: { fontSize: 14, fontWeight: '600', color: palette.ink },
  kind: { paddingVertical: 14, paddingHorizontal: spacing.lg, gap: spacing.sm },
  kindSep: { borderBottomWidth: 1, borderBottomColor: palette.divider },
  kindHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  docTitle: { fontSize: fontSize.body, fontWeight: '600', color: palette.ink },
  docSub: { fontSize: fontSize.small, color: palette.muted, marginTop: 2 },
  file: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: 52 },
  thumb: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: palette.line },
  thumbIcon: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: palette.background, borderWidth: 1, borderColor: palette.line, alignItems: 'center', justifyContent: 'center' },
  fileName: { fontSize: fontSize.small, fontWeight: '500', color: palette.ink },
  bar: { height: 5, borderRadius: 3, backgroundColor: palette.line, marginTop: 6, overflow: 'hidden' },
  barFill: { height: 5, backgroundColor: palette.navy },
  textBtn: { minHeight: touchTarget, minWidth: touchTarget, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.xs },
  removeText: { fontSize: fontSize.small, fontWeight: '700', color: palette.redText },
  retryText: { fontSize: fontSize.small, fontWeight: '700', color: palette.blue },
  // Charte v2 (ui.py, upload) : « Ajouter » en pilule de 36 px, contour bleu nuit (zone tactile complétée par hitSlop).
  smallBtn: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1.5, borderColor: palette.navy, justifyContent: 'center' },
  smallBtnText: { fontSize: fontSize.small, fontWeight: '600', color: palette.navy },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: semantic.overlay },
  sheet: { backgroundColor: palette.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: spacing.xl, gap: spacing.sm },
});
