import { useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { DASHBOARD_GROUPS } from '@diaspay/domain';
import type { DashboardGroup } from '@diaspay/domain';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import type { Key } from '@/i18n/messages';
import { useMyRequestsQuery } from '@/state/queries';
import { EmptyState, QueryGate } from '@/ui/states';
import { Text } from '@/ui/text';
import { groupCounts, sortForDashboard } from './model';
import { RequestRow } from './RequestRow';

/**
 * Lot D (T3) — P4 « Mes demandes » : trois groupes avec leur nombre (À traiter, En cours, Terminées), puis les demandes du
 * groupe choisi, avec les libellés du Dr et « En retard ». Mis à jour par le temps réel (S-01, S-02).
 */
export function RequesterDashboard(): ReactNode {
  const { t } = useI18n();
  const q = useMyRequestsQuery();
  const list = q.data ?? [];
  const counts = groupCounts(list);
  const [group, setGroup] = useState<DashboardGroup>('TO_DO');
  const shown = sortForDashboard(list.filter((r) => r.group === group));
  return (
    <View style={{ gap: spacing.md }}>
      <View style={st.tiles} accessibilityRole="radiogroup" accessibilityLabel={t('dashboardGroups')}>
        {DASHBOARD_GROUPS.map((g) => {
          const on = g === group;
          return (
            <Pressable key={g} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${counts[g]} ${t(`group_${g}` as Key)}`}
              onPress={() => setGroup(g)} style={[st.tile, on ? st.tileOn : null]}>
              <Text style={[st.count, on ? st.on : null]}>{counts[g]}</Text>
              <Text style={[st.label, on ? st.on : null]}>{t(`group_${g}` as Key)}</Text>
            </Pressable>
          );
        })}
      </View>
      <QueryGate query={q} rows={3}>
        {q.data !== undefined && shown.length === 0 ? <EmptyState title={t(`groupEmpty_${group}` as Key)} text={t('groupEmptyText')} /> : null}
        <View>{shown.map((r) => <RequestRow key={r.txId} r={r} />)}</View>
      </QueryGate>
    </View>
  );
}

const st = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: { flex: 1, borderWidth: 1.5, borderColor: palette.line, borderRadius: radius.lg, padding: spacing.md, minHeight: 72, backgroundColor: '#FFFFFF' },
  tileOn: { borderColor: palette.green, backgroundColor: '#F2F7F2' },
  count: { fontSize: 26, fontWeight: '800', color: palette.ink },
  label: { fontSize: fontSize.small + 1, fontWeight: '600', color: palette.ink },
  on: { color: palette.green },
});
