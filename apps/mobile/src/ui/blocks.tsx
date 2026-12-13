import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { callouts, chips, controls, fontSize, palette, radius, semantic, spacing, tricolor } from '@diaspay/ui-tokens';
import { Icon } from './icons';
import type { IconName } from './icons';
import { useReducedMotion } from './motion';
import { Text, tabularNums } from './text';

// Composants de la charte v2 (valeurs : docs/maquette/charte-v2/generateur/ui.py). Créés une fois, réutilisés partout.

/** Liseré tricolore (vert, rouge, jaune) : bas de la carte mise en avant, lancement. Décoratif. */
export function Tricolor({ height = controls.heroStripe, width, style }: { height?: number; width?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[b.stripe, { height, borderRadius: height / 2 }, width ? { width, alignSelf: 'center' } : null, style]}
      aria-hidden importantForAccessibility="no-hide-descendants">
      {tricolor.map((c) => <View key={c} style={[b.stripePart, { backgroundColor: c }]} />)}
    </View>
  );
}

/** Carte mise en avant (ui.py, hero) : fond bleu nuit, rayon 22, liseré tricolore de 4 px en bas. Texte blanc. */
export function Hero({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[b.hero, style]}>
      {children}
      <View style={b.heroStripe}><Tricolor /></View>
    </View>
  );
}

/** Pastille d’icône (ui.py, tile) : 40 px, fond ciel, rayon 12, icône bleu nuit de 20 px. Décorative. */
export function IconTile({ name, size = controls.iconTile, color = palette.navy, bg = palette.sky, iconSize, rounded }: {
  name: IconName; size?: number; color?: string; bg?: string; iconSize?: number; rounded?: number;
}) {
  const r = rounded ?? (size > controls.iconTile ? Math.round(size * 0.31) : size === controls.iconTile ? radius.md : radius.sm);
  return (
    <View style={[b.tile, { width: size, height: size, borderRadius: r, backgroundColor: bg }]}
      aria-hidden importantForAccessibility="no-hide-descendants">
      <Icon name={name} size={iconSize ?? Math.round(size / 2)} color={color} />
    </View>
  );
}

/** Groupe de lignes (ui.py, group) : carte blanche, bordure, rayon 18 ; les lignes sont séparées par un filet interne. */
export function Group({ children, style, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  return <View style={[b.group, style]} accessibilityLabel={accessibilityLabel}>{children}</View>;
}

/**
 * Ligne d’un groupe (ui.py, item) : pastille d’icône de 40 px, titre 15 px, sous-titre 13 px, élément à droite (montant,
 * pastille de statut). `onPress` en fait un bouton (cible de 44 px au moins) ; `last` retire le filet du bas.
 */
export function ListItem({ icon, title, sub, right, chip, onPress, last, accessibilityLabel, iconColor, iconBg, chevron }: {
  icon?: IconName; title: string; sub?: string; right?: ReactNode; chip?: ReactNode; onPress?: () => void; last?: boolean;
  accessibilityLabel?: string; iconColor?: string; iconBg?: string; chevron?: boolean;
}) {
  const inner = (
    <>
      {icon ? <IconTile name={icon} color={iconColor} bg={iconBg} /> : null}
      <View style={b.itemText}>
        <Text style={b.itemTitle}>{title}</Text>
        {sub ? <Text style={b.itemSub}>{sub}</Text> : null}
        {chip ? <View style={b.itemChip}>{chip}</View> : null}
      </View>
      {right ? <View style={b.itemRight}>{right}</View> : null}
      {chevron ? <Icon name="chevron" size={20} color={palette.muted} /> : null}
    </>
  );
  const style = [b.item, last ? null : b.itemSep];
  if (!onPress) return <View style={style}>{inner}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress}
      style={({ pressed }) => [...style, pressed ? b.pressed : null]}>{inner}</Pressable>
  );
}

/** Carte de lignes libellé / valeur (ui.py, kv) : reçu, récapitulatif. Valeurs en chiffres alignés. */
export function KeyValueCard({ rows }: { rows: ReadonlyArray<readonly [string, string]> }) {
  return (
    <View style={b.kv}>
      {rows.map(([k, v], i) => (
        <View key={`${k}-${i}`} style={[b.kvRow, i < rows.length - 1 ? b.kvSep : null]}>
          <Text style={b.kvKey}>{k}</Text>
          <Text style={[b.kvValue, tabularNums]}>{v}</Text>
        </View>
      ))}
    </View>
  );
}

export type CalloutTone = keyof typeof callouts;
const CALLOUT_ICON: Record<CalloutTone, IconName> = { info: 'info', pending: 'clock', success: 'shieldok', error: 'warn' };

/**
 * Encadré (ui.py, callout) : fond ciel (ou jaune, vert, rouge clair), pastille d’icône blanche de 36 px, texte 14 px.
 * L’erreur est annoncée (rôle alert) ; les autres tons sont lus poliment quand ils changent.
 */
export function Callout({ text, children, tone = 'info', icon }: { text?: string; children?: ReactNode; tone?: CalloutTone; icon?: IconName }) {
  const c = callouts[tone];
  return (
    <View style={[b.callout, { backgroundColor: c.bg }]} accessibilityRole={tone === 'error' ? 'alert' : undefined} accessibilityLiveRegion="polite">
      <IconTile name={icon ?? CALLOUT_ICON[tone]} size={controls.calloutTile} bg={palette.card} color={c.icon} iconSize={18} />
      <View style={b.calloutBody}>
        {text ? <Text style={[b.calloutText, { color: c.fg }]}>{text}</Text> : null}
        {children}
      </View>
    </View>
  );
}

export type ChipKind = keyof typeof chips;
/** Pastille de statut (ui.py, chip) : 24 px, rayon 12, texte 12 px gras, icône facultative. Toujours un texte. */
export function Chip({ label, kind = 'review', icon, center }: { label: string; kind?: ChipKind; icon?: IconName; center?: boolean }) {
  const c = chips[kind];
  return (
    <View style={[b.chip, { backgroundColor: c.bg }, center ? { alignSelf: 'center' } : null]}>
      {icon ? <Icon name={icon} size={13} color={c.fg} strokeWidth={2.4} /> : null}
      <Text style={[b.chipText, { color: c.fg }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/** Indicateur de choix exclusif (carte radio, Card « choice ») : 20 px, bleu nuit. Décoratif : l’état est porté par le rôle. */
export function Radio({ on }: { on: boolean }) {
  return <View style={[b.radio, on ? { borderColor: palette.navy } : null]}>{on ? <View style={b.radioDot} /> : null}</View>;
}

export interface RadioOption<K extends string> { key: K; title: string; sub?: string; disabled?: boolean; icon?: IconName }

/** Cartes radio (ui.py, radio_cards) : choix exclusif, sélection en bordure de 2 px bleu nuit et fond ciel. */
export function RadioCards<K extends string>({ options, value, onChange, accessibilityLabel }: {
  options: ReadonlyArray<RadioOption<K>>; value: K | null; onChange: (k: K) => void; accessibilityLabel: string;
}) {
  return (
    <View style={b.radios} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} accessibilityRole="radio" aria-checked={on} aria-disabled={!!o.disabled} disabled={o.disabled}
            accessibilityLabel={o.sub ? `${o.title}, ${o.sub}` : o.title} onPress={() => onChange(o.key)}
            style={({ pressed }) => [b.radioCard, on ? b.radioCardOn : null, o.disabled ? b.radioCardOff : null, pressed ? b.pressed : null]}>
            <Radio on={on} />
            {o.icon ? <IconTile name={o.icon} /> : null}
            <View style={b.itemText}>
              <Text style={b.radioTitle}>{o.title}</Text>
              {o.sub ? <Text style={b.itemSub}>{o.sub}</Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export type EndMarkKind = 'success' | 'navy' | 'error' | 'wait';
const MARK: Record<EndMarkKind, { disc: string; ring: string }> = {
  success: { disc: palette.green, ring: palette.successTint },
  navy: { disc: palette.navy, ring: palette.sky },
  error: { disc: palette.redText, ring: palette.errorTint },
  wait: { disc: palette.navy, ring: palette.pendingTint },
};

/**
 * Marque d’écran de fin (ui.py, status_mark) : cercle de 96 px (anneau clair et disque plein de 68 px, icône blanche).
 * Apparition en 520 ms (léger rebond) ; immédiate si « Réduire les animations » est activé.
 * Décorative : le titre de l’écran porte le message.
 */
export function EndMark({ kind = 'success', icon = 'check' }: { kind?: EndMarkKind; icon?: IconName }) {
  const reduced = useReducedMotion();
  const anim = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) { anim.setValue(1); return; }
    Animated.timing(anim, { toValue: 1, duration: 520, easing: Easing.bezier(0.2, 0, 0, 1), useNativeDriver: true }).start();
  }, [anim, reduced]);
  const m = MARK[kind];
  const scale = anim.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.6, 1.06, 1] });
  return (
    <Animated.View style={[b.markRing, { backgroundColor: m.ring, opacity: anim, transform: [{ scale }] }]}
      aria-hidden importantForAccessibility="no-hide-descendants">
      <View style={[b.markDisc, { backgroundColor: m.disc }]}>
        <Icon name={icon} size={34} color={palette.card} strokeWidth={2.4} />
      </View>
    </Animated.View>
  );
}

export type StepState = 'done' | 'ok' | 'now' | 'todo' | 'stopped';
export interface StepItem { title: string; sub?: string; state: StepState }

/**
 * Frise d’étapes (ui.py, timeline) : pastilles de 22 px (faite : bleu nuit cochée ; validée : verte cochée ; en cours :
 * anneau bleu nuit, pulsation sauf mouvement réduit ; à venir : anneau gris), reliées par un trait. Liste lue dans l’ordre.
 */
export function Steps({ items }: { items: ReadonlyArray<StepItem> }) {
  const reduced = useReducedMotion();
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced || !items.some((i) => i.state === 'now')) return;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.bezier(0.2, 0, 0, 1), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse, reduced, items]);
  return (
    <View accessibilityRole="list">
      {items.map((it, i) => {
        const last = i === items.length - 1;
        const filled = it.state === 'done' || it.state === 'ok';
        return (
          <View key={`${it.title}-${i}`} style={b.stepRow} accessible accessibilityLabel={[it.title, it.sub].filter(Boolean).join(', ')}>
            <View style={b.stepRail}>
              {it.state === 'now' ? (
                <View>
                  {!reduced ? <Animated.View style={[b.stepPulse, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }] }]} /> : null}
                  <View style={b.stepNow} />
                </View>
              ) : it.state === 'stopped' ? (
                <View style={[b.stepDot, { backgroundColor: palette.redText }]}><Icon name="close" size={12} color={palette.card} strokeWidth={2.6} /></View>
              ) : filled ? (
                <View style={[b.stepDot, { backgroundColor: it.state === 'ok' ? palette.green : palette.navy }]}><Icon name="check" size={13} color={palette.card} strokeWidth={2.6} /></View>
              ) : <View style={b.stepTodo} />}
              {last ? null : <View style={[b.stepLine, filled ? { backgroundColor: palette.navy } : null]} />}
            </View>
            <View style={[b.stepText, last ? null : { paddingBottom: 14 }]}>
              <Text style={[b.stepTitle, it.state === 'todo' ? { color: palette.muted, fontWeight: '500' } : null]}>{it.title}</Text>
              {it.sub ? <Text style={b.itemSub}>{it.sub}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const b = StyleSheet.create({
  pressed: { opacity: 0.85 },
  stripe: { flexDirection: 'row', overflow: 'hidden', alignSelf: 'stretch' },
  stripePart: { flex: 1 },
  hero: { borderRadius: radius.hero, backgroundColor: palette.navy, padding: 18, paddingBottom: 22, gap: spacing.md, overflow: 'hidden' },
  heroStripe: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  tile: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  group: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.line, borderRadius: radius.card, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 14, paddingHorizontal: spacing.lg, minHeight: 44 },
  itemSep: { borderBottomWidth: 1, borderBottomColor: palette.divider },
  itemText: { flex: 1, minWidth: 0 },
  itemTitle: { fontSize: fontSize.body, fontWeight: '600', color: semantic.text },
  itemSub: { marginTop: 2, fontSize: fontSize.small, lineHeight: 18, color: semantic.textMuted },
  itemChip: { marginTop: 6, flexDirection: 'row' },
  itemRight: { alignItems: 'flex-end', gap: 4, flexShrink: 0 },
  kv: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.line, borderRadius: radius.card, paddingVertical: 4, paddingHorizontal: spacing.lg },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: spacing.lg, paddingVertical: spacing.md },
  kvSep: { borderBottomWidth: 1, borderBottomColor: palette.divider },
  kvKey: { fontSize: 14, color: semantic.textMuted, flexShrink: 0 },
  kvValue: { flex: 1, fontSize: fontSize.body, fontWeight: '600', color: semantic.text, textAlign: 'right' },
  callout: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radius.lg, paddingVertical: spacing.md, paddingHorizontal: 14 },
  calloutBody: { flex: 1, minWidth: 0, gap: 4 },
  calloutText: { fontSize: 14, lineHeight: 20 },
  chip: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, height: controls.chip,
    paddingHorizontal: 10, borderRadius: controls.chip / 2,
  },
  chipText: { fontSize: fontSize.caption, fontWeight: '700' },
  radios: { gap: 10 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: palette.muted, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.navy },
  radioCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, paddingVertical: 14, paddingHorizontal: spacing.lg,
    borderWidth: 1, borderColor: palette.line, borderRadius: radius.lg, backgroundColor: palette.card,
  },
  radioCardOn: { borderWidth: 2, borderColor: palette.navy, backgroundColor: palette.sky, paddingVertical: 13, paddingHorizontal: 15 },
  radioCardOff: { backgroundColor: palette.neutralTint, borderStyle: 'dashed', borderColor: palette.fieldLine },
  radioTitle: { fontSize: fontSize.body, fontWeight: '600', color: semantic.text },
  stepRow: { flexDirection: 'row', gap: 14 },
  stepRail: { alignItems: 'center', gap: 4 },
  stepDot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  stepNow: { width: 22, height: 22, borderRadius: 11, borderWidth: 3, borderColor: palette.navy, backgroundColor: palette.card },
  stepPulse: { position: 'absolute', width: 22, height: 22, borderRadius: 11, backgroundColor: palette.navy },
  stepTodo: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: palette.fieldLine, backgroundColor: palette.card },
  stepLine: { width: 2, flex: 1, minHeight: 18, backgroundColor: palette.line },
  stepText: { flex: 1, paddingTop: 1 },
  stepTitle: { fontSize: fontSize.body, fontWeight: '600', color: semantic.text },
  markRing: {
    width: controls.endMark, height: controls.endMark, borderRadius: controls.endMark / 2, alignItems: 'center',
    justifyContent: 'center', alignSelf: 'center',
  },
  markDisc: {
    width: controls.endMarkInner, height: controls.endMarkInner, borderRadius: controls.endMarkInner / 2, alignItems: 'center', justifyContent: 'center',
  },
});
