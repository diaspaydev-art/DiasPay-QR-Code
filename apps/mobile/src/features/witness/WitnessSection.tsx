import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import type { PayerWitness, RequestView } from '@diaspay/api-client';
import { fontSize, palette, radius, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { api } from '@/state/api';
import { invalidateAll } from '@/state/queries';
import { initialsOf } from '@/features/request/model';
import { Avatar, Banner, Button, Icon } from '@/ui';
import { Text } from '@/ui/text';
import { canAddWitness, shownWitnesses, witnessActions, witnessStatusKey, witnessTone, witnessVerified } from './model';

/**
 * P6 et F10-04 (lot F, T3) — Section « Témoin » de l’espace de vérification du payeur : « Ajouter un témoin » (facultatif),
 * puis une carte par témoin (identité vérifiée, pastille, lien déclaré mis en évidence, citation de la déclaration, pièces,
 * « Déclaration d’un témoin, pas une certification officielle »). Retirer ou ne plus attendre tant qu’aucune déclaration
 * n’est arrivée (décision C). Critères W-01, W-03, W-04, W-05, W-06.
 */
export function WitnessSection({ v }: { v: RequestView }) {
  const { t } = useI18n();
  const list = shownWitnesses(v);
  const add = canAddWitness(v);
  if (!add && list.length === 0) return null;
  const declared = list.some((w) => !!w.declaredAt);
  return (
    <View style={{ gap: spacing.md }}>
      <View style={st.head}>
        <Text style={st.h2} accessibilityRole="header">{declared ? t('witnessStatements') : t('witnessTitle')}</Text>
        {add && list.length === 0 ? <Button small tone="secondary" label={t('witnessAdd')} onPress={() => router.push(`/witness/new/${v.trancheId}`)} /> : null}
      </View>
      {list.length === 0 ? <Text style={st.muted}>{t('witnessOptional')}</Text> : null}
      {list.map((w) => <WitnessCard key={w.id} w={w} v={v} />)}
      {/* F10-04 : le titre seul au-dessus des déclarations ; un autre témoin s’ajoute sous les cartes. */}
      {add && list.length > 0 ? (
        <Pressable accessibilityRole="button" onPress={() => router.push(`/witness/new/${v.trancheId}`)} style={st.addMore}>
          <Icon name="plus" size={20} color={palette.navy} />
          <Text style={st.addMoreText}>{t('witnessAdd')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function WitnessCard({ w, v }: { w: PayerWitness; v: RequestView }) {
  const { t, errorText } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const a = witnessActions(w, v);
  const tone = witnessTone(w.status);
  const verified = witnessVerified(w.level);

  async function act(action: 'REMOVE' | 'STOP_WAITING') {
    if (busy) return;
    setBusy(true); setError(null);
    try { await api.updateWitness(w.id, action); invalidateAll(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  return (
    <View style={st.card}>
      <View style={st.who}>
        <Avatar initials={initialsOf(w.name)} size={52} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={st.name}>{w.name ?? w.invitedPhone ?? t('actorCap_WITNESS')}</Text>
          <Text style={st.sub}>{!w.name ? t('witnessInvitedNoAccount') : verified ? t('witnessRoleVerified') : t('witnessRole')}</Text>
          {verified ? (
            <View style={st.verified}>
              <Icon name="shield" size={16} color={palette.navy} />
              <Text style={st.verifiedText}>{t('identityVerified')}</Text>
            </View>
          ) : null}
        </View>
      </View>
      <View style={[st.pill, tone === 'ok' ? st.pillOk : tone === 'alert' ? st.pillAlert : tone === 'wait' ? st.pillWait : st.pillNeutral]}>
        <Text style={[st.pillText, tone === 'alert' ? { color: palette.redText } : null]}>{t(witnessStatusKey(w.status) as Key)}</Text>
      </View>
      <Text style={st.subject}>{t('witnessToConfirm')} : {w.subject}</Text>
      {w.hasLink ? (
        <View style={st.link} accessibilityRole="alert">
          <Icon name="alert" size={18} color={palette.navy} />
          <Text style={st.linkText}>{w.linkDetail ? t('witnessLinkDeclaredDetail', { detail: w.linkDetail }) : t('witnessLinkDeclared')}</Text>
        </View>
      ) : w.hasLink === false ? <Text style={st.sub}>{t('witnessNoLink')}</Text> : null}
      {w.statement ? <Text style={st.quote}>« {w.statement} »</Text> : null}
      {(w.documents ?? []).map((d) => (
        <Pressable key={d.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/document/[id]', params: { id: d.id } })}
          style={({ pressed }) => [st.doc, pressed ? { opacity: 0.85 } : null]}>
          <Icon name="doc" size={22} color={palette.navy} />
          <Text style={st.docText}>{d.name}</Text>
          <Icon name="chevron" size={18} color={palette.muted} />
        </Pressable>
      ))}
      {w.declaredAt ? <Text style={st.note}>{t('witnessNotCertification')}</Text> : null}
      {a.awaited ? <Text style={st.sub}>{t('witnessAwaited')}</Text> : null}
      {a.stopWaiting || a.remove || a.anotherWitness ? (
        <View style={st.actions}>
          {a.stopWaiting ? <Button small tone="neutral" label={t('witnessStopWaiting')} onPress={() => void act('STOP_WAITING')} disabled={busy} /> : null}
          {a.remove ? <Button small tone="neutral" label={t('witnessRemove')} onPress={() => void act('REMOVE')} disabled={busy} /> : null}
          {a.anotherWitness ? <Button small tone="secondary" label={t('witnessAnother')} onPress={() => router.push(`/witness/new/${v.trancheId}`)} /> : null}
        </View>
      ) : null}
      {error ? <Banner tone="error" text={error} /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  h2: { fontSize: fontSize.title, fontWeight: '700', color: palette.ink, flexShrink: 1 },
  muted: { fontSize: fontSize.body, lineHeight: 22, color: palette.muted },
  card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.line, backgroundColor: semantic.surface },
  who: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  name: { fontSize: fontSize.body + 2, fontWeight: '700', color: palette.ink },
  sub: { fontSize: fontSize.small, color: palette.muted },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  verifiedText: { fontSize: fontSize.small, fontWeight: '700', color: palette.navy },
  pill: { alignSelf: 'stretch', paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: 999 },
  pillOk: { backgroundColor: palette.sky },
  pillWait: { backgroundColor: palette.pendingTint },
  pillAlert: { backgroundColor: palette.errorTint },
  pillNeutral: { backgroundColor: palette.neutralTint },
  pillText: { fontSize: fontSize.small, fontWeight: '700', color: palette.ink },
  subject: { fontSize: fontSize.small, color: palette.muted },
  link: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: palette.pendingTint },
  linkText: { flex: 1, fontSize: fontSize.body, lineHeight: 21, color: palette.navy, fontWeight: '600' },
  quote: { fontSize: fontSize.body + 1, lineHeight: 23, color: palette.ink },
  doc: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  docText: { flex: 1, fontSize: fontSize.body, color: palette.ink },
  note: { fontSize: fontSize.small, lineHeight: 19, color: palette.muted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  addMore: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  addMoreText: { fontSize: fontSize.body + 1, fontWeight: '700', color: palette.navy },
});
