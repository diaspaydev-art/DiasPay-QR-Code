import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { fontSize, palette, radius, spacing, touchTarget } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { Text } from '@/ui/text';
import { Icon, LangSwitch, Logo, Screen } from '@/ui';
import { SocialButtons } from '@/features/auth/SocialButtons';

/**
 * F1-05 — Choix du mode de connexion (lot B) : Google et Apple (seulement si configurés, Apple sur iPhone), e-mail,
 * numéro. Quel que soit le mode, un numéro vérifié est ensuite exigé (étape du téléphone, si require_phone).
 */
export default function Login() {
  const { t } = useI18n();
  return (
    <Screen style={st.content} footer={(
      <>
        <LangSwitch />
        <Text style={st.terms}>{t('terms')}</Text>
      </>
    )}>
      <View style={st.brand}>
        <Logo size={56} />
        <Text style={st.brandName}>{t('appName')}</Text>
      </View>
      <Text style={st.title} accessibilityRole="header">{t('modeTitle')}</Text>
      <View style={st.buttons}>
        <SocialButtons />
        <ModeButton icon="mail" label={t('continueEmail')} onPress={() => router.push('/email')} />
        <ModeButton icon="phone" label={t('continuePhone')} onPress={() => router.push('/phone')} />
      </View>
      <Text style={st.notice}>{t('noLinkNotice')}</Text>
    </Screen>
  );
}

function ModeButton({ icon, label, onPress }: { icon: 'mail' | 'phone'; label: string; onPress: () => void }): ReactNode {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [st.mode, pressed ? { opacity: 0.8 } : null]}>
      <Icon name={icon} color={palette.green} />
      <Text style={st.modeText}>{label}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  content: { paddingTop: spacing.xxl * 2, gap: spacing.lg },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  brandName: { fontSize: 34, fontWeight: '700', color: palette.green, letterSpacing: -0.5 },
  title: { fontSize: 28, fontWeight: '700', color: palette.ink, lineHeight: 34 },
  buttons: { gap: spacing.md },
  mode: {
    minHeight: Math.max(touchTarget, 52), borderRadius: radius.md, borderWidth: 1.5, borderColor: palette.green,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.md,
  },
  modeText: { fontSize: fontSize.body + 1, fontWeight: '700', color: palette.green },
  notice: { fontSize: fontSize.small + 1, lineHeight: 20, color: palette.ink },
  terms: { fontSize: fontSize.caption, lineHeight: 17, color: palette.muted, textAlign: 'center' },
});
