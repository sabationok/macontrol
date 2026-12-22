import type { ManifestCheck } from './manifest-check.types';

export const checkNotifications: ManifestCheck = (module, fail) => {
  for (const source of [module.notifications ?? []].flat()) {
    const types = source.events.map((event) => event.type);
    if (new Set(types).size !== types.length) fail('тип події сповіщень задекларовано двічі');
  }
};
