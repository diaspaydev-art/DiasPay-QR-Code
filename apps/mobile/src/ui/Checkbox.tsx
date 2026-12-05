import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { Icon } from '@/ui';
import { Text } from '@/ui/text';

/** Case à cocher avec son texte (zone tactile de 44 px au moins, T-10). Lot F : témoins. */
export function Checkbox({ checked, onChange, label, children, disabled }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; children?: ReactNode; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked, disabled: !!disabled }} accessibilityLabel={label}
      onPress={() => { if (!disabled) onChange(!checked); }} style={st.row}>
      <View style={[st.box, checked ? st.boxOn : null]}>{checked ? <Icon name="check" size={18} color={palette.card} /> : null}</View>
      <View style={{ flex: 1, gap: spacing.sm }}>
        <Text style={st.text}>{label}</Text>
        {children}
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start', minHeight: 44 },
  box: { width: 26, height: 26, borderRadius: 6, borderWidth: 1.5, borderColor: palette.muted, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  boxOn: { backgroundColor: palette.navy, borderColor: palette.navy },
  text: { fontSize: fontSize.body + 1, lineHeight: 23, color: palette.ink },
});
