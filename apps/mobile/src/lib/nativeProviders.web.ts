import type { AppleModule, CryptoDeps, GoogleModule } from './socialSignIn';

/** Lot B (T4) : aucun module natif sur le web (boutons jamais affichés : socialProviders). */
const unavailable = () => Promise.reject(Object.assign(new Error('indisponible sur le web'), { code: 'UNAVAILABLE' }));
export const google: GoogleModule = { configure: () => undefined, hasPlayServices: unavailable, signIn: unavailable, signOut: unavailable };
export const apple: AppleModule = { signInAsync: unavailable, scopes: { FULL_NAME: 0, EMAIL: 1 } };
export const appleAvailable = (): Promise<boolean> => Promise.resolve(false);
export const crypto: CryptoDeps = { randomHex: () => '', sha256: () => Promise.resolve('') };
export const GoogleSigninButton = Object.assign(() => null, { Size: { Wide: 1, Icon: 2 }, Color: { Light: 'light' } });
export const AppleButton = () => null;
export const AppleButtonType = { CONTINUE: 1 };
export const AppleButtonStyle = { BLACK: 2 };
