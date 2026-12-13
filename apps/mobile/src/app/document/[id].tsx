import { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import type { DocumentAccess } from '@diaspay/api-client';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { api } from '@/state/api';
import { queryClient, useRequestViewQuery } from '@/state/queries';
import { openInPhoneReader } from '@/lib/openDocument';
import { Banner, Button, Callout, IconTile, KeyValueCard, Screen, TopBar } from '@/ui';
import { Text } from '@/ui/text';

/**
 * F5-03 — Pièce consultée. L’ouverture passe par get_document_access : consultation journalisée (DOCUMENT_VIEWED), libellé
 * « En cours de vérification » (P-02). Image : affichée ici ; PDF : ouverte dans le lecteur du téléphone (décision 4, écart
 * consigné avec F5-03). Pièce déjà utilisée ailleurs : signalée, sans bloquer le paiement (D-05).
 */
export default function DocumentViewer() {
  const { id, tr } = useLocalSearchParams<{ id: string; tr?: string }>();
  const { t, shortDate, errorText } = useI18n();
  const view = useRequestViewQuery(tr);
  const meta = view.data?.documents.find((d) => d.id === id);
  const [access, setAccess] = useState<DocumentAccess | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const asked = useRef(false);

  useEffect(() => {
    if (!id || asked.current) return;
    asked.current = true;
    api.getDocumentAccess(String(id)).then(
      (a) => { setAccess(a); void queryClient.invalidateQueries({ queryKey: ['diaspay'] }); },
      (e) => setError(errorText(e)),
    );
  }, [id, errorText]);

  const title = meta ? t(`doc_${meta.kind}` as Key) ?? meta.name : access?.name ?? t('docGeneric');
  const isImage = !!access && access.mimeType.startsWith('image/');

  async function openPdf() {
    if (!access || busy) return;
    setBusy(true); setError(null);
    try { await openInPhoneReader(access.url, access.name, access.mimeType); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  return (
    <Screen>
      <TopBar title={title} />
      <View style={st.preview}>
        {isImage ? (
          <Image source={{ uri: access!.url }} style={st.image} resizeMode="contain" accessibilityLabel={title} />
        ) : (
          <View style={st.placeholder}>
            <IconTile name="doc" size={72} iconSize={34} />
            <Text style={st.placeholderText}>{access ? t('docPdfNote') : t('loading')}</Text>
            {access ? <Button tone="secondary" label={busy ? t('loading') : t('docOpenReader')} onPress={() => void openPdf()} disabled={busy} /> : null}
          </View>
        )}
      </View>
      {error ? <Banner tone="error" text={error} /> : null}
      {meta ? (
        <KeyValueCard rows={[
          [t('docUploadedBy'), t('docUploadedValue', { who: t(`actorCap_${meta.uploadedBy}` as Key), date: shortDate(meta.uploadedAt) })],
          [t('fingerprint'), meta.reuseCount > 0 ? t('docReusedShort', { n: meta.reuseCount }) : t('docUnique')],
        ]} />
      ) : null}
      {meta && meta.reuseCount > 0 ? <Callout tone="pending" icon="warn" text={t('docReused', { n: meta.reuseCount })} /> : null}
      <Text style={st.note} accessibilityLiveRegion="polite">{t('docLogged')}</Text>
    </Screen>
  );
}

const st = StyleSheet.create({
  preview: { minHeight: 360, borderRadius: radius.xl, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card, overflow: 'hidden' },
  image: { width: '100%', height: 420 },
  placeholder: { flex: 1, minHeight: 360, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  placeholderText: { fontSize: fontSize.body, color: palette.muted, textAlign: 'center', lineHeight: 21 },
  note: { fontSize: fontSize.small, color: palette.muted, lineHeight: 19 },
});
