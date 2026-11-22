import { Tabs } from 'expo-router';
import { palette } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { useSession } from '@/state/auth';
import { Icon } from '@/ui';
import type { ICONS } from '@/ui';

const tab = (name: keyof typeof ICONS) => ({ color }: { color: unknown }) => <Icon name={name} size={22} color={String(color)} />;

export default function TabsLayout() {
  const { t } = useI18n();
  // Lot E (décision 5) : l’onglet Scanner (confirmation eQR) n’existe que pour un profil « Prestataire » ; le client lit un
  // QR de présentation depuis l’accueil (F9-02b).
  const provider = useSession().session?.profile?.primaryRole === 'PROVIDER';
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: palette.green, tabBarInactiveTintColor: palette.muted,
      tabBarStyle: { height: 64, backgroundColor: palette.card, borderTopColor: palette.line },
      tabBarLabelStyle: { fontSize: 11, fontFamily: 'Inter', fontWeight: '500', letterSpacing: -0.1 },
    }}>
      <Tabs.Screen name="home" options={{ title: t('tabHome'), tabBarIcon: tab('home') }} />
      <Tabs.Screen name="transactions" options={{ title: t('tabTx'), tabBarIcon: tab('list') }} />
      <Tabs.Screen name="scan" options={{ title: t('tabScan'), tabBarIcon: tab('scan'), href: provider ? undefined : null }} />
      <Tabs.Screen name="alerts" options={{ title: t('tabAlerts'), tabBarIcon: tab('bell') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabProfile'), tabBarIcon: tab('user') }} />
    </Tabs>
  );
}
