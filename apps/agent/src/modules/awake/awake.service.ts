import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { map, merge, type Subscription } from 'rxjs';
import { SESSION_ENDING_NOTIFICATIONS } from '../../session-ending/constants/session-ending-notifications';
import { DataStaleEvent } from '../../common/events/data-stale.event';
import { ModuleEventsService } from '../../common/events/module-events.service';
import { LogsService } from '../../logs/logs.service';
import { SessionsService } from '../../sessions/sessions.service';
import { AwakeDataSource, AwakeGuardChanges, AwakeMessaging, AwakeNotifications, AwakePermissions, AwakeSettings, AwakeStatus } from './awake.decorators';
import { AWAKE_CHANGES } from './constants/awake-guard-changes';
import { AWAKE_DATA, awakeDataSource } from './constants/awake-data';
import { AWAKE_MESSAGING } from './constants/awake-messaging';
import { AWAKE_SETTINGS } from './constants/awake-settings';
import { LOG_QUERY_LIMIT, TRACKING_HISTORY_LIMIT } from './constants/session-limits';
import { awakeStatus } from './helpers/awake-status';
import { awakeHistoryLive } from './pages/history-page';
import { awakeLogLive } from './pages/log-page';
import type { ModuleContext } from '../types/module-manifest';

/**
 * What Awake serves: its settings, system permissions, messaging, guard changes, the history and log data sources and
 * the /status fields. The history and log live in `SessionsService` and `LogsService`, which are shared tables, so
 * Awake's own service owns the declarations and tells clients when those sources go stale.
 */
@AwakePermissions(['sleepControl', 'thermalRead'])
@AwakeSettings(AWAKE_SETTINGS)
@AwakeMessaging(AWAKE_MESSAGING)
// Shared warning source of Awake and Sleeper with saved keys `events.ending.*`.
@AwakeNotifications(SESSION_ENDING_NOTIFICATIONS)
@AwakeGuardChanges(Object.values(AWAKE_CHANGES))
@Injectable()
export class AwakeService implements OnModuleInit, OnModuleDestroy {
  private _stale?: Subscription;

  constructor(
    private readonly _sessions: SessionsService,
    private readonly _logs: LogsService,
    private readonly _events: ModuleEventsService,
  ) {}

  /** New session or log record: the source changed, clients that watch it ask again. */
  onModuleInit() {
    this._stale = merge(
      this._sessions.changed$.pipe(map(() => AWAKE_DATA.history)),
      this._logs.changed$.pipe(map(() => AWAKE_DATA.log)),
    ).subscribe((name) => this._events.publish(DataStaleEvent.type, new DataStaleEvent(awakeDataSource(name))));
  }

  onModuleDestroy() {
    this._stale?.unsubscribe();
  }

  /** Session history: a source the page node asks for itself (`awake.history`), not in the state. */
  @AwakeDataSource(AWAKE_DATA.history)
  history() {
    return { items: awakeHistoryLive(this._sessions.findMany({ pagination: { limit: TRACKING_HISTORY_LIMIT } }), new Date()) };
  }

  @AwakeDataSource(AWAKE_DATA.log)
  log() {
    return { items: awakeLogLive(this._logs.findMany({ pagination: { limit: LOG_QUERY_LIMIT } }), new Date()) };
  }

  @AwakeStatus()
  status(ctx: ModuleContext) {
    return awakeStatus(ctx.mac);
  }
}
