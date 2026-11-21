import { MockAuth } from '../../src';
import type { AuthApi } from '../../src';
import { authContractSuite } from './auth.contract';

// Simulateur : un annuaire partagé par les instances (comme le serveur), et un compte e-mail confirmé sans numéro.
const ACCOUNT = { email: 'lotb.contrat@diaspay.test', password: 'mot de passe du contrat' };
const shared = new MockAuth({ code: null });
const TAKEN = '+33639980011';
const ready = (async () => {
  // Un autre compte porte déjà le numéro « pris ».
  await shared.requestOtp(TAKEN);
  await shared.verifyOtp(TAKEN, shared.peekCode(TAKEN)!);
  await shared.signOut();
  await shared.signUpWithEmail(ACCOUNT.email, ACCOUNT.password);
  await shared.verifyEmailCode(ACCOUNT.email, shared.peekEmailCode(ACCOUNT.email)!);
  await shared.signOut();
})();

authContractSuite({
  name: 'simulateur (MockAuth)',
  make: async () => { await ready; await shared.signOut(); return shared as AuthApi; },
  account: ACCOUNT,
  canReceiveEmail: true,
  emailCode: (auth, email, kind) => (auth as MockAuth).peekEmailCode(email, kind),
  phones: { free: '+33639980021', taken: TAKEN },
  smsCode: (auth, phone, kind) => (kind === 'link' ? (auth as MockAuth).peekPhoneLinkCode(phone) : (auth as MockAuth).peekCode(phone))!,
  timeout: 5_000,
});
