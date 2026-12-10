import type { SignChallenge } from 'auth-by-sign';

/** Виданий challenge входу: прив'язаний до пристрою, що його попросив, і береться лише раз. */
export interface IssuedSignInChallenge {
  challenge: SignChallenge;
  deviceId: number;
}
