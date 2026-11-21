import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { TimelineEntry } from '@diaspay/api-client';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { Text } from '@/ui/text';
import { actorKey, timelineKey } from './model';

/**
 * Lot C (T3) : historique de la demande lisible par le payeur (liste blanche du serveur, acteur = rôle). Les plus récents en
 * premier ; le numéro de l’échéance est rappelé quand l’opération en compte plusieurs.
 */
export function Timeline({ entries, many }: { entries: readonly TimelineEntry[]; many: boolean }): ReactNode {
  const { t, dateTime } = useI18n();
  const docLabel = (kind?: string) => (kind ? t(`doc_${kind}` as Key) ?? kind : t('docGeneric'));
  if (!entries.length) return <Text style={st.empty}>{t('historyEmpty')}</Text>;
  return (
    <View accessibilityRole="list" style={st.list}>
      {[...entries].reverse().map((e, i) => (
        <View key={`${e.at}-${i}`} style={st.item} accessibilityRole="text">
          <View style={st.dot} />
          <View style={{ flex: 1 }}>
            <Text style={st.text}>
              {t(timelineKey(e) as Key, { who: t(actorKey(e) as Key), doc: docLabel(e.documentKind) })}
            </Text>
            <Text style={st.meta}>{many && e.seq ? `${t('instalmentShort', { n: e.seq })} · ` : ''}{dateTime(e.at)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  list: { gap: spacing.md },
  item: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.green, marginTop: 7 },
  text: { fontSize: fontSize.body, color: palette.ink, lineHeight: 21 },
  meta: { fontSize: fontSize.caption, color: palette.muted, marginTop: 2 },
  empty: { fontSize: fontSize.small, color: palette.muted },
});
