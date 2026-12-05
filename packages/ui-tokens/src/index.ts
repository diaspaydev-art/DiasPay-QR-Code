export { iconPaths } from './icons';
export type { IconName } from './icons';

// Charte DiasPayQR v2 (identité visuelle validée le 4 décembre 2026, planche S2-Charte-v2 ;
// valeurs exactes : docs/maquette/charte-v2/generateur/ui.py). Seule source des couleurs de l’application,
// du bureau de contrôle et du reçu PDF : aucune couleur n’est écrite ailleurs.
export const palette = {
  /** Bleu nuit : couleur principale (en-têtes, bouton principal, titres, carte mise en avant, menu du bureau). */
  navy: '#0B1A63',
  /** Bleu nuit appuyé (état appuyé du bouton principal). */
  navyPressed: '#071247',
  /** Bleu action : liens, sélection. */
  blue: '#0A47C4',
  /** Vert : « payée », vérifié, confirmations. */
  green: '#047A1E',
  /** Vert foncé : texte d’un encadré vert. */
  greenDark: '#035A16',
  /** Jaune : accent sur fond bleu nuit, trait de l’onglet actif, « en attente ». Jamais de texte jaune sur fond clair. */
  yellow: '#FFD100',
  /** Rouge vif : pastille et icône d’erreur, liseré tricolore. Toujours accompagné d’une icône et d’un texte. */
  red: '#D70A0A',
  /** Rouge de texte : message d’erreur, bouton de refus. */
  redText: '#B00808',
  ink: '#141B33',
  muted: '#525A70',
  /** Bordure des cartes et des groupes. */
  line: '#DCE2EE',
  /** Bordure des champs de saisie. */
  fieldLine: '#C9D1E2',
  /** Séparateur interne d’un groupe de lignes. */
  divider: '#EDF0F6',
  /** Fond d’écran. */
  background: '#F6F8FC',
  /** Ciel : pastilles d’icône, encadrés, choix sélectionné. */
  sky: '#EEF3FF',
  card: '#FFFFFF',
  /** Élément désactivé (point, bordure) : graphique seulement, jamais du texte. */
  disabled: '#8A92A6',
  /** Fonds de statut, toujours accompagnés d’un texte. */
  reviewTint: '#E6EDFC',
  pendingTint: '#FFF4C2',
  successTint: '#E3F3E6',
  errorTint: '#FCE6E6',
  neutralTint: '#EDF0F6',
  /** Anneau de focus. */
  focus: '#8FB0F0',
  /** Fond de l’écran de scan (image de la caméra). */
  black: '#000000',
} as const;

export const semantic = {
  background: palette.background,
  surface: palette.card,
  text: palette.ink,
  textMuted: palette.muted,
  border: palette.line,
  primary: palette.navy,
  primaryPressed: palette.navyPressed,
  onPrimary: palette.card,
  /** Texte secondaire sur bleu nuit (carte mise en avant, menu du bureau). */
  onPrimaryMuted: '#C9D4F5',
  link: palette.blue,
  success: palette.green,
  accent: palette.yellow,
  onAccent: palette.navy,
  error: palette.redText,
  errorIcon: palette.red,
  errorTint: palette.errorTint,
  /** Voile derrière une feuille du bas ou une fenêtre (bleu nuit à 45 %, ui.py sheet_bg). */
  overlay: 'rgba(11, 26, 99, 0.45)',
  /** Voile sur l’image de la caméra (écrans de scan). */
  scrim: 'rgba(0, 0, 0, 0.6)',
  /** Bouton clair posé sur l’image de la caméra. */
  scrimButton: 'rgba(255, 255, 255, 0.18)',
} as const;

/** Pastilles de statut (fond, texte) : ui.py, CHIP. Toujours un texte, jamais une couleur seule. */
export const chips = {
  review: { bg: palette.reviewTint, fg: palette.blue },
  pending: { bg: palette.pendingTint, fg: palette.navy },
  active: { bg: palette.successTint, fg: palette.green },
  error: { bg: palette.errorTint, fg: palette.redText },
  draft: { bg: palette.neutralTint, fg: palette.muted },
  navy: { bg: palette.navy, fg: palette.card },
} as const;

/** Encadrés (fond, texte, icône) : ui.py, callout. La pastille d’icône est blanche. */
export const callouts = {
  info: { bg: palette.sky, fg: palette.navy, icon: palette.navy },
  pending: { bg: palette.pendingTint, fg: palette.navy, icon: palette.navy },
  success: { bg: palette.successTint, fg: palette.greenDark, icon: palette.green },
  error: { bg: palette.errorTint, fg: palette.redText, icon: palette.redText },
} as const;

/** Couleur du point des libellés de statut (décoratif : le texte porte l’information). */
export const statusDot = {
  review: palette.blue,
  active: palette.green,
  pending: palette.yellow,
  draft: palette.disabled,
  error: palette.red,
} as const;

/** Liseré tricolore (vert, rouge, jaune) : bas de la carte mise en avant, lancement, menu du bureau. */
export const tricolor = [palette.green, palette.red, palette.yellow] as const;

/** Fond d’un choix indisponible (« Bientôt disponible »). */
export const disabledSurface = palette.neutralTint;

/** Fond du contrôle segmenté et des surfaces neutres. */
export const neutralTint = palette.neutralTint;

/** Bureau de contrôle (web) : menu latéral bleu nuit (maquettes W-00 à W-06, generateur/dashboard.py). */
export const backoffice = {
  rowSelected: palette.sky,
  focusRing: palette.focus,
  overlay: semantic.overlay,
  viewerBg: palette.neutralTint,
  hashText: '#3A4360',
  sideBg: palette.navy,
  /** Titres de section du menu (Pilotage, Traitement, Traçabilité). */
  sideSection: '#8FA1D9',
  /** Texte secondaire du menu (rôle de l’agent). */
  sideMuted: semantic.onPrimaryMuted,
  /** Fond de la carte de l’agent. */
  sideCard: 'rgba(255, 255, 255, 0.08)',
  /** Compteur d’une file inactive. */
  sideBadge: 'rgba(255, 255, 255, 0.14)',
} as const;

/** Graphiques du bureau, dans cet ordre (validés pour le daltonisme ; valeurs toujours écrites en clair). */
export const chart = ['#257DE0', '#F47230', '#00B894', '#F2A600'] as const;

/** Polices : titres en Poppins (600, 700), le reste en Inter ; montants en chiffres alignés. */
export const fonts = { heading: 'Poppins', body: 'Inter' } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 } as const;
export const radius = { sm: 10, md: 12, lg: 16, card: 18, xl: 20, hero: 22, pill: 999 } as const;
export const touchTarget = 44;
export const fontSize = { caption: 12, small: 13, body: 15, title: 18, headline: 22, amount: 30 } as const;

/** Dimensions des composants mobiles (ui.py). */
export const controls = {
  button: 54,
  field: 54,
  codeCell: 60,
  backButton: 44,
  iconTile: 40,
  calloutTile: 36,
  chip: 24,
  progress: 5,
  heroStripe: 4,
  tabIndicator: 3,
  endMark: 96,
  endMarkInner: 68,
} as const;

/** Rapport de contraste WCAG entre deux couleurs hexadécimales. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (ch[0] ?? 0) + 0.7152 * (ch[1] ?? 0) + 0.0722 * (ch[2] ?? 0);
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}
