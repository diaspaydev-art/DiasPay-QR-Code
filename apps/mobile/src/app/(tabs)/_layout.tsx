import type { ComponentProps } from 'react';
import { Tabs } from 'expo-router';
import { useI18n } from '@/i18n';
import { useSession } from '@/state/auth';
import { TabBar } from '@/ui';
import type { IconName } from '@/ui';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const ICON: Record<string, IconName> = { home: 'home', transactions: 'clock', scan: 'scan', alerts: 'bell', profile: 'user' };

export default function TabsLayout() {
  const { t } = useI18n();
  // Lot E (décision 5) : l’onglet Scanner (confirmation eQR) n’existe que pour un profil « Prestataire » ; le client lit un
  // QR de présentation depuis l’accueil (F9-02b). Charte v2 : les autres profils ont les 4 onglets de la maquette F3.
  const provider = useSession().session?.profile?.primaryRole === 'PROVIDER';
  const visible = (name: string) => name !== 'scan' || provider;

  // Expo Router 58 : la barre reçoit l’émetteur d’évènements et navigateToTab (même logique que sa barre par défaut).
  function renderBar({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
    const items = state.routes.filter((r) => visible(r.name)).map((route) => {
      const active = state.routes[state.index]?.key === route.key;
      const options = descriptors[route.key]?.options;
      return {
        key: route.key,
        label: typeof options?.title === 'string' ? options.title : route.name,
        icon: ICON[route.name] ?? 'home',
        active,
        onPress: () => {
          const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!active && !e.defaultPrevented) navigateToTab(route.key);
        },
        onLongPress: () => { emitter.emit({ type: 'tabLongPress', target: route.key }); },
      };
    });
    return <TabBar items={items} accessibilityLabel={t('mainNav')} />;
  }

  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={renderBar}>
      <Tabs.Screen name="home" options={{ title: t('tabHome') }} />
      <Tabs.Screen name="transactions" options={{ title: t('tabTx') }} />
      <Tabs.Screen name="scan" options={{ title: t('tabScan'), href: provider ? undefined : null }} />
      <Tabs.Screen name="alerts" options={{ title: t('tabAlerts') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabProfile') }} />
    </Tabs>
  );
}
