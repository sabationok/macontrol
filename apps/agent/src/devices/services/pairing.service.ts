import { HttpStatus, Injectable } from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { Subject } from 'rxjs';
import type { DevicePairingCodeStart, DevicePairingMode, DevicePairingRequest, PairingConfirmation } from '@macontrol/contracts';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';
import type { ClaimPairingDto } from '../dto/claim-pairing.dto';
import type { ClaimPairingResult } from '../types/claim-pairing-result.types';
import type { PairingAdapter } from '../types/pairing-adapter.types';
import { PairingConfirmAdapter } from '../decorators/pairing-adapter.decorator';
import type { PairingConfirmAdapterManifest } from '../types/pairing-confirm-adapter.types';
import type { PairingClaimant } from '../types/pairing-claimant.types';
import type { CreateDeviceDto } from '../dto/create-device.dto';
import { describeUserAgent } from '../helpers/describe-user-agent';
import type { PairingRequestDto } from '../dto/pairing-request.dto';
import { DEVICE_PUBLIC_FIELDS } from '../constants/device-public-fields';
import type { DeviceEntity } from '../entities/device.entity';
import { DevicesRepository } from '../repositories/devices.repository';
import type { PairingEvent } from '../types/pairing-event.types';
import type { DeviceSessionKey } from '../types/device-session.types';

/** Код живе стільки, а попередній ще приймається один період, щоб не зламати щойно відкрите посилання. */
const CODE_TTL_MS = 2 * 60 * 1000;
/** Скільки запит на сполучення чекає відповіді на Mac. */
const REQUEST_TTL_MS = 2 * 60 * 1000;
/** Відповідь (дозволено / відхилено) пристрій має забрати за цей час. */
const ANSWER_TTL_MS = 60 * 1000;
/** Сполучений пристрій, якого не бачили довше, — знову «під'єднався» (подія `connected`). */
const RECONNECT_GAP_MS = 30 * 60 * 1000;

const PAIRING_CODE_ALPHABET = '0123456789';
const PAIRING_CODE_LENGTH = 6;
/** «Сполучити кодом» не потребує коду з QR, тож його рахуємо: стільки запитів з однієї адреси за вікно, і стільки очікуючих разом. */
const CODE_REQUESTS_PER_CLIENT = 5;
const CODE_REQUESTS_WINDOW_MS = 10 * 60 * 1000;
const CODE_REQUESTS_PENDING_MAX = 3;
const CLAIM_FAILURE_WINDOW_MS = 10 * 60 * 1000;
const CLAIM_FAILURE_LIMIT = 20;
/** Назва пристрою для входу паролем з браузера на цьому Mac. */
const LOCAL_BROWSER_LABEL = 'Цей Mac';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

export type PairingRequestStatus = 'pending' | 'approved' | 'denied' | 'expired';

/** Відповідь опитування; токен і пристрій — лише раз, при схваленні. */
export type PairingPollResult =
  | { status: Exclude<PairingRequestStatus, 'approved'> }
  | { status: 'approved'; token: string; deviceId: number; via: DevicePairingMode };

interface PairingCode {
  value: string;
  issuedAt: number;
  /** Код приймається лише тим шляхом, для якого його видали. */
  mode: DevicePairingMode;
}

interface PairingRequest {
  id: string;
  via: DevicePairingMode;
  userAgent: string | null;
  createdAt: number;
  status: 'pending' | 'approved' | 'denied';
  answeredAt?: number;
  /** Код «Сполучити кодом»: Mac показує його, щоб власник звірив з екраном пристрою. Для запиту з QR немає. */
  code?: string;
  confirmAdapter?: PairingAdapter;
  claimedBy?: PairingClaimant;
  /** Видається пристрою один раз, коли він забирає дозвіл. */
  token?: string;
  /** Пристрій, заведений при «Дозволити»: для першої вебсесії. */
  deviceId?: number;
  publicKey: string | null;
}

/**
 * Сполучення як у месенджерах: пристрій відкриває посилання з QR (одноразовий код), агент заводить запит,
 * Mac-аппка питає «Це ви?», і лише після «Дозволити» пристрій отримує свій токен.
 * Код публікується в Upstash разом з адресою; токен пристрою не залишає браузер, у базі лише його хеш.
 */
@Injectable()
export class PairingService {
  private _codes: PairingCode[] = [];
  private _requests: PairingRequest[] = [];
  private _claimFailures: number[] = [];
  private _claimsBlockedUntil = 0;
  /** Коли адреса просила код сполучення (лише в пам'яті: ліміт скидається з рестартом, код живе дві хвилини). */
  private readonly _codeRequestsByClient = new Map<string, number[]>();
  /** Змінився список пристроїв або запитів: Mac-аппці треба новий знімок. */
  readonly changed$ = new Subject<void>();
  /** Запити, відповіді й повторні входи пристроїв, з шляхом: з них модулі шляхів шлють сповіщення. */
  readonly events$ = new Subject<PairingEvent>();

  /** Таймер на шлях: коли код спливе, changed$ — сторінка «Пристрої» перебудується з новим QR. */
  private readonly _expiryTimers = new Map<DevicePairingMode, NodeJS.Timeout>();
  /** Чи має пристрій «Керування», для guard-а на кожному записному запиті; скидається з кожною зміною пристроїв. */
  private readonly _controlByDevice = new Map<number, boolean>();

  constructor(
    private readonly _devices: DevicesRepository,
    private readonly _discovery: DiscoveryService,
  ) {
    this.changed$.subscribe(() => this._controlByDevice.clear());
  }

  /** Mac вбудований; решта адаптерів — провайдери з `@PairingConfirmAdapter()`. */
  confirmations(code?: string): PairingConfirmation[] {
    const confirmations: PairingConfirmation[] = [];
    const mac = { title: 'Mac', hint: 'Звір код у запиті «Це ви?» і натисни «Дозволити».' };
    confirmations.push({ adapter: 'mac', ...mac });
    const adapters = this._discovery.getProviders({ metadataKey: PairingConfirmAdapter.KEY })
      .map(({ instance }: { instance: PairingConfirmAdapterManifest }) => instance);
    for (const adapter of adapters) {
      const details = adapter.confirmation(code);
      if (details) confirmations.push({ adapter: adapter.adapter, ...details });
    }
    return confirmations;
  }

  /** Поточний код шляху і коли його перестануть видавати (ще один період його приймають). */
  currentCodeInfo(mode: DevicePairingMode): { value: string; expiresAt: number } {
    const now = Date.now();
    this._codes = this._codes.filter((code) => now - code.issuedAt < CODE_TTL_MS * 2);
    const latest = this._codes.filter((code) => code.mode === mode).at(-1);
    if (latest && now - latest.issuedAt < CODE_TTL_MS) return { value: latest.value, expiresAt: latest.issuedAt + CODE_TTL_MS };
    const code: PairingCode = { value: randomBytes(16).toString('base64url'), issuedAt: now, mode };
    this._codes.push(code);
    this._scheduleExpiry(mode);
    return { value: code.value, expiresAt: now + CODE_TTL_MS };
  }

  /** «Новий код» на Mac: усі видані коди перестають діяти, наступний знімок отримає нові. */
  resetCodes(): void {
    this._codes = [];
    for (const timer of this._expiryTimers.values()) clearTimeout(timer);
    this._expiryTimers.clear();
    this.changed$.next();
  }

  private _scheduleExpiry(mode: DevicePairingMode): void {
    if (this._expiryTimers.has(mode)) return;
    const timer = setTimeout(() => {
      this._expiryTimers.delete(mode);
      this.changed$.next();
    }, CODE_TTL_MS + 500);
    timer.unref();
    this._expiryTimers.set(mode, timer);
  }

  /** Міняє код на запит, що чекає підтвердження на Mac. Код після цього недійсний; чужого шляху код не приймається. */
  request({ code, userAgent, via, publicKey }: PairingRequestDto): string | null {
    const now = Date.now();
    const given = Buffer.from(code);
    const match = this._codes.find(
      (candidate) =>
        candidate.mode === via &&
        now - candidate.issuedAt < CODE_TTL_MS * 2 &&
        candidate.value.length === code.length &&
        timingSafeEqual(Buffer.from(candidate.value), given),
    );
    if (!match) return null;
    this._codes = this._codes.filter((candidate) => candidate !== match);
    const request: PairingRequest = { id: randomBytes(16).toString('base64url'), via, userAgent, createdAt: now, status: 'pending', publicKey };
    this._requests.push(request);
    this.changed$.next();
    this.events$.next({ type: 'requested', via, userAgent });
    return request.id;
  }

  /**
   * Сполучення кодом для пристрою без камери: запит одразу чекає «Дозволити» на Mac, але разом з коротким кодом,
   * який можна звірити на Mac або підтвердити через підключений адаптер.
   * publicKey — публічний ключ Ed25519 пристрою або null, якщо пристрій його не передав.
   * Відповідь забирається так само, як після QR (`poll`).
   */
  requestByCode(userAgent: string | null, clientKey: string, publicKey: string | null): DevicePairingCodeStart {
    return this._requestByCode(userAgent, clientKey, 'local', publicKey);
  }

  requestByProvider(userAgent: string | null, adapter: string): DevicePairingCodeStart {
    // Serve connects over loopback and the guard only admits the tailnet owner.
    const provider = this.confirmations().find((entry) => entry.adapter === adapter);
    if (!provider || provider.adapter === 'mac') {
      throw new AppException(API_ERROR_CODES.invalidCommand, 'Pairing confirmation provider is unavailable');
    }
    return this._requestByCode(userAgent, 'tailnet', 'tailnet', null, provider.adapter);
  }

  private _requestByCode(
    userAgent: string | null,
    clientKey: string,
    via: DevicePairingMode,
    publicKey: string | null,
    confirmAdapter?: PairingAdapter,
  ): DevicePairingCodeStart {
    this._prune();
    const now = Date.now();
    const recent = (this._codeRequestsByClient.get(clientKey) ?? []).filter((at) => now - at < CODE_REQUESTS_WINDOW_MS);
    const pendingCodes = new Set(this._requests
      .filter((candidate) => candidate.status === 'pending' && candidate.code !== undefined)
      .map((candidate) => candidate.code));
    if (recent.length >= CODE_REQUESTS_PER_CLIENT || pendingCodes.size >= CODE_REQUESTS_PENDING_MAX) {
      throw new AppException(API_ERROR_CODES.tooManyAttempts, 'Too many pairing requests, try again later', HttpStatus.TOO_MANY_REQUESTS);
    }
    let code: string;
    do {
      code = Array.from({ length: PAIRING_CODE_LENGTH }, () => PAIRING_CODE_ALPHABET[randomInt(PAIRING_CODE_ALPHABET.length)]).join('');
    } while (pendingCodes.has(code));
    const confirmations = this.confirmations(code);
    const confirm = confirmAdapter === undefined
      ? confirmations
      : confirmations.filter((entry) => entry.adapter === confirmAdapter);
    if (confirm.length === 0) {
      throw new AppException(API_ERROR_CODES.invalidCommand, 'Pairing confirmation provider is unavailable');
    }
    this._codeRequestsByClient.set(clientKey, [...recent, now]);
    const request: PairingRequest = { id: randomBytes(16).toString('base64url'), via, userAgent, createdAt: now, status: 'pending', code, confirmAdapter, publicKey };
    this._requests.push(request);
    this.changed$.next();
    this.events$.next({ type: 'requested', via, userAgent });
    return { requestId: request.id, code, confirm };
  }

  /**
   * Пристрій браузера на цьому Mac для входу паролем без сполучення: один на браузер (за назвою «Цей Mac · Chrome»),
   * тож повторні входи не множать записи. Токен ще не виданий; його дає `issueToken` після перевірки пароля.
   */
  localBrowserDevice(userAgent: string | null): number {
    const browser = describeUserAgent(userAgent).split(' · ')[0];
    const label = `${LOCAL_BROWSER_LABEL} · ${browser === 'Невідомий пристрій' ? 'браузер' : browser}`;
    const existing = this._devices.findOne({ label, via: 'local' }, { select: ['id'] });
    if (existing) return existing.id;
    const now = new Date().toISOString();
    const dto: CreateDeviceDto = {
      tokenHash: sha256(randomBytes(32).toString('base64url')),
      userAgent,
      createdAt: now,
      via: 'local',
      label,
      controlAllowedAt: now,
      pairedBy: 'local',
      externalId: null,
      publicKey: null,
    };
    return this._devices.create(dto).id;
  }

  /**
   * Браузер власника tailnet без `mc_device`: пристрій заводиться одразу, без «Це ви?» і без підтвердження в Telegram
   * (owner, 2026-12-22: Tailscale сам доводить, що це власник). Кожен браузер — свій пристрій, його видно в «Пристроях»
   * і його можна відкликати. Подія `connected` — сповіщення «Пристрій увійшов через Tailscale».
   */
  tailnetOwnerDevice(userAgent: string | null): { deviceId: number; token: string } {
    const token = randomBytes(32).toString('base64url');
    const now = new Date().toISOString();
    const dto: CreateDeviceDto = {
      tokenHash: sha256(token),
      userAgent,
      createdAt: now,
      via: 'tailnet',
      controlAllowedAt: now,
      pairedBy: 'mac',
      externalId: null,
      publicKey: null,
    };
    const deviceId = this._devices.create(dto).id;
    this._devices.update({ id: deviceId }, { lastSeenAt: now });
    this.changed$.next();
    this.events$.next({ type: 'connected', via: 'tailnet', userAgent });
    return { deviceId, token };
  }

  /** Новий токен пристрою (старий перестає діяти); у базі лише хеш. */
  issueToken(deviceId: number): string {
    const token = randomBytes(32).toString('base64url');
    this._devices.update({ id: deviceId }, { tokenHash: sha256(token), lastSeenAt: new Date().toISOString() });
    this.changed$.next();
    return token;
  }

  /** Запити, на які Mac ще не відповів. */
  pendingRequests(): Omit<DevicePairingRequest, 'name'>[] {
    this._prune();
    return this._requests
      .filter((request) => request.status === 'pending')
      .map(({ id, via, userAgent, createdAt, code, claimedBy }) => ({
        id,
        via,
        userAgent,
        code,
        claimedBy,
        createdAt: new Date(createdAt).toISOString(),
        expiresAt: new Date(createdAt + REQUEST_TTL_MS).toISOString(),
      }));
  }

  /**
   * «Дозволити»: заводить пристрій, токен чекає, поки пристрій його забере. Touch ID питає роутер бота (`approvePairing`).
   * `grantControl: false` — відповідь без Touch ID (з вебу): пристрій заводиться без «Керування», його дає лише Mac.
   */
  approve(id: string, grantControl = true): void {
    this._answer(id, true, undefined, grantControl);
  }

  claim(dto: ClaimPairingDto): ClaimPairingResult {
    this._prune();
    const now = Date.now();
    const claimsBlocked = now < this._claimsBlockedUntil;
    if (!dto.isOwner && claimsBlocked) return { status: 'notFound' };
    const given = Buffer.from(dto.code);
    let request: PairingRequest | undefined;
    for (const candidate of this._requests) {
      if (candidate.status !== 'pending' || candidate.code === undefined) continue;
      if (candidate.confirmAdapter && candidate.confirmAdapter !== dto.claimant.adapter) continue;
      const code = Buffer.from(candidate.code);
      if (code.length === given.length && timingSafeEqual(code, given)) request = candidate;
    }
    if (!request || request.claimedBy) {
      if (!claimsBlocked) this._recordClaimFailure(now);
      return { status: 'notFound' };
    }

    const { id, userAgent } = request;
    if (dto.isOwner) {
      return this._answer(id, true, dto.claimant) ? { status: 'approved', userAgent } : { status: 'notFound' };
    }

    request.claimedBy = { ...dto.claimant };
    this.changed$.next();
    return { status: 'claimed', requestId: id, userAgent };
  }

  private _recordClaimFailure(now: number): void {
    this._claimFailures = this._claimFailures.filter((at) => now - at < CLAIM_FAILURE_WINDOW_MS);
    this._claimFailures.push(now);
    if (this._claimFailures.length > CLAIM_FAILURE_LIMIT) {
      this._claimsBlockedUntil = now + CLAIM_FAILURE_WINDOW_MS;
      this._claimFailures = [];
    }
  }

  /** «Відхилити»: запит закривається без токена. */
  deny(id: string): void {
    this._answer(id, false);
  }

  private _answer(id: string, approve: boolean, ownerClaimant?: PairingClaimant, grantControl = true): boolean {
    this._prune();
    const request = this._requests.find((candidate) => candidate.id === id && candidate.status === 'pending');
    if (!request) return false;
    const now = Date.now();
    if (approve) {
      // Локальному пристрою токен не видається (він входить ключем), але колонка NOT NULL: хеш випадкового токена.
      const token = randomBytes(32).toString('base64url');
      const createdAt = new Date(now).toISOString();
      const claimant = ownerClaimant ?? request.claimedBy;
      const dto: CreateDeviceDto = {
        tokenHash: sha256(token),
        userAgent: request.userAgent,
        createdAt,
        via: request.via,
        controlAllowedAt: grantControl && (ownerClaimant || !claimant) ? createdAt : null,
        pairedBy: claimant?.adapter ?? 'mac',
        externalId: claimant?.externalId ?? null,
        publicKey: request.publicKey,
      };
      request.deviceId = this._devices.create(dto).id;
      request.status = 'approved';
      request.token = token;
    } else {
      request.status = 'denied';
    }
    request.answeredAt = now;
    this.changed$.next();
    this.events$.next({ type: approve ? 'approved' : 'denied', requestId: id, via: request.via, userAgent: request.userAgent });
    return true;
  }

  /** Стан запиту для пристрою, що чекає. Токен віддається лише раз, далі запит зникає. */
  poll(id: string): PairingPollResult {
    this._prune();
    const request = this._requests.find((candidate) => candidate.id === id);
    if (!request) return { status: 'expired' };
    if (request.status === 'pending') return { status: 'pending' };
    this._requests = this._requests.filter((candidate) => candidate !== request);
    return request.status === 'approved' && request.token && request.deviceId !== undefined
      ? { status: 'approved', token: request.token, deviceId: request.deviceId, via: request.via }
      : { status: 'denied' };
  }

  /** Сполучені пристрої без хешу токена, найновіші перші. */
  devices() {
    return this._devices.findMany({}, { select: DEVICE_PUBLIC_FIELDS, order: { createdAt: 'DESC' } });
  }

  devicesByProfile(adapter: PairingAdapter, externalId: number) {
    return this._devices.findMany({ pairedBy: adapter, externalId }, { select: DEVICE_PUBLIC_FIELDS, order: { createdAt: 'DESC' } });
  }

  countByProfile(adapter: PairingAdapter, externalId: number): number {
    return this._devices.count({ pairedBy: adapter, externalId });
  }

  /** Пристрій має «Керування» (`controlAllowedAt` не порожній). Немає такого пристрою — ні. */
  controlAllowed(deviceId: number): boolean {
    const cached = this._controlByDevice.get(deviceId);
    if (cached !== undefined) return cached;
    const device = this._devices.findOne({ id: deviceId }, { select: ['id', 'controlAllowedAt'] });
    const allowed = device?.controlAllowedAt != null;
    this._controlByDevice.set(deviceId, allowed);
    return allowed;
  }

  setControl(deviceId: number, allowed: boolean): boolean {
    const updated = this._devices.update({ id: deviceId }, { controlAllowedAt: allowed ? new Date().toISOString() : null }) > 0;
    if (updated) this.changed$.next();
    return updated;
  }

  /**
   * Своя назва пристрою (`label`); null — назва з User-Agent. Пристрій «Цей Mac» не перейменовується: його `label` —
   * ключ, за яким `localBrowserDevice` знаходить той самий браузер при повторному вході.
   */
  setLabel(deviceId: number, label: string): boolean {
    const device = this._devices.findOne({ id: deviceId }, { select: ['id', 'pairedBy'] });
    if (!device || device.pairedBy === 'local') return false;
    const updated = this._devices.update({ id: deviceId }, { label }) > 0;
    if (updated) this.changed$.next();
    return updated;
  }

  /** Перевизначення «Сесії» пристрою (хвилини); null — знову налаштування входу точки. */
  setSession(deviceId: number, key: DeviceSessionKey, minutes: number | null): boolean {
    const patch = key === 'idleMinutes' ? { idleMinutes: minutes } : { rememberMinutes: minutes };
    const updated = this._devices.update({ id: deviceId }, patch) > 0;
    if (updated) this.changed$.next();
    return updated;
  }

  /** Відкликання пристрою. Touch ID питає роутер бота до виклику (`revokeDevice`, `touchId`). */
  async revoke(id: number): Promise<boolean> {
    const removed = this._devices.delete({ id }) > 0;
    if (removed) this.changed$.next();
    return removed;
  }

  /**
   * id пристрою за його токеном і шляхом сполучення (і позначка «щойно бачений»); null — токена немає, його відкликали
   * або він з іншого шляху: локальний токен, перехоплений у LAN по HTTP, не стає квитком через relay, і навпаки.
   */
  findDeviceId(token: string, via: DevicePairingMode): number | null {
    const device = this._devices.findOne({ tokenHash: sha256(token), via }, { select: ['id', 'userAgent', 'lastSeenAt'] });
    if (!device) return null;
    this._touch(device, via);
    return device.id;
  }

  /** Ключ локально сполученого пристрою, яким він підписує канал; null — пристрою немає або він без ключа. */
  localDeviceKey(id: number): string | null {
    return this._devices.findOne({ id, via: 'local' }, { select: ['publicKey'] })?.publicKey ?? null;
  }

  /** Пристрій відкрив підписаний канал: «щойно бачений», після перерви — подія `connected`. */
  touchLocalDevice(id: number): void {
    const device = this._devices.findOne({ id, via: 'local' }, { select: ['id', 'userAgent', 'lastSeenAt'] });
    if (device) this._touch(device, 'local');
  }

  private _touch(device: Pick<DeviceEntity, 'id' | 'userAgent' | 'lastSeenAt'>, via: DevicePairingMode): void {
    const now = new Date();
    this._devices.update({ id: device.id }, { lastSeenAt: now.toISOString() });
    const away = device.lastSeenAt ? now.getTime() - Date.parse(device.lastSeenAt) : Infinity;
    if (away > RECONNECT_GAP_MS) this.events$.next({ type: 'connected', via, userAgent: device.userAgent });
  }

  deviceExists(id: number): boolean {
    return this._devices.exists({ id });
  }

  /** Протухлі запити: без відповіді або з відповіддю, яку пристрій так і не забрав. Mac ховає їх сам за `expiresAt`. */
  private _prune() {
    const now = Date.now();
    this._requests = this._requests.filter((request) =>
      request.status === 'pending' ? now - request.createdAt < REQUEST_TTL_MS : now - (request.answeredAt ?? 0) < ANSWER_TTL_MS,
    );
  }
}
