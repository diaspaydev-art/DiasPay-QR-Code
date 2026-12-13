import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { palette, radius, spacing } from '@diaspay/ui-tokens';
import type { IdTokenSignIn } from '@diaspay/api-client';
import { useI18n } from '@/i18n';
import { SOCIAL_ENV, socialProviders } from '@/lib/socialAuth';
import { appleIdToken, googleIdToken } from '@/lib/socialSignIn';
import { AppleButton, AppleButtonStyle, AppleButtonType, GoogleSigninButton, apple, appleAvailable, crypto, google } from '@/lib/nativeProviders';
import { afterSignIn, signInWithIdToken } from '@/state/auth';
import { Banner } from '@/ui';

/**
 * F1-05, lot B (T4) : « Continuer avec Google » et « Continuer avec Apple », boutons fournis par les bibliothèques
 * (règles de marque de Google et d’Apple). Affichés seulement si leurs identifiants sont configurés ; Apple sur iPhone
 * seulement, et si l’appareil le permet (critère C-04). Connexion native par jeton : aucune redirection.
 * Charte v2 : rangée de tuiles « Ou se connecter avec » (Google : bouton officiel icône seule ; `extra` : tuile du numéro).
 * Apple n’offre pas de bouton officiel réduit au logo dans sa bibliothèque : il reste pleine largeur, sous la rangée.
 */
export function SocialButtons({ extra }: { extra?: ReactNode }): ReactNode {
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
      router.replace(afterSignIn(session));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={st.wrap}>
      <View style={st.tiles}>
        {shown.google ? (
          <View style={st.tile}>
            <GoogleSigninButton
              accessibilityLabel={t('continueGoogle')}
              size={GoogleSigninButton.Size.Icon} color={GoogleSigninButton.Color.Light} disabled={busy}
              onPress={() => run(() => googleIdToken(google, { webClientId: SOCIAL_ENV.googleWebClientId!, iosClientId: SOCIAL_ENV.googleIosClientId }))}
            />
          </View>
        ) : null}
        {extra}
      </View>
      {shown.apple && appleOk ? (
        <AppleButton
          buttonType={AppleButtonType.CONTINUE} buttonStyle={AppleButtonStyle.BLACK} cornerRadius={radius.lg}
          style={st.apple} onPress={() => run(() => appleIdToken(apple, crypto))}
        />
      ) : null}
      {error ? <Banner tone="error" text={error} /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { gap: spacing.md },
  tiles: { flexDirection: 'row', justifyContent: 'center', gap: spacing.md },
  tile: {
    width: 56, height: 56, borderRadius: radius.lg, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card,
    alignItems: 'center', justifyContent: 'center',
  },
  apple: { width: '100%', height: 54 },
});
