import { useLocalSearchParams } from 'expo-router';
import { requestOtp, verifyOtp } from '@/state/auth';
import { SmsCodeScreen } from '@/features/auth/SmsCodeScreen';

/** Code de connexion par numéro (lot B ; charte v2, même écran que F1-10, sans étape d’inscription). */
export default function Otp() {
  const params = useLocalSearchParams<{ phone: string; resendAt?: string }>();
  return (
    <SmsCodeScreen phone={params.phone ?? ''} initialResendAt={params.resendAt} verify={verifyOtp} resendCode={requestOtp}
      back="/phone" textKey="otpText" />
  );
}
