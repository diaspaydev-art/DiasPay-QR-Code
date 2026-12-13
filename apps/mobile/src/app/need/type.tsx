import { StyleSheet, View } from 'react-native';
import { Text } from '@/ui/text';
import { toIsoDate } from '@diaspay/domain';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n, verticalLabel } from '@/i18n';
import { dispatch, useWizard } from '@/state/needWizard';
import { useNeedText } from '@/features/need/text';
import { WizardFrame } from '@/features/need/WizardFrame';
import { Card, Chip, Icon, IconTile } from '@/ui';
import { verticalIcon } from '@/features/requests/RequestRow';
import { useModuleList } from '@/state/modules';
import { useModulesQuery } from '@/state/queries';
import { en } from '@/i18n/messages';
import type { Key } from '@/i18n';

/**
 * G1 — Type de besoin. Lot X (X6) : la liste vient des modules du serveur (request_modules) ; un module désactivé
 * (vague 2) reste visible et désactivé. Vague 1 : Scolarité, Santé, Loyer.
 */
export default function NeedType() {
  const { t, locale } = useI18n();
  const { planLabels } = useNeedText();
  const wiz = useWizard();
  useModulesQuery();
  const modules = useModuleList();
  if (!wiz) return null;
  const selected = wiz.draft.vertical;
  return (
    <WizardFrame heading={t('whatToFund')}>
      <View style={st.list} accessibilityRole="radiogroup" accessibilityLabel={t('whatToFund')}>
        {modules.map((m) => {
          const v = m.code;
          const open = m.enabled;
          const label = verticalLabel(v, locale);
          const desc = `vdesc_${v}` in en ? t(`vdesc_${v}` as Key) : m.descriptions?.[locale] ?? '';
          const on = selected === v;
          return (
            <Card key={v} variant="choice" selected={on} disabled={!open} style={st.card}
              accessibilityLabel={open ? [label, desc].filter(Boolean).join(', ') : `${label}, ${t('soon')}`}
              onPress={open ? () => dispatch({ type: 'patch', patch: { vertical: v }, labels: planLabels, today: toIsoDate(new Date()) }) : undefined}>
              <IconTile name={verticalIcon(v)} size={48} rounded={14} iconSize={24} color={open ? palette.navy : palette.muted} bg={open ? (on ? palette.card : palette.sky) : palette.neutralTint} />
              <View style={{ gap: 2, flex: 1 }}>
                <Text style={[st.name, !open ? { color: palette.muted, fontWeight: '600' } : null]}>{label}</Text>
                {open && desc ? <Text style={st.desc}>{desc}</Text> : null}
              </View>
              {open ? <Icon name="chevron" size={18} color={palette.muted} /> : <Chip kind="draft" label={t('soon')} />}
            </Card>
          );
        })}
      </View>
    </WizardFrame>
  );
}

const st = StyleSheet.create({
  list: { gap: spacing.md },
  card: { borderRadius: radius.card, minHeight: 76 },
  name: { fontSize: 16, fontWeight: '700', color: palette.ink },
  desc: { fontSize: fontSize.small, lineHeight: 18, color: palette.muted },
});
