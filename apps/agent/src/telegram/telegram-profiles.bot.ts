import { Bot, BotAction, BotParams, BotScreen, BotSource, type BotButton, type BotMenu, type BotParamValue } from '../bot';
import { escapeHtml } from '../common/escape-html';
import { describeUserAgent, LinkedProfilesService, PairingService } from '../devices';
import { MACONTROL_BOT } from '../modules/constants/macontrol-bot';
import type { ModuleSource } from '../modules/types/module-source';
import { TelegramClientService } from './groups';
import { formatLastSeen } from './helpers/format-last-seen';
import { describeDeviceVia, deviceName } from './helpers/describe-profile-device';

const PAGE_SIZE = 20;

@Bot(MACONTROL_BOT, {
  namespace: 'profiles',
  contextModule: 'telegram',
  privateChat: true,
  command: 'profiles',
  description: '👤 Профілі',
})
export class TelegramProfilesBot {
  constructor(
    private readonly _client: TelegramClientService,
    private readonly _profiles: LinkedProfilesService,
    private readonly _pairing: PairingService,
  ) {}

  /** Список профілів: короткі кнопки, деталі на екрані профілю. */
  @BotScreen()
  main(
    @BotParams('p') requestedPage: BotParamValue | undefined,
    @BotSource() source: ModuleSource,
  ): BotMenu | null {
    const ownerId = this._client.ownerId;
    if (source !== 'telegram' || !ownerId) return null;
    const profiles = this._profiles.list('telegram');
    const page = this._page(requestedPage, profiles.length);
    const buttons: BotButton[][] = profiles.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((profile) => {
      const owner = String(profile.externalId) === ownerId;
      const blocked = profile.blockedAt !== null;
      const name = profile.username ? `@${profile.username}` : profile.name;
      const status = owner ? ' ⭐' : blocked ? ' 🚫' : '';
      return [{
        label: `${name}${status}`,
        go: { screen: 'profile', params: { telegramId: profile.externalId.toString(36) } },
      }];
    });
    const pages = this._pageButtons('', {}, page, profiles.length);
    if (pages.length) buttons.push(pages);
    return {
      text: profiles.length ? '<b>Профілі</b>' : '<b>Профілі</b>\nПрофілів ще немає',
      buttons,
      params: { p: String(page) },
    };
  }

  /** Профіль: дані, стан доступу і перехід до пристроїв. */
  @BotScreen('profile')
  profile(
    @BotParams('telegramId') encodedId: BotParamValue | undefined,
    @BotSource() source: ModuleSource,
  ): BotMenu | null {
    const telegramId = this._decodeId(encodedId);
    const ownerId = this._client.ownerId;
    if (source !== 'telegram' || telegramId === null || !ownerId) return null;
    const profile = this._profiles.list('telegram').find((candidate) => candidate.externalId === telegramId);
    if (!profile) return null;
    const now = Date.now();
    const owner = String(profile.externalId) === ownerId;
    const blocked = profile.blockedAt !== null;
    const count = this._pairing.countByProfile('telegram', profile.externalId);
    const status = owner ? 'власник' : blocked ? 'заблоковано' : 'доступ є';
    const text = [
      `<b>${escapeHtml(profile.name)}</b>`,
      profile.username ? `@${escapeHtml(profile.username)}` : null,
      `Статус: ${status}`,
      `Перший раз: ${formatLastSeen(profile.firstSeenAt, now)}`,
      `Востаннє: ${formatLastSeen(profile.lastSeenAt, now)}`,
    ].filter((line): line is string => line !== null).join('\n');
    const rows: BotButton[][] = [[{
      label: `📱 Пристрої (${count})`,
      go: { screen: 'devices', params: { telegramId: telegramId.toString(36) } },
    }]];
    if (!owner) {
      rows.push([{
        label: blocked ? 'Розблокувати' : 'Заблокувати',
        action: 'setBlocked',
        params: { id: profile.id.toString(36), blocked: blocked ? '0' : '1' },
      }]);
    }
    return {
      text,
      buttons: rows,
      back: { screen: '' },
      params: { telegramId: telegramId.toString(36) },
    };
  }

  /** Пристрої профілю: один короткий рядок на пристрій. */
  @BotScreen('devices')
  devices(
    @BotParams('telegramId') encodedId: BotParamValue | undefined,
    @BotParams('p') requestedPage: BotParamValue | undefined,
    @BotSource() source: ModuleSource,
  ): BotMenu | null {
    const telegramId = this._decodeId(encodedId);
    if (source !== 'telegram' || telegramId === null) return null;
    const allDevices = this._pairing.devicesByProfile('telegram', telegramId);
    const page = this._page(requestedPage, allDevices.length);
    const profileParams = { telegramId: telegramId.toString(36) };
    const buttons: BotButton[][] = allDevices.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((device) => [{
      label: `${deviceName(device)}${device.controlAllowedAt ? ' 🔓' : ''}`,
      go: { screen: 'device', params: { ...profileParams, d: device.id.toString(36) } },
    }]);
    const pages = this._pageButtons('devices', profileParams, page, allDevices.length);
    if (pages.length) buttons.push(pages);
    return {
      text: allDevices.length ? '<b>Пристрої</b>' : '<b>Пристрої</b>\nПристроїв ще немає',
      buttons,
      back: { screen: 'profile', params: profileParams },
      params: { ...profileParams, p: String(page) },
    };
  }

  /** Один пристрій: деталі і відкликання. */
  @BotScreen('device')
  device(
    @BotParams('telegramId') encodedProfile: BotParamValue | undefined,
    @BotParams('d') encodedDevice: BotParamValue | undefined,
    @BotSource() source: ModuleSource,
  ): BotMenu | null {
    const telegramId = this._decodeId(encodedProfile);
    const id = this._decodeId(encodedDevice);
    if (source !== 'telegram' || telegramId === null || id === null) return null;
    const device = this._pairing.devicesByProfile('telegram', telegramId).find((candidate) => candidate.id === id);
    if (!device) return null;
    const now = Date.now();
    const profileParams = { telegramId: telegramId.toString(36) };
    const lines = [
      `<b>${escapeHtml(deviceName(device))}</b>`,
      device.label ? `Браузер: ${escapeHtml(describeUserAgent(device.userAgent))}` : null,
      `Шлях: ${describeDeviceVia(device.via)}`,
      `Сполучено: ${formatLastSeen(device.createdAt, now)}`,
      `Востаннє: ${device.lastSeenAt ? formatLastSeen(device.lastSeenAt, now) : 'ще не заходив'}`,
      `Доступ: ${device.controlAllowedAt ? 'керування' : 'перегляд'}`,
    ].filter((line): line is string => line !== null);
    return {
      text: lines.join('\n'),
      buttons: [[{
        label: 'Відкликати',
        action: 'revoke',
        params: { d: device.id.toString(36), ...profileParams },
        go: { screen: 'devices', params: profileParams },
      }]],
      back: { screen: 'devices', params: profileParams },
      params: { ...profileParams, d: device.id.toString(36) },
    };
  }

  @BotAction('setBlocked')
  setBlocked(
    @BotParams('id') rawId: BotParamValue | undefined,
    @BotParams('blocked') blocked: BotParamValue | undefined,
    @BotSource() source: ModuleSource,
  ): void {
    const id = this._decodeId(rawId);
    if (source !== 'telegram' || id === null || (blocked !== '0' && blocked !== '1')) return;
    const profile = this._profiles.find('telegram', id);
    if (profile && String(profile.externalId) !== this._client.ownerId) this._profiles.setBlocked('telegram', profile.id, blocked === '1');
  }

  @BotAction('revoke')
  async revoke(
    @BotParams('d') encodedDevice: BotParamValue | undefined,
    @BotParams('telegramId') encodedProfile: BotParamValue | undefined,
    @BotSource() source: ModuleSource,
  ): Promise<void> {
    if (source !== 'telegram') return;
    const id = this._decodeId(encodedDevice);
    const telegramId = this._decodeId(encodedProfile);
    if (id !== null && telegramId !== null && this._pairing.devicesByProfile('telegram', telegramId).some((device) => device.id === id)) {
      await this._pairing.revoke(id);
    }
  }

  private _page(requested: BotParamValue | undefined, total: number): number {
    const page = Number(requested);
    return Number.isSafeInteger(page) ? Math.min(Math.max(0, page), Math.max(0, Math.ceil(total / PAGE_SIZE) - 1)) : 0;
  }

  private _pageButtons(screen: string, params: Record<string, string>, page: number, total: number): BotButton[] {
    const buttons: BotButton[] = [];
    if (page > 0) buttons.push({ label: '‹ Попередня', go: { screen, params: { ...params, p: String(page - 1) } } });
    if ((page + 1) * PAGE_SIZE < total) {
      buttons.push({ label: 'Наступна ›', go: { screen, params: { ...params, p: String(page + 1) } } });
    }
    return buttons;
  }

  /** Base36 залишає обидва id у межах 64 байтів callback_data. */
  private _decodeId(value: BotParamValue | undefined): number | null {
    if (typeof value !== 'string' || !/^[0-9a-z]+$/.test(value)) return null;
    const id = Number.parseInt(value, 36);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }
}
