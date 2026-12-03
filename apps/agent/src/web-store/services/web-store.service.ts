import { randomBytes } from 'node:crypto';
import { hostname } from 'node:os';
import { Inject, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { Subject } from 'rxjs';
import type { StoreCommand, StoreExecResponse, StorePasswordGrantBody, StoreTokenResponse } from '@macontrol/contracts';
import { AGENT_CONFIG, AgentConfig } from '../../config/agent-config';
import { AppSecretsService } from '../../secrets';
import {
  WEB_STORE_CLIENT_NAME,
  WEB_STORE_MIN_PASSWORD,
  WEB_STORE_PASSWORD_BYTES,
  WEB_STORE_RETRY_MS,
  WEB_STORE_TIMEOUT_MS,
} from '../constants/web-store';
import { describeWebStoreError, OWNER_CODES, WebStoreError } from '../helpers/web-store-error';
import type { WebStoreState } from '../types/web-store-state.types';

/**
 * Клієнт сховища Web UI на Vercel (spec `docs/web-connect-spec.md`). Сервер підключає себе сам:
 * - пароль префікса бере з секретів, а якщо його немає — генерує і зберігає на цьому Mac;
 * - за паролем отримує токен (`grant_type: password`), створюючи префікс `macontrol-<stage>`, поки на сайті є місце;
 * - токен зберігає поруч і бере знову, доки сайт його приймає; на 401 — новий вхід паролем.
 * Новий пароль від власника: з дійсним токеном — сайт міняє його одразу, потім він зберігається тут.
 * Напрямок один: сервер → сайт. Сайт до сервера не звертається.
 */
@Injectable()
export class WebStoreService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly _logger = new Logger(WebStoreService.name);
  readonly changed$ = new Subject<void>();
  private _state: WebStoreState;
  private _connecting: Promise<string | null> | null = null;
  private _retry: NodeJS.Timeout | null = null;

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _secrets: AppSecretsService,
  ) {
    this._state = { status: 'off', site: _config.webUrl, prefix: _config.webStorePrefix, error: null, needsOwner: false };
  }

  get state(): WebStoreState {
    return this._state;
  }

  onApplicationBootstrap() {
    void this.connect();
  }

  onModuleDestroy() {
    if (this._retry) clearTimeout(this._retry);
  }

  /** Підключитись (або перевірити підключення). Повертає токен або null; причину видно в `state`. */
  connect(): Promise<string | null> {
    this._connecting ??= this._connect().finally(() => (this._connecting = null));
    return this._connecting;
  }

  /** Команди виконавця сайту в префіксі сервера. Токен відкликали — один новий вхід і повтор. */
  async exec(commands: StoreCommand[], atomic = false): Promise<StoreExecResponse> {
    const token = this._secrets.get('webStoreToken') ?? (await this.connect());
    if (!token) throw new Error(this._state.error ?? 'Сховище Web UI не підключене');
    try {
      return await this._post<StoreExecResponse>('/api/store/exec', { commands, atomic }, token);
    } catch (error) {
      if (!(error instanceof WebStoreError && error.status === 401)) throw error;
      this._dropToken();
      const fresh = await this.connect();
      if (!fresh) throw error;
      return this._post<StoreExecResponse>('/api/store/exec', { commands, atomic }, fresh);
    }
  }

  /**
   * Новий пароль від власника (форма на Mac). Є дійсний токен — сайт міняє пароль одразу, без старого. Токена немає
   * або сайт його не прийняв — пароль просто зберігається тут, і сервер входить ним (так підхоплюється пароль
   * префікса, створеного раніше на сайті).
   */
  async setPassword(password: string): Promise<void> {
    if (password.length < WEB_STORE_MIN_PASSWORD) throw new Error(`Пароль — щонайменше ${WEB_STORE_MIN_PASSWORD} символів`);
    if (!this._passwordEditable) throw new Error('Пароль сховища задано в конфігу (env / Envify); тут його не змінити');
    const token = this._secrets.get('webStoreToken');
    if (token && this._config.webUrl) {
      try {
        await this._post('/api/store/password', { password }, token);
      } catch (error) {
        if (!(error instanceof WebStoreError && error.status === 401)) throw new Error(describeWebStoreError(error));
        this._dropToken();
      }
    }
    this._secrets.save(new Map([['webStorePassword', password]]));
    await this.connect();
  }

  private get _passwordEditable(): boolean {
    const source = this._secrets.keys.find((key) => key.name === 'MACONTROL_WEB_STORE_PASSWORD')?.source ?? null;
    return source === null || source === 'file';
  }

  private async _connect(): Promise<string | null> {
    if (this._retry) clearTimeout(this._retry);
    this._retry = null;
    if (!this._config.webUrl) {
      this._set({ status: 'off', error: null, needsOwner: false });
      return null;
    }
    this._set({ status: 'connecting', error: null, needsOwner: false });
    try {
      const saved = this._secrets.get('webStoreToken');
      if (saved && (await this._tokenWorks(saved))) {
        this._set({ status: 'connected' });
        return saved;
      }
      const token = await this._login();
      this._set({ status: 'connected' });
      return token;
    } catch (error) {
      const needsOwner = error instanceof WebStoreError && !!error.code && OWNER_CODES.has(error.code);
      this._set({ status: 'error', error: describeWebStoreError(error), needsOwner });
      this._logger.warn(`Сховище Web UI: ${describeWebStoreError(error)}`);
      if (!needsOwner) this._retry = setTimeout(() => void this.connect(), WEB_STORE_RETRY_MS);
      return null;
    }
  }

  /** Перевірка збереженого токена дешевою командою; 401 — токен не діє, інші помилки — нагору. */
  private async _tokenWorks(token: string): Promise<boolean> {
    try {
      await this._post('/api/store/exec', { commands: [['EXISTS', 'alive']] }, token);
      return true;
    } catch (error) {
      if (error instanceof WebStoreError && error.status === 401) return false;
      throw error;
    }
  }

  private async _login(): Promise<string> {
    let password = this._secrets.get('webStorePassword');
    if (!password) {
      password = randomBytes(WEB_STORE_PASSWORD_BYTES).toString('base64url');
      this._secrets.save(new Map([['webStorePassword', password]]));
      this._logger.log('Сховище Web UI: згенеровано пароль префікса, збережено на цьому Mac');
    }
    const body: StorePasswordGrantBody = {
      grant_type: 'password',
      prefix: this._state.prefix,
      password,
      client_name: `${WEB_STORE_CLIENT_NAME} · ${hostname().replace(/\.local$/, '')}`,
      create: true,
    };
    const reserveKey = this._secrets.get('webStoreReserveKey');
    if (reserveKey) body.reserve_key = reserveKey;
    const { access_token } = await this._post<StoreTokenResponse>('/api/store/token', body);
    this._secrets.save(new Map([['webStoreToken', access_token]]));
    return access_token;
  }

  private _dropToken() {
    this._secrets.clear(['webStoreToken']);
  }

  private async _post<T>(path: string, body: unknown, token?: string): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${this._config.webUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(WEB_STORE_TIMEOUT_MS),
      });
    } catch (error) {
      throw new WebStoreError(null, 0, `Сайт недоступний: ${(error as Error).message}`);
    }
    const data = (await res.json().catch(() => ({}))) as T & { code?: string; message?: string };
    if (!res.ok) throw new WebStoreError(data.code ?? null, res.status, data.message ?? `HTTP ${res.status}`);
    return data;
  }

  private _set(patch: Partial<WebStoreState>) {
    this._state = { ...this._state, ...patch };
    this.changed$.next();
  }
}
