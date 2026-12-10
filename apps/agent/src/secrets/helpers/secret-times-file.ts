import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { SECRETS_ENV_PATH } from './read-app-secrets';

/** Час задавання (`null` — було на диску до того, як його вели) і зміни секрета, ISO. */
export interface SecretTimesEntry {
  setAt: string | null;
  changedAt: string | null;
}

/**
 * Файл `secrets-times.json` поруч із secrets.env. Словник за основним іменем секрета (`MACONTROL_JWT_KEY`), тобто за
 * тим самим ключем, яким секрет збереже Envify. `version` — формат файла: зміна форми піднімає номер, а не ламає читання.
 */
export interface SecretTimesFile {
  version: 1;
  secrets: Record<string, SecretTimesEntry>;
}

export const SECRET_TIMES_VERSION = 1;

/** Шлях до файла часу: поруч із secrets.env (той самий `MACONTROL_SECRETS_ENV`, якщо заданий). */
export function secretTimesPath(secretsPath: string = process.env.MACONTROL_SECRETS_ENV || SECRETS_ENV_PATH): string {
  return join(dirname(secretsPath), 'secrets-times.json');
}

/** Читає словник часу; нема файла, биті дані або інша версія — порожньо (час тоді показується як «невідомо»). */
export function readSecretTimes(path: string = secretTimesPath()): Record<string, SecretTimesEntry> {
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as Partial<SecretTimesFile>;
    if (parsed.version !== SECRET_TIMES_VERSION || !parsed.secrets || typeof parsed.secrets !== 'object') return {};
    return parsed.secrets;
  } catch {
    return {};
  }
}

/** Записує весь словник атомарно, права 600. */
export function writeSecretTimes(secrets: Record<string, SecretTimesEntry>, path: string = secretTimesPath()): void {
  const file: SecretTimesFile = { version: SECRET_TIMES_VERSION, secrets };
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.tmp`;
  writeFileSync(temp, `${JSON.stringify(file, null, 2)}\n`, { mode: 0o600 });
  chmodSync(temp, 0o600);
  renameSync(temp, path);
}
