import { randomBytes } from 'node:crypto';
import { hostname } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subject, type Subscription } from 'rxjs';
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
import type { WebStoreErrorResponse, WebStoreTarget } from '../types/web-store-target.types';
import { WebPortalService } from './web-portal.service';

@Injectable()
export class WebStoreService implements OnModuleInit, OnModuleDestroy {
  private readonly _logger = new Logger(WebStoreService.name);
  readonly changed$ = new Subject<void>();
  private _state: WebStoreState;
  private _target: WebStoreTarget | null = null;
  private _token: string | null = null;
  private _connecting: Promise<string | null> | null = null;
  private _retry: NodeJS.Timeout | null = null;
  private _portalSub: Subscription | null = null;
  private _destroyed = false;

  constructor(
    @Inject(AGENT_CONFIG) config: AgentConfig,
    private readonly _secrets: AppSecretsService,
    private readonly _portal: WebPortalService,
  ) {
    this._state = { status: 'off', site: _portal.state.origin, prefix: config.webStorePrefix, error: null, needsOwner: false };
  }

  get state(): WebStoreState {
    return this._state;
  }

  get target(): WebStoreTarget | null {
    return this._target;
  }

  onModuleInit() {
    this._portalSub = this._portal.changed$.subscribe(() => this._updateTarget());
    this._updateTarget();
  }

  onModuleDestroy() {
    this._destroyed = true;
    this._portalSub?.unsubscribe();
    this._clearRetry();
  }

  /** Підключитись або перевірити підключення. Причину відмови видно в state. */
  connect(): Promise<string | null> {
    const target = this._target;
    if (!target) return Promise.resolve(null);
    if (!this._connecting) {
      // Встановлюємо promise до першого changed$, бо його слухачі теж можуть попросити токен.
      const pending = Promise.resolve().then(() => this._connect(target)).finally(() => {
        if (this._connecting === pending) this._connecting = null;
      });
      this._connecting = pending;
    }
    return this._connecting;
  }

  exec(commands: StoreCommand[], atomic = false): Promise<StoreExecResponse> {
    return this.request('POST', '/api/store/exec', { commands, atomic });
  }

  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    if (!path.startsWith('/')) throw new WebStoreError(null, 400, 'Невірний шлях сховища Web UI');
    const target = this._target;
    if (!target) throw new WebStoreError(null, 0, 'Сховище Web UI не підключене');
    const token = this._token ?? (await this.connect());
    this._assertTarget(target);
    if (!token) throw new WebStoreError(null, 0, this._state.error ?? 'Сховище Web UI не підключене');
    try {
      return await this._fetch<T>(target, method, path, body, token);
    } catch (error) {
      if (!(error instanceof WebStoreError && error.status === 401)) throw error;
      this._assertTarget(target);
      if (this._token === token) this._dropToken(target);
      const fresh = this._token ?? (await this.connect());
      this._assertTarget(target);
      if (!fresh) throw error;
      return this._fetch<T>(target, method, path, body, fresh);
    }
  }

  async setPassword(password: string): Promise<void> {
    if (password.length < WEB_STORE_MIN_PASSWORD) throw new Error(`Пароль — щонайменше ${WEB_STORE_MIN_PASSWORD} символів`);
    if (!this._passwordEditable) throw new Error('Пароль сховища задано в конфігу (env / Envify); тут його не змінити');
    const target = this._target;
    if (target && this._token) {
      try {
        await this._fetch(target, 'POST', '/api/store/password', { password }, this._token);
      } catch (error) {
        if (!(error instanceof WebStoreError && error.status === 401)) throw new Error(describeWebStoreError(error));
        this._assertTarget(target);
        this._dropToken(target);
      }
      this._assertTarget(target);
    }
    this._secrets.save(new Map([['webStorePassword', password]]));
    await this.connect();
  }

  private get _passwordEditable(): boolean {
    const source = this._secrets.keys.find((key) => key.name === 'MACONTROL_WEB_STORE_PASSWORD')?.source ?? null;
    return source === null || source === 'file';
  }

  private _updateTarget(): void {
    const { origin, manifest } = this._portal.state;
    const store = manifest?.store;
    const target = origin && store?.kind === 'http' ? { origin, store } : null;
    if (isDeepStrictEqual(this._target, target) && this._state.site === origin) return;
    this._clearRetry();
    this._target = target;
    this._token = target && target.origin === this._portal.defaultOrigin ? this._secrets.get('webStoreToken') ?? null : null;
    this._connecting = null;
    this._set({ site: origin, status: target ? 'connecting' : 'off', error: null, needsOwner: false });
    if (target) void this.connect();
  }

  private async _connect(target: WebStoreTarget): Promise<string | null> {
    if (target !== this._target) return null;
    this._clearRetry();
    if (this._state.status !== 'connected') this._set({ status: 'connecting', error: null, needsOwner: false });
    try {
      const saved = this._token;
      if (saved && !(await this._tokenWorks(target, saved))) this._dropToken(target);
      this._assertTarget(target);
      const token = this._token ?? (await this._login(target));
      this._assertTarget(target);
      this._token = token;
      this._set({ status: 'connected', error: null, needsOwner: false });
      return token;
    } catch (error) {
      if (target !== this._target) return null;
      const needsOwner = error instanceof WebStoreError && !!error.code && OWNER_CODES.has(error.code);
      const reason = describeWebStoreError(error);
      this._set({ status: 'error', error: reason, needsOwner });
      this._logger.warn(`Сховище Web UI: ${reason}`);
      if (!needsOwner && !this._destroyed) this._retry = setTimeout(() => void this.connect(), WEB_STORE_RETRY_MS);
      return null;
    }
  }

  private async _tokenWorks(target: WebStoreTarget, token: string): Promise<boolean> {
    try {
      await this._fetch(target, 'GET', target.store.routes.revs, undefined, token);
      return true;
    } catch (error) {
      if (error instanceof WebStoreError && error.status === 401) return false;
      throw error;
    }
  }

  private async _login(target: WebStoreTarget): Promise<string> {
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
    const { access_token } = await this._fetch<StoreTokenResponse>(target, 'POST', target.store.routes.token, body);
    this._assertTarget(target);
    if (typeof access_token !== 'string' || !access_token) {
      throw new WebStoreError(null, 0, 'Сайт не повернув токен сховища');
    }
    if (target.origin === this._portal.defaultOrigin) this._secrets.save(new Map([['webStoreToken', access_token]]));
    return access_token;
  }

  private _assertTarget(target: WebStoreTarget): void {
    if (target !== this._target) throw new WebStoreError(null, 0, 'Сайт або сховище Web UI змінилося');
  }

  private _dropToken(target: WebStoreTarget): void {
    this._assertTarget(target);
    this._token = null;
    if (target.origin === this._portal.defaultOrigin) this._secrets.clear(['webStoreToken']);
  }

  private _clearRetry(): void {
    if (this._retry) clearTimeout(this._retry);
    this._retry = null;
  }

  private async _fetch<T>(target: WebStoreTarget, method: string, path: string, body?: unknown, token?: string): Promise<T> {
    const payload = JSON.stringify(body);
    let response: Response;
    let data: unknown;
    try {
      response = await fetch(`${target.origin}${path}`, {
        method,
        headers: {
          ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: payload,
        signal: AbortSignal.timeout(WEB_STORE_TIMEOUT_MS),
        redirect: 'error',
      });
      data = await response.json().catch((error: unknown) => {
        if (error instanceof SyntaxError) return null;
        throw error;
      });
    } catch (error) {
      throw new WebStoreError(null, 0, `Сайт недоступний: ${describeWebStoreError(error)}`);
    }
    if (!response.ok) {
      const failure = data as WebStoreErrorResponse | null;
      throw new WebStoreError(failure?.code ?? null, response.status, failure?.message ?? `HTTP ${response.status}`);
    }
    return data as T;
  }

  private _set(patch: Partial<WebStoreState>): void {
    this._state = { ...this._state, ...patch };
    this.changed$.next();
  }
}
