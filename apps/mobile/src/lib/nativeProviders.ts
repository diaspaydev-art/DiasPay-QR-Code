import { GoogleSignin, GoogleSigninButton } from '@react-native-google-signin/google-signin';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import type { AppleModule, CryptoDeps, GoogleModule } from './socialSignIn';

/** Lot B (T4) : modules natifs réels (iOS, Android). Sur le web : nativeProviders.web.ts, sans aucun module natif. */
export const google: GoogleModule = GoogleSignin as unknown as GoogleModule;
export const apple: AppleModule = {
  signInAsync: (o) => AppleAuthentication.signInAsync(o),
  scopes: { FULL_NAME: AppleAuthentication.AppleAuthenticationScope.FULL_NAME, EMAIL: AppleAuthentication.AppleAuthenticationScope.EMAIL },
};
export const appleAvailable = (): Promise<boolean> => AppleAuthentication.isAvailableAsync();
export const crypto: CryptoDeps = {
  randomHex: (n) => Array.from(Crypto.getRandomBytes(n), (b) => b.toString(16).padStart(2, '0')).join(''),
  sha256: (text) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text),
};
export { GoogleSigninButton };
export const AppleButton = AppleAuthentication.AppleAuthenticationButton;
export const AppleButtonType = AppleAuthentication.AppleAuthenticationButtonType;
export const AppleButtonStyle = AppleAuthentication.AppleAuthenticationButtonStyle;
