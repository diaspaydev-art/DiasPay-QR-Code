import { useLocalSearchParams } from 'expo-router';
import { requestPhoneLink, useSession, verifyPhoneLink } from '@/state/auth';
import { setupSteps } from '@/lib/flow';
import { SmsCodeScreen } from '@/features/auth/SmsCodeScreen';

/** F1-10 — Code reçu par SMS pour le numéro ajouté (lot B, T5). Erreur : message, nouvel essai (sans compteur, D5). */
export default function PhoneCode() {
  const params = useLocalSearchParams<{ phone: string; resendAt?: string }>();
  const steps = setupSteps(useSession().session);
  return (
    <SmsCodeScreen phone={params.phone ?? ''} initialResendAt={params.resendAt} verify={verifyPhoneLink} resendCode={requestPhoneLink}
      back="/add-phone" step={{ n: steps.phone || 1, total: steps.total }} />
  );
}
