import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { fontSize, palette, spacing, touchTarget } from '@diaspay/ui-tokens';
import { Icon, IconTile } from '@/ui';
import type { IconName } from '@/ui';
import { Text } from '@/ui/text';

/** Titre de section (charte v2, F3-02) : 13 px gras, capitales espacées, secondaire. */
export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text style={st.section} accessibilityRole="header">{children}</Text>;
}

/**
 * Ligne de réglage d’un groupe (charte v2, ui.py item) : pastille d’icône facultative, libellé, sous-titre, valeur ou
 * élément à droite, chevron si elle s’ouvre. À placer dans un Group ; `last` retire le filet du bas.
 */
export function SettingsRow({ label, value, onPress, accessory, sub, icon, iconColor, iconBg, last, tone }: {
  label: string; value?: string; onPress?: () => void; accessory?: ReactNode; sub?: string;
  icon?: IconName; iconColor?: string; iconBg?: string; last?: boolean; tone?: 'danger';
}) {
  const content = (
    <>
      {icon ? <IconTile name={icon} color={iconColor} bg={iconBg} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[st.label, tone === 'danger' ? { color: palette.redText } : null]}>{label}</Text>
        {sub ? <Text style={st.sub}>{sub}</Text> : null}
      </View>
      {value ? <Text style={st.value}>{value}</Text> : null}
      {accessory}
      {onPress && !accessory && tone !== 'danger' ? <Icon name="chevron" size={18} color={palette.muted} /> : null}
    </>
  );
  const style = [st.row, last ? null : st.sep];
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={value ? `${label}, ${value}` : label} onPress={onPress}
      style={({ pressed }) => [...style, pressed ? { opacity: 0.7 } : null]}>
      {content}
    </Pressable>
  );
}

const st = StyleSheet.create({
  section: { fontSize: fontSize.small, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', color: palette.muted, marginTop: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget + 8, paddingVertical: 14, paddingHorizontal: spacing.lg },
  sep: { borderBottomWidth: 1, borderBottomColor: palette.divider },
  label: { fontSize: fontSize.body, fontWeight: '600', color: palette.ink },
  sub: { fontSize: fontSize.small, lineHeight: 18, color: palette.muted },
  value: { fontSize: 14, color: palette.muted },
});
