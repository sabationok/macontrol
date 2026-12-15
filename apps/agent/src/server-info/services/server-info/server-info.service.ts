import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { loadavg } from 'node:os';
import { Subject, Subscription } from 'rxjs';
import { StatGranularity, type CpuReport, type ServerInfo, type ServerProcessState, type ServerStats, type ServerUsage } from '@macontrol/contracts';
import { AGENT_CONFIG, type AgentConfig } from '../../../config/agent-config';
import { MacBridgeService } from '../../../mac-bridge/services/mac-bridge.service';
import { MacWorkerService } from '../../../mac-worker/mac-worker.service';
import { flattenStatTotals, StatsService } from '../../../stats';
import { METRIC_KEYS, METRICS_TRACKING, type MetricKind } from '../../../modules/mac/constants/mac-settings';
import { SettingsService } from '../../../settings/settings.service';
import {
  MAC_CPU_STAT_NS,
  SERVER_LOAD_STAT_NS,
  SERVER_MEMORY_STAT_NS,
  SERVER_REQUESTS_STAT_NS,
  SERVER_STARTS_STAT_NS,
  SERVER_THERMAL_STAT_NS,
} from '../../constants/server-stats';
import { ServerChartsService } from '../server-charts';
import { readWebInfo } from '../../helpers/read-web-info';

/** Як часто слати знімок і писати заміри: навантаження і нова публікація вебу змінюються без подій. */
const SERVER_INFO_INTERVAL_MS = 10_000;
/** Рівень нагріву для графіка: від норми до критичного. */
const THERMAL_LEVEL = { nominal: 0, fair: 1, serious: 2, critical: 3 } as const;
/** Заміри читають графіки «Година» (хвилини), «Сьогодні» (години), 7 і 30 днів (дні). */
const GAUGE_GRANULARITIES = [StatGranularity.MINUTE, StatGranularity.HOUR, StatGranularity.DAY];

/** Стан самого процесу агента, окремо від його бізнес-логіки: гілка `server` в AppState для всіх клієнтів. */
@Injectable()
export class ServerInfoService implements OnModuleInit, OnModuleDestroy {
  /** Новий замір: AppState перезбирає гілку `server`. */
  readonly changed$ = new Subject<void>();
  private _state: ServerProcessState | null = null;
  private readonly _startedAt = new Date().toISOString();
  private _timer?: NodeJS.Timeout;
  /** Точка відліку CPU: споживання рахуємо між знімками. Живе число «Сервера»; у статистику процесор пише воркер. */
  private _cpu = { usage: process.cpuUsage(), at: process.hrtime.bigint() };
  private _cpuSubscription?: Subscription;

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _bridge: MacBridgeService,
    private readonly _worker: MacWorkerService,
    private readonly _stats: StatsService,
    private readonly _charts: ServerChartsService,
    private readonly _settings: SettingsService,
  ) {}

  onModuleInit() {
    this._stats.increment({
      namespace: SERVER_STARTS_STAT_NS,
      granularities: [StatGranularity.MINUTE, StatGranularity.HOUR, StatGranularity.DAY, StatGranularity.MONTH],
      metrics: { start: { count: 1 } },
    });
    this._push();
    this._timer = setInterval(() => this._push(), SERVER_INFO_INTERVAL_MS);
    this._cpuSubscription = this._worker.cpu$.subscribe((report) => this._recordCpu(report));
  }

  onModuleDestroy() {
    clearInterval(this._timer);
    this._cpuSubscription?.unsubscribe();
  }

  /** Останній замір для AppState; до першого — свіжий. */
  state(): ServerProcessState {
    if (!this._state) {
      const { pid, node, stage, startedAt, usage, ports } = this.snapshot();
      this._state = { pid, node, stage, startedAt, usage, ports };
    }
    return this._state;
  }

  snapshot(): ServerInfo {
    const { port, httpPort, tailnetPort, stage, webPublishedDir, webDir } = this._config;
    return {
      pid: process.pid,
      node: process.version,
      stage,
      startedAt: this._startedAt,
      usage: this._usage(),
      ports: { https: port, http: httpPort, tailnet: tailnetPort },
      web: readWebInfo(webPublishedDir, webDir),
      stats: this._serverStats(),
    };
  }

  /** Запити за шляхом і класом відповіді, старти: сьогодні (UTC) / за весь час. */
  private _serverStats(): ServerStats {
    const starts = flattenStatTotals(this._stats.totals({ namespace: SERVER_STARTS_STAT_NS }));
    return {
      requests: this._stats.totals({ namespace: SERVER_REQUESTS_STAT_NS }),
      starts: { today: starts.today.start ?? 0, total: starts.total.start ?? 0 },
    };
  }

  private _usage(): ServerUsage {
    const now = process.hrtime.bigint();
    const usage = process.cpuUsage(this._cpu.usage);
    const elapsedUs = Number(now - this._cpu.at) / 1000;
    this._cpu = { usage: process.cpuUsage(), at: now };
    const { rss, heapUsed } = process.memoryUsage();
    const cpu = elapsedUs > 0 ? Math.round(((usage.user + usage.system) / elapsedUs) * 1000) / 10 : 0;
    return { cpu, rss, heapUsed, load: Math.round(loadavg()[0] * 100) / 100 };
  }

  /**
   * Знімок у Mac-аппку щоразу (живі цифри «Сервера»); кожен замір у stats-рушій — лише коли дозволяє його власне
   * налаштування (процесор, пам'ять, навантаження, нагрів): вимкнено, поки йде сесія Awake чи таймер Sleeper, або завжди.
   */
  private _push() {
    const snapshot = this.snapshot();
    const { pid, node, stage, startedAt, usage, ports } = snapshot;
    this._state = { pid, node, stage, startedAt, usage, ports };
    this.changed$.next();
    const { rss, heapUsed, load } = snapshot.usage;
    if (this._recording('memory')) this._stats.recordGaugeSample({ namespace: SERVER_MEMORY_STAT_NS, granularities: GAUGE_GRANULARITIES, values: { rss, heap: heapUsed } });
    if (this._recording('load')) this._stats.recordGaugeSample({ namespace: SERVER_LOAD_STAT_NS, granularities: GAUGE_GRANULARITIES, values: { load } });
    const thermal = this._bridge.state?.thermal;
    if (thermal && this._recording('thermal')) this._stats.recordGaugeSample({ namespace: SERVER_THERMAL_STAT_NS, granularities: GAUGE_GRANULARITIES, values: { level: THERMAL_LEVEL[thermal] } });
    // Графіки освіжаються, лише коли хоч один замір записано (процесор — у `_recordCpu`).
    if ((['memory', 'load', 'thermal'] as MetricKind[]).some((kind) => this._recording(kind))) this._charts.tick();
  }

  /** Звіт процесора від воркера: весь Mac і частини MaControl у статистику, коли це дозволяє налаштування. */
  private _recordCpu({ total, macontrol }: CpuReport) {
    if (!this._recording('cpu')) return;
    const { server, worker, app } = macontrol;
    this._stats.recordGaugeSample({ namespace: MAC_CPU_STAT_NS, granularities: GAUGE_GRANULARITIES, values: { total, server, worker, app } });
    this._charts.tick();
  }

  /** Чи писати цей замір зараз: його налаштування «Завжди», або «Лише під час сесії» і йде сесія (Awake, Sleeper). */
  private _recording(kind: MetricKind): boolean {
    const mode = this._settings.get('system', METRIC_KEYS[kind]) ?? METRICS_TRACKING.session;
    if (mode === METRICS_TRACKING.always) return true;
    if (mode === METRICS_TRACKING.disabled) return false;
    const mac = this._bridge.state;
    return mac?.active === true || !!mac?.sleepAt;
  }
}
