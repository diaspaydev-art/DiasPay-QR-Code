import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { fontSize, palette, semantic, spacing } from '@diaspay/ui-tokens';
import type { Persona } from '@diaspay/api-client';
import { setLocale, useI18n } from '@/i18n';
import type { Locale } from '@/i18n';
import { useDemo, useEnrolmentQuery } from '@/state/queries';
import { api, setPersona, usePersona } from '@/state/api';
import { signOut, useSession } from '@/state/auth';
import { countryKey, formatPhoneDisplay, initials } from '@/lib/format';
import { HELP_URL, TERMS_URL } from '@/lib/env';
import { SectionTitle, SettingsRow } from '@/features/profile/rows';
import { Avatar, Button, Card, Chip, Group, H2, Hero, Icon, Radio, Screen, Segmented, TopBar } from '@/ui';
import { Dialog } from '@/ui/Dialog';
import { showToast } from '@/ui/Toast';
import { HEADING_FAMILY, Text } from '@/ui/text';

/**
 * F3-05 — Profil (charte v2) : carte mise en avant (nom, pays et numéro, identité vérifiée), puis le niveau, l’usage, la
 * sécurité et la langue (maquette), le compte et l’aide (règles du code : nom figé à partir de N1, numéro verrouillé),
 * la déconnexion ; outils de démonstration en bas (EXPO_PUBLIC_DEMO=1).
 */
export default function Profile() {
  const { t, locale } = useI18n();
  const demo = useDemo();
  const persona = usePersona();
  const { session } = useSession();
  const [langOpen, setLangOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const profile = session?.profile;
  // Lot B (T8, F3-05) : niveau de vérification ; nom figé à partir de N1, numéro toujours verrouillé (vérifié par SMS).
  const level = useEnrolmentQuery().data?.level ?? 'N0';
  const verified = level !== 'N0';
  const [note, setNote] = useState<string | null>(null);
  const version = Constants.expoConfig?.version ?? '';
  const openUrl = (url: string) => {
    if (!url) { showToast(t('soon')); return; }
    void Linking.openURL(url).catch(() => showToast(t('soon')));
  };
  const place = [profile ? t(countryKey(profile.country)) : '', session?.phone ? formatPhoneDisplay(session.phone) : ''].filter(Boolean).join(' · ');
  const lock = (label: string) => <Icon name="lock" size={18} color={palette.muted} accessibilityLabel={t('lockedA11y', { label })} />;

  return (
    <Screen>
      <TopBar title={t('tabProfile')} hideBack />
      <Hero>
        <View style={st.identity}>
          <Avatar initials={initials(profile?.fullName ?? '')} size={56} bg={palette.card} fg={palette.navy} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.name} accessibilityRole="header">{profile?.fullName ?? ''}</Text>
            {place ? <Text style={st.place}>{place}</Text> : null}
          </View>
        </View>
        {verified ? <Chip kind="active" icon="shieldok" label={t('identityVerifiedChip', { level })} /> : null}
      </Hero>

      <Group>
        <SettingsRow icon="shieldok" label={t('verificationLevel')} sub={verified ? t('levelPayRequest') : t('levelPayOnly')}
          accessory={<Chip kind="navy" label={level} />} onPress={() => router.push('/levels')} />
        <SettingsRow icon="user" label={t('usageMain')} sub={profile ? t(`usage_${profile.primaryRole}`) : undefined} onPress={() => router.push('/profile/edit')} />
        <SettingsRow icon="lock" label={t('sectionSecurity')} sub={t('securitySub')} onPress={() => router.push('/profile/security')} />
        <SettingsRow icon="globe" label={t('language')} sub={locale === 'fr' ? t('langFr') : t('langEn')} onPress={() => setLangOpen(true)} last />
      </Group>

      <SectionTitle>{t('sectionAccount')}</SectionTitle>
      <Group>
        <SettingsRow label={t('profileName')} value={profile?.fullName ?? ''} accessory={verified ? lock(t('profileName')) : undefined}
          onPress={verified ? () => setNote(t('nameLockedNote')) : () => router.push('/profile/edit')} />
        <SettingsRow label={t('phone')} value={session?.phone ? formatPhoneDisplay(session.phone) : ''} accessory={lock(t('phone'))}
          onPress={() => setNote(t('phoneLockedNote'))} />
        <SettingsRow label={t('personalInfo')} onPress={() => router.push('/profile/edit')} />
        <SettingsRow label={t('notifications')} value={session?.pushEnabled === false ? t('notificationsOff') : t('notificationsOn')}
          onPress={() => router.push('/profile/security')} last />
      </Group>
      {note ? <Text style={st.lockNote} accessibilityLiveRegion="polite">{note}</Text> : null}

      <SectionTitle>{t('sectionHelp')}</SectionTitle>
      <Group>
        <SettingsRow label={t('helpCenter')} value={HELP_URL ? undefined : t('soon')} onPress={() => openUrl(HELP_URL)} />
        <SettingsRow label={t('termsPrivacy')} value={TERMS_URL ? undefined : t('soon')} onPress={() => openUrl(TERMS_URL)} />
        <SettingsRow label={t('about')} value={t('versionN', { v: version })} last />
      </Group>

      <Group>
        <SettingsRow icon="logout" iconColor={palette.redText} iconBg={palette.errorTint} tone="danger" label={t('signOut')} last
          onPress={async () => { await signOut(); router.replace('/login'); }} />
      </Group>

      {demo ? (
        <View style={st.demo}>
          <H2>{t('demoProfile')}</H2>
          <Segmented<Persona> options={[['PAYER', t('payer')], ['PROVIDER', t('provider')]]} value={persona} onChange={setPersona} accessibilityLabel={t('demoProfile')} />
          <Button tone="secondary" label={t('resetDemo')} onPress={() => setResetOpen(true)} />
          <Text style={st.note}>{t('demoNote')}</Text>
        </View>
      ) : null}
      <Dialog visible={langOpen} title={t('chooseLanguage')} confirmLabel={t('ok')} cancelLabel={t('cancel')}
        onConfirm={() => setLangOpen(false)} onCancel={() => setLangOpen(false)}>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('chooseLanguage')} style={{ gap: spacing.sm }}>
          {(['fr', 'en'] as Locale[]).map((l) => (
            <Card key={l} variant="choice" selected={locale === l} onPress={() => setLocale(l)} accessibilityLabel={l === 'fr' ? t('langFr') : t('langEn')}>
              <Radio on={locale === l} />
              <Text style={st.choice}>{l === 'fr' ? t('langFr') : t('langEn')}</Text>
            </Card>
          ))}
        </View>
      </Dialog>
      <Dialog visible={resetOpen} danger title={t('resetDemo')} message={t('resetDemoConfirm')} confirmLabel={t('reset')} cancelLabel={t('cancel')}
        onCancel={() => setResetOpen(false)}
        onConfirm={() => { setResetOpen(false); void api.resetDemoData().then(() => showToast(t('demoResetDone'))); }} />
    </Screen>
  );
}

const st = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  name: { fontFamily: HEADING_FAMILY, fontSize: 20, fontWeight: '700', color: palette.card },
  place: { fontSize: 14, color: semantic.onPrimaryMuted, marginTop: 2 },
  lockNote: { fontSize: fontSize.small, lineHeight: 19, color: palette.muted },
  demo: { gap: spacing.md, marginTop: spacing.xl, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: palette.line },
  note: { fontSize: fontSize.caption, color: palette.muted },
  choice: { fontSize: fontSize.body, color: palette.ink },
});
