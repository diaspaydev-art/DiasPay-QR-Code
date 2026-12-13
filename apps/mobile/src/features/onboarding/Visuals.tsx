import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { Icon, IconTile } from '@/ui';
import { Text, tabularNums } from '@/ui/text';

// Illustrations de la présentation (F1-02 à F1-04) : petites cartes de démonstration (exemples fictifs). Décoratives :
// cachées aux lecteurs d’écran, le titre et le texte de chaque page portent le message.

function MiniCard({ children, width = 262 }: { children: ReactNode; width?: number }) {
  return <View style={[v.card, { width }]}>{children}</View>;
}

const hidden = { 'aria-hidden': true, importantForAccessibility: 'no-hide-descendants' } as const;

/** F1-02 : une demande précise l’objet, le montant et les pièces jointes. */
export function VisualPurpose() {
  const { t, money } = useI18n();
  return (
    <View {...hidden}>
      <MiniCard>
        <View style={v.row}>
          <IconTile name="school" />
          <View style={{ flex: 1 }}>
            <Text style={v.title}>{t('ob1Title')}</Text>
            <Text style={v.sub}>{t('ob1Provider')}</Text>
          </View>
        </View>
        <Text style={[v.amount, tabularNums]}>{money({ amountMinor: 150_000, currency: 'XAF' })}</Text>
        {(['ob1Doc1', 'ob1Doc2'] as const).map((k) => (
          <View key={k} style={v.doc}>
            <Icon name="docok" size={18} color={palette.green} />
            <Text style={v.docText}>{t(k)}</Text>
          </View>
        ))}
      </MiniCard>
    </View>
  );
}

/** F1-03 : le payeur décide (accepter et payer, question, contester, refuser). */
export function VisualDecide() {
  const { t } = useI18n();
  return (
    <View {...hidden}>
      <MiniCard width={250}>
        <Text style={v.label}>{t('ob2Label')}</Text>
        <View style={v.primary}><Text style={v.primaryText}>{t('ob2Accept')}</Text></View>
        <View style={v.grid}>
          <View style={v.ghost}><Text style={v.ghostText}>{t('ob2Ask')}</Text></View>
          <View style={v.ghost}><Text style={v.ghostText}>{t('ob2Dispute')}</Text></View>
          <View style={[v.ghost, v.ghostRefuse]}><Text style={[v.ghostText, { color: palette.redText }]}>{t('ob2Decline')}</Text></View>
        </View>
      </MiniCard>
    </View>
  );
}

/** F1-04 : le partenaire de paiement règle directement l’établissement ; le payeur reçoit un reçu. */
export function VisualDirect() {
  const { t } = useI18n();
  return (
    <View style={v.direct} {...hidden}>
      <View style={v.row}>
        <IconTile name="user" size={56} bg={palette.card} rounded={18} iconSize={26} />
        <Icon name="arrow" size={26} color={palette.navy} />
        <IconTile name="bank" size={56} bg={palette.card} rounded={18} iconSize={26} />
        <Icon name="arrow" size={26} color={palette.navy} />
        <IconTile name="school" size={56} bg={palette.card} color={palette.green} rounded={18} iconSize={26} />
      </View>
      <MiniCard width={240}>
        <View style={v.row}>
          <View style={v.check}><Icon name="check" size={18} color={palette.card} strokeWidth={2.6} /></View>
          <View>
            <Text style={v.title}>{t('ob3Title')}</Text>
            <Text style={v.sub}>{t('ob3Text')}</Text>
          </View>
        </View>
      </MiniCard>
    </View>
  );
}

const v = StyleSheet.create({
  card: {
    backgroundColor: palette.card, borderRadius: radius.card, paddingVertical: 14, paddingHorizontal: spacing.lg, gap: 10,
    shadowColor: palette.navy, shadowOpacity: 0.14, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 6,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 14, fontWeight: '700', color: palette.ink },
  sub: { marginTop: 2, fontSize: fontSize.caption, color: palette.muted },
  amount: { fontSize: 22, fontWeight: '700', color: palette.navy },
  doc: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: 10, borderRadius: radius.sm, backgroundColor: palette.background },
  docText: { fontSize: fontSize.small, fontWeight: '600', color: palette.ink },
  label: { fontSize: fontSize.caption, fontWeight: '600', color: palette.muted },
  primary: { height: 40, borderRadius: 20, backgroundColor: palette.navy, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 14, fontWeight: '600', color: palette.card },
  grid: { flexDirection: 'row', gap: 6 },
  ghost: { flex: 1, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: palette.navy, alignItems: 'center', justifyContent: 'center' },
  ghostRefuse: { borderColor: palette.fieldLine },
  ghostText: { fontSize: fontSize.caption, fontWeight: '600', color: palette.navy },
  direct: { alignItems: 'center', gap: 14 },
  check: { width: 36, height: 36, borderRadius: 18, backgroundColor: palette.green, alignItems: 'center', justifyContent: 'center' },
});
