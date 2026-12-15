import { CONNECTION_TYPE_DICT, pageId } from '@macontrol/contracts';
import type { ChannelPolicy, CommandGroup, SecurityChannel } from '../types/security.types';
import { TAILSCALE_LABEL, WEBHOOXY_LABEL } from '../../connections';

export const SECURITY_MODULE = 'security';
export const SECURITY_PAGE = 'security';
/** Вікно «Безпека · Канали»: його навігація — сторінки каналів з індексу (`window`). */
export const SECURITY_WINDOW = { id: 'security-channels', title: 'Безпека · Канали' };

/** Сторінка каналу у вікні «Безпека · Канали». */
export function channelPageId(channel: string): string {
  return pageId(SECURITY_MODULE, 'channels', channel);
}
export const SECURITY_ROOT = 'all';

/**
 * Дерево каналів у порядку показу. Mac тут немає: йому дозволено все. Vercel тут теж немає: він лише робить
 * rewrites і сам не знає, куди стукатись; канал — той, що за ним (webhooxy). Канали, яких агент ще не розрізняє
 * (режими webhooxy, Mini App), позначені `planned`: їхні налаштування діють, щойно канал з'явиться.
 */
export const SECURITY_CHANNELS: SecurityChannel[] = [
  { id: SECURITY_ROOT, label: 'Типово', symbol: 'slider.horizontal.3' },
  { id: 'private', label: CONNECTION_TYPE_DICT['private-network'].label, parent: SECURITY_ROOT, symbol: 'lock.shield' },
  { id: 'tailscale', label: TAILSCALE_LABEL, parent: 'private' },
  { id: 'proxy', label: CONNECTION_TYPE_DICT.proxy.label, parent: SECURITY_ROOT, symbol: 'arrow.triangle.branch' },
  { id: 'webhooxy', label: WEBHOOXY_LABEL, parent: 'proxy' },
  { id: 'webhooxy-tunnel', label: 'Тунель', parent: 'webhooxy', planned: true },
  { id: 'webhooxy-webhooks', label: 'Вебхуки', parent: 'webhooxy', planned: true },
  { id: 'telegram', label: 'Telegram', parent: SECURITY_ROOT, symbol: 'paperplane' },
  { id: 'telegram-macontrol', label: 'Бот MaControl', parent: 'telegram' },
  { id: 'telegram-macontrol-chat', label: 'Команди в чаті', parent: 'telegram-macontrol' },
  { id: 'telegram-macontrol-miniapp', label: 'Mini App', parent: 'telegram-macontrol', planned: true },
  { id: 'telegram-macontrol-miniapp-vercel', label: 'з Vercel', parent: 'telegram-macontrol-miniapp', planned: true },
  { id: 'telegram-macontrol-miniapp-tailscale', label: 'з Tailscale', parent: 'telegram-macontrol-miniapp', planned: true },
  { id: 'local', label: CONNECTION_TYPE_DICT.direct.label, parent: SECURITY_ROOT, symbol: 'wifi' },
  { id: 'lan', label: 'LAN', parent: 'local' },
];

/** Канали, куди агент уже зараховує запити (`channelOf`): їх показує зведення на «Безпеці». */
export const LIVE_CHANNELS = ['tailscale', 'webhooxy', 'telegram-macontrol-chat', 'lan'];

export const COMMAND_GROUPS: CommandGroup[] = [
  { id: 'timer', label: 'Таймер сну' },
  { id: 'awake', label: 'Лишити без сну' },
  { id: 'screen', label: 'Заблокувати, вимкнути екран' },
  { id: 'media', label: 'Гучність, звук, яскравість' },
  { id: 'nearby', label: 'Налаштування «Поруч»' },
  { id: 'permissions', label: 'Дозволи модулів' },
  { id: 'channels', label: "Канали зв'язку" },
];

/** Дія `<модуль>.<дія>` → група. Дії поза списком перевіряють лише свої власні правила (напр. «лише з Mac»). */
export const ACTION_GROUPS: Record<string, string> = {
  'sleep.start': 'timer',
  'sleep.stop': 'timer',
  'sleep.pause': 'timer',
  'sleep.resume': 'timer',
  'awake.start': 'awake',
  'awake.stop': 'awake',
  'awake.pause': 'awake',
  'awake.resume': 'awake',
  'awake.restoreSleep': 'awake',
  'awake.lock': 'screen',
  'awake.displayOff': 'screen',
  'media.volume': 'media',
  'media.brightness': 'media',
  'media.mute': 'media',
  'permissions.setModule': 'permissions',
  'relay.enable': 'channels',
  'relay.disable': 'channels',
};

/** Налаштування `<модуль>.<ключ>` → група; `<модуль>.*` — усі ключі модуля. */
export const SETTING_GROUPS: Record<string, string> = {
  'sleep.*': 'timer',
  // Усі налаштування сесії Awake (тривалість, екран, кришка, пороги заряду й нагріву, і перевизначення сесії) —
  // під тією ж політикою, що й старт: канал, якому сесія заборонена, не послабить її охорону.
  'awake.*': 'awake',
  'proximity.*': 'nearby',
  'tailscale.enabled': 'channels',
  'relay.enabled': 'channels',
  'telegram.bot': 'channels',
};

/**
 * Значення з коробки (власник, 2026-11-27): усе заборонено, таймер — з будь-якого каналу, «Лишити без сну» —
 * через Tailscale, у чаті бота і з Mini App, що вантажиться з Tailscale.
 */
export const DEFAULT_POLICIES: Record<string, Partial<Record<string, ChannelPolicy>>> = {
  [SECURITY_ROOT]: Object.fromEntries(COMMAND_GROUPS.map((group) => [group.id, group.id === 'timer' ? 'allow' : 'deny'])),
  tailscale: { awake: 'allow' },
  'telegram-macontrol-chat': { awake: 'allow' },
  'telegram-macontrol-miniapp-tailscale': { awake: 'allow' },
};

/** Значення з коробки на stage preview (owner, 2026-12-09): Mac там вигаданий, тож дозволено все з будь-якого каналу. */
export const PREVIEW_DEFAULT_POLICIES: Record<string, Partial<Record<string, ChannelPolicy>>> = {
  [SECURITY_ROOT]: Object.fromEntries(COMMAND_GROUPS.map((group) => [group.id, 'allow'])),
};
