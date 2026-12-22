import type { GuardCommand } from '@macontrol/contracts';
import type { ModuleManifest } from '../types/module-manifest';

/** Скільки і яких аргументів приймає примітив Guard; перевірка тут, щоб хибна декларація не дійшла до воркера. */
const PRIMITIVE_ARGS: Record<GuardCommand['run'], (args: string[]) => boolean> = {
  'pmset.disablesleep': (args) => args.length === 1 && (args[0] === '0' || args[0] === '1'),
  'shortcut.run': (args) => args.length === 1 && /^mc-[a-zA-Z0-9][a-zA-Z0-9-]{0,62}$/.test(args[0]),
  'display.off': (args) => args.length === 0,
  'screen.lock': (args) => args.length === 0,
  'sleep.schedule': (args) => args.length === 0,
  'sleep.cancel': (args) => args.length === 0,
  'volume.restore': (args) => args.length === 0,
  'volume.set': (args) => args.length === 1 && Number.isInteger(Number(args[0])) && Number(args[0]) >= 0 && Number(args[0]) <= 100,
};

/**
 * Перевірка задекларованих частин маніфесту на старті: помилка тут зупиняє запуск агента. Перевіряється лише те, що
 * відоме без запуску модуля (сповіщення і статистика); сторінки й налаштування з getter-ів сюди не входять.
 */
export function validateModuleManifest(module: ModuleManifest): void {
  const fail = (reason: string): never => {
    throw new Error(`Маніфест модуля "${module.id}": ${reason}`);
  };
  const { guardChanges, notifications, stats } = module;
  for (const source of [notifications ?? []].flat()) {
    const types = source.events.map((event) => event.type);
    if (new Set(types).size !== types.length) fail('тип події сповіщень задекларовано двічі');
  }
  const keys = new Set<string>();
  for (const change of guardChanges ?? []) {
    if (!change.key.startsWith(`${module.id}.`) || keys.has(change.key)) fail(`неприпустимий ключ Guard "${change.key}"`);
    keys.add(change.key);
    if (change.timeout) {
      if (!change.timeout.startsWith(`${module.id}.`)) fail(`налаштування таймауту "${change.timeout}" має належати модулю`);
      const settingKey = change.timeout.slice(module.id.length + 1);
      if (!module.settings.some((setting) => setting.key === settingKey)) fail(`налаштування таймауту "${change.timeout}" не задекларовано в модулі`);
    }
    for (const command of [...change.up, ...change.down]) {
      const valid = PRIMITIVE_ARGS[command.run];
      if (!valid) fail(`зміна "${change.key}" має невідомий примітив "${command.run}"`);
      else if (!valid(command.args ?? [])) fail(`зміна "${change.key}": примітив "${command.run}" має хибні аргументи`);
    }
  }
  if (!stats) return;
  const pageOwner = module.navigation === false && module.parent ? module.parent : module.id;
  if (stats.page !== pageOwner && !stats.page.startsWith(`${pageOwner}.`)) fail(`сторінка статистики "${stats.page}" має починатись з id модуля`);
  const chartIds = stats.charts.map((chart) => chart.id);
  if (new Set(chartIds).size !== chartIds.length) fail('id графіка статистики задекларовано двічі');
  for (const chart of stats.charts) {
    if (!chart.id.startsWith(`${stats.page}-`)) fail(`id графіка "${chart.id}" має починатись з id сторінки "${stats.page}"`);
    const namespace = stats.namespaces.find((item) => item.id === chart.namespace);
    if (!namespace) {
      fail(`графік "${chart.id}" читає незадекларований namespace "${chart.namespace}"`);
      continue;
    }
    const declared = new Set((chart.by === 'value' ? namespace.values : namespace.statuses).map((item) => item.key));
    const unknown = (chart.keys ?? []).find((key) => !declared.has(key));
    if (unknown !== undefined) fail(`графік "${chart.id}" показує незадекларований ключ "${unknown}"`);
  }
}
