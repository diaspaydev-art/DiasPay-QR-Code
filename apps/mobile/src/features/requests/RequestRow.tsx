import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import type { RequesterRequest } from '@diaspay/api-client';
import { SALE_MODULE_CODE } from '@diaspay/domain';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n, verticalLabel } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { trackingKey, trackingKind } from '@/features/tx/tracking';
import { Card, Icon, StatusLabel } from '@/ui';
import type { ICONS } from '@/ui';
import { Text } from '@/ui/text';
import { featured, trackingOfRequest } from './model';

/** Icône du type de besoin (P4, F3-01, F6-03). */
export const verticalIcon = (v: string): keyof typeof ICONS => (v === 'EDUCATION' ? 'cap' : v === 'HEALTH' ? 'cross' : v === 'RENT' ? 'home' : v === SALE_MODULE_CODE ? 'qr' : 'doc');

/**
 * Lot D (T3) — Ligne d’une demande envoyée (P4, F3-01) : objet, payeur (nom affiché ou « invité »), libellé du Dr de
 * l’échéance mise en avant, « En retard » à côté, montant de cette échéance. Ouvre la fiche de suivi.
 */
export function RequestRow({ r, focused }: { r: RequesterRequest; focused?: boolean }): ReactNode {
  const { t, locale, money } = useI18n();
  const now = new Date();
  const tr = featured(r, now);
  const tracking = trackingOfRequest(r, now);
  const label = tracking ? t(trackingKey(tracking) as Key) : '';
  const payer = r.payer?.name ? t('payerNamed', { name: r.payer.name }) : t('payerInvited');
  const title = r.tranches.length > 1 && tr ? `${r.purpose}, ${t('instalmentOf', { n: tr.seq, total: r.tranches.length }).toLowerCase()}` : r.purpose;
  const amount = money({ amountMinor: tr?.amountMinor ?? r.totalAmountMinor, currency: r.currency });
  return (
    <Card style={[st.row, focused ? st.focus : null]} onPress={() => router.push(r.vertical === SALE_MODULE_CODE && r.tranches[0] ? `/sale/${r.tranches[0].id}` : `/sent/${r.txId}`)}
      accessibilityLabel={[verticalLabel(r.vertical, locale), title, payer, label, tracking?.overdue ? t('overdue') : '', amount].filter(Boolean).join(', ')}>
      <View style={st.icon}><Icon name={verticalIcon(r.vertical)} size={22} color={palette.navy} /></View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={st.title} numberOfLines={2}>{title}</Text>
        <Text style={st.sub} numberOfLines={1}>{payer}</Text>
        <View style={st.chips}>
          {tracking ? <StatusLabel kind={trackingKind({ ...tracking, overdue: false })} label={label} /> : null}
          {tracking?.overdue ? <StatusLabel kind="error" label={t('overdue')} /> : null}
        </View>
      </View>
      <Text style={st.amount}>{amount}</Text>
    </Card>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  // Dossier qui vient d’être envoyé (retour après l’envoi) : fond vert pâle.
  focus: { backgroundColor: palette.sky, marginHorizontal: -spacing.sm, paddingHorizontal: spacing.sm },
  icon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: palette.neutralTint, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: fontSize.body + 1, fontWeight: '700', color: palette.ink },
  sub: { fontSize: fontSize.small, color: palette.muted },
  chips: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap', marginTop: 2 },
  amount: { fontSize: fontSize.body + 1, fontWeight: '700', color: palette.ink },
});
