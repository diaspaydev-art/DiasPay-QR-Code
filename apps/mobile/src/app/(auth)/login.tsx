import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { HEADING_FAMILY, Text, tabularNums } from '@/ui/text';
import { Button, Chip, Icon, LangSwitch, Logo, Screen, Small, Tricolor } from '@/ui';
import type { IconName } from '@/ui';
import { SocialButtons } from '@/features/auth/SocialButtons';

/**
 * F1-05 — Connexion (charte v2, planche I2) : carte de démonstration (exemple fictif, décoratif), accroche, quatre atouts,
 * « Se connecter » et « Créer un compte » (écran e-mail, onglet correspondant), puis « Ou se connecter avec » : Google et
 * Apple (seulement si configurés, Apple sur iPhone) et le numéro. Quel que soit le mode, un numéro vérifié est ensuite
 * exigé (étape du téléphone, si require_phone).
 */
export default function Login() {
  const { t, money } = useI18n();
  const values: Array<[IconName, string]> = [['docok', t('loginValue1')], ['arrow', t('loginValue2')], ['qr', t('loginValue3')], ['people', t('loginValue4')]];
  return (
    <Screen background={palette.card} style={st.content}>
      <View style={st.logo}><Logo variant="full" size={40} accessibilityLabel={`${t('appName')}${t('appNameQr')}`} /></View>

      <View style={st.demoWrap} aria-hidden importantForAccessibility="no-hide-descendants">
        <View style={st.demo}>
          <View style={st.demoHead}>
            <Text style={st.demoLabel}>{t('loginDemoLabel')}</Text>
            <Chip label={t('loginDemoDocs')} kind="active" icon="check" />
          </View>
          <View>
            <Text style={st.demoTitle}>{t('loginDemoTitle')}</Text>
            <Text style={st.demoSub}>{t('loginDemoSub')}</Text>
          </View>
          <Text style={[st.demoAmount, tabularNums]}>{money({ amountMinor: 185_000, currency: 'XAF' })}</Text>
          <View style={st.demoActions}>
            <View style={[st.demoBtn, st.demoBtnOn]}><Text style={[st.demoBtnText, { color: palette.card }]}>{t('ob2Accept')}</Text></View>
            <View style={st.demoBtn}><Text style={st.demoBtnText}>{t('loginDemoAsk')}</Text></View>
          </View>
        </View>
        <View style={st.demoStripe}><Tricolor /></View>
      </View>

      <View style={st.headline}>
        <Text style={st.h1} accessibilityRole="header">{t('loginHeadline')}</Text>
        <Text style={st.modules}>{t('loginModules')}</Text>
      </View>
      <View style={st.values}>
        {values.map(([icon, label]) => (
          <View key={icon} style={st.value}>
            <Icon name={icon} size={26} color={palette.blue} />
            <Text style={st.valueText}>{label}</Text>
          </View>
        ))}
      </View>

      <View style={st.buttons}>
        <Button icon="user" label={t('signInBtn')} onPress={() => router.push({ pathname: '/email', params: { mode: 'signin' } })} />
        <Button icon="useradd" tone="secondary" label={t('signUpTab')} onPress={() => router.push({ pathname: '/email', params: { mode: 'signup' } })} />
      </View>

      <View style={st.or}>
        <View style={st.rule} />
        <Text style={st.orText}>{t('orSignInWith')}</Text>
        <View style={st.rule} />
      </View>
      <SocialButtons extra={(
        <Pressable accessibilityRole="button" accessibilityLabel={t('continuePhone')} onPress={() => router.push('/phone')}
          style={({ pressed }) => [st.tile, pressed ? { opacity: 0.8 } : null]}>
          <Icon name="mobile" size={26} color={palette.navy} />
        </Pressable>
      )} />

      <View style={st.end}>
        <Text style={st.notice}>{t('noLinkNotice')}</Text>
        <Text style={st.solution}>{t('solutionBy')} <Text style={st.brand}>{t('solutionBrand')}</Text></Text>
        <LangSwitch />
        <Small center>{t('terms')}</Small>
      </View>
    </Screen>
  );
}

const st = StyleSheet.create({
  content: { gap: 18 },
  logo: { alignItems: 'center', paddingTop: spacing.sm },
  demoWrap: { borderRadius: 28, backgroundColor: palette.reviewTint, paddingHorizontal: spacing.xxl, paddingTop: 11, paddingBottom: 13, overflow: 'hidden' },
  demo: {
    backgroundColor: palette.card, borderRadius: radius.card, padding: spacing.lg, gap: 10,
    shadowColor: palette.navy, shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4,
  },
  demoHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  demoLabel: { fontSize: fontSize.small, fontWeight: '600', color: palette.muted },
  demoTitle: { fontSize: 15, fontWeight: '700', color: palette.ink },
  demoSub: { fontSize: fontSize.small, color: palette.muted },
  demoAmount: { fontSize: 24, fontWeight: '700', color: palette.navy },
  demoActions: { flexDirection: 'row', gap: spacing.sm },
  demoBtn: { flex: 1, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: palette.navy, alignItems: 'center', justifyContent: 'center' },
  demoBtnOn: { backgroundColor: palette.navy },
  demoBtnText: { fontSize: fontSize.small, fontWeight: '600', color: palette.navy },
  demoStripe: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  headline: { alignItems: 'center', gap: 6 },
  h1: { fontFamily: HEADING_FAMILY, fontSize: 26, lineHeight: 32, fontWeight: '700', color: palette.navy, textAlign: 'center' },
  modules: { fontSize: 16, color: palette.muted, textAlign: 'center' },
  values: { flexDirection: 'row', justifyContent: 'space-between' },
  value: { flex: 1, alignItems: 'center', gap: 6 },
  valueText: { fontSize: fontSize.small, fontWeight: '600', color: palette.ink, textAlign: 'center' },
  buttons: { gap: spacing.md },
  or: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rule: { flex: 1, height: 1, backgroundColor: palette.line },
  orText: { fontSize: 14, color: palette.muted },
  tile: { width: 56, height: 56, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card, alignItems: 'center', justifyContent: 'center' },
  end: { gap: spacing.sm, paddingTop: spacing.sm },
  notice: { fontSize: fontSize.small, lineHeight: 18, color: palette.muted, textAlign: 'center' },
  solution: { fontSize: fontSize.small, color: palette.muted, textAlign: 'center' },
  brand: { fontWeight: '700', color: palette.navy },
});
