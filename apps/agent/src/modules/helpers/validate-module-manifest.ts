import type { ModuleManifest } from '../types/module-manifest';
import { checkData } from './manifest-checks/check-data';
import { checkGuardChanges } from './manifest-checks/check-guard-changes';
import { checkMessaging } from './manifest-checks/check-messaging';
import { checkNotifications } from './manifest-checks/check-notifications';
import { checkProxies, moduleProxyIds } from './manifest-checks/check-proxies';
import { checkSettings } from './manifest-checks/check-settings';
import { checkStats } from './manifest-checks/check-stats';
import type { ManifestCheck } from './manifest-checks/manifest-check.types';

/** Перевірки по частинах маніфесту, у порядку виконання. */
const CHECKS: Record<string, ManifestCheck> = {
  notifications: checkNotifications,
  guardChanges: checkGuardChanges,
  messaging: checkMessaging,
  data: checkData,
  proxies: checkProxies,
  stats: checkStats,
};

/**
 * Перевірка задекларованих частин маніфесту на старті: помилка тут зупиняє запуск агента. Перевіряється лише те, що
 * відоме без запуску модуля; сторінки з getter-ів сюди не входять.
 */
export function validateModuleManifest(module: ModuleManifest): void {
  const fail = (reason: string): never => {
    throw new Error(`Маніфест модуля "${module.id}": ${reason}`);
  };
  for (const check of Object.values(CHECKS)) check(module, fail);
}

/** Перевірка всіх маніфестів і того, що спільне між модулями: id модуля, ім'я команди, id проксі. */
export function validateModuleManifests(modules: ModuleManifest[]): void {
  for (const module of modules) validateModuleManifest(module);
  const owners = {
    module: new Map<string, string>(),
    command: new Map<string, string>(),
    proxy: new Map<string, string>(),
  };
  const claim = (kind: keyof typeof owners, key: string, id: string, label: string): void => {
    const first = owners[kind].get(key);
    if (first !== undefined) throw new Error(`${label} "${key}" задекларовано в модулях "${first}" і "${id}"`);
    owners[kind].set(key, id);
  };
  for (const module of modules) {
    claim('module', module.id, module.id, 'id модуля');
    for (const command of module.messaging?.commands ?? []) claim('command', command.name, module.id, 'команду');
    for (const id of moduleProxyIds(module)) claim('proxy', id, module.id, 'проксі');
  }
}

/** Перевірка налаштувань усіх модулів: окремо від решти, бо `settings` буває живим getter-ом і читається лише після старту. */
export function validateModuleSettings(modules: ModuleManifest[]): void {
  for (const module of modules) {
    checkSettings(module, (reason) => {
      throw new Error(`Маніфест модуля "${module.id}": ${reason}`);
    });
  }
}
