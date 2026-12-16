import { randomBytes } from 'node:crypto';
import { hostname } from 'node:os';
import { Inject, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { Subject } from 'rxjs';
import { STORE_UI_KEYS } from '@macontrol/contracts';
import type { StoreCommand, StoreExecResponse, StorePasswordGrantBody, StoreTokenResponse } from '@macontrol/contracts';
import { AGENT_CONFIG, AgentConfig } from '../../config/agent-config';
import { AppSecretsService } from '../../secrets';
import {
  WEB_STORE_CLIENT_NAME,
  WEB_STORE_MIN_PASSWORD,
  WEB_STORE_PASSWORD_BYTES,
  WEB_STORE_TIMEOUT_MS,
} from '../constants/web-store';
import { describeWebStoreError, OWNER_CODES, WebStoreError } from '../helpers/web-store-error';
import { classifyWebStoreError, nextRetry } from '../helpers/web-store-retry';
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
  private _retryTimer: NodeJS.Timeout | null = null;
  private _retryAttempt = 0;

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _secrets: AppSecretsService,
  ) {
    this._state = { status: 'off', site: _config.webUrl, prefix: _config.webStorePrefix, error: null, needsOwner: false, retry: null };
  }

  get state(): WebStoreState {
    return this._state;
  }

  onApplicationBootstrap() {
    void this.connect();
  }

  onModuleDestroy() {
    this._clearRetry();
  }

  /** Підключитись (або перевірити підключення). Повертає токен або null; причину видно в `state`. Ручний виклик скасовує заплановану спробу й скидає лічильник. */
  connect(): Promise<string | null> {
    this._clearRetry();
    this._retryAttempt = 0;
    return this._connectOnce();
  }

  private _connectOnce(): Promise<string | null> {
    this._connecting ??= this._connect().finally(() => (this._connecting = null));
    return this._connecting;
  }

  /**
   * Команди виконавця сайту в префікс сервера. Запис сам не підключає: поки зв'язок вимкнений (`off`), він
   * пропускається без жодного запиту. Невдача вимикає зв'язок до ручного `connect()` власника (spec 4б.8).
   */
  async exec(commands: StoreCommand[], atomic = false): Promise<StoreExecResponse> {
    if (this._connecting) await this._connecting;
    const token = this._secrets.get('webStoreToken');
    if (this._state.status !== 'connected' || !token) throw new Error(this._state.error ?? 'Зв\'язок зі сховищем Web UI вимкнений');
    try {
      const response = await this._post<StoreExecResponse>('/api/store/exec', { commands, atomic }, token);
      const failed = response.results.find((item) => 'error' in item);
      if (failed && 'error' in failed) throw new Error(failed.error);
      return response;
    } catch (error) {
      if (error instanceof WebStoreError && error.status === 401) this._dropToken();
      this._switchOff(error);
      throw error;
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
    if (!this._config.webUrl) {
      this._set({ status: 'off', error: null, needsOwner: false, retry: null });
      return null;
    }
    this._set({ status: 'connecting', error: null, needsOwner: false, retry: null });
    try {
      const saved = this._secrets.get('webStoreToken');
      if (saved && (await this._tokenWorks(saved))) {
        this._onConnected();
        return saved;
      }
      const token = await this._login();
      this._onConnected();
      return token;
    } catch (error) {
      this._switchOff(error);
      return null;
    }
  }

  private _onConnected() {
    this._retryAttempt = 0;
    this._set({ status: 'connected', retry: null });
  }

  /**
   * Невдалий вхід чи запис: те, що мине само (мережа, тайм-аут, 5xx), повторюється з ростом паузи (`retrying`, spec 4в);
   * помилка власника чи вичерпані спроби вимикають зв'язок (`off`) до ручного `connect()`.
   */
  private _switchOff(error: unknown) {
    this._clearRetry();
    const kind = classifyWebStoreError(error);
    const message = describeWebStoreError(error);
    const step = nextRetry(kind, this._retryAttempt);
    if (step) {
      this._retryAttempt = kind === 'rate-limit' ? 1 : step.attempt;
      const at = new Date(Date.now() + step.delayMs).toISOString();
      this._set({ status: 'retrying', error: message, needsOwner: false, retry: { attempt: step.attempt, of: step.of, at } });
      this._logger.warn(`Сховище Web UI: ${message}; спроба ${step.attempt} з ${step.of} о ${at}`);
      this._retryTimer = setTimeout(() => {
        this._retryTimer = null;
        void this._connectOnce();
      }, step.delayMs);
      this._retryTimer.unref();
      return;
    }
    this._retryAttempt = 0;
    this._set({ status: 'off', error: message, needsOwner: kind === 'owner' && error instanceof WebStoreError && !!error.code && OWNER_CODES.has(error.code), retry: null });
    this._logger.warn(`Сховище Web UI вимкнено: ${message}`);
  }

  private _clearRetry() {
    if (this._retryTimer) clearTimeout(this._retryTimer);
    this._retryTimer = null;
  }

  /** Перевірка збереженого токена дешевою командою; 401 — токен не діє, інші помилки — нагору. */
  private async _tokenWorks(token: string): Promise<boolean> {
    try {
      await this._post('/api/store/exec', { commands: [['EXISTS', STORE_UI_KEYS.shell]] }, token);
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
