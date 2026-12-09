import { defineProps, showUnless } from '@macontrol/contracts';
import type { UiItem, UiNode, UiPage, UiRow } from '@macontrol/contracts';
import { RELAY_PAGE } from '../constants/relay-settings';

/**
 * Головна вкладка Webhooxy: стан host-а, URL і зауваги про ключі. Самі ключі — нативна форма SwiftUI над цією сторінкою. Ліміти, трекінг і сесії — дочірні вкладки; сповіщення — Telegram → Сповіщення.
 * Перемикач модуля — тут; чи агент з ним працює, вмикають на Огляді Агента (перемикач «Webhooxy»). Стан, сесії й
 * підключення — з `live.relay.*` (`relayLive`).
 */
export function buildRelayPage(enabledNode: UiNode): UiPage {
  return {
    id: RELAY_PAGE,
    module: 'relay',
    title: 'Webhooxy',
    icon: { symbol: 'antenna.radiowaves.left.and.right', tone: 'accent' },
    group: 'modules',
    // Webhooxy налаштовують лише в SwiftUI: Web UI, що йде через нього, сам його не крутить.
    scope: 'mac',
    children: [
      {
        id: 'host',
        type: 'section',
        title: 'Host',
        footer: 'Проксі до Web UI: агент тримає кімнату в webhooxy, Web UI підключається до неї за квитком. Працює, коли модуль увімкнено і на Огляді Агента ввімкнено «Webhooxy».',
        children: [
          enabledNode,
          {
            id: 'status',
            type: 'item',
            title: 'Host',
            status: { label: '—', tone: 'gray' },
            bind: defineProps<UiItem>({ status: 'live.relay.host.status', comment: 'live.relay.host.comment' }),
          },
          { id: 'viewers', type: 'row', label: 'Сесій зараз', value: '0', bind: defineProps<UiRow>({ value: 'live.relay.viewers' }) },
          // Підключення: URL webhooxy цього stage і чого бракує. Значення секретів тут не показуються.
          {
            id: 'url',
            type: 'row',
            label: 'URL',
            show: showUnless('live.relay.url', 'null'),
            bind: defineProps<UiRow>({ value: 'live.relay.url.value', hint: 'live.relay.url.hint' }),
          },
          {
            id: 'missing',
            type: 'row',
            label: 'Бракує',
            show: showUnless('live.relay.missing', 'null'),
            bind: defineProps<UiRow>({ value: 'live.relay.missing.value', hint: 'live.relay.missing.hint' }),
          },
          // TODO(webhooxy): сюди рядок «Токен воркспейсу» (стан, «Змінити» з формою, Touch ID), як «Ключ JWT» на
          // «Web UI → Вхід». Поки токен задається на «Підключенні» → «Ключі аппки».
        ],
      },
    ],
  };
}
