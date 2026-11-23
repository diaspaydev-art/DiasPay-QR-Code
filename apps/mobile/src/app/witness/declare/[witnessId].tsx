import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { WITNESS_MAX_FILES, WITNESS_OUTCOMES, witnessStatementError } from '@diaspay/domain';
import type { WitnessOutcome } from '@diaspay/domain';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { api } from '@/state/api';
import { invalidateAll, useWitnessQuery } from '@/state/queries';
import { pickFile } from '@/features/need/pickFile';
import type { PickedFile } from '@/features/need/pickFile';
import { invitationStage } from '@/features/witness/model';
import { QueryGate } from '@/ui/states';
import { Banner, Button, Field, Icon, Radio, Screen, TopBar } from '@/ui';
import { showToast } from '@/ui/Toast';
import { Text } from '@/ui/text';

/**
 * F10-03 (lot F, T4) — Votre déclaration : « Je confirme », « Je confirme en partie », « Je signale une anomalie », « Je ne
 * peux pas confirmer » ; « Ce que j’ai constaté » (obligatoire) ; « Joindre une photo ou un document » (facultatif, 3 au plus,
 * empreinte calculée avant l’envoi). Une seule déclaration, immuable. Critères W-04, W-05.
 */
export default function WitnessStatement() {
  const { witnessId } = useLocalSearchParams<{ witnessId: string }>();
  const { t, errorText } = useI18n();
  const q = useWitnessQuery(witnessId);
  const w = q.data;
  const [outcome, setOutcome] = useState<WitnessOutcome | null>(null);
  const [text, setText] = useState('');
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = !witnessStatementError(outcome, text, files.length);

  async function attach() {
    if (busy || files.length >= WITNESS_MAX_FILES) return;
    setError(null);
    const res = await pickFile('library');
    if (res.kind === 'denied') { setError(t('permissionDenied_library')); return; }
    if (res.kind === 'file') setFiles((f) => [...f, res.file]);
  }

  async function send() {
    if (!w || !outcome || !ready || busy) return;
    setBusy(true); setError(null);
    try {
      await api.submitWitnessStatement(w.id, { outcome, statement: text.trim(), files });
      invalidateAll();
      showToast(t('witnessStatementSent'));
      router.replace(`/witness/${w.id}`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const open = w ? invitationStage(w) === 'DECLARE' : false;
  return (
    <Screen footer={open ? <Button label={busy ? t('loading') : t('witnessSend')} onPress={() => void send()} disabled={!ready || busy} /> : undefined}>
      <TopBar title={t('witnessStatementTitle')} />
      <QueryGate query={q} rows={4}>
        {w ? (
          open ? (
            <>
              <Text style={st.subject}>{w.subject}</Text>
              <View accessibilityRole="radiogroup">
                {WITNESS_OUTCOMES.map((o) => (
                  <Pressable key={o} accessibilityRole="radio" accessibilityState={{ checked: outcome === o }} onPress={() => setOutcome(o)} style={st.option}>
                    <Radio on={outcome === o} />
                    <Text style={st.optionText}>{t(`witnessOutcome_${o}` as Key)}</Text>
                  </Pressable>
                ))}
              </View>
              <Field label={t('witnessSeen')} value={text} onChangeText={setText} multiline maxLength={2000} style={st.area} />
              {files.map((f, i) => (
                <View key={`${f.uri}-${i}`} style={st.file}>
                  <Icon name="doc" size={22} color={palette.green} />
                  <Text style={st.fileName} numberOfLines={1}>{f.name}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('witnessRemoveFile', { name: f.name })} onPress={() => setFiles((x) => x.filter((_, j) => j !== i))} style={st.remove}>
                    <Icon name="close" size={18} color={palette.muted} />
                  </Pressable>
                </View>
              ))}
              {files.length < WITNESS_MAX_FILES ? (
                <Pressable accessibilityRole="button" onPress={() => void attach()} style={st.attach}>
                  <Text style={st.attachText}>{t('witnessAttach')}</Text>
                  <Icon name="plus" size={22} color={palette.muted} />
                </Pressable>
              ) : null}
              <Text style={st.note}>{t('witnessNotCertification')}</Text>
            </>
          ) : <Banner tone="pending" text={t('witnessClosed')} />
        ) : null}
      </QueryGate>
      {error ? <Banner tone="error" text={error} /> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  subject: { fontSize: fontSize.body + 1, color: palette.muted, lineHeight: 23 },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  optionText: { fontSize: fontSize.body + 2, color: palette.ink },
  area: { height: 130, textAlignVertical: 'top', paddingTop: 12 },
  file: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.line },
  fileName: { flex: 1, fontSize: fontSize.body, color: palette.ink },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  attach: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56, paddingHorizontal: spacing.lg,
    borderRadius: radius.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: palette.line },
  attachText: { fontSize: fontSize.body + 1, color: palette.muted },
  note: { fontSize: fontSize.small, lineHeight: 19, color: palette.muted },
});
