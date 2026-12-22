import { type SettingDefinition } from '@macontrol/contracts';
import { TAILSCALE_LABEL, WEBHOOXY_LABEL } from '../../../connections';
import { AGENT_MODULE } from './agent-enabled';
import type { ModuleContext } from '../../types/module-manifest';

/**
 * Шляхи до Web UI поза домашньою Wi-Fi. Три рівні:
 * - модуль шляху (вкладка Tailscale / Webhooxy) каже, чи шлях узагалі доступний на цьому Mac;
 * - тут, на Огляді Агента, — чи агент з ним працює (перемикачі, кілька шляхів паралельно);
 * - картка «Сполучити пристрій» у Mac-аппці — яким шляхом сполучаємось зараз (вкладки, у кожної свій QR).
 * Шлях = провайдер з'єднання (id у `ConnectionsRegistry`).
 */
export type RemotePath = 'tailscale' | 'webhooxy';

export const REMOTE_ACCESS_MODULE = 'bot';
export const REMOTE_ACCESS_KEYS: Record<RemotePath, string> = { tailscale: 'remote.tailscale', webhooxy: 'remote.webhooxy' };
export const REMOTE_PATHS = Object.keys(REMOTE_ACCESS_KEYS) as RemotePath[];

export const REMOTE_ACCESS_SETTINGS: SettingDefinition[] = [
  {
    type: 'switch',
    key: REMOTE_ACCESS_KEYS.tailscale,
    label: TAILSCALE_LABEL,
    hint: 'Web UI на https://<mac>.ts.net для пристроїв у твоєму tailnet',
    icon: { symbol: 'point.3.connected.trianglepath.dotted', tone: 'accent' },
    scope: 'mac',
    page: AGENT_MODULE,
    default: false,
  },
  {
    type: 'switch',
    key: REMOTE_ACCESS_KEYS.webhooxy,
    label: WEBHOOXY_LABEL,
    hint: "Канал зв'язку через relay webhooxy",
    icon: { symbol: 'arrow.triangle.branch', tone: 'accent' },
    scope: 'mac',
    page: AGENT_MODULE,
    default: false,
  },
];

/** Шлях, якому належить ключ налаштування; null — не перемикач шляху. */
export function remotePathOf(key: string): RemotePath | null {
  return REMOTE_PATHS.find((path) => REMOTE_ACCESS_KEYS[path] === key) ?? null;
}

/** Агент працює з цим шляхом (перемикач на Огляді). Доступність самого шляху перевіряє його модуль. */
export function isRemoteAllowed(ctx: ModuleContext, path: RemotePath): boolean {
  return ctx.setting<boolean>(REMOTE_ACCESS_KEYS[path], REMOTE_ACCESS_MODULE);
}

/** Зміна, після якої шлях треба перевірити: його перемикач на Огляді. */
export function isRemoteChange(change: { module: string; key: string }, path: RemotePath): boolean {
  return change.module === REMOTE_ACCESS_MODULE && change.key === REMOTE_ACCESS_KEYS[path];
}
