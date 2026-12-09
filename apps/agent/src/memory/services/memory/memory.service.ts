import { HttpStatus, Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subject, type Subscription } from 'rxjs';
import { UiNotifyService } from '../../../app-state/services/ui-notify.service';
import { API_ERROR_CODES, AppException } from '../../../common/app-exception';
import { AGENT_CONFIG, type AgentConfig } from '../../../config/agent-config';
import { MacWorkerService } from '../../../mac-worker/mac-worker.service';
import type { ModuleSource } from '../../../modules/types/module-source';
import { SettingsService } from '../../../settings/settings.service';
import { TelegramNotificationsService } from '../../../telegram/notifications';
import { MEMORY_EVENTS_KEEP_DAYS, MEMORY_EVENTS_SHOWN, MEMORY_MODULE, MEMORY_QUIT_GRACE_SECONDS, MEMORY_STALE_MS, MEMORY_TREND_WINDOW_MS } from '../../constants/memory';
import { MEMORY_NOTIFICATION, type MemoryNotificationType } from '../../constants/memory-notifications';
import { MEMORY_OFF, MEMORY_SETTING, MEMORY_SETTINGS } from '../../constants/memory-settings';
import { CreateMemoryEventDto } from '../../dto/create-memory-event.dto';
import { appTrend, type AppPoint } from '../../helpers/app-trend';
import { formatGb } from '../../helpers/format-gb';
import { memoryGroupOpenable } from '../../helpers/memory-group-live';
import { memorySampleFromReport } from '../../helpers/memory-sample-from-report';
import { PRESSURE_GENITIVE, PRESSURE_LABEL, pressureRank } from '../../helpers/pressure';
import { MemoryEventsRepository } from '../../repositories/memory-events.repository';
import type { MemoryEventKind } from '../../types/memory-event.types';
import type { MemoryApp, MemoryPressure, MemorySample } from '../../types/memory-sample.types';
import type { MemoryClosePolicy, MemoryView } from '../../types/memory-view.types';

const SOURCE_LABEL: Record<ModuleSource, string> = { mac: 'Mac', web: 'Web UI', telegram: 'Telegram' };

/**
 * «Памʼять»: бере звіт воркера (`memory`: тиск, зайнято, своп, хто найбільше їсть), пише події в історію і
 * попереджає месенджери за налаштуваннями модуля. Сам нічого не закриває: лише кнопка «Закрити…» власника, яку
 * виконує воркер (`quitApp`).
 */
@Injectable()
export class MemoryService implements OnModuleInit, OnModuleDestroy {
  /** Змінились живі значення (новий замір, подія): стейт перезбирається. */
  readonly changed$ = new Subject<void>();
  /** Змінився набір програм у «Найбільше їдять»: у кожної свій вузол з кнопкою, тож сторінка перебудовується. */
  readonly structureChanged$ = new Subject<void>();
  private readonly _logger = new Logger(MemoryService.name);
  private _subscription: Subscription | null = null;
  /** Звіт застарів (воркер не працює чи ще не вміє `memory`): замір прибирається. */
  private _staleTimer: NodeJS.Timeout | null = null;
  private _sample: MemorySample | null = null;
  private _topSignature = '';
  /** Ключ програми → заміри за вікно тренду. `swap` — окремий ряд для свопу. */
  private readonly _points = new Map<string, AppPoint[]>();
  private readonly _swapPoints: AppPoint[] = [];
  /** Коли тиск піднявся вище норми і який найвищий був за цей підйом. */
  private _elevatedSince: number | null = null;
  private _elevatedMax: MemoryPressure = 'normal';
  private _warnedAt: string | null = null;
  /** Ключ попередження (`pressure`, `swap`, `app:<key>`) → коли востаннє надіслано, мс. */
  private readonly _lastNotified = new Map<string, number>();
  private _events: MemoryView['events'] = [];

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _repo: MemoryEventsRepository,
    private readonly _settings: SettingsService,
    private readonly _notifications: TelegramNotificationsService,
    private readonly _worker: MacWorkerService,
    private readonly _uiNotify: UiNotifyService,
  ) {}

  onModuleInit() {
    this._repo.delete({ occurredBefore: new Date(Date.now() - MEMORY_EVENTS_KEEP_DAYS * 86_400_000).toISOString() });
    this._loadEvents();
    this._subscription = this._worker.memory$.subscribe((report) => this._onReport(memorySampleFromReport(report, new Date())));
  }

  onModuleDestroy() {
    this._subscription?.unsubscribe();
    if (this._staleTimer) clearTimeout(this._staleTimer);
  }

  view(): MemoryView {
    const trends: MemoryView['trends'] = {};
    for (const app of this._sample?.top ?? []) trends[app.key] = appTrend(this._points.get(app.key) ?? []);
    return { sample: this._sample, trends, warnedAt: this._warnedAt, swapTrend: appTrend(this._swapPoints), events: this._events };
  }

  /** Програми з останнього заміру: з них сторінка будує вузли «Найбільше їдять». */
  top(): MemoryApp[] {
    return this._sample?.top ?? [];
  }

  /** Як закривати: скільки чекати мʼякого закриття і чи потім примусово (налаштування `close.*`). */
  closePolicy(): MemoryClosePolicy {
    const wait = Number(this._setting(MEMORY_SETTING.closeWait));
    return { waitSeconds: Number.isFinite(wait) && wait > 0 ? wait : MEMORY_QUIT_GRACE_SECONDS, force: this._setting(MEMORY_SETTING.closeForce) !== 'false' };
  }

  /**
   * «Закрити…»: воркер закриває програму мʼяко (⌘Q) і чекає `close.wait` секунд; з `close.force` потім примусово,
   * без нього лише мʼяко. Сам MaControl і процеси поза програмами не закриваються.
   */
  async closeApp(key: string, source: ModuleSource): Promise<void> {
    const app = this.top().find((candidate) => candidate.key === key);
    if (!app) throw new AppException(API_ERROR_CODES.invalidCommand, 'Цієї програми вже немає в списку');
    if (app.self || !app.bundlePath) throw new AppException(API_ERROR_CODES.invalidCommand, `${app.title} закрити не можна`);
    if (!this._config.standalone) throw new AppException(API_ERROR_CODES.macOffline, 'Закривати програми вміє лише нова аппка MaControl', HttpStatus.SERVICE_UNAVAILABLE);
    const { waitSeconds, force } = this.closePolicy();
    // `value` — через скільки секунд примусово; 0 — лише мʼяко (воркер чекає ті самі секунди й відповідає).
    const result = await this._worker.run('quitApp', force ? waitSeconds : 0, app.bundlePath, (waitSeconds + 5) * 1000);
    if (!result.ok) {
      const unsupported = result.error?.startsWith('unknown action') === true;
      this._logger.warn(`quitApp ${app.title}: ${result.error ?? 'failed'}`);
      throw new AppException(
        API_ERROR_CODES.internal,
        unsupported ? 'Цей воркер ще не вміє закривати програми: оновіть MaControl' : `Не вдалося закрити ${app.title}`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    this._record('closed', app, `закрито з ${SOURCE_LABEL[source]}`);
    this._uiNotify.notify({ kind: 'success', title: `${app.title} закрито` });
    if (this._sample) this._setSample({ ...this._sample, top: this._sample.top.filter((candidate) => candidate.key !== key) });
  }

  private _onReport(sample: MemorySample) {
    if (this._staleTimer) clearTimeout(this._staleTimer);
    this._staleTimer = setTimeout(() => this._setSample(null), MEMORY_STALE_MS);
    this._staleTimer.unref();
    this._track(sample);
    this._evaluate(sample);
    this._setSample(sample);
  }

  private _setSample(sample: MemorySample | null) {
    this._sample = sample;
    const signature = (sample?.top ?? [])
      .map((app) => `${app.key}:${app.self}:${app.bundlePath !== null}:${app.groups.filter(memoryGroupOpenable).map((group) => group.key).join(',')}`)
      .join('|');
    if (signature !== this._topSignature) {
      this._topSignature = signature;
      this.structureChanged$.next();
    }
    this.changed$.next();
  }

  /** Заміри для трендів: лише за вікно, лише програми, що зараз у списку. */
  private _track(sample: MemorySample) {
    const now = Date.parse(sample.at);
    const since = now - MEMORY_TREND_WINDOW_MS;
    const keys = new Set(sample.top.map((app) => app.key));
    for (const key of [...this._points.keys()]) if (!keys.has(key)) this._points.delete(key);
    for (const app of sample.top) {
      const points = (this._points.get(app.key) ?? []).filter((point) => point.at >= since);
      points.push({ at: now, bytes: app.bytes });
      this._points.set(app.key, points);
    }
    while (this._swapPoints.length > 0 && this._swapPoints[0].at < since) this._swapPoints.shift();
    this._swapPoints.push({ at: now, bytes: sample.swapUsedBytes });
  }

  private _evaluate(sample: MemorySample) {
    const now = Date.parse(sample.at);
    this._evaluatePressure(sample, now);
    this._evaluateBigApps(sample, now);
    this._evaluateSwap(sample, now);
  }

  /** Підйом тиску — подія і попередження з порогу «З якого рівня»; повернення до норми — подія з тривалістю. */
  private _evaluatePressure(sample: MemorySample, now: number) {
    const level = sample.pressure;
    const top = sample.top.find((app) => !app.self) ?? null;
    if (level === 'normal') {
      if (this._elevatedSince !== null) {
        const minutes = Math.max(1, Math.round((now - this._elevatedSince) / 60_000));
        this._record('pressure', top, `після ${minutes} хв ${PRESSURE_GENITIVE[this._elevatedMax]}`, sample);
      }
      this._elevatedSince = null;
      this._elevatedMax = 'normal';
      this._warnedAt = null;
      this._lastNotified.delete('pressure');
      return;
    }
    const rose = pressureRank(level) > pressureRank(this._elevatedMax);
    if (this._elevatedSince === null) this._elevatedSince = now;
    if (rose) this._elevatedMax = level;
    const threshold = this._setting(MEMORY_SETTING.alertLevel);
    const wanted = threshold !== MEMORY_OFF && pressureRank(level) >= pressureRank(threshold as MemoryPressure);
    // Новий підйом — завжди сповіщення (якщо поріг дозволяє); той самий рівень — не частіше за «Повторювати».
    const sent = wanted && (rose || this._due('pressure', now)) && this._send(level === 'red' ? MEMORY_NOTIFICATION.pressureRed : MEMORY_NOTIFICATION.pressureYellow, 'pressure', now, {
      title: `${level === 'red' ? '🟥' : '🟨'} Тиск на памʼять: ${PRESSURE_LABEL[level]}`,
      body: top ? `Найбільше їсть ${top.title}: ${formatGb(top.bytes)}` : undefined,
      fields: { pressure: level, used: formatGb(sample.usedBytes), swap: formatGb(sample.swapUsedBytes) },
    });
    if (sent) this._warnedAt = sample.at;
    if (rose) this._record('pressure', top, sent ? 'попередження надіслано' : null, sample);
  }

  /** Програма більша за «Програма більша за»: попередження не частіше за «Повторювати» на кожну програму. */
  private _evaluateBigApps(sample: MemorySample, now: number) {
    const limit = this._setting(MEMORY_SETTING.bigApp);
    if (limit === MEMORY_OFF) return;
    const bytes = Number(limit) * 1024 ** 3;
    for (const app of sample.top) {
      if (app.self || app.bytes < bytes) continue;
      const sent = this._due(`app:${app.key}`, now) && this._send(MEMORY_NOTIFICATION.bigApp, `app:${app.key}`, now, {
        title: `🐘 ${app.title} їсть ${formatGb(app.bytes)}`,
        body: `Більше за ${limit} ГБ. Закрити можна на сторінці «Памʼять».`,
        fields: { app: app.title, size: formatGb(app.bytes), processes: app.processes },
      });
      if (sent) this._record('bigApp', app, 'попередження надіслано', sample);
    }
  }

  /** Своп заповнений на «Своп заповнений на» відсотків. */
  private _evaluateSwap(sample: MemorySample, now: number) {
    const limit = this._setting(MEMORY_SETTING.swapAlert);
    if (limit === MEMORY_OFF || sample.swapTotalBytes <= 0) return;
    const percent = (sample.swapUsedBytes / sample.swapTotalBytes) * 100;
    if (percent < Number(limit)) {
      this._lastNotified.delete('swap');
      return;
    }
    const sent = this._due('swap', now) && this._send(MEMORY_NOTIFICATION.swapFull, 'swap', now, {
      title: `💾 Своп заповнений на ${Math.round(percent)}%`,
      body: `${formatGb(sample.swapUsedBytes)} з ${formatGb(sample.swapTotalBytes)}: macOS скидає на диск те, що не влазить у памʼять.`,
      fields: { used: formatGb(sample.swapUsedBytes), total: formatGb(sample.swapTotalBytes) },
    });
    if (sent) this._record('swapFull', sample.top.find((app) => !app.self) ?? null, 'попередження надіслано', sample);
  }

  /** Минуло «Повторювати не частіше» з останнього попередження цього ключа. */
  private _due(key: string, now: number): boolean {
    const last = this._lastNotified.get(key);
    return last === undefined || now - last >= Number(this._setting(MEMORY_SETTING.repeat)) * 60_000;
  }

  /** Шле подію в месенджери; чи її приймати, вирішує кожен месенджер сам (перемикач на «Сповіщеннях»). */
  private _send(type: MemoryNotificationType, key: string, now: number, message: { title: string; body?: string; fields: Record<string, string | number> }): boolean {
    this._lastNotified.set(key, now);
    this._notifications.notify({ source: MEMORY_MODULE, type, ...message });
    return true;
  }

  private _record(kind: MemoryEventKind, app: MemoryApp | null, note: string | null, sample: MemorySample | null = this._sample) {
    const dto: CreateMemoryEventDto = {
      occurredAt: sample?.at ?? new Date().toISOString(),
      kind,
      pressure: sample?.pressure ?? 'normal',
      appTitle: app?.title ?? null,
      appBytes: app?.bytes ?? null,
      note,
    };
    this._repo.create(dto);
    this._loadEvents();
  }

  private _loadEvents() {
    this._events = this._repo.findMany({ pagination: { limit: MEMORY_EVENTS_SHOWN } }, { order: { occurredAt: 'DESC', id: 'DESC' } });
  }

  /** Збережене значення або за замовчуванням з визначення. */
  private _setting(key: string): string {
    const stored = this._settings.get(MEMORY_MODULE, key);
    return String(stored ?? MEMORY_SETTINGS.find((setting) => setting.key === key)?.default);
  }
}
