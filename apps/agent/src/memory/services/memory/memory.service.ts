import { HttpStatus, Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Subject, Subscription } from 'rxjs';
import { UiNotifyService } from '../../../app-state/services/ui-notify.service';
import { API_ERROR_CODES, AppException } from '../../../common/app-exception';
import { AGENT_CONFIG, type AgentConfig } from '../../../config/agent-config';
import { MacWorkerService } from '../../../mac-worker/mac-worker.service';
import type { ModuleSource } from '../../../modules/types/module-source';
import { SettingsService } from '../../../settings/settings.service';
import { ModuleEventsService } from '../../../common/events/module-events.service';
import { DataStaleEvent } from '../../../common/events/data-stale.event';
import { ModuleNotifyEvent } from '../../../common/events/module-notify.event';
import { TelegramNoticeDedupeService } from '../../../telegram/notifications';
import { gaugeChartPoints, statGaugeAverage, statPeriodStart, StatsService } from '../../../stats';
import { MEMORY_REPORT_INTERVAL_MS, StatGranularity, type MemoryFastReport, type MemoryPlan, type MemoryReportPressure, type SettingValue, type UiChartPeriod } from '@macontrol/contracts';
import { MEMORY_DATA, memoryDataSource, type MemoryDataName, MEMORY_APP_REST_SERIES, MEMORY_APP_STAT_NS, MEMORY_APP_STATS_TTL_MS, MEMORY_EVENTS_KEEP_DAYS, MEMORY_EVENTS_SHOWN, MEMORY_GROUP_STAT_NS, MEMORY_MODULE, MEMORY_OTHERS_TITLE, MEMORY_QUIT_GRACE_SECONDS, MEMORY_ROW_STAT_NS, MEMORY_STALE_MS, MEMORY_TOTAL_SERIES, MEMORY_TOTAL_STAT_NS, MEMORY_TRACK_MIN_BYTES, MEMORY_TREND_WINDOW_MS, memoryGroupSeriesKey, memoryRowSeriesKey } from '../../constants/memory';
import { MEMORY_NOTIFICATION, MEMORY_NOTIFICATIONS, type MemoryNotificationType } from '../../constants/memory-notifications';
import { MemoryNotifications, MemorySettings, MemoryStatus } from '../../memory.decorators';
import type { StatusFields } from '../../../modules/types/module-manifest';
import { MEMORY_ALERT_DISABLED, MEMORY_SETTING, MEMORY_SETTINGS } from '../../constants/memory-settings';
import { memoryAppCpuStats, memoryAppStats, memoryCpuTotalStats, memoryGroupStats, memorySwapStats, memoryTotalStats } from '../../helpers/memory-app-stats';
import { CreateMemoryEventDto } from '../../dto/create-memory-event.dto';
import { appTrend, type AppPoint } from '../../helpers/app-trend';
import { formatGb } from '../../helpers/format-gb';
import { memoryGroupRows, type MemoryRowTrend } from '../../helpers/memory-group-view';
import { isCompleteMemorySample, memorySampleFromReport } from '../../helpers/memory-sample-from-report';
import { PRESSURE_GENITIVE, PRESSURE_LABEL, pressureRank } from '../../helpers/pressure';
import { MemoryEventsRepository } from '../../repositories/memory-events.repository';
import type { MemoryEventKind } from '../../types/memory-event.types';
import type { MemoryApp, MemoryPressure, MemorySample } from '../../types/memory-sample.types';
import type { MemoryClosePolicy, MemoryView } from '../../types/memory-view.types';

const PRESSURE_RANK: Record<MemoryReportPressure, number> = { normal: 0, warning: 1, critical: 2 };

const TOTAL_FIELDS = {
  usedBytes: 'used', cachedBytes: 'cache', compressedBytes: 'compressed', wiredBytes: 'wired',
  freeBytes: 'free', swapUsedBytes: 'swap.used', swapTotalBytes: 'swap.total',
} as const;

const SOURCE_LABEL: Record<ModuleSource, string> = { mac: 'Mac', web: 'Web UI', telegram: 'Telegram' };

/**
 * «Ресурси» (памʼять і процесор): бере звіт воркера (`memory`: тиск, зайнято, своп, хто найбільше їсть), пише події в історію і
 * попереджає месенджери за налаштуваннями модуля. Сам нічого не закриває: лише кнопка «Закрити…» власника, яку
 * виконує воркер (`quitApp`).
 */
@MemorySettings(MEMORY_SETTINGS)
@MemoryNotifications(MEMORY_NOTIFICATIONS)
@Injectable()
export class MemoryService implements OnModuleInit, OnModuleDestroy {
  /** Змінились живі значення (новий замір, подія): стейт перезбирається. */
  readonly changed$ = new Subject<void>();
  private readonly _logger = new Logger(MemoryService.name);
  private readonly _subscription = new Subscription();
  private _tracking = true;
  private _pressure: MemoryReportPressure = 'normal';
  private _spike: string | undefined;
  /** Звіт застарів (воркер не працює чи ще не вміє `memory`): замір прибирається. */
  private _staleTimer: NodeJS.Timeout | null = null;
  private _sample: MemorySample | null = null;
  /** Останній звіт процесора воркера: лише читається для рядка «Процесор» огляду, нічиєї гілки стейту не пише. */
  private _cpu: MemoryView['cpu'] = null;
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
  /** Графіки програм: ключ → періоди й коли пораховано (`MEMORY_APP_STATS_TTL_MS`). */
  private _totalStats: { at: number; periods: UiChartPeriod[] } | null = null;
  private _cpuStats: { at: number; periods: UiChartPeriod[] } | null = null;
  private _swapStats: { at: number; periods: UiChartPeriod[] } | null = null;
  private readonly _groupStats = new Map<string, { at: number; periods: UiChartPeriod[] }>();
  private readonly _appStats = new Map<string, { at: number; periods: UiChartPeriod[] }>();
  private readonly _appCpuStats = new Map<string, { at: number; periods: UiChartPeriod[] }>();
  private readonly _rowTrends = new Map<string, { at: number; trend: MemoryRowTrend | null }>();

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _repo: MemoryEventsRepository,
    private readonly _settings: SettingsService,
    private readonly _moduleEvents: ModuleEventsService,
    private readonly _dedupe: TelegramNoticeDedupeService,
    private readonly _worker: MacWorkerService,
    private readonly _uiNotify: UiNotifyService,
    private readonly _stats: StatsService,
  ) {}

  onModuleInit() {
    this._repo.delete({ occurredBefore: new Date(Date.now() - MEMORY_EVENTS_KEEP_DAYS * 86_400_000).toISOString() });
    this._loadEvents();
    this._subscription.add(this._worker.memory$.subscribe((report) => {
      if (!this._tracking) return;
      if (report.spike && report.spike.id === this._spike) {
        this._spike = undefined;
        this.configureTracking();
      }
      const sample = memorySampleFromReport(report, new Date());
      if (isCompleteMemorySample(sample)) this._onReport(sample);
    }));
    this._subscription.add(this._worker.memoryFast$.subscribe((report) => this._onFastReport(report)));
    this._subscription.add(this._worker.cpu$.subscribe(({ total, cores }) => {
      this._cpu = { total, cores };
      if (this._tracking && Number.isFinite(total)) {
        this._stats.recordGaugeSample({ namespace: MEMORY_TOTAL_STAT_NS, seriesKey: MEMORY_TOTAL_SERIES, at: new Date(), values: { cpu: total } });
      }
      this._publishStale(MEMORY_DATA.overview);
    }));
    this.configureTracking();
  }

  onModuleDestroy() {
    this._subscription.unsubscribe();
    if (this._staleTimer) clearTimeout(this._staleTimer);
  }

  configureTracking() {
    this._tracking = this._setting(MEMORY_SETTING.planEnabled) !== false;
    if (!this._tracking) {
      this._pressure = 'normal';
      this._spike = undefined;
      if (this._staleTimer) clearTimeout(this._staleTimer);
      if (this._sample) this._setSample(null);
    }
    const attention = this._pressure !== 'normal';
    const watch = String(this._setting(MEMORY_SETTING.planWatch))
      .split(/[,\n]/).map((entry) => entry.trim()).filter(Boolean);
    const config: MemoryPlan = {
      fastMs: attention ? 2_000 : 5_000,
      fullMs: attention ? 5_000 : MEMORY_REPORT_INTERVAL_MS,
      watch,
      spike: this._spike,
    };
    this._worker.configurePlugin({ id: MEMORY_MODULE, enabled: this._tracking, config });
  }

  /** /status → `memory`: тиск, зайнято і своп. */
  @MemoryStatus()
  status(): StatusFields | null {
    const { sample } = this.view();
    if (!sample) return null;
    return { pressure: sample.pressure, used: formatGb(sample.usedBytes), swap: formatGb(sample.swapUsedBytes) };
  }

  view(): MemoryView {
    const trends: MemoryView['trends'] = {};
    for (const app of this._sample?.top ?? []) trends[app.key] = appTrend(this._points.get(app.key) ?? []);
    return { sample: this._sample, trends, warnedAt: this._warnedAt, swapTrend: appTrend(this._swapPoints), events: this._events, cpu: this._cpu };
  }

  /** Програми з останнього заміру: з них сторінка будує вузли «Найбільше їдять». */
  top(): MemoryApp[] {
    return this._sample?.top ?? [];
  }

  /** Фільтр «Найбільше їдять» (налаштування `top.*`): скільки програм (null — усі) і від якого розміру, байти. */
  topFilter(): { count: number | null; minBytes: number } {
    const count = this._setting(MEMORY_SETTING.topCount);
    const min = Number(this._setting(MEMORY_SETTING.topMin));
    return { count: typeof count === 'number' && count > 0 ? count : null, minBytes: Number.isFinite(min) ? min * 1024 ** 3 : 0 };
  }

  /** Графік програми за періоди; перечитує статистику не частіше `MEMORY_APP_STATS_TTL_MS`. */
  appStats(key: string, now = Date.now()): UiChartPeriod[] {
    const cached = this._appStats.get(key);
    if (cached && now - cached.at < MEMORY_APP_STATS_TTL_MS) return cached.periods;
    const periods = memoryAppStats(this._stats, key, new Date(now));
    this._appStats.set(key, { at: now, periods });
    return periods;
  }

  /** Графік процесора програми за періоди; той самий TTL. */
  appCpuStats(key: string, now = Date.now()): UiChartPeriod[] {
    const cached = this._appCpuStats.get(key);
    if (cached && now - cached.at < MEMORY_APP_STATS_TTL_MS) return cached.periods;
    const periods = memoryAppCpuStats(this._stats, key, new Date(now));
    this._appCpuStats.set(key, { at: now, periods });
    return periods;
  }

  /** Графік усієї памʼяті за періоди; той самий TTL, що й у програм. */
  totalStats(now = Date.now()): UiChartPeriod[] {
    if (this._totalStats && now - this._totalStats.at < MEMORY_APP_STATS_TTL_MS) return this._totalStats.periods;
    const periods = memoryTotalStats(this._stats, new Date(now));
    this._totalStats = { at: now, periods };
    return periods;
  }

  /** Графік процесора всього Мака за періоди; той самий TTL. */
  cpuStats(now = Date.now()): UiChartPeriod[] {
    if (this._cpuStats && now - this._cpuStats.at < MEMORY_APP_STATS_TTL_MS) return this._cpuStats.periods;
    const periods = memoryCpuTotalStats(this._stats, new Date(now));
    this._cpuStats = { at: now, periods };
    return periods;
  }

  /** Графік свопу за періоди; той самий TTL. */
  swapStats(now = Date.now()): UiChartPeriod[] {
    if (this._swapStats && now - this._swapStats.at < MEMORY_APP_STATS_TTL_MS) return this._swapStats.periods;
    const periods = memorySwapStats(this._stats, new Date(now));
    this._swapStats = { at: now, periods };
    return periods;
  }

  groupStats(appKey: string, groupKey: string, now = Date.now()): UiChartPeriod[] {
    const key = memoryGroupSeriesKey(appKey, groupKey);
    const cached = this._groupStats.get(key);
    if (cached && now - cached.at < MEMORY_APP_STATS_TTL_MS) return cached.periods;
    const periods = memoryGroupStats(this._stats, appKey, groupKey, new Date(now));
    this._groupStats.set(key, { at: now, periods });
    return periods;
  }

  rowTrend(appKey: string, groupKey: string, rowId: string, now = Date.now()): MemoryRowTrend | null {
    const seriesKey = memoryRowSeriesKey(appKey, groupKey, rowId);
    const cached = this._rowTrends.get(seriesKey);
    if (cached && now - cached.at < MEMORY_APP_STATS_TTL_MS) return cached.trend;

    const granularity = StatGranularity.MINUTE;
    const minute = 60_000;
    const current = statPeriodStart(new Date(now), granularity).getTime();
    const timeline = this._stats.timeline({
      namespace: MEMORY_ROW_STAT_NS,
      seriesKey,
      granularity,
      from: new Date(current - 59 * minute),
      to: new Date(current + minute),
    });
    const points = gaugeChartPoints({
      ...timeline,
      points: timeline.points.filter((point) => statGaugeAverage(point.metrics, 'bytes') !== null),
    }, 'bytes');
    const trend = points.length < 2 ? null : {
      fromBytes: points[0].value,
      toBytes: points[points.length - 1].value,
      peakBytes: Math.max(...points.map((point) => point.value)),
    };
    this._rowTrends.set(seriesKey, { at: now, trend });
    return trend;
  }

  /** Як закривати: скільки чекати мʼякого закриття і чи потім примусово (налаштування `close.*`). */
  closePolicy(): MemoryClosePolicy {
    const wait = Number(this._setting(MEMORY_SETTING.closeWait));
    return { waitSeconds: Number.isFinite(wait) && wait > 0 ? wait : MEMORY_QUIT_GRACE_SECONDS, force: this._setting(MEMORY_SETTING.closeForce) !== false };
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

  /** Загальні показники пишемо лише з memory.fast, навіть коли тиск не змінився. */
  private _onFastReport(report: MemoryFastReport) {
    if (!this._tracking) return;
    const values: Record<string, number> = {};
    for (const key of Object.keys(TOTAL_FIELDS) as (keyof typeof TOTAL_FIELDS)[]) {
      const value = report[key];
      if (value !== undefined && Number.isFinite(value) && !report.unavailable?.includes(key)) {
        values[TOTAL_FIELDS[key]] = value;
      }
    }
    const pressure = report.unavailable?.includes('pressure') ? undefined : report.pressure;
    if (pressure && Number.isFinite(PRESSURE_RANK[pressure])) values.pressure = PRESSURE_RANK[pressure];
    if (Object.keys(values).length) {
      const at = report.sampledAt && !report.unavailable?.includes('sampledAt') ? Date.parse(report.sampledAt) : NaN;
      this._stats.recordGaugeSample({
        namespace: MEMORY_TOTAL_STAT_NS, seriesKey: MEMORY_TOTAL_SERIES,
        at: Number.isFinite(at) ? new Date(at) : new Date(), values,
      });
    }
    if (!pressure || values.pressure === undefined || pressure === this._pressure) return;
    if (PRESSURE_RANK[pressure] > PRESSURE_RANK[this._pressure]) this._spike = randomUUID();
    this._pressure = pressure;
    this.configureTracking();
  }

  private _onReport(sample: MemorySample) {
    if (this._staleTimer) clearTimeout(this._staleTimer);
    this._staleTimer = setTimeout(() => this._setSample(null), MEMORY_STALE_MS);
    this._staleTimer.unref();
    this._track(sample);
    const at = new Date(sample.at);
    for (const [key, cached] of this._rowTrends) {
      if (at.getTime() - cached.at >= MEMORY_APP_STATS_TTL_MS) this._rowTrends.delete(key);
    }
    // Ті самі кеші графіків програм і груп: протухлі записи не копляться, поки список довгий.
    for (const cache of [this._appStats, this._appCpuStats, this._groupStats]) {
      for (const [key, cached] of cache) if (at.getTime() - cached.at >= MEMORY_APP_STATS_TTL_MS) cache.delete(key);
    }
    let restBytes = 0;
    let restCpu: number | null = null;
    for (const app of sample.top) {
      // Дрібні програми не мають серій: їх сума — одна серія `rest`, щоб довгий список не роздував історію.
      // Процесор пишемо полем `cpu` тієї ж серії, що й памʼять, лише коли воркер його прислав (повний скан).
      if (app.bytes >= MEMORY_TRACK_MIN_BYTES) this._stats.recordGaugeSample({ namespace: MEMORY_APP_STAT_NS, seriesKey: app.key, at, values: { bytes: app.bytes, ...(app.cpu !== null ? { cpu: app.cpu } : {}) } });
      else {
        restBytes += app.bytes;
        if (app.cpu !== null) restCpu = (restCpu ?? 0) + app.cpu;
      }
      for (const group of app.groups) {
        if (group.title === MEMORY_OTHERS_TITLE) continue;
        this._stats.recordGaugeSample({ namespace: MEMORY_GROUP_STAT_NS, seriesKey: memoryGroupSeriesKey(app.key, group.key), at, values: { bytes: group.bytes } });
        for (const row of memoryGroupRows(group)) {
          this._stats.recordGaugeSample({ namespace: MEMORY_ROW_STAT_NS, seriesKey: memoryRowSeriesKey(app.key, group.key, row.id), at, values: { bytes: row.bytes } });
        }
      }
    }
    if (restBytes > 0) this._stats.recordGaugeSample({ namespace: MEMORY_APP_STAT_NS, seriesKey: MEMORY_APP_REST_SERIES, at, values: { bytes: restBytes, ...(restCpu !== null ? { cpu: restCpu } : {}) } });
    this._evaluate(sample);
    this._setSample(sample);
  }

  private _setSample(sample: MemorySample | null) {
    this._sample = sample;
    this.changed$.next();
    // Новий замір: змінились усі джерела, що з нього рахуються (історія подій — окремо, у `_record`).
    for (const name of [MEMORY_DATA.overview, MEMORY_DATA.app, MEMORY_DATA.group]) this._publishStale(name);
  }

  private _publishStale(name: MemoryDataName) {
    this._moduleEvents.publish(DataStaleEvent.type, new DataStaleEvent(memoryDataSource(name)));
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
    const wanted = threshold !== MEMORY_ALERT_DISABLED && pressureRank(level) >= pressureRank(threshold as MemoryPressure);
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
    if (typeof limit !== 'number') return;
    const bytes = limit * 1024 ** 3;
    for (const app of sample.top) {
      if (app.self || app.bytes < bytes) continue;
      const sent = this._due(`app:${app.key}`, now) && this._send(MEMORY_NOTIFICATION.bigApp, `app:${app.key}`, now, {
        title: `🐘 ${app.title} їсть ${formatGb(app.bytes)}`,
        body: `Більше за ${limit} ГБ. Закрити можна на сторінці «Ресурси».`,
        fields: { app: app.title, size: formatGb(app.bytes), processes: app.processes },
      });
      if (sent) this._record('bigApp', app, 'попередження надіслано', sample);
    }
  }

  /** Своп заповнений на «Своп заповнений на» відсотків. */
  private _evaluateSwap(sample: MemorySample, now: number) {
    const limit = this._setting(MEMORY_SETTING.swapAlert);
    if (typeof limit !== 'number' || sample.swapTotalBytes <= 0) return;
    const percent = (sample.swapUsedBytes / sample.swapTotalBytes) * 100;
    if (percent < limit) {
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
    // Те саме попередження після рестарту: «Повторювати не частіше» переживає його (SQLite), у журнал воно теж не йде.
    const dedupe = { key: `${MEMORY_MODULE}.${type}|${key}`, windowSec: Number(this._setting(MEMORY_SETTING.repeat)) * 60 };
    if (this._dedupe.isRecent(dedupe, now)) return false;
    this._moduleEvents.notify(new ModuleNotifyEvent({ source: MEMORY_MODULE, type, ...message, dedupe }));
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
    this._publishStale(MEMORY_DATA.events);
  }

  private _loadEvents() {
    this._events = this._repo.findMany({ pagination: { limit: MEMORY_EVENTS_SHOWN } }, { order: { occurredAt: 'DESC', id: 'DESC' } });
  }

  /** Збережене значення або за замовчуванням з визначення. */
  private _setting(key: string): SettingValue {
    const stored = this._settings.get(MEMORY_MODULE, key);
    return stored !== undefined ? stored : (MEMORY_SETTINGS.find((setting) => setting.key === key)?.default ?? null);
  }
}
