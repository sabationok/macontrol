import type { ModuleRef } from '@nestjs/core';
import { MODULE_MANIFESTS, type ModuleManifest } from '../../../modules/types/module-manifest';
import type { TelegramNotificationSource } from '../types/telegram-notification.types';

/** Read lazily: the registry itself contains manifests backed by the serving modules. */
export function moduleNotificationSources(moduleRef: ModuleRef): TelegramNotificationSource[] {
  return moduleRef.get<readonly ModuleManifest[]>(MODULE_MANIFESTS, { strict: false }).flatMap((module) => {
    const legacy = [module.notifications ?? []].flat();
    const { events = [], topic } = module.messaging ?? {};
    const hasTopicEvents = events.some((event) => event.places.includes('topic'));
    const topicTitle = topic?.title ?? null;
    if (events.length === 0 && topicTitle === null) return legacy;

    const source: TelegramNotificationSource = {
      id: module.id,
      label: module.title,
      privateOnly: !hasTopicEvents,
      topicTitle,
      events: events.map(({ id, label, places, defaults, importance }) => ({
        type: id,
        label,
        icon: { symbol: module.icon.symbol, tone: importance === 'high' ? 'orange' : module.icon.tone },
        default: defaults?.chat,
        places,
        defaults,
        privateOnly: !places.includes('topic'),
      })),
    };
    return [source, ...legacy];
  });
}
