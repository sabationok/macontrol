import { defineProps } from '@macontrol/contracts';
import type { UiList, UiPage } from '@macontrol/contracts';
import { RELAY_SESSIONS_PAGE } from '../constants/relay-settings';

/** «Сесії»: viewer-и, що підключались до кімнати webhooxy. Рядки — з `live.relay.sessions`. */
export function buildRelaySessionsPage(): UiPage {
  return {
    id: RELAY_SESSIONS_PAGE,
    module: 'relay',
    title: 'Сесії',
    icon: { symbol: 'person.2.fill', tone: 'accent' },
    group: 'modules',
    // Webhooxy налаштовують лише в SwiftUI: Web UI, що йде через нього, сам його не крутить.
    scope: 'mac',
    children: [
      {
        id: 'sessions',
        type: 'section',
        title: 'Сесії',
        children: [
          { id: 'viewers', type: 'list', items: [], empty: 'Ще ніхто не підключався', bind: defineProps<UiList>({ items: 'live.relay.sessions' }) },
        ],
      },
    ],
  };
}
