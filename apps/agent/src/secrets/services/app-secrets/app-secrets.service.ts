import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import type { SecretKeyInfo } from '@macontrol/contracts';
import { EnvifyService } from '../../../envify';
import { APP_SECRET_KEYS, type AppSecretField } from '../../constants/app-secret-keys';
import { readAppSecrets } from '../../helpers/read-app-secrets';
import { writeAppSecrets } from '../../helpers/write-app-secrets';
import { readSecretTimes, writeSecretTimes, type SecretTimesEntry } from '../../helpers/secret-times-file';

/** Час задавання (`null` — було до старту агента) і зміни секрета, ISO. */
export interface SecretTimes {
  setAt: string | null;
  changedAt: string | null;
}

/** Глобальні секрети аппки з process.env / Envify / secrets.env. Значення лише в пам'яті агента. */
@Injectable()
export class AppSecretsService {
  /** Значення справді змінились: relay перепідключається, вебхуки переписують URL. */
  readonly changed$ = new Subject<void>();
  private _values: Partial<Record<AppSecretField, string>> = {};
  private _keys: SecretKeyInfo[] = [];
  /** Час задавання і зміни за полем; береться з `secrets-times.json`, пишеться туди ж при кожній зміні. */
  private _times: Partial<Record<AppSecretField, SecretTimesEntry>> = {};

  constructor(private readonly _envify: EnvifyService) {
    this._times = this._timesFromFile();
    this._read();
  }

  get(field: AppSecretField): string | null {
    return this._values[field] ?? null;
  }

  get keys(): SecretKeyInfo[] {
    return this._keys;
  }

  /**
   * Час задавання (`setAt`, `null` — було на диску до того, як його вели) і зміни (`changedAt`) секрета з файла
   * `secrets-times.json`; без запису — `null`-и. Переживає рестарт агента.
   */
  timesOf(field: AppSecretField): SecretTimes {
    return this._times[field] ?? { setAt: null, changedAt: null };
  }

  /** Імена секретів, яких немає ніде. */
  get missing(): string[] {
    return this._keys.filter((key) => key.source === null).map((key) => key.name);
  }

  /** Пише значення в secrets.env на цьому Mac (основні імена) і перечитує. Порожні значення не пишуться. */
  save(updates: ReadonlyMap<AppSecretField, string>): boolean {
    const byName = new Map<string, string>();
    for (const [field, value] of updates) {
      const trimmed = value.trim();
      if (trimmed) byName.set(APP_SECRET_KEYS[field][0], trimmed);
    }
    if (byName.size === 0) return false;
    const now = new Date().toISOString();
    for (const [field, value] of updates) {
      if (!value.trim()) continue;
      const previous = this._times[field];
      const hadValue = !!this._values[field];
      this._times[field] = { setAt: previous ? previous.setAt : hadValue ? null : now, changedAt: now };
    }
    this._persistTimes();
    writeAppSecrets(byName);
    return this.reload();
  }

  /** Стирає значення в secrets.env на цьому Mac (рядок лишається порожнім). Env і Envify це не чіпає. */
  clear(fields: readonly AppSecretField[]): boolean {
    for (const field of fields) delete this._times[field];
    this._persistTimes();
    writeAppSecrets(new Map(fields.map((field) => [APP_SECRET_KEYS[field][0], ''])));
    return this.reload();
  }

  /** Перечитати. `changed$` — лише коли змінились значення, а не просто оновився Envify. */
  reload(): boolean {
    const before = JSON.stringify(this._values);
    this._read();
    const changed = JSON.stringify(this._values) !== before;
    if (changed) this.changed$.next();
    return changed;
  }

  /** Словник з файла за полями: файл пишеться за основним іменем секрета, у пам'яті працюємо за полем. */
  private _timesFromFile(): Partial<Record<AppSecretField, SecretTimesEntry>> {
    const byName = readSecretTimes();
    const times: Partial<Record<AppSecretField, SecretTimesEntry>> = {};
    for (const field of Object.keys(APP_SECRET_KEYS) as AppSecretField[]) {
      const entry = byName[APP_SECRET_KEYS[field][0]];
      if (entry) times[field] = entry;
    }
    return times;
  }

  private _persistTimes() {
    const byName: Record<string, SecretTimesEntry> = {};
    for (const [field, entry] of Object.entries(this._times) as [AppSecretField, SecretTimesEntry][]) {
      byName[APP_SECRET_KEYS[field][0]] = entry;
    }
    writeSecretTimes(byName);
  }

  private _read() {
    const read = readAppSecrets(this._envify.variables);
    this._values = read.values;
    this._keys = read.keys;
  }
}
