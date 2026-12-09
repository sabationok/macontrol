import type { UiScope } from '@macontrol/contracts';

/**
 * Одна мапа «гілка AppState → scope» (скіл `sdui`: стейт фільтрується за аудиторією, як сторінки). Чого тут немає —
 * `all`. Налаштування `modules.<module>.<key>` беруть scope зі свого визначення.
 */
export const STATE_BRANCH_SCOPES: Readonly<Record<string, UiScope>> = {
  permissions: 'local',
  'system.ssid': 'local',
  'server.ports': 'local',
  'live.system.network': 'local',
  // Назви пристроїв і запити — лише Mac і локальний Web UI; посилання з одноразовим кодом з Mac не виходить.
  'live.webui.channel': 'local',
  'live.webui.devices': 'local',
  'live.webui.sessions': 'local',
  'live.webui.pairing': 'mac',
  'live.webui.addresses': 'local',
  'live.webui.build': 'local',
  // «Поруч»: назви пристроїв особисті.
  'live.proximity': 'local',
  'dicts.options.proximity.device': 'local',
  // «Групи»: назви груп і хто додав бота — справа адміна; сірий пункт меню бачать усі.
  'live.groups': 'local',
  'live.groups.disabled': 'all',
  // «Дозволи» — справа адміна, як гілка `permissions`.
  'live.permissions': 'local',
  // Tailscale: адреса Mac у tailnet лише для аппки на Mac, як і сторінка.
  'live.tailscale': 'mac',
  // Webhooxy налаштовують лише в аппці на Mac: хто підключався і URL — туди ж.
  'live.relay': 'mac',
};
