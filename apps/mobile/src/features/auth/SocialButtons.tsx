import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { radius } from '@diaspay/ui-tokens';
import type { IdTokenSignIn } from '@diaspay/api-client';
import { useI18n } from '@/i18n';
import { SOCIAL_ENV, socialProviders } from '@/lib/socialAuth';
import { appleIdToken, googleIdToken } from '@/lib/socialSignIn';
import { AppleButton, AppleButtonStyle, AppleButtonType, GoogleSigninButton, apple, appleAvailable, crypto, google } from '@/lib/nativeProviders';
import { signInWithIdToken } from '@/state/auth';
import { startRoute } from '@/lib/flow';
import { Banner } from '@/ui';

/**
 * F1-05, lot B (T4) : « Continuer avec Google » et « Continuer avec Apple », boutons fournis par les bibliothèques
 * (règles de marque de Google et d’Apple). Affichés seulement si leurs identifiants sont configurés ; Apple sur iPhone
 * seulement, et si l’appareil le permet (critère C-04). Connexion native par jeton : aucune redirection.
 */
export function SocialButtons(): ReactNode {
  const { t, errorText } = useI18n();
  const shown = socialProviders(Platform.OS, SOCIAL_ENV);
  const [appleOk, setAppleOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!shown.apple) return;
    let alive = true;
    appleAvailable().then((ok) => { if (alive) setAppleOk(ok); }, () => undefined);
    return () => { alive = false; };
  }, [shown.apple]);

  async function run(get: () => Promise<IdTokenSignIn | null>) {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const input = await get();
      if (!input) return;   // annulé par l’utilisateur
      const session = await signInWithIdToken(input);
      router.replace(startRoute({ session, onboardingSeen: true }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (!shown.google && !(shown.apple && appleOk)) return null;
  return (
    <View style={st.wrap}>
      {shown.google ? (
        <GoogleSigninButton
          accessibilityLabel={t('continueGoogle')}
          size={GoogleSigninButton.Size.Wide} color={GoogleSigninButton.Color.Light} disabled={busy}
          style={st.button}
          onPress={() => run(() => googleIdToken(google, { webClientId: SOCIAL_ENV.googleWebClientId!, iosClientId: SOCIAL_ENV.googleIosClientId }))}
        />
      ) : null}
      {shown.apple && appleOk ? (
        <AppleButton
          buttonType={AppleButtonType.CONTINUE} buttonStyle={AppleButtonStyle.BLACK} cornerRadius={radius.md}
          style={st.button} onPress={() => run(() => appleIdToken(apple, crypto))}
        />
      ) : null}
      {error ? <Banner tone="error" text={error} /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { gap: 12 },
  button: { width: '100%', height: 52 },
});
