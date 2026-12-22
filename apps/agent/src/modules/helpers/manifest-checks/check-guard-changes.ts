import type { GuardCommand } from '@macontrol/contracts';
import type { ManifestCheck } from './manifest-check.types';

/** Скільки і яких аргументів приймає примітив Guard; перевірка тут, щоб хибна декларація не дійшла до воркера. */
const PRIMITIVE_ARGS: Record<GuardCommand['run'], (args: string[]) => boolean> = {
  'pmset.disablesleep': (args) => args.length === 1 && (args[0] === '0' || args[0] === '1'),
  'shortcut.run': (args) => args.length === 1 && /^mc-[a-zA-Z0-9][a-zA-Z0-9-]{0,62}$/.test(args[0]),
  'display.off': (args) => args.length === 0,
  'screen.lock': (args) => args.length === 0,
  'sleep.schedule': (args) => args.length === 0,
  'sleep.cancel': (args) => args.length === 0,
  'volume.restore': (args) => args.length === 0,
  'media.pause': (args) => args.length === 0,
  'volume.set': (args) => args.length === 1 && Number.isInteger(Number(args[0])) && Number(args[0]) >= 0 && Number(args[0]) <= 100,
};

export const checkGuardChanges: ManifestCheck = (module, fail) => {
  const keys = new Set<string>();
  for (const change of module.guardChanges ?? []) {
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
};
