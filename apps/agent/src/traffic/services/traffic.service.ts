import { Injectable } from '@nestjs/common';
import { STAT_SUBJECT_NONE, StatGranularity, type TrafficZone, type StatTimeline, type UiChartPeriod, type UiChartPoint } from '@macontrol/contracts';
import { Subject } from 'rxjs';
import { DataStaleEvent } from '../../common/events/data-stale.event';
import { ModuleEventsService } from '../../common/events/module-events.service';
import { counterChartPoints, StatsService, type StatsPeriodWindow } from '../../stats';
import { TRAFFIC_APP_STATS_TTL_MS, TRAFFIC_COSTLY, type TrafficDataName, trafficDataSource, TRAFFIC_FREE, TRAFFIC_IN, TRAFFIC_OUT, TRAFFIC_STAT_NS, TRAFFIC_ZONE_SERIES, TRAFFIC_ZONE_SUBJECT } from '../constants/traffic';
import { TRAFFIC_SETTINGS } from '../constants/traffic-settings';
import { TrafficSettings } from '../traffic.decorators';
import { trafficAppStats } from '../helpers/traffic-app-stats';
import { sumTrafficMetrics } from '../helpers/sum-traffic-metrics';
import type { TrafficProcessCounters, TrafficReport } from '../types/traffic-report.types';
import type { TrafficAppUsage, TrafficBytes, TrafficDays, TrafficTotals } from '../types/traffic-usage.types';

/** Нова вибірка чи зміна мережі зачіпає ці джерела: підсумки, програми й використання лімітів. */
const TRAFFIC_DATA_OVERVIEW: TrafficDataName = 'overview';
const TRAFFIC_DATA_APP: TrafficDataName = 'app';
const TRAFFIC_DATA_LIMITS: TrafficDataName = 'limits';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Скільки програм читати за день: з запасом, щоб програма з лімітом не випала з верхівки. */
const APPS_READ_LIMIT = 200;

/**
 * Трафік програм: з накопичених лічильників процесів (звіт лічильника) рахує дельти й пише їх у статистику
 * (`traffic.apps`), а сторінкам віддає підсумки дня і погодинні точки. Чи мережа дорога, каже воркер
 * (`setCostly`); поки не каже — усе йде як безкоштовне.
 */
@TrafficSettings(TRAFFIC_SETTINGS)
@Injectable()
export class TrafficService {
  /** Прийшов новий звіт або змінилась мережа: живі значення сторінок перераховуються. */
  readonly changed$ = new Subject<void>();
  /** Останні лічильники кожного pid: база для дельт. */
  private _last = new Map<number, TrafficProcessCounters>();
  private _reports = 0;
  private _costly: boolean | null = null;
  private _reportedAt: string | null = null;
  /** Графіки програм: назва → періоди й коли пораховано (`TRAFFIC_APP_STATS_TTL_MS`). */
  private readonly _appStats = new Map<string, { at: number; periods: UiChartPeriod[] }>();

  constructor(
    private readonly _stats: StatsService,
    private readonly _moduleEvents: ModuleEventsService,
  ) {}

  /** Джерела даних змінились: клієнти, що їх дивляться, перезапитують (`data.stale`). Значення в події немає. */
  publishStale(...names: TrafficDataName[]) {
    for (const name of names) this._moduleEvents.publish(DataStaleEvent.type, new DataStaleEvent(trafficDataSource(name)));
  }

  /** Чи поточна мережа дорога; null — невідомо (воркер не каже). */
  get costly(): boolean | null {
    return this._costly;
  }

  /** Коли прийшов останній звіт лічильника; null — жодного (лічильник не підключено). */
  get reportedAt(): string | null {
    return this._reportedAt;
  }

  setCostly(costly: boolean | null) {
    if (costly === this._costly) return;
    this._costly = costly;
    this.changed$.next();
    this.publishStale(TRAFFIC_DATA_OVERVIEW, TRAFFIC_DATA_APP, TRAFFIC_DATA_LIMITS);
  }

  /**
   * Звіт лічильника → дельти по програмах у статистику. Перший звіт після старту — лише база: накопичене до нас
   * не рахуємо, інакше перша година отримала б увесь трафік від запуску програм. Процес, що стартував між звітами,
   * рахується з нуля; pid, якого не було в попередньому звіті без такого доказу, — лише база.
   */
  ingest(report: TrafficReport) {
    const first = this._reports === 0;
    const previousAt = this._reportedAt;
    this._reports++;
    const next = new Map<number, TrafficProcessCounters>();
    const byApp = new Map<string, TrafficBytes>();
    const zoneTotals: Record<TrafficZone, TrafficBytes> = {
      mac: { in: 0, out: 0 },
      lan: { in: 0, out: 0 },
      internet: { in: 0, out: 0 },
    };
    for (const sample of report.processes) {
      const current: TrafficProcessCounters = {
        name: sample.name,
        in: Math.max(0, sample.bytesIn),
        out: Math.max(0, sample.bytesOut),
        sockets: new Map(sample.sockets?.map((socket) => [socket.key, socket])),
      };
      next.set(sample.pid, current);
      if (first) continue;
      const previous = this._last.get(sample.pid);
      const same = previous && previous.name === current.name && current.in >= previous.in && current.out >= previous.out;
      // Невідомий pid рахуємо з нуля лише тоді, коли процес точно стартував після попереднього звіту. Інакше він міг
      // просто не потрапити в попередній звіт, і весь його лічильник від старту записався б як трафік однієї хвилини.
      const fresh = !previous && this._startedSince(sample.startedAt, previousAt);
      if (!same && !fresh) continue;
      const delta = same ? { in: current.in - previous.in, out: current.out - previous.out } : { in: current.in, out: current.out };
      if (!delta.in && !delta.out) continue;
      const internet = { in: 0, out: 0 };
      let remainingIn = delta.in;
      let remainingOut = delta.out;
      for (const [key, socket] of current.sockets) {
        const lastSocket = previous?.sockets.get(key);
        const socketIn = socket.bytesIn - (lastSocket?.bytesIn ?? 0);
        const socketOut = socket.bytesOut - (lastSocket?.bytesOut ?? 0);
        if (socketIn < 0 || socketOut < 0) continue;
        const zone = socket.zone === 'internet' ? internet : zoneTotals[socket.zone];
        zone.in += socketIn;
        zone.out += socketOut;
        remainingIn -= socketIn;
        remainingOut -= socketOut;
      }
      internet.in += Math.max(0, remainingIn);
      internet.out += Math.max(0, remainingOut);
      zoneTotals.internet.in += internet.in;
      zoneTotals.internet.out += internet.out;
      if (!internet.in && !internet.out) continue;
      const app = byApp.get(current.name) ?? { in: 0, out: 0 };
      app.in += internet.in;
      app.out += internet.out;
      byApp.set(current.name, app);
    }
    this._last = next;
    this._reportedAt = report.at;
    const at = new Date(report.at);
    const seriesKey = this._costly ? TRAFFIC_COSTLY : TRAFFIC_FREE;
    for (const [name, bytes] of byApp) {
      this._stats.increment({ namespace: TRAFFIC_STAT_NS, seriesKey, at, metrics: { [name]: { [TRAFFIC_IN]: bytes.in, [TRAFFIC_OUT]: bytes.out } } });
    }
    for (const zone of Object.keys(TRAFFIC_ZONE_SERIES) as TrafficZone[]) {
      const bytes = zoneTotals[zone];
      if (!bytes.in && !bytes.out) continue;
      this._stats.increment({
        namespace: TRAFFIC_STAT_NS,
        subjectType: TRAFFIC_ZONE_SUBJECT,
        seriesKey: TRAFFIC_ZONE_SERIES[zone],
        at,
        metrics: { total: { [TRAFFIC_IN]: bytes.in, [TRAFFIC_OUT]: bytes.out } },
      });
    }
    this.changed$.next();
    this.publishStale(TRAFFIC_DATA_OVERVIEW, TRAFFIC_DATA_APP, TRAFFIC_DATA_LIMITS);
  }

  /** Процес стартував після `since`; без часу старту (процес root, старий воркер) — невідомо, тож ні. */
  private _startedSince(startedAt: string | null | undefined, since: string | null): boolean {
    if (!startedAt || !since) return false;
    return Date.parse(startedAt) >= Date.parse(since);
  }

  /** Сьогодні і вчора за локальним днем Mac. */
  days(now = new Date()): TrafficDays {
    const [yesterday, today] = this._stats.localDays({ namespace: TRAFFIC_STAT_NS, subjectType: STAT_SUBJECT_NONE }, 2, now);
    const [costlyYesterday, costlyToday] = this._stats.localDays({ namespace: TRAFFIC_STAT_NS, subjectType: STAT_SUBJECT_NONE, seriesKey: TRAFFIC_COSTLY }, 2, now);
    const totals = (all: typeof today, costly: typeof today): TrafficTotals => {
      const sum = sumTrafficMetrics(all.metrics);
      const costlySum = sumTrafficMetrics(costly.metrics);
      return { ...sum, costly: costlySum.in + costlySum.out };
    };
    return { today: totals(today, costlyToday), yesterday: totals(yesterday, costlyYesterday) };
  }

  /** Програми за сьогодні, від найбільшої. */
  apps(now = new Date()): TrafficAppUsage[] {
    const all = this._today(now);
    const costly = this._today(now, TRAFFIC_COSTLY);
    return all.values
      .map((name) => {
        const statuses = all.totals[name] ?? {};
        const costlyStatuses = costly.totals[name] ?? {};
        return {
          name,
          in: statuses[TRAFFIC_IN] ?? 0,
          out: statuses[TRAFFIC_OUT] ?? 0,
          costly: (costlyStatuses[TRAFFIC_IN] ?? 0) + (costlyStatuses[TRAFFIC_OUT] ?? 0),
        };
      })
      .sort((a, b) => b.in + b.out - (a.in + a.out));
  }

  /** Графік програми за періоди; перечитує статистику не частіше `TRAFFIC_APP_STATS_TTL_MS`. */
  appStats(name: string, now = Date.now()): UiChartPeriod[] {
    const cached = this._appStats.get(name);
    if (cached && now - cached.at < TRAFFIC_APP_STATS_TTL_MS) return cached.periods;
    const periods = trafficAppStats(this._stats, name, new Date(now));
    this._appStats.set(name, { at: now, periods });
    return periods;
  }

  /** Прийнято і віддано по бакетах вікна: дві серії графіка. */
  points(window: StatsPeriodWindow): UiChartPoint[] {
    const timeline = this._stats.timeline({ namespace: TRAFFIC_STAT_NS, subjectType: STAT_SUBJECT_NONE, granularity: window.granularity, from: window.from, to: window.to });
    return counterChartPoints(timeline, 'status', { [TRAFFIC_IN]: 'Прийнято', [TRAFFIC_OUT]: 'Віддано' });
  }

  private _today(now: Date, seriesKey?: string): StatTimeline {
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const to = new Date(from.getTime() + DAY_MS);
    return this._stats.timeline({ namespace: TRAFFIC_STAT_NS, subjectType: STAT_SUBJECT_NONE, granularity: StatGranularity.HOUR, from, to, limit: APPS_READ_LIMIT, ...(seriesKey ? { seriesKey } : {}) });
  }
}
