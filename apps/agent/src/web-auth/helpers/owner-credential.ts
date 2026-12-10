import { isCredential, type PasswordCredential } from 'auth-by-sign';

/** Префікс значення `MACONTROL_DASHBOARD_PASSWORD`, коли там ключ входу підписом, а не пароль. */
const PREFIX = 'abs1$';

/** Credential `auth-by-sign` одним рядком для secrets.env: `abs1$<ітерації>$<сіль>$<публічний ключ>`. */
export function encodeOwnerCredential(credential: PasswordCredential): string {
  return `${PREFIX}${credential.iterations}$${credential.salt}$${credential.publicKey}`;
}

/** null — у рядку не credential (відкритий пароль з env, старий scrypt-хеш або сміття). */
export function decodeOwnerCredential(value: string): PasswordCredential | null {
  if (!value.startsWith(PREFIX)) return null;
  const [iterations, salt, publicKey] = value.slice(PREFIX.length).split('$');
  const credential = { iterations: Number(iterations), salt, publicKey };
  return isCredential(credential) ? credential : null;
}

/** Старий scrypt-хеш (до входу підписом): з нього ключа не отримати, пароль задають на Mac знову. */
export function isLegacyPasswordHash(value: string): boolean {
  return value.startsWith('scrypt$');
}
