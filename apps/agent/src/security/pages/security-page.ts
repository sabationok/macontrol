import type { UiNode, UiPage } from '@macontrol/contracts';
import { channelPageId, COMMAND_GROUPS, LIVE_CHANNELS, SECURITY_CHANNELS, SECURITY_MODULE, SECURITY_PAGE, SECURITY_ROOT, SECURITY_WINDOW } from '../constants/security';
import type { SecurityPolicyService } from '../services/security-policy.service';
import { SECURITY_LEVELS } from '../constants/security-level';
import type { SecurityLevelView } from '../types/security-level.types';
import type { SecurityChannel } from '../types/security.types';

const LABEL = { allow: 'Так', deny: 'Ні' } as const;
const BY_ID = new Map(SECURITY_CHANNELS.map((channel) => [channel.id, channel]));
const ICON = { symbol: 'lock.shield.fill', tone: 'accent' } as const;

/** «1 своє», «2 свої», «5 своїх». */
function ownLabel(count: number): string {
  const tens = count % 100;
  const last = count % 10;
  if (last === 1 && tens !== 11) return `${count} своє`;
  if (last >= 2 && last <= 4 && (tens < 12 || tens > 14)) return `${count} свої`;
  return `${count} своїх`;
}

/** Канали, якими команди справді приходять. */
function liveChannels(): SecurityChannel[] {
  return SECURITY_CHANNELS.filter((channel) => LIVE_CHANNELS.includes(channel.id));
}

/** Назва каналу з батьком, коли сама по собі вона нічого не каже («Бот MaControl · Команди в чаті»). */
function fullLabel(channel: SecurityChannel): string {
  const parent = channel.parent ? BY_ID.get(channel.parent) : undefined;
  return parent && parent.parent && parent.id.startsWith('telegram-') ? `${parent.label} · ${channel.label}` : channel.label;
}

/**
 * «Безпека»: зведення за каналами (скільки груп команд дозволено) і кнопка, що відкриває дерево каналів окремим
 * вікном. Лише Mac: Web UI цієї сторінки не бачить.
 */
export function buildSecurityPage(policy: SecurityPolicyService, level: SecurityLevelView): UiPage {
  const planned = SECURITY_CHANNELS.filter((channel) => channel.planned && !BY_ID.get(channel.parent ?? '')?.planned);
  return {
    id: SECURITY_PAGE,
    module: SECURITY_MODULE,
    title: 'Безпека',
    icon: ICON,
    group: 'system',
    scope: 'mac',
    children: [
      {
        id: 'level',
        type: 'section',
        title: 'Рівень',
        footer: `Діє на наступний пароль Web UI. Типово для цього stage: ${level.defaultLabel}.`,
        children: [
          {
            id: 'value',
            type: 'row',
            label: 'Рівень',
            control: {
              type: 'select',
              value: level.value,
              options: SECURITY_LEVELS.map((item) => ({ value: item.value, label: item.label, note: item.hint })),
              action: { module: SECURITY_MODULE, name: 'level' },
              presentation: 'menu',
            },
          },
        ],
      },
      {
        id: 'channels',
        type: 'section',
        title: 'Дозволи за каналами',
        footer: 'Що можна робити з кожного каналу, крім самої Mac-аппки: їй дозволено все.',
        children: [
          ...liveChannels().map((channel): UiNode => {
            const allowed = COMMAND_GROUPS.filter((group) => policy.resolve(channel.id, group.id).value === 'allow').length;
            return { id: `summary-${channel.id}`, type: 'row', label: fullLabel(channel), value: `${allowed} з ${COMMAND_GROUPS.length} дозволено` };
          }),
          ...(planned.length
            ? [{ id: 'summary-planned', type: 'row' as const, label: planned.map(fullLabel).join(', '), value: 'ще не підключено' }]
            : []),
          {
            id: 'open-tree',
            type: 'row',
            label: 'Дерево каналів',
            hint: 'Окреме вікно: канали ліворуч, дозволи вибраного праворуч.',
            control: { type: 'button', button: { id: 'open-tree', label: 'Відкрити…', window: SECURITY_WINDOW } },
          },
        ],
      },
    ],
  };
}

/**
 * Сторінки вікна «Безпека · Канали»: по одній на вузол дерева каналів, у порядку дерева. Навігацію вікно будує з
 * індексу (`window`, `parent`, `status`, `muted`), сторінку вибраного каналу бере як будь-яку іншу — за `id`.
 */
export function buildChannelPages(policy: SecurityPolicyService): UiPage[] {
  return SECURITY_CHANNELS.map((channel): UiPage => {
    const own = channel.parent ? policy.ownCount(channel.id) : 0;
    return {
      id: channelPageId(channel.id),
      module: SECURITY_MODULE,
      title: channel.label,
      icon: channel.symbol ? { symbol: channel.symbol, tone: 'accent' } : ICON,
      group: 'system',
      scope: 'mac',
      window: SECURITY_WINDOW.id,
      // Корінь «Типово» у навігації — сусід груп, а не їхній батько: зайвий рівень вкладеності. Успадкування
      // значень від нього лишається (`SecurityPolicyService.resolve` іде за `channel.parent`).
      ...(channel.parent && channel.parent !== SECURITY_ROOT ? { parent: channelPageId(channel.parent) } : {}),
      ...(channel.planned ? { muted: true } : own ? { status: { label: ownLabel(own), tone: 'accent' as const } } : {}),
      children: [channelSection(channel, policy)],
    };
  });
}

function channelSection(channel: SecurityChannel, policy: SecurityPolicyService): UiNode {
  const parent = channel.parent ? BY_ID.get(channel.parent) : undefined;
  const footer = [
    channel.planned ? 'Канал ще не підключено: значення почнуть діяти, щойно він з\'явиться.' : null,
    parent ? `Без свого значення вузол бере його від «${parent.label}».` : 'Значення для всіх каналів, де не задано своє.',
  ].filter(Boolean).join(' ');
  return {
    id: 'commands',
    type: 'section',
    title: channel.label,
    footer,
    children: COMMAND_GROUPS.map((group): UiNode => {
      const own = policy.own(channel.id, group.id);
      const inherited = parent ? policy.resolve(parent.id, group.id) : null;
      return {
        id: `commands.${group.id}`,
        type: 'row',
        label: group.label,
        control: {
          type: 'select',
          value: own ?? 'inherit',
          options: [
            ...(inherited ? [{ value: 'inherit', label: `Як у «${BY_ID.get(inherited.from)?.label}»: ${LABEL[inherited.value]}` }] : []),
            { value: 'allow', label: LABEL.allow },
            { value: 'deny', label: LABEL.deny },
          ],
          action: { module: SECURITY_MODULE, name: 'set', params: { channel: channel.id, group: group.id } },
          presentation: 'menu',
        },
      };
    }),
  };
}
