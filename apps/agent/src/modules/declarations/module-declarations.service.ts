import { Inject, Injectable } from '@nestjs/common';
import { DiscoveryIndexService } from '@my-nestjs-kit/discovery';
import type { SettingDefinition, UiDataQuery } from '@macontrol/contracts';
import type { ModuleManifest, ModuleContext, StatusFields } from '../types/module-manifest';
import type { ModuleDataSource } from '../types/module-data';
import { DATA_SOURCE, type DataSourceOptions } from './data-source.decorator';
import { GUARD_CHANGES } from './guard-changes.decorator';
import { MESSAGING, NOTIFICATIONS, type NotificationsFactory, type NotificationsValue } from './messaging.decorator';
import { PERMISSIONS } from './permissions.decorator';
import { PROXIES, type ProxiesFactory, type ProxyDeclaration } from './proxies.decorator';
import { SETTINGS, type SettingsFactory } from './settings.decorator';
import { STATUS } from './status.decorator';
import { UI_MODULE, type UiModuleOptions } from './ui-module.decorator';
import { UI_VIEW_FIELDS, UI_VIEW_METHODS } from './ui-module-view';

/** Class capabilities keyed by module id (the owner). */
const OWNER_CAPABILITIES = [SETTINGS, PERMISSIONS, MESSAGING, NOTIFICATIONS, GUARD_CHANGES, PROXIES] as const;

/**
 * The one reader of module declarations: builds, per module id, an object of the `ModuleManifest` shape from the discovery
 * index, so the consumers of `MODULE_MANIFESTS` keep working while modules move to roles.
 * TODO(cleanup): D2 — the `ModuleManifest` shape and this adapter go when every consumer reads the index itself.
 */
@Injectable()
export class ModuleDeclarationsService {
  constructor(@Inject(DiscoveryIndexService) private readonly _index: DiscoveryIndexService) {}

  /** Every declared module, in the order of the index. Read it only after the declaring providers were created. */
  modules(): ModuleManifest[] {
    const ids = this._index.owners(UI_MODULE);
    this._checkOwners(new Set(ids));
    return ids.map((id) => this.module(id));
  }

  module(id: string): ModuleManifest {
    const options = this._index.get<UiModuleOptions>(UI_MODULE, id)?.value;
    if (!options) throw new Error(`Module "${id}" has no @UiModule`);
    const view = this._index.get(UI_MODULE, id)!.instance as Record<string, unknown>;
    const own = <V>(capability: string) => this._index.get<V>(capability, id)?.value;
    const module: Record<string, unknown> = {
      id,
      title: options.title,
      icon: options.icon,
      permissions: own(PERMISSIONS) ?? [],
    };
    this._setSettings(module, id);
    for (const key of ['stateKey', 'parent', 'description', 'navigation', 'navigationSections'] as const) {
      if (options[key] !== undefined) module[key] = options[key];
    }
    const proxies = this._index.get<readonly ProxyDeclaration[] | ProxiesFactory>(PROXIES, id);
    if (proxies) module.proxies = typeof proxies.value === 'function' ? proxies.value(proxies.instance as object) : proxies.value;
    for (const [key, capability] of [['guardChanges', GUARD_CHANGES], ['messaging', MESSAGING]] as const) {
      const value = own(capability);
      if (value !== undefined) module[key] = value;
    }
    const notifications = this._index.get<NotificationsValue | NotificationsFactory>(NOTIFICATIONS, id);
    const notified = typeof notifications?.value === 'function' ? notifications.value(notifications.instance as object) : notifications?.value;
    if (notified !== undefined) module.notifications = notified;
    const data = this._dataSources(id);
    if (data.length > 0) module.data = data;
    const status = this._index.method<(ctx: ModuleContext) => StatusFields | null>(STATUS, id);
    if (status) module.status = status;
    for (const name of UI_VIEW_METHODS) {
      const method = view[name];
      if (typeof method === 'function') module[name] = method.bind(view);
    }
    for (const name of UI_VIEW_FIELDS) {
      if (view[name] !== undefined) module[name] = view[name];
    }
    return module as unknown as ModuleManifest;
  }

  /**
   * Static settings are a plain value; a factory derives them from other declarations, which do not change after boot,
   * so it runs once on the first read and the result stays (runtime data goes through `dict`, not into a definition).
   */
  private _setSettings(module: Record<string, unknown>, id: string) {
    const declared = this._index.get<readonly SettingDefinition[] | SettingsFactory>(SETTINGS, id);
    if (typeof declared?.value !== 'function') {
      module.settings = declared?.value ?? [];
      return;
    }
    const { value, instance } = declared as { value: SettingsFactory; instance: object };
    Object.defineProperty(module, 'settings', {
      enumerable: true,
      configurable: true,
      get() {
        const built = value(instance);
        Object.defineProperty(module, 'settings', { value: built, enumerable: true, writable: true, configurable: true });
        return built;
      },
    });
  }

  private _dataSources(id: string): ModuleDataSource[] {
    const prefix = `${id}.`;
    return this._index
      .methodKeys(DATA_SOURCE)
      .filter((key) => key.startsWith(prefix))
      .map((key) => ({
        name: key.slice(prefix.length),
        scope: this._index.methodOptions<DataSourceOptions>(DATA_SOURCE, key)?.scope ?? 'all',
        build: (query: UiDataQuery) => this._index.method<(query: UiDataQuery) => unknown>(DATA_SOURCE, key)!(query),
      }));
  }

  /** A declaration for a module that has no `@UiModule`, or a data source / status key of none, fails the start. */
  private _checkOwners(ids: ReadonlySet<string>) {
    for (const capability of OWNER_CAPABILITIES) {
      for (const owner of this._index.owners(capability)) {
        if (!ids.has(owner)) throw new Error(`@${capability} declared for module "${owner}", which has no @UiModule`);
      }
    }
    for (const key of this._index.methodKeys(STATUS)) {
      if (!ids.has(key)) throw new Error(`status "${key}" belongs to a module that has no @UiModule`);
    }
    for (const key of this._index.methodKeys(DATA_SOURCE)) {
      if (![...ids].some((id) => key.startsWith(`${id}.`))) throw new Error(`data source "${key}" belongs to a module that has no @UiModule`);
    }
  }
}
