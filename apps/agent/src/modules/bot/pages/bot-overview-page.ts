import { defineProps } from '@macontrol/contracts';
import type { LiveValue, UiItem, UiNode, UiPage, UiSwitch } from '@macontrol/contracts';
import type { BotMetrics } from '../../../bot-journal';
import type { AgentProxy, AgentTransport } from '../../../transports';
import type { ModuleContext } from '../../types/mac-module';
import { AGENT_ENABLED_KEY } from '../constants/agent-enabled';
import { REMOTE_ACCESS_KEYS, REMOTE_PATHS, type RemotePath } from '../constants/remote-access';

export const BOT_OVERVIEW_PAGE = 'bot-overview';

/** Шлях у `live.bot.*` (`botOverviewLive`). */
const livePath = (key: string): `live.bot.${string}` => `live.bot.${key}`;

/** Стан транспорту чи проксі: словом праворуч і в коментарі — виклики за сьогодні і пояснення. */
function statusLive(calls: number, status: { online: boolean; hint?: string }): Record<string, LiveValue> {
  return {
    status: status.online ? { label: 'Працює', tone: 'green' } : { label: 'Не працює', tone: 'gray' },
    comment: [`Сьогодні ${calls}`, status.hint].filter(Boolean).join(' · '),
  };
}

/**
 * `live.bot.*` для «Агент»: стан і виклики транспортів (`transports.<id>`) і проксі (`proxies.<id>`), і чи перемикач
 * шляху «Віддаленого доступу» сірий (`remote.<шлях>.disabled`, модуль шляху вимкнено).
 */
export function botOverviewLive(
  transports: AgentTransport[],
  proxies: AgentProxy[],
  metrics: BotMetrics,
  available: Record<RemotePath, boolean>,
): Record<string, LiveValue> {
  return {
    transports: Object.fromEntries(transports.map((transport) => [transport.id, statusLive(metrics.today[`src.${transport.id}`] ?? 0, transport.status())])),
    proxies: Object.fromEntries(proxies.map((proxy) => [proxy.id, statusLive(metrics.today[`proxy.${proxy.id}`] ?? 0, proxy.status())])),
    remote: Object.fromEntries(REMOTE_PATHS.map((path) => [path, { disabled: !available[path] }])),
  };
}

/** Транспорт чи проксі: назва ліворуч, стан і коментар — з `live.bot.<transports|proxies>.<id>`. */
function statusNode(id: string, title: string, path: `live.bot.${string}`): UiItem {
  return {
    id,
    type: 'item',
    title,
    status: { label: '—', tone: 'gray' },
    bind: defineProps<UiItem>({ status: `${path}.status`, comment: `${path}.comment` }),
  };
}

/** Транспорт, а під ним — проксі, що ведуть до нього: виклики через проксі входять і в лічильник транспорту. */
function transportNodes(transport: AgentTransport, proxies: AgentProxy[]): UiNode[] {
  return [
    statusNode(`transport-${transport.id}`, transport.title, livePath(`transports.${transport.id}`)),
    ...proxies
      .filter((proxy) => proxy.via === transport.id)
      .map((proxy) => statusNode(`proxy-${proxy.id}`, `↳ ${proxy.id} (проксі)`, livePath(`proxies.${proxy.id}`))),
  ];
}

/** Перемикач шляху сірий зі стейту (`live.bot.remote.<шлях>.disabled`), коли його модуль вимкнено; значення — зі стейту, як у всіх налаштувань. */
function remoteAccessNodes(ctx: ModuleContext): UiNode[] {
  return REMOTE_PATHS.map((path) => {
    const node = ctx.settingNode(REMOTE_ACCESS_KEYS[path]) as UiSwitch;
    return { ...node, bind: defineProps<UiSwitch>({ disabled: livePath(`remote.${path}.disabled`) }) };
  });
}

/**
 * Головна сторінка модуля «Агент» (у меню й крихтах — назва модуля, як Awake): вмикач агента, «Віддалений доступ» (перемикачі шляхів поза домашньою Wi-Fi — Tailscale, webhooxy;
 * сірий, коли модуль шляху вимкнено) і транспорти з проксі. Сповіщення Агента — у Telegram → Сповіщення. Лише структура:
 * список транспортів і проксі зареєстрований на старті, їхній стан і сірі шляхи — з `live.bot.*` (`botOverviewLive`).
 */
export function buildBotOverviewPage(
  ctx: ModuleContext,
  transports: AgentTransport[],
  proxies: AgentProxy[],
): UiPage {
  return {
    id: BOT_OVERVIEW_PAGE,
    module: 'bot',
    title: 'Агент',
    icon: { symbol: 'gauge.with.dots.needle.67percent', tone: 'accent' },
    group: 'modules',
    children: [
      {
        id: 'agent',
        type: 'section',
        title: 'Агент',
        scope: 'mac',
        footer: 'Вимкнений агент не приймає дій і команд з Web UI і Telegram. Сервер, фонові задачі й ця аппка працюють далі.',
        children: [ctx.settingNode(AGENT_ENABLED_KEY)],
      },
      {
        id: 'remote',
        type: 'section',
        title: 'Віддалений доступ',
        scope: 'mac',
        footer: 'З якими шляхами до Web UI поза домашньою Wi-Fi працює агент; можна кілька. Сірий — його модуль вимкнено: увімкнути у вкладці Tailscale чи Webhooxy. Яким шляхом сполучити пристрій — у картці «Сполучити пристрій».',
        children: remoteAccessNodes(ctx),
      },
      {
        id: 'transports',
        type: 'section',
        title: 'Транспорти',
        footer: 'Вхідні точки в того самого бота: дії з усіх ідуть в один журнал. Проксі — інший шлях до транспорту.',
        children: transports.flatMap((transport) => transportNodes(transport, proxies)),
      },
    ],
  };
}
