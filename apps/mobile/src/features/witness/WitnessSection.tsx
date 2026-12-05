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
import { Avatar, Banner, Button, Callout, Chip, Group, H2, Icon, ListItem } from '@/ui';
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
        <View style={{ flexShrink: 1 }}><H2>{declared ? t('witnessStatements') : t('witnessTitle')}</H2></View>
        {add && list.length === 0 ? <Button small tone="secondary" label={t('witnessAdd')} onPress={() => router.push(`/witness/new/${v.trancheId}`)} /> : null}
      </View>
      {list.length === 0 ? <Text style={st.muted}>{t('witnessOptional')}</Text> : null}
      {list.map((w) => <WitnessCard key={w.id} w={w} v={v} />)}
      {/* F10-04 : le titre seul au-dessus des déclarations ; un autre témoin s’ajoute sous les cartes. */}
      {add && list.length > 0 ? (
        <Pressable accessibilityRole="button" onPress={() => router.push(`/witness/new/${v.trancheId}`)} style={st.addMore}>
          <Icon name="plus" size={20} color={palette.blue} />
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
        <Avatar initials={initialsOf(w.name)} size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={st.name}>{w.name ?? w.invitedPhone ?? t('actorCap_WITNESS')}</Text>
          <Text style={st.sub}>{!w.name ? t('witnessInvitedNoAccount') : verified ? t('witnessRoleVerified') : t('witnessRole')}</Text>
        </View>
        <Chip kind={tone === 'ok' ? 'active' : tone === 'alert' ? 'error' : tone === 'wait' ? 'pending' : 'draft'}
          icon={tone === 'ok' ? 'check' : tone === 'alert' ? 'warn' : undefined} label={t(witnessStatusKey(w.status) as Key)} />
      </View>
      <Text style={st.subject}>{t('witnessToConfirm')} : {w.subject}</Text>
      {w.hasLink ? (
        <View accessibilityRole="alert">
          <Callout tone="pending" icon="warn" text={w.linkDetail ? t('witnessLinkDeclaredDetail', { detail: w.linkDetail }) : t('witnessLinkDeclared')} />
        </View>
      ) : w.hasLink === false ? <Text style={st.sub}>{t('witnessNoLink')}</Text> : null}
      {w.statement ? <Text style={st.quote}>« {w.statement} »</Text> : null}
      {(w.documents ?? []).length > 0 ? (
        <Group>
          {(w.documents ?? []).map((d, i, all) => (
            <ListItem key={d.id} icon="doc" title={d.name} chevron last={i === all.length - 1}
              onPress={() => router.push({ pathname: '/document/[id]', params: { id: d.id } })} />
          ))}
        </Group>
      ) : null}
      {w.declaredAt ? <Callout tone="pending" icon="info" text={t('witnessNotCertification')} /> : null}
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
  muted: { fontSize: fontSize.body, lineHeight: 22, color: palette.muted },
  card: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.card, borderWidth: 1, borderColor: palette.line, backgroundColor: semantic.surface },
  who: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  name: { fontSize: fontSize.body, fontWeight: '700', color: palette.ink },
  sub: { fontSize: fontSize.small, color: palette.muted },
  subject: { fontSize: fontSize.small, color: palette.muted },
  quote: { fontSize: fontSize.body, lineHeight: 22, color: palette.ink },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  addMore: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  addMoreText: { fontSize: 14, fontWeight: '600', color: palette.blue },
});
