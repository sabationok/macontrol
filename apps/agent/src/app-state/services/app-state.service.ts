import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subject, merge, type Subscription } from 'rxjs';
import { isSetOp, readStatePath } from '@macontrol/contracts';
import type { AppState, GrantState, MacPermission, MacState, StateFull, StatePatch, StatePatchOp, SudoersState, SettingValue, UiScope } from '@macontrol/contracts';
import { MacBridgeService } from '../../mac-bridge/services/mac-bridge.service';
import { MacPermissionsService } from '../../mac-permissions/mac-permissions.service';
import { findSettingKey } from '../../modules/helpers/setting-power';
import { LiveChartsService } from '../../modules/live-charts.service';
import { ModulesService } from '../../modules/modules.service';
import { ServerInfoService } from '../../server-info/services/server-info';
import type { ModuleSessionView } from '../../modules/types/module-sessions-port';
import { diffState } from '../helpers/diff-state';
import { filterStateAt, type SettingScopeOf } from '../helpers/state-scope';

const MAC_PERMISSIONS: readonly MacPermission[] = ['sleepControl', 'thermalRead'];
/**
 * Після кінця сесії воркер ще секунду-дві звітує старий `sleepBlocked`: «сон вимкнено поза сесією» рахуємо лише
 * після цієї паузи, щоб рядок «Повернути сон» не блимав на кожному «Стоп».
 */
const SLEEP_OUTSIDE_GRACE_MS = 5_000;
/** Сесія, що йде (не на паузі): поля фази в стейті. */
const RUNNING = { phase: 'running', pausedAt: null, remainingSeconds: null } as const;

/**
 * AppState — єдиний власник (скіл `sdui` «State, bind, show»): збирає стейт із моста Mac (сесії, система),
 * дозволів і налаштувань модулів, рахує різницю з попереднім і шле її патчем з `rev` +1. Канали (Mac socket,
 * локальний web) беруть звідси повний стейт і патчі, відфільтровані під свій scope. Клієнти нічого не пишуть.
 */
@Injectable()
export class AppStateService implements OnModuleInit, OnModuleDestroy {
  /** Патч з усіма гілками; канал фільтрує його `patchFor`. */
  readonly patches$ = new Subject<StatePatch>();
  private readonly _subscriptions: Subscription[] = [];
  /** Збирається при першому читанні, не в конструкторі: `live()` модулів читає сервіси, яких ще може не бути. */
  private _built: AppState | null = null;
  private _rev = 1;
  /** Коли востаннє бачили сесію Awake (для SLEEP_OUTSIDE_GRACE_MS). */
  private _awakeSeenAt = 0;

  constructor(
    private readonly _bridge: MacBridgeService,
    private readonly _modules: ModulesService,
    private readonly _permissions: MacPermissionsService,
    private readonly _server: ServerInfoService,
    private readonly _charts: LiveChartsService,
  ) {}

  private get _state(): AppState {
    return (this._built ??= this._build());
  }

  onModuleInit() {
    this._subscriptions.push(
      merge(this._bridge.state$, this._modules.settingChanged$, this._modules.dataChanged$, this._modules.overrideChanged$, this._modules.liveChanged$, this._permissions.changed$, this._server.changed$, this._charts.changed$).subscribe(() =>
        this.refresh(),
      ),
    );
  }

  onModuleDestroy() {
    this._subscriptions.forEach((subscription) => subscription.unsubscribe());
  }

  get rev(): number {
    return this._rev;
  }

  /** Повний стейт для `scope`. */
  full(scope: UiScope): StateFull {
    return { rev: this._rev, state: filterStateAt('', this._state, scope, this._settingScope) as AppState };
  }

  /**
   * Той самий патч для `scope`: операції чужих гілок відкинуто, `rev` той самий (порожній патч теж іде — без пропуску).
   * Mac-аппка ще не знає операцій `item.*`: їй масив іде цілком, одним `set` на шлях.
   */
  patchFor(patch: StatePatch, scope: UiScope): StatePatch {
    const whole = new Set<string>();
    const ops = patch.ops.flatMap((op): StatePatchOp[] => {
      if (isSetOp(op)) {
        const value = filterStateAt(op.path, op.value, scope, this._settingScope);
        return value === undefined ? [] : [{ path: op.path, value }];
      }
      if (filterStateAt(op.path, null, scope, this._settingScope) === undefined) return [];
      if (scope === 'mac') {
        if (whole.has(op.path)) return [];
        whole.add(op.path);
        return [{ path: op.path, value: readStatePath(this._state, op.path) }];
      }
      return [op];
    });
    return { rev: patch.rev, ops };
  }

  /** Перезбирає стейт; є різниця — `rev` +1 і патч. */
  refresh() {
    const next = this._build();
    const ops = diffState(this._state, next);
    if (ops.length === 0) return;
    this._built = next;
    this._rev += 1;
    this.patches$.next({ rev: this._rev, ops });
  }

  /** Визначення знайдено без scope — 'all'; не знайдено — null (фільтр сховає гілку). */
  private readonly _settingScope: SettingScopeOf = (module, key) => {
    const settings = this._modules.list().find((item) => item.id === module)?.settings;
    const definition = settings ? findSettingKey(settings, key)?.definition : undefined;
    return definition ? (definition.scope ?? 'all') : null;
  };

  private _build(): AppState {
    const mac = this._bridge.state;
    const now = Date.now();
    if (mac?.active) this._awakeSeenAt = now;
    const settled = now - this._awakeSeenAt > SLEEP_OUTSIDE_GRACE_MS;
    return {
      permissions: this._permissionsState(),
      sessions: this._sessionsState(mac),
      system: systemState(mac, settled),
      server: this._server.state(),
      modules: this._modulesState(),
      ...this._modules.sessionSettingsState(),
      live: this._modules.liveState(),
      dicts: this._modules.dictsState(),
      charts: this._charts.state(),
    };
  }

  /**
   * Сесії веде сервер (standalone) — з нього, разом із паузою; інакше їх веде аппка, і вони лише в стані Mac (паузи
   * там немає).
   */
  private _sessionsState(mac: MacState | null): AppState['sessions'] {
    const awake = this._modules.serverSession('awake');
    const sleeper = this._modules.serverSession('sleep');
    return {
      awake:
        awake !== undefined
          ? awake && { startedAt: awake.startedAt, until: awake.endsAt, ...phaseFields(awake) }
          : mac?.active
            ? { startedAt: mac.startedAt ?? '', until: mac.until, ...RUNNING }
            : null,
      sleeper:
        sleeper !== undefined
          ? sleeper && { startedAt: sleeper.startedAt, sleepAt: sleeper.endsAt, ...phaseFields(sleeper) }
          : mac?.sleepAt
            ? { startedAt: mac.sleepStartedAt ?? mac.sleepAt, sleepAt: mac.sleepAt, ...RUNNING }
            : null,
    };
  }

  private _permissionsState(): AppState['permissions'] {
    const granted = this._permissions.snapshot().granted;
    const access = this._permissions.privacyAccess();
    const system = Object.fromEntries(
      MAC_PERMISSIONS.map((permission): [MacPermission, SudoersState] => [permission, granted.includes(permission) ? 'granted' : 'missing']),
    ) as Record<MacPermission, SudoersState>;
    const grant = (value: string | undefined): GrantState => (value as GrantState | undefined) ?? 'notDetermined';
    return { location: grant(access?.location), bluetooth: grant(access?.bluetooth), system };
  }

  private _modulesState(): AppState['modules'] {
    const modules: Record<string, Record<string, SettingValue>> = {};
    for (const [fullKey, value] of Object.entries(this._modules.settingsSnapshot())) {
      const dot = fullKey.indexOf('.');
      const module = fullKey.slice(0, dot);
      (modules[module] ??= {})[fullKey.slice(dot + 1)] = value;
    }
    return modules;
  }
}

function phaseFields(session: ModuleSessionView) {
  return { phase: session.phase, pausedAt: session.pausedAt, remainingSeconds: session.remainingSeconds };
}

/** `settled` — сесія Awake скінчилась давніше за SLEEP_OUTSIDE_GRACE_MS (або її не було). */
function systemState(mac: MacState | null, settled: boolean): AppState['system'] {
  return {
    online: mac !== null,
    host: mac?.host ?? 'Mac',
    battery: mac?.battery ?? null,
    power: mac?.power ?? 'unknown',
    thermal: mac?.thermal ?? 'nominal',
    lidClosed: mac?.lidClosed ?? false,
    ssid: mac?.ssid ?? null,
    volume: mac?.volume ?? null,
    muted: mac?.muted ?? false,
    brightness: mac?.brightness ?? null,
    sleepBlocked: mac?.sleepBlocked ?? false,
    sleepBlockedOutside: Boolean(mac?.sleepBlocked && !mac.active && settled),
  };
}
