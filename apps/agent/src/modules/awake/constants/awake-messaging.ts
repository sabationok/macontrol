import type { ModuleMessaging } from '../../types/module-messaging';

/** Події сесії Awake та вхідна команда її екрана. */
export const AWAKE_MESSAGING: ModuleMessaging = {
  events: [
    { id: 'start', label: 'Початок сесії', places: ['chat', 'topic'], defaults: { chat: true, topic: true } },
    { id: 'restart', label: 'Перезапуск сесії', places: ['chat', 'topic'], defaults: { chat: true, topic: true } },
    { id: 'stop', label: 'Кінець сесії', places: ['chat', 'topic'], defaults: { chat: true, topic: true } },
  ],
  commands: [{ name: 'awake', label: '☕️ Awake', places: ['chat', 'topic'] }],
  topic: { title: 'Awake' },
};
