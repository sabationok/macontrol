import type { UiScope } from '@macontrol/contracts';

/** Масив фільтрується за сторінками й передається цілком. */
export const PAGE_BANNERS_PATH = 'server.banners';

/**
 * Одна мапа «гілка AppState → scope» (скіл `sdui`: стейт фільтрується за аудиторією, як сторінки). Чого тут немає —
 * `all`. Налаштування `<m>.settings.<key>` (і `draft`, `session.settings`) беруть scope зі свого визначення; невідоме — `mac`.
 */
export const STATE_BRANCH_SCOPES: Readonly<Record<string, UiScope>> = {
  permissions: 'local',
  'mac.network.wifi.ssid': 'local',
  'mac.view.network': 'local',
  'server.ports': 'local',
  // Назви пристроїв і запити — лише Mac і локальний Web UI; посилання з одноразовим кодом з Mac не виходить.
  'webui.view.channel': 'local',
  'webui.view.devices': 'local',
  'webui.view.approvals': 'local',
  'webui.view.sessions': 'local',
  'webui.view.pairing': 'mac',
  'webui.view.addresses': 'local',
  // Вибір з'єднань «Веб» і поточні значення входу точок: лише Mac і локальний Web UI.
  'webui.view.picker': 'mac',
  'webui.view.login': 'local',
  // Пароль і ключ JWT: час і стан — локальні; підтвердження Touch ID (`proof`) лише для Mac, куди йде форма.
  'webui.view.password': 'local',
  'webui.view.jwtKey': 'local',
  'webui.live.proof': 'mac',
  // «Поруч»: назви пристроїв особисті.
  'proximity.view': 'local',
  'proximity.live': 'local',
  'proximity.options.device': 'local',
  // Ідентифікатори й стани приватних чатів, назви груп і хто додав бота доступні локально.
  'telegram.view.ownerChat': 'local',
  'telegram.view.ownerStatus': 'local',
  'telegram.view.keyStatus': 'local',
  'telegram.view.chats': 'local',
  'groups.view': 'local',
  // Tailscale: адреса Mac у tailnet лише для аппки на Mac, як і сторінка.
  'tailscale.view': 'mac',
  'tailscale.live': 'mac',
  // Webhooxy налаштовують лише в аппці на Mac: хто підключався і URL — туди ж.
  'relay.view': 'mac',
  'relay.live': 'mac',
  // Debug (owner, 2026-12-10): сторінки бачать усі клієнти, включно з віддаленим Web UI. Записи й аудиторії — джерела `debug.*` зі своїм scope.
};
