import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { PASSWORD_MIN_LENGTH } from '@diaspay/api-client';
import { controls, fontSize, palette, radius, spacing } from '@diaspay/ui-tokens';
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
  const [focused, setFocused] = useState(false);
  const ok = value.length >= PASSWORD_MIN_LENGTH;
  return (
    <View style={{ gap: 6 }}>
      <Text style={st.label}>{label}</Text>
      <View>
        <TextInput
          accessibilityLabel={label} value={value} onChangeText={onChangeText} secureTextEntry={!shown}
          autoCapitalize="none" autoCorrect={false} textContentType={newPassword ? 'newPassword' : 'password'}
          autoComplete={newPassword ? 'new-password' : 'current-password'} returnKeyType="done" onSubmitEditing={onSubmitEditing}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          style={[st.field, focused ? st.fieldOn : null]}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={shown ? t('hidePassword') : t('showPassword')}
          onPress={() => setShown((v) => !v)} style={st.eye} hitSlop={8}>
          <Icon name="eye" size={22} color={shown ? palette.navy : palette.muted} />
        </Pressable>
      </View>
      {meter ? (
        <>
          {!ok ? <View style={st.track}><View style={[st.bar, { width: `${Math.min(1, value.length / PASSWORD_MIN_LENGTH) * 100}%` }]} /></View> : null}
          <View style={st.hintRow} accessibilityLiveRegion="polite">
            {ok ? <Icon name="check" size={16} color={palette.green} strokeWidth={2.4} /> : null}
            <Text style={[st.hint, ok ? st.hintOk : null]}>{ok ? t('passwordLong') : t('passwordShort', { min: PASSWORD_MIN_LENGTH, n: value.length })}</Text>
          </View>
        </>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  // Charte v2 (ui.py, field) : libellé 14 px, champ de 54 px arrondi à 16, bouton d’affichage dans le champ.
  label: { fontSize: 14, fontWeight: '600', color: palette.ink },
  field: {
    minHeight: controls.field, borderWidth: 1, borderColor: palette.fieldLine, borderRadius: radius.lg, paddingHorizontal: spacing.lg,
    paddingRight: 52, fontSize: 16, color: palette.ink, backgroundColor: palette.card,
  },
  fieldOn: { borderColor: palette.navy, borderWidth: 2 },
  eye: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 48, alignItems: 'center', justifyContent: 'center' },
  track: { height: 4, borderRadius: 2, backgroundColor: palette.line, overflow: 'hidden', marginTop: spacing.xs },
  bar: { height: 4, borderRadius: 2, backgroundColor: palette.navy },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hint: { fontSize: fontSize.small, color: palette.muted },
  hintOk: { color: palette.green, fontWeight: '600' },
});
