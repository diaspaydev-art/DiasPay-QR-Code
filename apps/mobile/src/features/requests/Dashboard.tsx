import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { DASHBOARD_GROUPS } from '@diaspay/domain';
import type { DashboardGroup } from '@diaspay/domain';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { useMyRequestsQuery } from '@/state/queries';
import { EmptyState, QueryGate } from '@/ui/states';
import { Group } from '@/ui';
import { HEADING_FAMILY, Text } from '@/ui/text';
import { focusGroup, groupCounts, sortForDashboard } from './model';
import { RequestRow } from './RequestRow';

/**
 * Lot D (T3) — P4 « Mes demandes » : trois groupes avec leur nombre (À traiter, En cours, Terminées), puis les demandes du
 * groupe choisi, avec les libellés du Dr et « En retard ». Mis à jour par le temps réel (S-01, S-02).
 * Finition (T2) : `focus` (retour après l’envoi d’un dossier) ouvre le groupe du dossier et le met en évidence.
 */
export function RequesterDashboard({ focus }: { focus?: string } = {}): ReactNode {
  const { t } = useI18n();
  const q = useMyRequestsQuery();
  const list = q.data ?? [];
  const counts = groupCounts(list);
  const [group, setGroup] = useState<DashboardGroup>('TO_DO');
  // Le dossier envoyé peut arriver après le premier affichage : son groupe est choisi une fois, dès qu’il est connu.
  const target = focusGroup(list, focus);
  const applied = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (target && applied.current !== focus) { applied.current = focus; setGroup(target); }
  }, [target, focus]);
  const shown = sortForDashboard(list.filter((r) => r.group === group));
  return (
    <View style={{ gap: spacing.md }}>
      <View style={st.tiles} accessibilityRole="radiogroup" accessibilityLabel={t('dashboardGroups')}>
        {DASHBOARD_GROUPS.map((g) => {
          const on = g === group;
          return (
            <Pressable key={g} accessibilityRole="radio" aria-checked={on} accessibilityLabel={`${counts[g]} ${t(`group_${g}` as Key)}`}
              onPress={() => setGroup(g)} style={[st.tile, on ? st.tileOn : null]}>
              <Text style={[st.count, on ? st.on : null]}>{counts[g]}</Text>
              <Text style={[st.label, on ? st.on : null]}>{t(`group_${g}` as Key)}</Text>
            </Pressable>
          );
        })}
      </View>
      <QueryGate query={q} rows={3}>
        {q.data !== undefined && shown.length === 0 ? <EmptyState title={t(`groupEmpty_${group}` as Key)} text={t('groupEmptyText')} /> : null}
        {shown.length > 0 ? <Group>{shown.map((r, i) => <RequestRow key={r.txId} r={r} focused={r.txId === focus} last={i === shown.length - 1} />)}</Group> : null}
      </QueryGate>
    </View>
  );
}

const st = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: { flex: 1, borderWidth: 1, borderColor: palette.line, borderRadius: radius.card, padding: spacing.md, minHeight: 72, backgroundColor: palette.card },
  tileOn: { borderWidth: 2, borderColor: palette.navy, backgroundColor: palette.sky, padding: spacing.md - 1 },
  count: { fontFamily: HEADING_FAMILY, fontSize: 26, fontWeight: '700', color: palette.ink },
  label: { fontSize: fontSize.small + 1, fontWeight: '600', color: palette.ink },
  on: { color: palette.navy },
});
