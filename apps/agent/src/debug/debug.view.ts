import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { Subject, type Observable, type Subscription } from 'rxjs';
import type { UiMasterDetailItem, UiPage, UiScope } from '@macontrol/contracts';
import { AppStateService } from '../app-state/services/app-state.service';
import { DataStaleEvent } from '../common/events/data-stale.event';
import { ModuleEventsService } from '../common/events/module-events.service';
import { UiModuleView } from '../modules/declarations';
import { DEBUG_DATA, debugDataSource, type DebugDataName } from './constants/debug-data';
import { menuItem } from '../modules/helpers/menu-item';
import { DEBUG_AUDIENCES_EVERY_MS, DEBUG_MODULE } from './constants/debug';
import { DebugDataSource, DebugUiModule } from './debug.decorators';
import { stripDebugState } from './helpers/strip-debug-branch';
import { buildDebugPages } from './pages/debug-pages';
import { DebugRecorderService, type DebugLiveRecord } from './services/debug-recorder.service';
import { DebugSessionsService } from './services/debug-sessions.service';

const action = (name: string, params?: Record<string, string | number>) => ({ module: DEBUG_MODULE, name, ...(params ? { params } : {}) });
/** Клієнти, чий трафік бачить лише Mac: стан Mac-аппки несе гілки scope mac (код сполучення). */
const MAC_ONLY_CLIENTS = new Set(['mac', 'worker']);
const ARROW = { in: '→', out: '←' } as const;

/**
 * Модуль «Debug» (owner, 2026-12-10): сервер — єдиний журнал. Сторінки Події / Стейт / Сторінки (з індексом) у своїй групі
 * меню; стан запису — у `debug.live` і `debug.view.session`, записи і стейт аудиторій — джерела `debug.records.*` і `debug.audiences.*`.
 */
@DebugUiModule({
  title: 'Debug',
  description: 'Що сервер отримав і надіслав кожному клієнту, стейт і сторінки, як їх бачить клієнт.',
  icon: { symbol: 'ladybug', tone: 'orange' },
})
@Injectable()
export class DebugView extends UiModuleView implements OnModuleInit, OnModuleDestroy {
  private readonly _audiencesChanged$ = new Subject<void>();
  private _audiences: Partial<Record<UiScope, unknown>> = {};
  private _audiencesTimer?: NodeJS.Timeout;
  private readonly _subscriptions: Subscription[] = [];
  override readonly liveChanged$: Observable<void>;

  constructor(
    private readonly _sessions: DebugSessionsService,
    private readonly _recorder: DebugRecorderService,
    private readonly _moduleRef: ModuleRef,
    private readonly _events: ModuleEventsService,
  ) {
    super();
    this.liveChanged$ = this._sessions.changed$;
  }

  /** Записи журналу і стейт аудиторій: за запитом вузла, не в стейті. Трафік Mac-аппки і аудиторії — лише Mac. */
  @DebugDataSource(DEBUG_DATA.recordsLocal)
  recordsLocal() {
    return { items: this._recorder.recent.filter((record) => !MAC_ONLY_CLIENTS.has(record.client)).map(toItem) };
  }

  @DebugDataSource(DEBUG_DATA.recordsMac, 'mac')
  recordsMac() {
    return { items: this._recorder.recent.map(toItem) };
  }

  @DebugDataSource(DEBUG_DATA.audiencesLocal, 'mac')
  audiencesLocal() {
    return { value: this._audiences.local ?? null };
  }

  @DebugDataSource(DEBUG_DATA.audiencesAll, 'mac')
  audiencesAll() {
    return { value: this._audiences.all ?? null };
  }

  private _stale(...names: DebugDataName[]) {
    for (const name of names) this._events.publish(DataStaleEvent.type, new DataStaleEvent(debugDataSource(name)));
  }

  onModuleInit() {
    this._subscriptions.push(
      this._recorder.recorded$.subscribe(() => this._stale(DEBUG_DATA.recordsLocal, DEBUG_DATA.recordsMac)),
      this._audiencesChanged$.subscribe(() => this._stale(DEBUG_DATA.audiencesLocal, DEBUG_DATA.audiencesAll)),
    );
    // Стейт інших аудиторій рахуємо лише поки йде запис і не частіше, ніж раз на кілька секунд.
    this._audiencesTimer = setInterval(() => this._refreshAudiences(), DEBUG_AUDIENCES_EVERY_MS).unref();
  }

  onModuleDestroy() {
    for (const subscription of this._subscriptions) subscription.unsubscribe();
    clearInterval(this._audiencesTimer);
  }

  override pages(): UiPage[] {
    return buildDebugPages();
  }

  /** `debug.live`: який клієнт зараз записується. */
  override live(): Record<string, unknown> {
    return { recording: this._sessions.recording() };
  }

  /** `debug.view`: рядок сесії з діями. */
  override view(): Record<string, unknown> {
    const active = this._sessions.active[0] ?? null;
    return {
      session: {
        status: active ? { label: `Іде до ${new Date(active.endsAt).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })}`, tone: 'green' } : { label: 'Вимкнено', tone: 'gray' },
        actions: active
          ? [menuItem('debug-stop', 'Зупинити', action('stop'), { variant: 'danger', scope: 'local' }), menuItem('debug-clear', 'Очистити', action('clear'), { scope: 'local' })]
          : [
              menuItem('debug-start', 'Почати', action('start', { client: 'all', minutes: 60 }), { variant: 'accent', scope: 'local' }),
              // Воркер шле стан часто: його stdin / stdout — окрема сесія, не частина «усіх».
              menuItem('debug-start-worker', 'Воркер', action('start', { client: 'worker', minutes: 15 }), { scope: 'local' }),
            ],
      },
    };
  }

  private _refreshAudiences() {
    const on = this._sessions.active.length > 0;
    if (!on) {
      if (Object.keys(this._audiences).length === 0) return;
      this._audiences = {};
      this._audiencesChanged$.next();
      return;
    }
    const state = this._moduleRef.get(AppStateService, { strict: false });
    this._audiences = { local: stripDebugState(state.full('local').state), all: stripDebugState(state.full('all').state) };
    this._audiencesChanged$.next();
  }
}

/** Рядок «Подій»: напрям і назва, клієнт · канал · час, статус і мс праворуч; JSON — у деталях. */
function toItem(record: DebugLiveRecord): UiMasterDetailItem {
  const value = [record.status, record.durationMs !== null ? `${record.durationMs} мс` : null].filter((part) => part !== null).join(' · ');
  return {
    id: String(record.seq),
    label: `${ARROW[record.direction]} ${record.name}`,
    hint: `${record.client} · ${record.channel} · ${record.at.slice(11, 23)}`,
    ...(value ? { value } : {}),
    chip: record.kind,
    ...(record.kind === 'error' || (record.status ?? 0) >= 400 ? { tone: 'red' as const } : {}),
    data: { client: record.client, channel: record.channel, kind: record.kind },
    detail: {
      at: record.at,
      client: record.client,
      channel: record.channel,
      direction: record.direction,
      kind: record.kind,
      name: record.name,
      correlationId: record.correlationId,
      status: record.status,
      durationMs: record.durationMs,
      size: record.size,
      truncated: record.truncated,
      payload: record.payload,
    },
  };
}
