import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { controls, fontSize, palette, spacing, touchTarget } from '@diaspay/ui-tokens';
import { Icon } from './icons';
import type { IconName } from './icons';
import { Text } from './text';

export interface TabBarItem { key: string; label: string; icon: IconName; active: boolean; onPress: () => void; onLongPress?: () => void }

/**
 * Barre de navigation (ui.py, nav) : onglets à parts égales, icône 24 px et libellé 12 px ; l’onglet actif est bleu nuit,
 * en gras, souligné d’un trait jaune de 3 px. Rôles « tablist » et « tab » avec l’état sélectionné ; cibles de 44 px.
 */
export function TabBar({ items, accessibilityLabel }: { items: ReadonlyArray<TabBarItem>; accessibilityLabel: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[t.bar, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]} accessibilityRole="tablist" accessibilityLabel={accessibilityLabel}>
      {items.map((it) => {
        const color = it.active ? palette.navy : palette.muted;
        return (
          <Pressable key={it.key} accessibilityRole="tab" aria-selected={it.active} accessibilityLabel={it.label}
            onPress={it.onPress} onLongPress={it.onLongPress} style={({ pressed }) => [t.tab, pressed ? { opacity: 0.7 } : null]}>
            <Icon name={it.icon} size={24} color={color} strokeWidth={it.active ? 2 : 1.8} />
            <Text style={[t.label, { color, fontWeight: it.active ? '700' : '500' }]} numberOfLines={1}>{it.label}</Text>
            <View style={[t.indicator, it.active ? t.indicatorOn : null]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const t = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: palette.card, borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 6, paddingHorizontal: spacing.sm },
  tab: { flex: 1, minHeight: touchTarget, alignItems: 'center', gap: 3, paddingTop: 6 },
  label: { fontSize: fontSize.caption },
  indicator: { width: 22, height: controls.tabIndicator, borderRadius: 2, backgroundColor: 'transparent' },
  indicatorOn: { backgroundColor: palette.yellow },
});
