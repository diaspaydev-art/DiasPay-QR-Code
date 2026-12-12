import { Children, isValidElement, useState } from 'react';
import type { ComponentRef, ReactNode, RefObject } from 'react';
import { Pressable, ScrollView, StyleSheet, View, RefreshControl } from 'react-native';
import { HEADING_FAMILY, Text, TextInput } from './text';
import type { StyleProp, TextInputProps, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { chips, controls, fontSize, neutralTint, palette, radius, semantic, spacing, statusDot, touchTarget } from '@diaspay/ui-tokens';
import { setLocale, useI18n } from '../i18n';
import type { Locale } from '../i18n';

export { Logo } from './Logo';
export { ICONS, Icon } from './icons';
export type { IconName } from './icons';
import { Icon } from './icons';
import type { IconName } from './icons';
export { IllustrationBellCheck, IllustrationLock, IllustrationProof, IllustrationPurpose } from './Illustrations';
export { Callout, Chip, EndMark, Group, Hero, IconTile, KeyValueCard, ListItem, Radio, RadioCards, Steps, Tricolor } from './blocks';
export type { CalloutTone, ChipKind, EndMarkKind, RadioOption, StepItem, StepState } from './blocks';
export { TabBar } from './TabBar';
export type { TabBarItem } from './TabBar';
import { Callout } from './blocks';

/** Bascule de langue en boutons texte ; l’actif est gras et souligné en jaune (3 px). Appliquée et persistée immédiatement. */
export function LangSwitch({ inverse = false }: { inverse?: boolean }) {
  const { t, locale } = useI18n();
  const items: Array<[Locale, string]> = [['fr', t('langFr')], ['en', t('langEn')]];
  return (
    <View style={s.lang} accessibilityRole="radiogroup" accessibilityLabel={t('language')}>
      {items.map(([k, label]) => {
        const on = k === locale;
        return (
          <Pressable key={k} accessibilityRole="radio" aria-checked={on} onPress={() => setLocale(k)} style={s.langItem}>
            <Text style={[s.langText, { color: inverse ? palette.card : on ? palette.navy : semantic.textMuted }, on ? s.langOn : null]}>{label}</Text>
            {inverse ? <View style={[s.langBar, on ? { backgroundColor: palette.yellow } : null]} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Screen({ children, header, scroll = true, footer, style, refreshing, onRefresh, scrollRef, background, footerStyle }: {
  children: ReactNode; scroll?: boolean; footer?: ReactNode; style?: StyleProp<ViewStyle>;
  /**
   * En-tête fixe, hors du défilement (T9g : le bouton « Retour » reste visible quel que soit le défilement). Sans cette
   * propriété, un `TopBar` placé en premier enfant est sorti du défilement de la même façon.
   */
  header?: ReactNode;
  /** Fond de l’écran (charte v2 : fond d’écran par défaut, blanc pour le lancement, la présentation et les écrans de fin). */
  background?: string;
  /** Pied d’écran sur fond blanc avec filet (ui.py, footer border). */
  footerStyle?: 'plain' | 'bar';
  /** Actualisation manuelle (tirer vers le bas). */
  refreshing?: boolean; onRefresh?: () => void;
  /** Défilement commandé par l’écran (finition, T3 : bandeau du témoin qui mène à sa carte). */
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
}) {
  let head: ReactNode = header ?? null;
  let body: ReactNode = children;
  if (head === null) {
    const items = Children.toArray(children);
    const first = items[0];
    if (isValidElement(first) && first.type === TopBar) { head = first; body = items.slice(1); }
  }
  const content = head !== null ? s.scrollUnderHead : null;
  return (
    <SafeAreaView style={[s.screen, background ? { backgroundColor: background } : null]} edges={['top']}>
      {head !== null ? <View style={s.head}>{head}</View> : null}
      {scroll
        ? <ScrollView ref={scrollRef} contentContainerStyle={[s.scroll, content, style]} keyboardShouldPersistTaps="handled"
            refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={palette.navy} colors={[palette.navy]} /> : undefined}>{body}</ScrollView>
        : <View style={[s.scroll, content, { flex: 1 }, style]}>{body}</View>}
      {footer ? <View style={[s.footer, footerStyle === 'bar' ? s.footerBar : null]}>{footer}</View> : null}
    </SafeAreaView>
  );
}

/** Bouton rond de 44 px (blanc, bordure) : retour ou fermeture d’un en-tête. */
export function RoundButton({ icon, accessibilityLabel, onPress, tone = 'light' }: {
  icon: IconName; accessibilityLabel: string; onPress: () => void; tone?: 'light' | 'onNavy';
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress}
      style={({ pressed }) => [s.round, tone === 'onNavy' ? s.roundOnNavy : null, pressed ? s.pressed : null]}>
      <Icon name={icon} size={22} color={tone === 'onNavy' ? palette.card : palette.navy} />
    </Pressable>
  );
}

/**
 * En-tête d’écran (ui.py, topbar) : bouton retour rond de 44 px, titre Poppins 17 bleu nuit, étape à droite
 * (« Étape 1 sur 6 »). `onClose` remplace le retour par une croix ; `right` place un élément libre à droite.
 */
export function TopBar({ title, subtitle, step, onBack, onClose, right, hideBack }: {
  /** Facultatif : un écran de fin n’a que le bouton « Retour ». */
  title?: string; subtitle?: string; step?: string; onBack?: () => void; onClose?: () => void; right?: ReactNode;
  /** Écran d’onglet (accueil, transactions, alertes, profil) : pas de retour. */
  hideBack?: boolean;
}) {
  const { t } = useI18n();
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/home')));
  return (
    <View style={s.topBar}>
      {hideBack ? null : onClose
        ? <RoundButton icon="close" accessibilityLabel={t('close')} onPress={onClose} />
        : <RoundButton icon="back" accessibilityLabel={t('back')} onPress={back} />}
      <View style={s.topTitleBox}>
        {title ? <Text style={s.topTitle} accessibilityRole="header" numberOfLines={2}>{title}</Text> : null}
        {subtitle ? <Text style={s.topSub}>{subtitle}</Text> : null}
      </View>
      {step ? <Text style={s.topStep}>{step}</Text> : right ?? null}
    </View>
  );
}

/** Barre de progression d’un parcours : segments de 5 px, bleu nuit pour les étapes faites, bordure pour les autres. */
export function ProgressSteps({ step, total, accessibilityLabel }: { step: number; total: number; accessibilityLabel: string }) {
  return (
    <View style={s.progress} accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel}
      aria-valuemin={1} aria-valuemax={total} aria-valuenow={step}>
      {Array.from({ length: total }, (_, i) => <View key={i} style={[s.progressSeg, i < step ? s.progressOn : null]} />)}
    </View>
  );
}

/**
 * Par défaut : ligne de liste à filet (pas de fond ni de bordure, trait de 1 px en haut).
 * `variant="choice"` : carte radio (ui.py, radio_cards) ; sélection en bordure de 2 px bleu nuit et fond ciel.
 */
export function Card({ children, style, variant = 'row', selected, onPress, accessibilityLabel, disabled }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; variant?: 'row' | 'choice'; selected?: boolean;
  onPress?: () => void; accessibilityLabel?: string; disabled?: boolean;
}) {
  const base = variant === 'choice' ? [s.choice, selected ? s.choiceOn : null, disabled ? s.choiceOff : null] : [s.rowCard];
  // T9h : une carte de choix sans action (choix imposé, par exemple le prestataire invité) reste un bouton radio coché.
  if (!onPress) {
    return variant === 'choice'
      ? <View accessibilityRole="radio" aria-checked={!!selected} accessibilityState={{ checked: !!selected, disabled: !!disabled }}
          accessibilityLabel={accessibilityLabel} aria-disabled={!!disabled} style={[...base, style]}>{children}</View>
      : <View style={[...base, style]}>{children}</View>;
  }
  return (
    <Pressable onPress={onPress} accessibilityLabel={accessibilityLabel} disabled={disabled}
      accessibilityRole={variant === 'choice' ? 'radio' : 'button'}
      aria-checked={variant === 'choice' ? !!selected : undefined} aria-disabled={!!disabled}
      style={({ pressed }) => [...base, pressed ? s.pressed : null, style]}>
      {children}
    </Pressable>
  );
}


/**
 * Boutons (ui.py, btn) : 54 px, entièrement arrondis.
 * - `primary` : bleu nuit, texte blanc (appuyé : bleu nuit appuyé) ;
 * - `secondary` : contour bleu nuit de 1,5 px ;
 * - `accent` : jaune, texte bleu nuit, sur fond bleu nuit seulement ;
 * - `white` : blanc, texte bleu nuit, sur fond bleu nuit ;
 * - `danger` : texte rouge sur contour gris (refus, F5-02) ; `destructive` : rouge texte plein (refus confirmé) ;
 * - `neutral` : contour gris ; `text` : bouton discret gris, sans fond.
 * `small` : 44 px (cibles tactiles minimales).
 */
type Tone = 'primary' | 'secondary' | 'accent' | 'white' | 'danger' | 'destructive' | 'neutral' | 'text' | 'disabled';
export function Button({ label, onPress, tone = 'primary', disabled, small, icon, accessibilityLabel }: {
  label: string; onPress?: () => void; tone?: Tone; disabled?: boolean; small?: boolean; icon?: IconName; accessibilityLabel?: string;
}) {
  const st: Tone = disabled && tone !== 'text' ? 'disabled' : tone;
  const fg = disabled && tone === 'text' ? palette.disabled : btnFg[st];
  const h = small ? touchTarget : controls.button;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} aria-disabled={!!disabled} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.btn, { height: h, borderRadius: h / 2 }, small ? s.btnSmall : null, btnBg[st],
        pressed ? (st === 'primary' ? { backgroundColor: palette.navyPressed } : s.pressed) : null]}>
      {icon ? <Icon name={icon} size={20} color={fg} /> : null}
      <Text style={[s.btnText, small ? { fontSize: fontSize.small + 1 } : null, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}
const btnBg: Record<Tone, ViewStyle> = {
  primary: { backgroundColor: palette.navy },
  secondary: { backgroundColor: palette.card, borderWidth: 1.5, borderColor: palette.navy },
  accent: { backgroundColor: palette.yellow },
  white: { backgroundColor: palette.card },
  // Charte v2 : le rouge vif reste au logo et aux icônes d’erreur ; refus et suppressions prennent le rouge texte.
  danger: { backgroundColor: palette.card, borderWidth: 1.5, borderColor: palette.fieldLine },
  destructive: { backgroundColor: semantic.error },
  neutral: { backgroundColor: palette.card, borderWidth: 1.5, borderColor: palette.line },
  text: {},
  disabled: { backgroundColor: neutralTint },
};
const btnFg: Record<Tone, string> = {
  primary: palette.card, secondary: palette.navy, accent: palette.navy, white: palette.navy, danger: semantic.error,
  destructive: palette.card, neutral: palette.ink, text: palette.muted, disabled: palette.muted,
};

export type StatusKind = keyof typeof statusDot;
/** Libellé de statut : point de 7 px + texte 12 px gras, sans pastille (listes denses). Voir aussi Chip. */
export function StatusLabel({ label, kind }: { label: string; kind: StatusKind }) {
  return (
    <View style={s.status}>
      <View style={[s.statusDot, { backgroundColor: statusDot[kind] }]} />
      <Text style={[s.statusText, { color: chips[kind].fg }]}>{label}</Text>
    </View>
  );
}

/** Bandeau d’information : encadré de la charte v2 (Callout), ton « en attente », « actif » ou « erreur ». */
export function Banner({ text, tone = 'pending' }: { text: string; tone?: 'pending' | 'active' | 'error' }) {
  return <Callout text={text} tone={tone === 'active' ? 'success' : tone} />;
}

/** Ligne libellé / valeur séparée par un filet. */
export function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.row}>
      <Text style={s.rowLabel}>{label}</Text>
      <Text style={s.rowValue}>{value}</Text>
    </View>
  );
}

/** Filet de séparation (sous un en-tête, comme la maquette). */
export const Divider = () => <View style={s.divider} />;

/** Interrupteur (ui.py, toggle_row) : 50 × 30, bleu nuit si activé, bordure de champ sinon ; zone tactile de 44 px. */
export function Toggle({ value, onChange, accessibilityLabel, disabled }: { value: boolean; onChange: (v: boolean) => void; accessibilityLabel: string; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={accessibilityLabel} aria-checked={value} aria-disabled={!!disabled}
      disabled={disabled} onPress={() => onChange(!value)} hitSlop={7} style={[s.toggle, value ? s.toggleOn : null, disabled ? { opacity: 0.5 } : null]}>
      <View style={[s.knob, value ? { alignSelf: 'flex-end' } : null]} />
    </Pressable>
  );
}

export const H2 = ({ children }: { children: ReactNode }) => <Text style={s.h2} accessibilityRole="header">{children}</Text>;
export const Title = ({ children, center, size }: { children: ReactNode; center?: boolean; size?: 24 | 26 | 28 }) => (
  <Text style={[s.title, size ? { fontSize: size, lineHeight: size + 6 } : null, center ? { textAlign: 'center' } : null]} accessibilityRole="header">{children}</Text>
);
/** Texte d’introduction sous un titre (ui.py, lead) : 15 px, secondaire. `strong` : valeur mise en gras dans le texte. */
export function Lead({ children, center, strong }: { children: ReactNode; center?: boolean; strong?: string }) {
  const style = [s.lead, center ? { textAlign: 'center' as const } : null];
  if (typeof children === 'string' && strong && children.includes(strong)) {
    const i = children.indexOf(strong);
    return <Text style={style}>{children.slice(0, i)}<Text style={s.leadStrong}>{strong}</Text>{children.slice(i + strong.length)}</Text>;
  }
  return <Text style={style}>{children}</Text>;
}
/** Note (ui.py, small) : 13 px, secondaire. */
export const Small = ({ children, center }: { children: ReactNode; center?: boolean }) => (
  <Text style={[s.small, center ? { textAlign: 'center' } : null]}>{children}</Text>
);
/** Lien textuel (ui.py, link) : bleu action, 14 px gras, zone tactile de 44 px. */
export function TextLink({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel?: string }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={accessibilityLabel} onPress={onPress} hitSlop={4} style={({ pressed }) => [s.link, pressed ? { opacity: 0.7 } : null]}>
      <Text style={s.linkText}>{label}</Text>
    </Pressable>
  );
}

/**
 * Numéro de téléphone (ui.py, field avec indicatif) : un seul champ de 54 px, l’indicatif modifiable à gauche (« +237 »,
 * séparé par un filet), le numéro national à droite. Chaque partie a son libellé lu par les lecteurs d’écran.
 */
export function PhoneField({ label, dialLabel, dial, onDialChange, value, onChangeText, placeholder, error, autoFocus, onSubmitEditing }: {
  label: string; dialLabel: string; dial: string; onDialChange: (v: string) => void; value: string; onChangeText: (v: string) => void;
  placeholder?: string; error?: string | null; autoFocus?: boolean; onSubmitEditing?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const focus = { onFocus: () => setFocused(true), onBlur: () => setFocused(false) };
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.fieldLabel}>{label}</Text>
      <View style={[s.fieldBox, focused ? s.fieldFocus : null, error ? s.fieldError : null]}>
        <TextInput accessibilityLabel={dialLabel} value={dial} onChangeText={onDialChange} keyboardType="phone-pad" autoComplete="tel-country-code"
          {...focus} style={s.dial} maxLength={5} />
        <View style={s.prefixRule} />
        <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={palette.muted}
          keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel-national" returnKeyType="send"
          onSubmitEditing={onSubmitEditing} autoFocus={autoFocus} {...focus} style={s.field} />
      </View>
      {error ? (
        <View style={s.fieldErrorRow} accessibilityLiveRegion="polite">
          <Icon name="warn" size={16} color={semantic.errorIcon} />
          <Text style={s.fieldErrorText}>{error}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Champ de saisie (ui.py, field) : libellé 14 px au-dessus, champ de 54 px arrondi à 16, bordure de champ, contour bleu
 * nuit de 2 px au focus. `prefix` intègre un indicatif (« +237 ») séparé par un filet. Erreur : contour et message rouges,
 * toujours avec une icône.
 */
export function Field({ label, error, style, containerStyle, prefix, onFocus, onBlur, ...input }: TextInputProps & {
  label: string; error?: string | null; containerStyle?: StyleProp<ViewStyle>; prefix?: string;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ gap: 6 }, containerStyle]}>
      <Text style={s.fieldLabel}>{label}</Text>
      <View style={[s.fieldBox, input.multiline ? s.fieldBoxMulti : null, focused ? s.fieldFocus : null, error ? s.fieldError : null]}>
        {prefix ? (
          <View style={s.prefix} aria-hidden importantForAccessibility="no-hide-descendants">
            <Text style={s.prefixText}>{prefix}</Text>
            <View style={s.prefixRule} />
          </View>
        ) : null}
        <TextInput accessibilityLabel={prefix ? `${label} (${prefix})` : label} placeholderTextColor={palette.muted}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }} onBlur={(e) => { setFocused(false); onBlur?.(e); }}
          {...input} style={[s.field, input.multiline ? s.fieldMulti : null, style]} />
      </View>
      {error ? (
        <View style={s.fieldErrorRow} accessibilityLiveRegion="polite">
          <Icon name="warn" size={16} color={semantic.errorIcon} />
          <Text style={s.fieldErrorText}>{error}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Contrôle segmenté (choix de langue F1-01, filtres) : pilule ciel, segment actif bleu nuit ; 44 px de haut. */
export function Segmented<K extends string>({ options, value, onChange, accessibilityLabel }: {
  options: ReadonlyArray<readonly [K, string]>; value: K; onChange: (k: K) => void; accessibilityLabel?: string;
}) {
  return (
    <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map(([k, label]) => {
        const on = k === value;
        return (
          <Pressable key={k} accessibilityRole="radio" aria-checked={on} onPress={() => onChange(k)} style={[s.segItem, on ? s.segItemOn : null]}>
            <Text style={[s.segText, on ? { color: palette.card } : null]} numberOfLines={1}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Indicateur de pages : point actif allongé (24 px, bleu nuit), inactifs 8 px. */
export function StepDots({ count, index, accessibilityLabel }: { count: number; index: number; accessibilityLabel?: string }) {
  return (
    <View style={s.dots} accessible accessibilityLabel={accessibilityLabel}>
      {Array.from({ length: count }, (_, i) => <View key={i} style={[s.dotItem, i === index ? s.dotOn : null]} />)}
    </View>
  );
}

/** Avatar d’initiales (décoratif : le nom est affiché à côté). */
export function Avatar({ initials, size = 44, bg = palette.navy, fg = palette.card }: { initials: string; size?: number; bg?: string; fg?: string }) {
  return (
    <View style={[s.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]} aria-hidden importantForAccessibility="no-hide-descendants">
      <Text style={[s.avatarText, { fontSize: Math.round(size * 0.34), color: fg }]}>{initials}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: semantic.background },
  scroll: { padding: spacing.xl, gap: spacing.lg, paddingBottom: spacing.xxl },
  // En-tête fixe : même marge que le contenu ; l’écart avec la suite reste celui des blocs (spacing.lg).
  head: { paddingHorizontal: spacing.xl, paddingTop: spacing.xl, paddingBottom: spacing.xs },
  scrollUnderHead: { paddingTop: spacing.lg - spacing.xs },
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.xxl, gap: 10 },
  footerBar: { backgroundColor: palette.card, borderTopWidth: 1, borderTopColor: palette.line },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  round: {
    width: controls.backButton, height: controls.backButton, borderRadius: controls.backButton / 2, borderWidth: 1,
    borderColor: palette.line, backgroundColor: palette.card, alignItems: 'center', justifyContent: 'center',
  },
  roundOnNavy: { backgroundColor: 'transparent', borderColor: palette.card },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: controls.backButton },
  topTitleBox: { flex: 1, minWidth: 0 },
  topTitle: { fontFamily: HEADING_FAMILY, fontSize: 17, fontWeight: '600', color: palette.navy },
  topSub: { fontSize: fontSize.caption, color: semantic.textMuted },
  topStep: { fontSize: fontSize.small, fontWeight: '600', color: semantic.textMuted },
  progress: { flexDirection: 'row', gap: 6 },
  progressSeg: { flex: 1, height: controls.progress, borderRadius: 3, backgroundColor: palette.line },
  progressOn: { backgroundColor: palette.navy },
  title: { fontFamily: HEADING_FAMILY, fontSize: 26, lineHeight: 32, fontWeight: '700', color: palette.navy },
  lead: { fontSize: fontSize.body, lineHeight: 22, color: semantic.textMuted },
  leadStrong: { fontWeight: '600', color: semantic.text },
  small: { fontSize: fontSize.small, lineHeight: 18, color: semantic.textMuted },
  link: { minHeight: touchTarget, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { fontSize: 14, fontWeight: '600', color: semantic.link },
  dial: { width: 72, minHeight: controls.field - 2, paddingLeft: spacing.lg, fontSize: 16, fontWeight: '600', color: semantic.text, outlineWidth: 0, outlineColor: 'transparent' },
  rowCard: { borderTopWidth: 1, borderTopColor: palette.line, paddingVertical: spacing.md, borderRadius: 0, minHeight: touchTarget },
  choice: {
    backgroundColor: semantic.surface, borderWidth: 1, borderColor: semantic.border, borderRadius: radius.lg,
    paddingVertical: 14, paddingHorizontal: spacing.lg, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.md,
  },
  choiceOn: { borderWidth: 2, borderColor: palette.navy, backgroundColor: palette.sky, paddingVertical: 13, paddingHorizontal: 15 },
  choiceOff: { backgroundColor: neutralTint, borderStyle: 'dashed', borderColor: palette.fieldLine },
  btn: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl },
  btnSmall: { flex: 1, paddingHorizontal: spacing.lg },
  btnText: { fontSize: 16, fontWeight: '600' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusDot: { width: 7, height: 7, borderRadius: 3.5 },
  statusText: { fontSize: fontSize.caption, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingVertical: 7 },
  divider: { height: 1, backgroundColor: palette.line, alignSelf: 'stretch' },
  toggle: { width: 50, height: 30, borderRadius: 15, padding: 3, backgroundColor: palette.fieldLine, justifyContent: 'center' },
  toggleOn: { backgroundColor: palette.navy },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: palette.card },
  rowLabel: { fontSize: 14, color: semantic.textMuted },
  rowValue: { fontSize: 14, fontWeight: '600', color: semantic.text, flexShrink: 1, textAlign: 'right' },
  h2: { fontFamily: HEADING_FAMILY, fontSize: 17, fontWeight: '700', color: palette.navy, marginTop: spacing.sm },
  fieldLabel: { fontSize: 14, fontWeight: '600', color: semantic.text },
  fieldBox: {
    flexDirection: 'row', alignItems: 'center', minHeight: controls.field, borderWidth: 1, borderColor: palette.fieldLine,
    borderRadius: radius.lg, backgroundColor: semantic.surface,
  },
  fieldBoxMulti: { alignItems: 'stretch' },
  fieldFocus: { borderWidth: 2, borderColor: palette.navy },
  // Le cadre (fieldBox) porte le focus : pas d’anneau du navigateur sur la zone de saisie elle-même (web).
  field: { flex: 1, minWidth: 0, minHeight: controls.field - 2, paddingHorizontal: spacing.lg, fontSize: 16, color: semantic.text, outlineWidth: 0, outlineColor: 'transparent' },
  fieldMulti: { minHeight: 112, paddingTop: 14, paddingBottom: 14, textAlignVertical: 'top' },
  fieldError: { borderColor: semantic.error, borderWidth: 1.5 },
  fieldErrorRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fieldErrorText: { flex: 1, fontSize: fontSize.small, color: semantic.error },
  prefix: { flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.lg },
  prefixText: { fontSize: 16, fontWeight: '600', color: semantic.text },
  prefixRule: { width: 1, height: 24, backgroundColor: palette.line, marginLeft: spacing.md },
  seg: { flexDirection: 'row', backgroundColor: palette.sky, borderRadius: radius.pill, padding: 4, gap: 4 },
  segItem: { flex: 1, minHeight: touchTarget - 8, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  segItemOn: { backgroundColor: palette.navy },
  segText: { fontSize: fontSize.body, fontWeight: '600', color: palette.navy },
  dots: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  dotItem: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.line },
  dotOn: { width: 24, backgroundColor: palette.navy },
  avatar: { backgroundColor: palette.navy, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: palette.card, fontWeight: '700' },
  lang: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xl },
  langItem: { minHeight: touchTarget, minWidth: touchTarget, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
  langText: { fontSize: fontSize.body, fontWeight: '400' },
  langOn: { fontWeight: '700' },
  langBar: { height: 3, alignSelf: 'stretch', marginTop: 4, borderRadius: 2, backgroundColor: 'transparent' },
});

export const txStatusKind = (status: string): StatusKind =>
  status === 'ACTIVE' ? 'active' : status === 'DRAFT' || status === 'CLOSED' || status === 'CANCELLED' ? 'draft' : status === 'SUSPENDED' ? 'error' : 'pending';
