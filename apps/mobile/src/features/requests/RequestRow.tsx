import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import type { RequesterRequest } from '@diaspay/api-client';
import { SALE_MODULE_CODE } from '@diaspay/domain';
import { fontSize, palette } from '@diaspay/ui-tokens';
import { useI18n, verticalLabel } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { trackingKey, trackingKind } from '@/features/tx/tracking';
import { Chip, ListItem } from '@/ui';
import type { IconName } from '@/ui';
import { Text, tabularNums } from '@/ui/text';
import { featured, trackingOfRequest } from './model';

/** Icône du type de besoin (charte v2 : scolarité, santé, loyer, achat en magasin). */
export const verticalIcon = (v: string): IconName =>
  (v === 'EDUCATION' ? 'school' : v === 'HEALTH' ? 'health' : v === 'RENT' ? 'house' : v === SALE_MODULE_CODE ? 'cart' : 'doc');

/**
 * Lot D (T3) — Ligne d’une demande envoyée (P4, F3-01) : objet, payeur (nom affiché ou « invité »), libellé du Dr de
 * l’échéance mise en avant en pastille, « En retard » à côté, montant de cette échéance. Ouvre la fiche de suivi.
 * Charte v2 : ligne d’un groupe (ui.py item), montant et pastille à droite. À placer dans un Group (`last` : sans filet).
 */
export function RequestRow({ r, focused, last }: { r: RequesterRequest; focused?: boolean; last?: boolean }): ReactNode {
  const { t, locale, money } = useI18n();
  const now = new Date();
  const tr = featured(r, now);
  const tracking = trackingOfRequest(r, now);
  const label = tracking ? t(trackingKey(tracking) as Key) : '';
  const payer = r.payer?.name ? t('payerNamed', { name: r.payer.name }) : t('payerInvited');
  const title = r.tranches.length > 1 && tr ? `${r.purpose}, ${t('instalmentOf', { n: tr.seq, total: r.tranches.length }).toLowerCase()}` : r.purpose;
  const amount = money({ amountMinor: tr?.amountMinor ?? r.totalAmountMinor, currency: r.currency });
  return (
    <View style={focused ? st.focus : null}>
      <ListItem icon={verticalIcon(r.vertical)} title={title} sub={payer} last={last}
        onPress={() => router.push(r.vertical === SALE_MODULE_CODE && r.tranches[0] ? `/sale/${r.tranches[0].id}` : `/sent/${r.txId}`)}
        accessibilityLabel={[verticalLabel(r.vertical, locale), title, payer, label, tracking?.overdue ? t('overdue') : '', amount].filter(Boolean).join(', ')}
        right={(
          <>
            <Text style={[st.amount, tabularNums]}>{amount}</Text>
            {tracking ? <Chip kind={trackingKind({ ...tracking, overdue: false })} label={label} /> : null}
            {tracking?.overdue ? <Chip kind="error" icon="warn" label={t('overdue')} /> : null}
          </>
        )} />
    </View>
  );
}

const st = StyleSheet.create({
  // Dossier qui vient d’être envoyé (retour après l’envoi) : fond ciel.
  focus: { backgroundColor: palette.sky },
  amount: { fontSize: fontSize.body, fontWeight: '700', color: palette.ink },
});
