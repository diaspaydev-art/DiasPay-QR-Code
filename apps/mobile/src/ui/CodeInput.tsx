import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { TextInputInstance, TextInputKeyPressEvent } from 'react-native';
import { OTP_LENGTH } from '@diaspay/api-client';
import { controls, palette, radius, semantic, spacing } from '@diaspay/ui-tokens';
import { fillDigits } from '@/lib/format';
import { TextInput } from './text';

export const EMPTY_CODE: string[] = Array.from({ length: OTP_LENGTH }, () => '');

/**
 * Saisie d’un code à 6 chiffres, une case par chiffre (SMS ou e-mail). Collage d’un code complet accepté (fillDigits) ;
 * retour arrière vers la case précédente. `source` règle le remplissage automatique (code SMS ou e-mail).
 */
export function CodeInput({ digits, onChange, onSubmit, error, label, digitLabel, source = 'sms', autoFocus = true }: {
  digits: string[]; onChange: (d: string[]) => void; onSubmit?: () => void; error?: boolean;
  label: string; digitLabel: (n: number, total: number) => string; source?: 'sms' | 'email'; autoFocus?: boolean;
}) {
  const inputs = useRef<Array<TextInputInstance | null>>([]);
  const [focused, setFocused] = useState<number | null>(null);
  const focus = (i: number) => inputs.current[Math.max(0, Math.min(OTP_LENGTH - 1, i))]?.focus();

  function change(i: number, text: string) {
    const { digits: next, focus: f } = fillDigits(digits, i, text);
    onChange(next);
    if (f !== i) focus(f);
  }

  function keyPress(i: number, e: TextInputKeyPressEvent) {
    if (e.nativeEvent.key !== 'Backspace' || digits[i] || i === 0) return;
    const next = [...digits];
    next[i - 1] = '';
    onChange(next);
    focus(i - 1);
  }

  return (
    <View style={st.boxes} accessibilityLabel={label}>
      {digits.map((d, i) => (
        <TextInput
          key={i}
          ref={(r) => { inputs.current[i] = r; }}
          value={d}
          onChangeText={(v) => change(i, v)}
          onKeyPress={(e) => keyPress(i, e)}
          onSubmitEditing={onSubmit}
          keyboardType="number-pad"
          inputMode="numeric"
          textContentType={i === 0 ? 'oneTimeCode' : 'none'}
          autoComplete={i === 0 ? (source === 'sms' ? 'sms-otp' : 'one-time-code') : 'off'}
          autoFocus={autoFocus && i === 0}
          selectTextOnFocus
          accessibilityLabel={digitLabel(i + 1, OTP_LENGTH)}
          onFocus={() => setFocused(i)}
          onBlur={() => setFocused((f) => (f === i ? null : f))}
          style={[st.box, d ? st.boxFilled : null, focused === i ? st.boxFocus : null, error ? st.boxError : null]}
        />
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  boxes: { flexDirection: 'row', gap: spacing.sm, marginVertical: spacing.xs },
  // Charte v2 (ui.py, otp) : cases de 60 px, rayon 16, chiffre 24 px bleu nuit ; remplie : contour 1,5 px, active : 2 px.
  box: {
    flex: 1, minWidth: 0, height: controls.codeCell, borderWidth: 1, borderColor: palette.fieldLine, borderRadius: radius.lg,
    backgroundColor: semantic.surface, textAlign: 'center', fontSize: 24, fontWeight: '700', color: palette.navy,
  },
  boxFilled: { borderColor: palette.navy, borderWidth: 1.5 },
  boxFocus: { borderColor: palette.navy, borderWidth: 2 },
  boxError: { borderColor: semantic.error, borderWidth: 1.5 },
});
