import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { PASSWORD_MIN_LENGTH } from '@diaspay/api-client';
import { fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
import { useI18n } from '@/i18n';
import { Text, TextInput } from '@/ui/text';
import { Icon } from '@/ui';

/**
 * Mot de passe avec bouton Afficher / Masquer. `meter` : jauge de longueur (création de compte, F1-06) ; seule la
 * longueur minimale est exigée (10 caractères, app_config.password_min_length), aucune règle de composition inventée.
 */
export function PasswordField({ label, value, onChangeText, meter = false, onSubmitEditing, newPassword = false }: {
  label: string; value: string; onChangeText: (v: string) => void; meter?: boolean; onSubmitEditing?: () => void; newPassword?: boolean;
}) {
  const { t } = useI18n();
  const [shown, setShown] = useState(false);
  const ok = value.length >= PASSWORD_MIN_LENGTH;
  return (
    <View style={{ gap: 6 }}>
      <Text style={st.label}>{label}</Text>
      <View>
        <TextInput
          accessibilityLabel={label} value={value} onChangeText={onChangeText} secureTextEntry={!shown}
          autoCapitalize="none" autoCorrect={false} textContentType={newPassword ? 'newPassword' : 'password'}
          autoComplete={newPassword ? 'new-password' : 'current-password'} returnKeyType="done" onSubmitEditing={onSubmitEditing}
          style={[st.field, value ? st.fieldOn : null]}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={shown ? t('hidePassword') : t('showPassword')}
          onPress={() => setShown((v) => !v)} style={st.eye} hitSlop={8}>
          <Icon name="eye" size={22} color={shown ? palette.navy : palette.muted} />
        </Pressable>
      </View>
      {meter ? (
        <>
          <View style={st.track}><View style={[st.bar, { width: `${Math.min(1, value.length / PASSWORD_MIN_LENGTH) * 100}%`, backgroundColor: ok ? palette.navy : palette.yellow }]} /></View>
          <Text style={st.hint} accessibilityLiveRegion="polite">
            {ok ? t('passwordLong') : t('passwordShort', { min: PASSWORD_MIN_LENGTH, n: value.length })}
          </Text>
        </>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  label: { fontSize: fontSize.small + 1, color: palette.muted },
  field: {
    minHeight: 52, borderWidth: 1, borderColor: palette.line, borderRadius: radius.md, paddingHorizontal: spacing.md,
    paddingRight: 52, fontSize: fontSize.body + 1, color: palette.ink, backgroundColor: palette.card,
  },
  fieldOn: { borderColor: palette.navy },
  eye: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 48, alignItems: 'center', justifyContent: 'center' },
  track: { height: 4, borderRadius: 2, backgroundColor: palette.line, overflow: 'hidden', marginTop: spacing.xs },
  bar: { height: 4, borderRadius: 2 },
  hint: { fontSize: fontSize.small, color: palette.muted },
});
