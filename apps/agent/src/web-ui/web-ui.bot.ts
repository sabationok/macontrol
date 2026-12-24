import { HttpStatus, Inject } from '@nestjs/common';
import { ConnectionsRegistry } from '../connections';
import { Bot, BotAction, BotParams, BotScreen, BotSource, BotVia, type BotMenu, type BotParamValue, type BotViaInfo } from '../bot';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import { isTelegramButtonUrl } from '../common/helpers/is-telegram-button-url';
import { PairingService } from '../devices/services/pairing.service';
import { MACONTROL_BOT } from '../modules/constants/macontrol-bot';
import type { ModuleSource } from '../modules/types/module-source';
import { AppSecretsService } from '../secrets';
import { SecurityLevelService } from '../security';
import { DashboardPasswordService, EntryLoginSettingsService, WebSessionsService, type ApproveDevicesMode, type LoginStrategy, type NewDevicesMode } from '../web-auth';
import { ENTRY_POINTS, type EntryPoint, type WebConnectionKey } from '@macontrol/contracts';
import { WebStoreService } from '../web-store';
import { WEB_STORE_MIN_PASSWORD } from '../web-store/constants/web-store';
import { WEB_UI_MODULE } from './constants/web-ui';
import { formatWhen } from './helpers/format-when';
import { webUiPinLinks } from './helpers/web-ui-pin-links';
import { webUiPinText } from './helpers/web-ui-pin-text';
import { WebUiAddressesService } from './services/web-ui-addresses.service';
import { WebUiPinService } from './services/web-ui-pin.service';
import { escapeHtml } from '../common/escape-html';
import { DevicesBridgeService } from '../devices/services/devices-bridge.service';
import { TelegramClientService } from '../telegram/groups/telegram-client.service';
import { toChatId } from '../telegram/groups/helpers/to-chat-id';
import { PAIRING_CHANNELS } from './constants/pairing-channels';
import { DEVICE_SESSION_OPTIONS } from './constants/device-session';

/**
 * Дії сторінок «Web UI». Дії сторінок приймаються лише з Mac: сполучений пристрій не має керувати іншими пристроями,
 * чужими сесіями. Команда `/web` (owner, 2026-12-10) показує адреси Web UI
 * і надсилає закріплене з ними заново; лише в приватному чаті з ботом, бо адреси (LAN, tailnet) — не для групи.
 */
@Bot(MACONTROL_BOT, { namespace: WEB_UI_MODULE, command: 'web', description: '🌐 Web UI' })
export class WebUiBot {
  constructor(
    private readonly _connections: ConnectionsRegistry,
    private readonly _sessions: WebSessionsService,
    private readonly _pairing: PairingService,
    private readonly _secrets: AppSecretsService,
    private readonly _password: DashboardPasswordService,
    private readonly _webStore: WebStoreService,
    private readonly _addresses: WebUiAddressesService,
    private readonly _pin: WebUiPinService,
    private readonly _devices: DevicesBridgeService,
    private readonly _client: TelegramClientService,
    private readonly _entryLogin: EntryLoginSettingsService,
    private readonly _level: SecurityLevelService,
  ) {}

  @BotScreen()
  main(@BotVia() via: BotViaInfo): BotMenu {
    if (via.group !== undefined) return { text: '🌐 Адреси Web UI — лише в приватному чаті з ботом.', buttons: [] };
    const list = this._addresses.list();
    const links = webUiPinLinks(list).filter(({ url }) => isTelegramButtonUrl(url));
    const buttons: BotMenu['buttons'] = [];
    for (let i = 0; i < links.length; i += 2) buttons.push(links.slice(i, i + 2));
    buttons.push(
      [{ label: '📌 Закріпити заново', action: 'pin' }],
      [{ label: '📱 Підключити пристрій', action: 'pair' }],
    );
    return { text: webUiPinText(list), buttons };
  }

  /** Надіслати повідомлення з адресами заново й закріпити (старе відкріплюється). */
  @BotAction('pin')
  async pin(@BotVia() via: BotViaInfo) {
    if (via.group !== undefined) throw new AppException(API_ERROR_CODES.invalidCommand, 'Лише в приватному чаті з ботом', HttpStatus.FORBIDDEN);
    this._pin.publish(true);
  }

  /**
   * Сполучення першого каналу, що зараз дає посилання (як фільтр на «Пристроях»): посилання текстом і кнопкою-посиланням;
   * QR у Telegram на телефоні нічого не дає, а посилання з кодом не йде в сервіс QR. Код у ньому лише відкриває запит, пристрій пускають тільки після підтвердження на Mac, тож у чаті власника
   * він не секрет. Лише в приватному чаті з ботом.
   */
  @BotAction('pair')
  async pair(@BotVia() via: BotViaInfo) {
    if (via.group !== undefined) throw new AppException(API_ERROR_CODES.invalidCommand, 'Лише в приватному чаті з ботом', HttpStatus.FORBIDDEN);
    const chatId = this._client.ownerId;
    if (!chatId) throw new AppException(API_ERROR_CODES.invalidCommand, 'Telegram-бот не запущено');
    const pairing = this._devices.snapshot().pairing;
    const channel = PAIRING_CHANNELS.find((item) => pairing[item.mode].url);
    const link = channel ? pairing[channel.mode] : null;
    if (!channel || !link?.url) throw new AppException(API_ERROR_CODES.invalidCommand, 'Зараз немає каналу для сполучення: подивись «Пристрої» на Mac');
    const until = 'expiresAt' in link ? `\nКод діє до ${escapeHtml(formatWhen(link.expiresAt))}.` : '';
    const caption =
      `<b>📱 Підключити пристрій · ${escapeHtml(channel.provider)}</b>\n${escapeHtml(channel.hint)}\n\n` +
      `<a href="${escapeHtml(link.url)}">${escapeHtml(link.url)}</a>${until}\nПідтвердити пристрій — на Mac.`;
    await this._client.call((api) =>
      api.sendMessage(toChatId(chatId), caption, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: { inline_keyboard: [[{ text: 'Відкрити для сполучення', url: link.url }]] },
      }),
    );
  }

  /**
   * Налаштування входу однієї точки (чи з'єднання `web`): Touch ID, далі збереження. Лише з Mac; кожне значення
   * перевіряє `EntryLoginSettingsService.save`.
   */
  @BotAction('saveEntryLogin', { touchId: 'змінити налаштування входу в Web UI' })
  saveEntryLogin(
    @BotParams('entry') entry: BotParamValue | undefined,
    @BotParams('connection') connection: BotParamValue | undefined,
    @BotParams('strategy') strategy: BotParamValue | undefined,
    @BotParams('rememberMinutes') rememberMinutes: BotParamValue | undefined,
    @BotParams('idleMinutes') idleMinutes: BotParamValue | undefined,
    @BotParams('newDevices') newDevices: BotParamValue | undefined,
    @BotParams('approveDevices') approveDevices: BotParamValue | undefined,
    @BotSource() source: ModuleSource,
  ) {
    if (source !== 'mac') throw this._forbidden('Змінити можна лише в аппці на Mac');
    this._entryLogin.save({
      entry: this._entryOf(entry),
      connection: this._connectionOf(connection),
      ...(typeof strategy === 'string' ? { strategy: strategy as LoginStrategy } : {}),
      ...(rememberMinutes !== undefined && rememberMinutes !== '' ? { rememberMinutes: Number(rememberMinutes) } : {}),
      ...(idleMinutes !== undefined && idleMinutes !== '' ? { idleMinutes: Number(idleMinutes) } : {}),
      ...(typeof newDevices === 'string' ? { newDevices: newDevices as NewDevicesMode } : {}),
      ...(typeof approveDevices === 'string' ? { approveDevices: approveDevices as ApproveDevicesMode } : {}),
    });
  }

  /** «Завершити всі» в модалці точки: ті самі сесії, що показує фільтр «Сесії» для неї. */
  @BotAction('endEntrySessions')
  endEntrySessions(
    @BotParams('entry') entry: BotParamValue | undefined,
    @BotParams('connection') connection: BotParamValue | undefined,
    @BotSource() source: ModuleSource,
  ) {
    if (source !== 'mac') throw this._forbidden('Завершити можна лише в аппці на Mac');
    this._sessions.endAllOfEntry({ entry: this._entryOf(entry), connection: this._connectionOf(connection) });
  }

  /** Ключ з'єднання `web` (`<type>.<provider>`): лише той, що є в реєстрі; порожній — null. */
  private _connectionOf(connection: BotParamValue | undefined): WebConnectionKey | null {
    if (typeof connection !== 'string' || !connection) return null;
    if (!this._connections.isKey(connection)) throw this._forbidden('Невідоме з’єднання');
    return connection as WebConnectionKey;
  }

  private _forbidden(message: string) {
    return new AppException(API_ERROR_CODES.channelForbidden, message, HttpStatus.FORBIDDEN);
  }

  private _entryOf(entry: BotParamValue | undefined): EntryPoint {
    if (typeof entry !== 'string' || !(ENTRY_POINTS as readonly string[]).includes(entry)) throw this._forbidden('Невідома точка входу');
    return entry as EntryPoint;
  }

  @BotAction('endSession')
  endSession(@BotParams('id') id: BotParamValue | undefined, @BotSource() source: ModuleSource) {
    if (source === 'mac' && typeof id === 'string') this._sessions.revoke(id);
  }

  /** Відкликати пристрій: Touch ID перед діалогом (`touchId`, роутер бота перевіряє). */
  @BotAction('revokeDevice', { touchId: 'відкликати доступ пристрою до MaControl' })
  async revokeDevice(@BotParams('id') id: BotParamValue | undefined, @BotSource() source: ModuleSource) {
    if (source === 'mac' && typeof id === 'number') await this._pairing.revoke(id);
  }

  /**
   * Remote KV Store з форми «Мережі»: REST URL і токен Upstash пишуться в secrets.env на цьому Mac. Порожній токен
   * лишає збережений. Клієнт сервера підхоплює нові ключі без перезапуску.
   */
  @BotAction('setRemoteStore', { touchId: 'змінити ключі Remote KV Store' })
  async setRemoteStore(
    @BotParams('url') url: BotParamValue | undefined,
    @BotParams('token') token: BotParamValue | undefined,
    @BotSource() source: ModuleSource,
  ) {
    if (source !== 'mac') throw new Error('Змінити можна лише в аппці на Mac');
    if (typeof url !== 'string' || !/^https:\/\/\S+$/.test(url.trim())) throw new Error('REST URL має починатися з https://');
    const hasToken = typeof token === 'string' && token.trim() !== '';
    if (!hasToken && !this._secrets.get('upstashToken')) throw new Error('Потрібен REST токен');
    const updates = new Map<'upstashUrl' | 'upstashToken', string>([['upstashUrl', url.trim()]]);
    if (hasToken) updates.set('upstashToken', (token as string).trim());
    this._secrets.save(updates);
  }

  /**
   * Пароль Web UI з форми на «Вході»: у secrets.env на цьому Mac іде лише публічний ключ входу підписом, пароль нікуди.
   * Лише з Mac; мінімальна довжина залежить від рівня безпеки (`SecurityLevelService`).
   */
  @BotAction('setPassword', { touchId: 'змінити пароль Web UI' })
  async setPassword(
    @BotParams('password') password: BotParamValue | undefined,
    @BotParams('repeat') repeat: BotParamValue | undefined,
    @BotSource() source: ModuleSource,
  ) {
    if (source !== 'mac') throw new Error('Змінити можна лише в аппці на Mac');
    const minLength = this._level.passwordMinLength();
    if (typeof password !== 'string' || password.length < minLength) throw new Error(`Пароль — щонайменше ${minLength} символів`);
    if (password !== repeat) throw new Error('Паролі не збігаються');
    await this._password.set(password);
  }

  /**
   * Пароль префікса сервера у сховищі Web UI (діалог на «Мережах»). З дійсним токеном сайт міняє його одразу; потім
   * пароль зберігається на цьому Mac. Лише з Mac, через Touch ID, як і інші секрети.
   */
  @BotAction('setStorePassword', { touchId: 'змінити пароль сховища Web UI' })
  async setStorePassword(
    @BotParams('password') password: BotParamValue | undefined,
    @BotParams('repeat') repeat: BotParamValue | undefined,
    @BotSource() source: ModuleSource,
  ) {
    if (source !== 'mac') throw new Error('Змінити можна лише в аппці на Mac');
    if (typeof password !== 'string' || password.length < WEB_STORE_MIN_PASSWORD) throw new Error(`Пароль — щонайменше ${WEB_STORE_MIN_PASSWORD} символів`);
    if (password !== repeat) throw new Error('Паролі не збігаються');
    await this._webStore.setPassword(password);
  }

  /** «Підключити знову»: після того, як власник звільнив місце на сайті чи мережа повернулась. З Mac і з Web UI сервера, не з Telegram. */
  @BotAction('reconnectStore')
  async reconnectStore(@BotSource() source: ModuleSource) {
    if (source !== 'mac' && source !== 'web') throw new Error('Підключити знову можна лише в аппці на Mac чи у Web UI');
    await this._webStore.connect();
  }

  /** Ключ JWT з форми на «Вході»: пишеться в secrets.env на цьому Mac; Touch ID питає роутер до форми. Лише з Mac. */
  @BotAction('setJwtKey', { touchId: 'змінити ключ JWT Web UI' })
  async setJwtKey(@BotParams('key') key: BotParamValue | undefined, @BotSource() source: ModuleSource) {
    if (source !== 'mac') throw new Error('Змінити можна лише в аппці на Mac');
    if (typeof key !== 'string' || key.trim() === '') throw new Error('Потрібен ключ');
    this._secrets.save(new Map([['jwtKey', key.trim()]]));
  }

  /** «Новий код» на «Пристроях»: усі видані коди перестають діяти, QR оновлюється. Лише з Mac. */
  @BotAction('newPairingCode')
  newPairingCode(@BotSource() source: ModuleSource) {
    if (source === 'mac') this._pairing.resetCodes();
  }

  /** «Дозволити» на запиті сполучення: Touch ID перед формою (`touchId`). Лише з Mac: пристрій не пускає сам себе. */
  @BotAction('approvePairing', { touchId: 'дозволити новому пристрою доступ до MaControl' })
  approvePairing(@BotParams('id') id: BotParamValue | undefined, @BotSource() source: ModuleSource) {
    if (source === 'mac' && typeof id === 'string') this._pairing.approve(id);
  }

  /**
   * «Керування» пристрою (перемикач на «Пристроях» і на сторінці пристрою): пристрій, сполучений чужим профілем, пише
   * лише після цього. Touch ID — в обидва боки. Лише з Mac: інші клієнти бачать перемикач вимкненим, сервер теж відмовляє.
   */
  @BotAction('setDeviceControl', { touchId: 'змінити право керування пристроєм у MaControl' })
  setDeviceControl(@BotParams('id') id: BotParamValue | undefined, @BotParams('allowed') allowed: BotParamValue | undefined, @BotSource() source: ModuleSource) {
    if (source !== 'mac') throw this._forbidden('Змінити можна лише в аппці на Mac');
    if (typeof id !== 'number' || typeof allowed !== 'boolean') throw new AppException(API_ERROR_CODES.invalidCommand, 'Потрібні id пристрою і allowed');
    if (!this._pairing.setControl(id, allowed)) throw new AppException(API_ERROR_CODES.invalidCommand, 'Пристрій не знайдено');
  }

  /**
   * Власна назва пристрою (`devices.label`, 1–40 символів) з його сторінки. Не Touch ID: назва нічого не відкриває.
   * Право писати перевіряє сервер (view-only пристрій відповідає 403 від guard-а).
   */
  @BotAction('setDeviceLabel')
  setDeviceLabel(@BotParams('id') id: BotParamValue | undefined, @BotParams('label') label: BotParamValue | undefined) {
    if (typeof id !== 'number') throw new AppException(API_ERROR_CODES.invalidCommand, 'Потрібен id пристрою');
    const name = typeof label === 'string' ? label.trim() : '';
    if (name.length < 1 || name.length > 40) throw new AppException(API_ERROR_CODES.invalidCommand, 'Назва пристрою — від 1 до 40 символів');
    if (!this._pairing.setLabel(id, name)) throw new AppException(API_ERROR_CODES.invalidCommand, 'Цей пристрій не можна перейменувати');
  }

  /**
   * «Сесія» пристрою: «Вихід після бездіяльності» або «Пам'ятати вхід». Значення — лише з варіантів сторінки
   * (`DEVICE_SESSION_OPTIONS`); порожнє — знову налаштування входу точки (null).
   */
  @BotAction('setDeviceSession')
  setDeviceSession(@BotParams('id') id: BotParamValue | undefined, @BotParams('key') key: BotParamValue | undefined, @BotParams('value') value: BotParamValue | undefined) {
    if (typeof id !== 'number') throw new AppException(API_ERROR_CODES.invalidCommand, 'Потрібен id пристрою');
    if (key !== 'idleMinutes' && key !== 'rememberMinutes') throw new AppException(API_ERROR_CODES.invalidCommand, 'Невідомий параметр сесії');
    const minutes = value === undefined || value === null || value === '' ? null : Number(value);
    if (minutes !== null && !DEVICE_SESSION_OPTIONS[key].some((option) => option.minutes === minutes)) {
      throw new AppException(API_ERROR_CODES.invalidCommand, 'Такого варіанта немає');
    }
    if (!this._pairing.setSession(id, key, minutes)) throw new AppException(API_ERROR_CODES.invalidCommand, 'Пристрій не знайдено');
  }

  /** «Відхилити» на запиті сполучення. Лише з Mac; без Touch ID, бо нічого не видає. */
  @BotAction('denyPairing')
  denyPairing(@BotParams('id') id: BotParamValue | undefined, @BotSource() source: ModuleSource) {
    if (source === 'mac' && typeof id === 'string') this._pairing.deny(id);
  }
}
