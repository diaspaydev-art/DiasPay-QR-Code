import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { Avatar } from '@/ui';
import { Text } from '@/ui/text';

/** Au-delà de ce facteur de taille du texte (réglages d’accessibilité), la pastille passe sous le nom. */
export const STACK_FONT_SCALE = 1.3;

/**
 * En-tête de la carte d’un témoin : initiales, nom, rôle et pastille d’état (correctifs-rc3).
 * Le nom n’est jamais tronqué. En texte agrandi, la pastille passe à la ligne, sous le rôle, au lieu de réduire la
 * colonne du nom à quelques lettres par ligne.
 */
export function WitnessIdentity({ initials, name, sub, chip }: { initials: string; name: string; sub: string; chip: ReactNode }) {
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= STACK_FONT_SCALE;
  return (
    <View style={st.who} testID="witness-identity">
      <Avatar initials={initials} size={44} />
      <View style={st.text} testID="witness-identity-text">
        <Text style={st.name}>{name}</Text>
        <Text style={st.sub}>{sub}</Text>
        {stacked ? <View style={st.chipBelow} testID="witness-identity-chip">{chip}</View> : null}
      </View>
      {stacked ? null : <View testID="witness-identity-chip">{chip}</View>}
    </View>
  );
}

const st = StyleSheet.create({
  who: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  text: { flex: 1, minWidth: 0, gap: 2 },
  chipBelow: { alignSelf: 'flex-start', marginTop: spacing.xs },
  name: { fontSize: fontSize.body, fontWeight: '700', color: palette.ink },
  sub: { fontSize: fontSize.small, color: palette.muted },
});
