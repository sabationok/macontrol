import type { UiScope } from '@macontrol/contracts';

/**
 * Одна мапа «гілка AppState → scope» (скіл `sdui`: стейт фільтрується за аудиторією, як сторінки). Чого тут немає —
 * `all`. Налаштування `<m>.settings.<key>` (і `draft`, `session.settings`) беруть scope зі свого визначення; невідоме — `mac`.
 * `view` тут поки несе весь `live()` модуля (крок 4 розділить `live` / `view`).
 */
export const STATE_BRANCH_SCOPES: Readonly<Record<string, UiScope>> = {
  permissions: 'local',
  'mac.network.wifi.ssid': 'local',
  'mac.view.network': 'local',
  'server.ports': 'local',
  // Назви пристроїв і запити — лише Mac і локальний Web UI; посилання з одноразовим кодом з Mac не виходить.
  'webui.view.channel': 'local',
  'webui.view.devices': 'local',
  'webui.view.sessions': 'local',
  'webui.view.pairing': 'mac',
  'webui.view.addresses': 'local',
  // Вибір з'єднань «Веб» і поточні значення входу точок: лише Mac і локальний Web UI.
  'webui.view.picker': 'mac',
  'webui.view.login': 'local',
  // Пароль і ключ JWT: час і стан — локальні; підтвердження Touch ID (`proof`) лише для Mac, куди йде форма.
  'webui.view.password': 'local',
  'webui.view.jwtKey': 'local',
  'webui.view.proof': 'mac',
  // «Поруч»: назви пристроїв особисті.
  'proximity.view': 'local',
  'proximity.live': 'local',
  'proximity.options.device': 'local',
  // «Групи»: назви груп і хто додав бота — справа адміна; сірий пункт меню бачать усі.
  'groups.view': 'local',
  'groups.view.disabled': 'all',
  // Tailscale: адреса Mac у tailnet лише для аппки на Mac, як і сторінка.
  'tailscale.view': 'mac',
  // Webhooxy налаштовують лише в аппці на Mac: хто підключався і URL — туди ж.
  'relay.view': 'mac',
  // Debug (owner, 2026-12-10): сторінки й записи бачать усі клієнти, включно з віддаленим Web UI; записи редагує сервер.
  // Трафік Mac-аппки і стейт інших аудиторій — лише Mac (там гілки scope mac).
  'debug.view.records.mac': 'mac',
  'debug.view.audiences': 'mac',
};
