import { Pressable, StyleSheet, View } from 'react-native';
import { palette, radius, spacing } from '@diaspay/ui-tokens';
import { Icon } from './icons';
import { Text } from './text';

/**
 * Case à cocher avec son texte (charte v2, F10-02 : carte blanche bordée, case de 22 px ; zone tactile de 44 px au
 * moins, T-10). Lot F : témoins ; T9h : consentements de la vérification d’identité.
 * Rôle « checkbox », nom = le texte entier, état coché et désactivé annoncés (aria-* et accessibilityState, web et natif).
 * Aucun champ à l’intérieur : les enfants d’une case sont présentés comme un seul élément (web) ou inaccessibles (natif) ;
 * un champ qui dépend de la case se place juste après elle.
 */
export function Checkbox({ checked, onChange, label, disabled }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="checkbox" aria-checked={checked} aria-disabled={!!disabled} accessibilityState={{ checked, disabled: !!disabled }}
      accessibilityLabel={label} onPress={() => { if (!disabled) onChange(!checked); }} style={[st.row, checked ? st.rowOn : null]}>
      <View style={[st.box, checked ? st.boxOn : null]}>{checked ? <Icon name="check" size={16} color={palette.card} strokeWidth={2.4} /> : null}</View>
      <Text style={st.text}>{label}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  row: {
    flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start', minHeight: 44, paddingVertical: spacing.md, paddingHorizontal: 14,
    borderRadius: radius.lg, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card,
  },
  rowOn: { borderColor: palette.navy },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: palette.muted, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: palette.navy, borderColor: palette.navy },
  text: { flex: 1, fontSize: 14, lineHeight: 20, color: palette.ink },
});
