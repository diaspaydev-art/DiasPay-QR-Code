import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { fontSize, palette, spacing } from '@diaspay/ui-tokens';
import { setLocale, useI18n } from '@/i18n';
import type { Locale } from '@/i18n';
import { bootstrap, useSession } from '@/state/auth';
import { startRoute } from '@/lib/flow';
import { Logo, Segmented, Tricolor } from '@/ui';
import { HEADING_FAMILY, Text } from '@/ui/text';

const MIN_DISPLAY_MS = 1200;

/**
 * F1-01 — Lancement : affiché au moins 1,2 s le temps de charger l’état, puis oriente vers la bonne étape (règle du code :
 * la suite est automatique, sans bouton « Commencer »). Charte v2 : fond blanc, logo, slogan, liseré, choix de langue.
 */
export default function Launch() {
  const { t, locale } = useI18n();
  const state = useSession();
  const [minDone, setMinDone] = useState(false);

  useEffect(() => {
    void bootstrap();
    const id = setTimeout(() => setMinDone(true), MIN_DISPLAY_MS);
    return () => clearTimeout(id);
  }, []);

  if (state.ready && minDone) return <Redirect href={startRoute(state)} />;

  return (
    <SafeAreaView style={st.screen}>
      <StatusBar style="dark" />
      <View style={st.center}>
        <Logo variant="full" size={90} accessibilityLabel={`${t('appName')}${t('appNameQr')}`} />
        <Text style={st.tagline} accessibilityRole="header">{t('tagline')}</Text>
        <Tricolor width={120} />
      </View>
      <View style={st.bottom}>
        <View style={st.lang}>
          <Segmented<Locale> accessibilityLabel={t('language')} value={locale} onChange={setLocale}
            options={[['fr', t('langFr')], ['en', t('langEn')]]} />
        </View>
        <Text style={st.solution}>{t('solutionBy')} <Text style={st.brand}>{t('solutionBrand')}</Text></Text>
      </View>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.card },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22, paddingHorizontal: 32 },
  tagline: {
    fontFamily: HEADING_FAMILY, fontStyle: 'italic', fontWeight: '700', fontSize: 17, lineHeight: 24, color: palette.navy, textAlign: 'center',
  },
  bottom: { alignItems: 'center', gap: 14, paddingHorizontal: spacing.xxl, paddingBottom: 34 },
  lang: { width: 240 },
  solution: { fontSize: fontSize.small, color: palette.muted },
  brand: { fontWeight: '700', color: palette.navy },
});
