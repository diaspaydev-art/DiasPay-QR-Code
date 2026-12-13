import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { palette, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { useSession } from '@/state/auth';
import { useNotificationsQuery } from '@/state/queries';
import { unreadCount } from '@/features/alerts/alerts';
import { initials } from '@/lib/format';
import { Avatar, Icon, Logo } from '@/ui';
import { Text } from '@/ui/text';

/** En-tête des accueils (charte v2, I3, F7-01) : logo ; alertes (pastille du nombre de non lues) ; profil. */
export function HomeHeader() {
  const { t } = useI18n();
  const { session } = useSession();
  const unread = unreadCount(useNotificationsQuery().data ?? []);
  return (
    <View style={st.top}>
      <Logo variant="full" size={30} accessibilityLabel={`${t('appName')}${t('appNameQr')}`} />
      <View style={st.right}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('openAlerts', { n: unread })} onPress={() => router.push('/alerts')}
          style={({ pressed }) => [st.bell, pressed ? { opacity: 0.8 } : null]}>
          <Icon name="bell" size={24} color={palette.navy} />
          {unread > 0 ? <View style={st.badge}><Text style={st.badgeText}>{unread > 9 ? '9+' : unread}</Text></View> : null}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('openProfile')} onPress={() => router.push('/profile')}>
          <Avatar initials={initials(session?.profile?.fullName ?? '')} size={44} />
        </Pressable>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  top: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: palette.card,
    marginHorizontal: -spacing.xl, marginTop: -spacing.xl, paddingHorizontal: spacing.xl, paddingVertical: spacing.md,
  },
  right: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  bell: { width: 44, height: 44, borderRadius: 22, backgroundColor: palette.sky, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute', top: 2, right: 2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: palette.red, alignItems: 'center', justifyContent: 'center',
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: palette.card },
});
