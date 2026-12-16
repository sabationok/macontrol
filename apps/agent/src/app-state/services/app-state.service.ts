import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subject, merge, type Subscription } from 'rxjs';
import { isSetOp, readStatePath } from '@macontrol/contracts';
import type { AppState, MacState, StateFull, StatePatch, SettingDefinition, StatePatchOp, UiScope } from '@macontrol/contracts';
import { MacBridgeService } from '../../mac-bridge/services/mac-bridge.service';
import { PermissionsMacModule } from '../../mac-permissions/permissions.mac-module';
import { MacPermissionsService } from '../../mac-permissions/mac-permissions.service';
import { LiveChartsService } from '../../modules/live-charts.service';
import { ModulesService } from '../../modules/modules.service';
import { NoticesService } from '../../notices';
import { ServerInfoService } from '../../server-info/services/server-info';
import { powerSourceOf } from '../../modules/helpers/setting-power';
import { stateKeyOf } from '../../modules/helpers/state-tree';
import { diffState } from '../helpers/diff-state';
import { dottedKeyModeOf, guardDottedKeys } from '../helpers/guard-dotted-keys';
import { filterStateAt, type SettingScopeOf } from '../helpers/state-scope';

/**
 * Після кінця сесії воркер ще секунду-дві звітує старий `sleepBlocked`: «сон вимкнено поза сесією» рахуємо лише
 * після цієї паузи, щоб рядок «Повернути сон» не блимав на кожному «Стоп».
 */
const SLEEP_OUTSIDE_GRACE_MS = 5_000;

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
  private readonly _logger = new Logger(AppStateService.name);
  private readonly _droppedDotted = new Set<string>();
  /** Коли востаннє бачили сесію Awake (для SLEEP_OUTSIDE_GRACE_MS). */
  private _awakeSeenAt = 0;

  constructor(
    private readonly _bridge: MacBridgeService,
    private readonly _modules: ModulesService,
    private readonly _permissions: MacPermissionsService,
    private readonly _permissionsManifest: PermissionsMacModule,
    private readonly _server: ServerInfoService,
    private readonly _charts: LiveChartsService,
    private readonly _notices: NoticesService,
  ) {}

  private get _state(): AppState {
    return (this._built ??= this._build());
  }

  onModuleInit() {
    this._subscriptions.push(
      merge(this._bridge.state$, this._modules.settingChanged$, this._modules.dataChanged$, this._modules.overrideChanged$, this._modules.liveChanged$, this._permissions.changed$, this._server.changed$, this._charts.changed$, this._notices.changed$).subscribe(() =>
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

  /** Ключі налаштувань за гілкою модуля (`mac` → `system`): будується раз, модулі статичні. */
  private _definitions: Map<string, SettingDefinition[]> | null = null;

  /**
   * Scope налаштування за шляхом у гілці (`<m>.settings.<key>`). Точний ключ визначення; шлях глибше за ключ
   * (`duration.ac`, `events.ending.awake.on`) — найдовший ключ-префікс; шлях вище за ключі (`stop`) — контейнер, його
   * діти фільтруються окремо ('all'). Нічого не знайдено — null (fail closed: фільтр поставить `mac`).
   */
  private readonly _settingScope: SettingScopeOf = (branch, key) => {
    this._definitions ??= new Map(this._modules.list().map((module) => [stateKeyOf(module), module.settings]));
    const definitions = this._definitions.get(branch) ?? [];
    let best: SettingDefinition | undefined;
    for (const definition of definitions) {
      if ((key === definition.key || key.startsWith(`${definition.key}.`)) && (!best || definition.key.length > best.key.length)) best = definition;
    }
    if (best) return best.scope ?? 'all';
    return definitions.some((definition) => definition.key.startsWith(`${key}.`)) ? 'all' : null;
  };

  /**
   * Складає стейт: гілки модулів (`ModulesService.moduleBranches`), реєстр `sessions.active`, спільні предмети (`mac`,
   * `permissions`), `server`, `notices`. Гілки модулів не знають одна про одну: спільне додається тут.
   */
  private _build(): AppState {
    const mac = this._bridge.state;
    const now = Date.now();
    if (mac?.active) this._awakeSeenAt = now;
    const settled = now - this._awakeSeenAt > SLEEP_OUTSIDE_GRACE_MS;
    const branches = this._modules.moduleBranches();
    // Складена форма перевіряється типами контракту й дампом (docs/state-shape-spec.md «Як переносимо»), не тут.
    const state = {
      ...branches,
      sessions: { active: branches.awake?.session ? 'awake' : branches.sleep?.session ? 'sleep' : null },
      mac: {
        ...branches.mac,
        online: mac !== null,
        host: mac?.host ?? 'Mac',
        power: { battery: mac?.battery ?? null, source: powerSourceOf(mac) },
        thermal: mac?.thermal ?? 'nominal',
        lid: { closed: mac?.lidClosed ?? false },
        network: { wifi: { ssid: mac?.ssid ?? null } },
        display: { brightness: mac?.brightness ?? null },
        sleep: { blockedBy: sleepBlockedBy(mac, settled) },
      },
      permissions: { ...branches.permissions, ...this._permissionsManifest.grants() },
      server: { ...this._server.state(), banners: this._modules.pageBanners() },
      notices: this._notices.state(),
    } as unknown as AppState;
    // Writer guard: ключ з крапкою в стейті — помилка (поза production) або відкинутий ключ з одним логом на шлях.
    return guardDottedKeys(state, dottedKeyModeOf(process.env.MACONTROL_STAGE), (path) => this._logger.error(`State key with a dot dropped: ${path}`), this._droppedDotted);
  }
}

/**
 * Хто тримає сон: `awake` — сесія (або щойно скінчилась), `other` — сон лишився вимкненим поза сесією (`settled` —
 * сесія скінчилась давніше за SLEEP_OUTSIDE_GRACE_MS), `null` — сон не вимкнено.
 */
function sleepBlockedBy(mac: MacState | null, settled: boolean): 'awake' | 'other' | null {
  if (!mac?.sleepBlocked) return null;
  return !mac.active && settled ? 'other' : 'awake';
}
