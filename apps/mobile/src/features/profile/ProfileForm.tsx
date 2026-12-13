import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/ui/text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import type { PrimaryRole } from '@diaspay/api-client';
import { controls, fontSize, palette, radius, semantic, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { saveProfile, signOut, useSession } from '@/state/auth';
import { setupSteps } from '@/lib/flow';
import { useEnrolmentQuery } from '@/state/queries';
import { COUNTRIES, countryKey } from '@/lib/format';
import type { CountryCode } from '@/lib/format';
import { Banner, Button, Card, Field, Icon, ProgressSteps, Radio, RadioCards, Screen, Small, Title, TopBar } from '@/ui';
import { showToast } from '@/ui/Toast';
import { sheetAnimation, useReducedMotion } from '@/ui/motion';

/**
 * Formulaire du profil : inscription (étape 1 sur 2, puis biométrie) ou modification depuis l’onglet Profil.
 */
export function ProfileForm({ mode }: { mode: 'setup' | 'edit' }) {
  const reducedMotion = useReducedMotion();   // finition : aucune feuille qui glisse si le mouvement est réduit
  const { t, errorText } = useI18n();
  const { session } = useSession();
  const [fullName, setFullName] = useState(session?.profile?.fullName ?? session?.suggestedName ?? '');
  const [country, setCountry] = useState<CountryCode | null>((session?.profile?.country as CountryCode | undefined) ?? null);
  const [role, setRole] = useState<PrimaryRole>(session?.profile?.primaryRole ?? 'PAYER');
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const valid = fullName.trim().length >= 2 && !!country;
  const steps = setupSteps(session);
  const stepLabel = t('stepOf', { n: steps.profile, total: steps.total });
  // Lot B (T8) : nom figé à partir de N1 (guard_profile, PROFILE_PROTECTED) : champ en lecture seule, avec l’explication.
  const enrolLevel = useEnrolmentQuery().data?.level ?? 'N0';
  const nameLocked = mode === 'edit' && enrolLevel !== 'N0';

  async function submit() {
    if (!valid || !country) return;
    setBusy(true); setError(null);
    try {
      await saveProfile({ fullName, country, primaryRole: role });
      if (mode === 'setup') router.replace('/biometrics');
      else { showToast(t('profileSaved')); if (router.canGoBack()) router.back(); else router.replace('/profile'); }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  // Charte v2 (F1-11) : usages en cartes radio. Le code garde les trois usages (le prestataire a l’onglet Scanner, lot E).
  const roles = (['PAYER', 'REQUESTER', 'PROVIDER'] as const).map((k) => ({ key: k, title: t(`roleCard_${k}`), sub: t(`roleSub_${k}`) }));

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen footer={<Button label={mode === 'setup' ? t('continue') : t('save')} onPress={submit} disabled={!valid || busy} />}
        header={mode === 'setup'
          // Inscription : le retour abandonne l’inscription et revient à la connexion.
          ? <TopBar title={t('yourProfile')} step={stepLabel} onBack={async () => { await signOut(); router.replace('/login'); }} />
          : <TopBar title={t('personalInfo')} />}>
        {mode === 'setup' ? (
          <>
            <ProgressSteps step={steps.profile} total={steps.total} accessibilityLabel={stepLabel} />
            <Title>{t('profileHeading')}</Title>
          </>
        ) : null}
        <Field label={t('fullName')} value={fullName} onChangeText={setFullName} placeholder={t('fullNamePlaceholder')}
          autoComplete="name" textContentType="name" autoCapitalize="words" returnKeyType="next" editable={!nameLocked} />
        {nameLocked ? <Small>{t('nameLockedNote')}</Small> : null}
        <View style={{ gap: 6 }}>
          <Text style={st.label}>{t('countryOfResidence')}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`${t('countryOfResidence')}, ${country ? t(countryKey(country)) : t('chooseCountry')}`}
            onPress={() => setPicker(true)} style={st.select}>
            <Text style={[st.selectText, !country ? { color: palette.muted } : null]}>{country ? t(countryKey(country)) : t('chooseCountry')}</Text>
            <Icon name="chevron" size={20} color={palette.muted} />
          </Pressable>
        </View>
        <Text style={st.question}>{t('mainRole')}</Text>
        <RadioCards accessibilityLabel={t('mainRole')} options={roles} value={role} onChange={setRole} />
        <Small>{t('usagePreference')}</Small>
        {error ? <Banner tone="error" text={error} /> : null}
      </Screen>

      <Modal visible={picker} animationType={sheetAnimation(reducedMotion)} transparent onRequestClose={() => setPicker(false)}>
        <View style={st.backdrop}>
          <SafeAreaView edges={['bottom']} style={st.sheet}>
            <Text style={st.sheetTitle} accessibilityRole="header">{t('countryOfResidence')}</Text>
            <ScrollView contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.md }} accessibilityRole="radiogroup" accessibilityLabel={t('countryOfResidence')}>
              {COUNTRIES.map((c) => (
                <Card key={c} variant="choice" selected={country === c} accessibilityLabel={t(countryKey(c))}
                  onPress={() => { setCountry(c); setPicker(false); }}>
                  <Radio on={country === c} />
                  <Text style={st.selectText}>{t(countryKey(c))}</Text>
                </Card>
              ))}
            </ScrollView>
            <Button tone="secondary" label={t('cancel')} onPress={() => setPicker(false)} />
          </SafeAreaView>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  label: { fontSize: 14, fontWeight: '600', color: palette.ink },
  question: { fontSize: 14, fontWeight: '600', color: palette.ink, marginTop: spacing.xs },
  select: {
    minHeight: controls.field, borderWidth: 1, borderColor: palette.fieldLine, borderRadius: radius.lg, paddingHorizontal: spacing.lg,
    backgroundColor: semantic.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  selectText: { fontSize: 16, color: palette.ink },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: semantic.overlay },
  sheet: { backgroundColor: semantic.background, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl, gap: spacing.md, maxHeight: '80%' },
  sheetTitle: { fontSize: fontSize.title, fontWeight: '700', color: palette.ink },
});
