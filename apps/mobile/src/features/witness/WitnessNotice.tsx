import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { RequestView } from '@diaspay/api-client';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { Icon, IconTile } from '@/ui';
import { Text } from '@/ui/text';
import { noticeTone, witnessNotices, witnessStatusKey } from './model';

/**
 * Finition (T3, point 77) — Bandeau court en haut de l’espace de vérification dès qu’un témoin a déclaré ou décliné :
 * nature de la réponse, lien déclaré s’il y en a un. Un appui mène à la carte complète (section « Témoin »), qui continue
 * sous le pied fixe « Accepter et payer » : sans ce bandeau, un payeur pourrait ne pas la voir.
 */
export function WitnessNotice({ v, onOpen }: { v: RequestView; onOpen: () => void }): ReactNode {
  const { t } = useI18n();
  const list = witnessNotices(v);
  if (list.length === 0) return null;
  const tone = noticeTone(list);
  const declared = list.some((w) => !!w.declaredAt);
  const lines = list.map((w) => {
    const who = w.name ?? w.invitedPhone ?? t('actorCap_WITNESS');
    const link = w.hasLink ? (w.linkDetail ? t('witnessLinkDeclaredDetail', { detail: w.linkDetail }) : t('witnessNoticeLink')) : '';
    return { id: w.id, text: t('witnessNoticeLine', { name: who, status: t(witnessStatusKey(w.status) as Key) }), link };
  });
  const action = declared ? t('witnessNoticeOpen') : t('witnessNoticeOpenDeclined');
  const title = t(list.length > 1 ? 'witnessNoticeTitleMany' : 'witnessNoticeTitle');
  return (
    <Pressable accessibilityRole="button" onPress={onOpen}
      accessibilityLabel={[title, ...lines.flatMap((l) => [l.text, l.link]), action].filter(Boolean).join('. ')}
      style={({ pressed }) => [st.box, tone === 'alert' ? st.alert : tone === 'ok' ? st.ok : st.wait, pressed ? { opacity: 0.85 } : null]}>
      <IconTile name={tone === 'ok' ? 'shieldok' : 'warn'} size={36} iconSize={18} bg={palette.card} color={tone === 'alert' ? palette.redText : tone === 'ok' ? palette.green : palette.navy} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={st.title}>{title}</Text>
        {lines.map((l) => (
          <View key={l.id} style={{ gap: 1 }}>
            <Text style={st.line}>{l.text}</Text>
            {l.link ? <Text style={[st.line, st.link]}>{l.link}</Text> : null}
          </View>
        ))}
        <Text style={st.action}>{action}</Text>
      </View>
      <Icon name="chevron" size={18} color={palette.muted} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: 14, borderRadius: radius.lg, minHeight: 44 },
  ok: { backgroundColor: palette.successTint },
  wait: { backgroundColor: palette.pendingTint },
  alert: { backgroundColor: palette.errorTint },
  title: { fontSize: fontSize.small, fontWeight: '700', color: palette.ink },
  line: { fontSize: fontSize.body, lineHeight: 21, color: palette.ink },
  link: { fontWeight: '700', color: palette.navy },
  action: { fontSize: fontSize.small, fontWeight: '700', color: palette.navy, marginTop: 2 },
});
